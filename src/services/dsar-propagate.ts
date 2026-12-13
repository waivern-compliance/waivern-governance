import { createHash } from 'node:crypto';
import { and, asc, eq, inArray } from 'drizzle-orm';

import { db, withOrganisation, type Db } from '@/db/client';
import { dsrRecords, dsrRedactions, dsrSuggestions } from '@/db/schema';
import { appendAuditEvent } from '@/lib/audit';
import { proposals, type Proposal } from '@/lib/dsar/propagate';
import { thirdPartyReason } from '@/lib/dsar/reasons';
import type { Span } from '@/lib/dsar/spans';

import { suggestionsFor } from './dsar-read';
import { clearAttestation, openRequest, redactionStates } from './dsar-records';
import type { Actor } from './templates';

/**
 * Carrying decisions across a request's records (issue #117, sections 4.1
 * and 4.11): text redacted in one record, or marked as a mention of a person,
 * found again where nothing is decided about it. An email thread quotes the
 * same paragraphs message after message, and a person redacted in one record
 * but disclosed in another is the failure that cannot be taken back.
 *
 * What is found is proposed, never applied: a suggestion in the record it
 * was found in, taken up or rejected there like any other.
 */

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/** The request's records, what is decided in them, and where decided text appears undecided. */
async function find(executor: Pick<Db, 'select'>, requestId: string) {
  const records = await executor
    .select({
      id: dsrRecords.id,
      filename: dsrRecords.filename,
      text: dsrRecords.extractedText,
      disposition: dsrRecords.disposition
    })
    .from(dsrRecords)
    .where(eq(dsrRecords.requestId, requestId))
    .orderBy(asc(dsrRecords.createdAt), asc(dsrRecords.id));
  const ids = records.map((r) => r.id);
  const states = await redactionStates(executor, ids);
  const suggestions = await suggestionsFor(executor, ids);

  // Anything marked or suggested, decided either way, is somebody's call:
  // a place a person disclosed on purpose is not proposed again.
  const covered = new Map<string, Span[]>();
  const cover = (recordId: string, span: Span) =>
    covered.set(recordId, [...(covered.get(recordId) ?? []), span]);
  for (const s of states) {
    cover(s.redaction.recordId, s.span);
    cover(s.redaction.recordId, s.redaction);
  }
  for (const s of suggestions) cover(s.recordId, s);

  const found = proposals({
    records: records.map((r) => ({
      id: r.id,
      text: r.text,
      disposition: r.disposition
    })),
    sources: states.map((s) => ({
      redactionId: s.redaction.id,
      recordId: s.redaction.recordId,
      span: s.span,
      state: s.state,
      thirdPartyId: s.redaction.thirdPartyId
    })),
    covered
  });
  return { records, states, found };
}

export type Inconsistency = {
  recordId: string;
  filename: string;
  places: number;
};

function byRecord(
  records: ReadonlyArray<{ id: string; filename: string }>,
  found: readonly Proposal[]
): Inconsistency[] {
  return records.flatMap((r) => {
    const places = found.filter((p) => p.recordId === r.id).length;
    return places ? [{ recordId: r.id, filename: r.filename, places }] : [];
  });
}

/**
 * Records where text redacted elsewhere in the request appears with nothing
 * decided about it, and in how many places. A disclosure is refused while
 * there are any. Read with the caller's executor, inside `withOrganisation`.
 */
export async function inconsistenciesIn(
  executor: Pick<Db, 'select'>,
  requestId: string
): Promise<Inconsistency[]> {
  const { records, found } = await find(executor, requestId);
  return byRecord(
    records,
    found.filter((p) => p.redacted)
  );
}

/** For the records page: what is inconsistent, and how much would be proposed. */
export async function propagationFor(
  organisationId: string,
  requestId: string
) {
  return withOrganisation(organisationId, async () => {
    const { records, found } = await find(db, requestId);
    return {
      inconsistent: byRecord(
        records,
        found.filter((p) => p.redacted)
      ),
      toPropose: found.length
    };
  });
}

/** The record each carried suggestion was carried from, by the redaction it came from. */
export async function carriedFrom(
  organisationId: string,
  redactionIds: string[]
): Promise<Map<string, { recordId: string; filename: string }>> {
  if (redactionIds.length === 0) return new Map();
  const rows = await withOrganisation(organisationId, () =>
    db
      .select({
        id: dsrRedactions.id,
        recordId: dsrRecords.id,
        filename: dsrRecords.filename
      })
      .from(dsrRedactions)
      .innerJoin(dsrRecords, eq(dsrRecords.id, dsrRedactions.recordId))
      .where(
        and(
          inArray(dsrRedactions.id, redactionIds),
          eq(dsrRedactions.organisationId, organisationId)
        )
      )
  );
  return new Map(
    rows.map((r) => [r.id, { recordId: r.recordId, filename: r.filename }])
  );
}

/**
 * Propose, as suggestions, every place decided text appears again with
 * nothing decided about it. The records they land on are no longer attested:
 * they now have something undecided.
 */
export async function proposeAcrossRecords(input: {
  organisationId: string;
  requestId: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const request = await openRequest(
        tx,
        input.organisationId,
        input.requestId
      );
      const { records, states, found } = await find(tx, request.id);
      const source = new Map(states.map((s) => [s.redaction.id, s]));
      const text = new Map(records.map((r) => [r.id, r.text ?? '']));
      const thirdParty = thirdPartyReason(request).key;

      if (found.length > 0)
        await tx.insert(dsrSuggestions).values(
          found.map((p) => {
            const from = source.get(p.sourceRedactionId)!;
            const quoted = text.get(p.recordId)!.slice(p.start, p.end);
            return {
              organisationId: input.organisationId,
              requestId: request.id,
              recordId: p.recordId,
              sourceRedactionId: p.sourceRedactionId,
              thirdPartyId: p.thirdPartyId,
              origin: 'propagated' as const,
              category: from.redaction.category,
              start: p.start,
              end: p.end,
              quotedText: quoted,
              quotedSha256: sha256(quoted),
              personLabel: from.thirdParty?.label ?? null,
              proposedReason: p.thirdPartyId
                ? thirdParty
                : (from.reason ?? from.redaction.proposedReason)
            };
          })
        );

      const touched = [...new Set(found.map((p) => p.recordId))];
      const cleared: string[] = [];
      for (const recordId of touched) {
        const [record] = await tx
          .select()
          .from(dsrRecords)
          .where(eq(dsrRecords.id, recordId))
          .for('update');
        if (await clearAttestation(tx, record, { outputUnchanged: true }))
          cleared.push(recordId);
      }

      if (found.length === 0) return { proposed: 0, records: 0 };
      // Positions and counts, never the words.
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_suggestion.propagated',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        after: {
          proposed: found.length,
          redactedElsewhere: found.filter((p) => p.redacted).length,
          byRecord: Object.fromEntries(
            touched.map((id) => [
              id,
              found.filter((p) => p.recordId === id).length
            ])
          ),
          sources: [...new Set(found.map((p) => p.sourceRedactionId))],
          attestationCleared: cleared
        }
      });
      return { proposed: found.length, records: touched.length };
    })
  );
}
