import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, notInArray } from 'drizzle-orm';

import { db, withOrganisation, type Db } from '@/db/client';
import {
  dataSubjectRequestDecisions,
  dataSubjectRequests,
  dataSubjectRequestScope,
  documents,
  dsrDisclosureChecks,
  dsrDisclosures,
  dsrOpens,
  dsrRecords,
  entities,
  organisations,
  processingActivities,
  type DisclosureManifest,
  type LeakCheckResult,
  type ManifestRecord,
  type RedactionDecisionDetail
} from '@/db/schema';
import { appendAuditEvent } from '@/lib/audit';
import { applyCuts, type Cut } from '@/lib/dsar/apply';
import { checkOutput, type LeakResult } from '@/lib/dsar/leak-check';
import {
  coveringLetter,
  scheduleText,
  type ScheduleRecord
} from '@/lib/dsar/letter';
import { encodable, writePdf } from '@/lib/dsar/pdf-writer';
import { exemptionOf, NOT_REQUESTER, reasonFor } from '@/lib/dsar/reasons';
import { reviewItems, type ReviewItem } from '@/lib/dsar/review';
import { type SignOff } from '@/lib/dsar/sign-off';
import {
  automatedIn,
  supplementaryText,
  TO_COMPLETE,
  type SupplementaryActivity
} from '@/lib/dsar/supplementary';
import { zip } from '@/lib/zip';

import {
  recordResponse,
  RequestRefused,
  signOffReasonFor
} from './data-subject-requests';
import { insertDocument } from './documents';
import { inconsistenciesIn } from './dsar-propagate';
import { suggestionsFor } from './dsar-read';
import { needsCheckingByEye, redactionStates } from './dsar-records';
import { regulatorOfEntity } from './regulator';
import type { Actor } from './templates';
import { raiseTask, retireDeadlineTasks } from './workflow';

/**
 * The disclosure pack for a subject access request: generated from what was
 * decided, leak-checked, approved by a second person, and released by the
 * handler. See issue #117 sections 4.5 to 4.7.
 *
 * The pack is built the same way each time from the same decisions, so the
 * manifest's hash identifies what was approved: it is built when submitted,
 * again when approved and again when released, and any difference means the
 * approval does not hold. The leak check runs on every build.
 */

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export type Disclosure = typeof dsrDisclosures.$inferSelect;

export class DisclosureRefused extends Error {}

const sha256 = (s: string | Buffer) =>
  createHash('sha256').update(s).digest('hex');

/** Everything a disclosure is built from, read in the caller's transaction. */
async function gather(
  tx: Tx | Pick<Db, 'select'>,
  organisationId: string,
  requestId: string
) {
  const [row] = await tx
    .select({
      request: dataSubjectRequests,
      entityName: entities.name,
      markerShowsReason: organisations.dsarMarkerShowsReason
    })
    .from(dataSubjectRequests)
    .innerJoin(entities, eq(entities.id, dataSubjectRequests.entityId))
    .innerJoin(
      organisations,
      eq(organisations.id, dataSubjectRequests.organisationId)
    )
    .where(
      and(
        eq(dataSubjectRequests.id, requestId),
        eq(dataSubjectRequests.organisationId, organisationId)
      )
    );
  if (!row) throw new DisclosureRefused('No such request.');
  const records = await tx
    .select({ record: dsrRecords, scopeLabel: dataSubjectRequestScope.label })
    .from(dsrRecords)
    .leftJoin(
      dataSubjectRequestScope,
      eq(dataSubjectRequestScope.id, dsrRecords.scopeId)
    )
    .where(
      and(
        eq(dsrRecords.organisationId, organisationId),
        eq(dsrRecords.requestId, requestId)
      )
    )
    .orderBy(asc(dsrRecords.createdAt), asc(dsrRecords.id));
  const recordIds = records.map((r) => r.record.id);
  const states = await redactionStates(tx, recordIds);
  // Rejected suggestions change nothing in the output, but the approver sees
  // them: a passage disclosed after a reading said to look at it.
  const rejected = (await suggestionsFor(tx, recordIds)).filter(
    (s) => s.decision?.outcome === 'rejected'
  );
  const inconsistent = await inconsistenciesIn(tx, requestId);
  const activities = await activitiesFound(tx, requestId);
  return { ...row, records, states, rejected, inconsistent, activities };
}

type Gathered = Awaited<ReturnType<typeof gather>>;

/**
 * The processing activities in scope where the person's data was found, for
 * the supplementary information. An activity searched and found not to hold
 * their data says nothing about them, so it is left out.
 */
async function activitiesFound(
  tx: Tx | Pick<Db, 'select'>,
  requestId: string
): Promise<SupplementaryActivity[]> {
  const rows = await tx
    .select({
      id: processingActivities.id,
      name: processingActivities.name,
      purposes: processingActivities.purposes,
      dataCategories: processingActivities.dataCategories,
      recipients: processingActivities.recipients,
      retention: processingActivities.retention,
      transfers: processingActivities.transfers,
      automatedDecisions: processingActivities.automatedDecisions
    })
    .from(dataSubjectRequestScope)
    .innerJoin(
      processingActivities,
      eq(processingActivities.id, dataSubjectRequestScope.processingActivityId)
    )
    .where(
      and(
        eq(dataSubjectRequestScope.requestId, requestId),
        inArray(dataSubjectRequestScope.status, [
          'found',
          'actioned',
          'not_actioned'
        ])
      )
    )
    .orderBy(asc(processingActivities.name));
  // An activity can be in scope more than once (as customer and recipient).
  const seen = new Set<string>();
  return rows.flatMap(({ id, automatedDecisions, ...a }) => {
    if (seen.has(id)) return [];
    seen.add(id);
    return [{ ...a, automatedDecisions: automatedDecisions === true }];
  });
}
type State = Gathered['states'][number];

const latestDetail = (s: State): RedactionDecisionDetail =>
  (s.decisions[s.decisions.length - 1]?.detail ??
    {}) as RedactionDecisionDetail;

/** What the marker for a redaction may say, under the organisation's choice. */
function labelFor(g: Gathered, s: State): string | null {
  if (!g.markerShowsReason || latestDetail(s).reasonWithheld) return null;
  if (s.reason === NOT_REQUESTER) return 'not your personal data';
  const reason = s.reason ? reasonFor(g.request, s.reason) : null;
  if (!reason) return null;
  return s.redaction.thirdPartyId
    ? `someone else, ${reason.provision}`
    : reason.provision;
}

/** What the schedule says a redaction relied on, or null where it must not say. */
function scheduleProvision(g: Gathered, s: State): string | null {
  if (latestDetail(s).reasonWithheld) return null;
  if (s.reason === NOT_REQUESTER) return 'information that is not yours';
  return s.reason ? (reasonFor(g.request, s.reason)?.provision ?? null) : null;
}

/** A blocker for each record not ready to go into a pack, in words. */
export function readiness(
  g: Pick<Gathered, 'records' | 'states' | 'inconsistent'>
): string[] {
  if (g.records.length === 0)
    return ['Add the records found for this request first.'];
  const out: string[] = [];
  g.records.forEach(({ record }, i) => {
    const name = `Record ${i + 1} (${record.filename})`;
    const pending = g.states.filter(
      (s) => s.redaction.recordId === record.id && s.state === 'pending'
    ).length;
    if (record.disposition === 'undecided')
      out.push(`${name}: decide what happens to it.`);
    else if (record.disposition === 'release') {
      if (pending > 0)
        out.push(
          `${name}: ${pending} ${pending === 1 ? 'redaction is' : 'redactions are'} undecided.`
        );
      if (record.textStatus !== 'read' && !record.outputDocumentId)
        out.push(
          `${name}: it could not be read, so upload a version redacted outside the platform.`
        );
      if (needsCheckingByEye(record) && !record.checkedByEyeAt)
        out.push(
          `${name}: the leak check cannot rely on its uploaded output, so compare it with the original and say so.`
        );
    }
    if (record.disposition !== 'undecided' && !record.attestedAt)
      out.push(`${name}: not yet read in full and attested.`);
  });
  // A person redacted in one record and left in another is the failure that
  // cannot be taken back once released.
  const places = g.inconsistent.reduce((n, i) => n + i.places, 0);
  if (places > 0)
    out.push(
      `Text redacted in one record appears in ${places} ${places === 1 ? 'place' : 'places'} elsewhere with nothing decided about ${places === 1 ? 'it' : 'them'}. Propose them from the records page, then decide each.`
    );
  return out;
}

type File = { name: string; contentType: string; bytes: Buffer };

/** A document as a text PDF, or as UTF-8 text where the PDF font cannot show all of it. */
function render(base: string, title: string, text: string): File {
  return encodable(text)
    ? {
        name: `${base}.pdf`,
        contentType: 'application/pdf',
        bytes: writePdf({ title, blocks: [{ text }] })
      }
    : {
        name: `${base}.txt`,
        contentType: 'text/plain',
        bytes: Buffer.from(text, 'utf8')
      };
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The pack, from what is decided now: each released record's output, the
 * schedule and the letter, each leak-checked against everything redacted on
 * the request, and the manifest that identifies it.
 */
async function build(tx: Tx, g: Gathered, letterText: string) {
  const files: File[] = [];
  const manifest: ManifestRecord[] = [];
  const schedule: ScheduleRecord[] = [];
  const checks: Array<{
    file: File;
    recordId: string | null;
    byEye: boolean;
  }> = [];
  // Every file is searched for every passage redacted anywhere on the
  // request, in records withheld whole too: a name redacted in one record
  // and left in another, or typed into the letter, is still a leak.
  const everythingRemoved = g.records.flatMap(({ record }) =>
    record.extractedText
      ? applyCuts(
          record.extractedText,
          g.states
            .filter(
              (s) => s.redaction.recordId === record.id && s.state === 'redact'
            )
            .map((s) => ({ ...s.span, label: null }))
        ).removed
      : []
  );

  for (const [i, { record, scopeLabel }] of g.records.entries()) {
    const number = i + 1;
    const mine = g.states.filter((s) => s.redaction.recordId === record.id);
    const redacted = mine.filter((s) => s.state === 'redact');
    const cuts: Cut[] = redacted.map((s) => ({
      ...s.span,
      label: labelFor(g, s)
    }));
    const base = {
      number,
      source: scopeLabel,
      addedAt: record.createdAt,
      asText: false,
      checkedByEye: Boolean(record.checkedByEyeAt),
      manual: Boolean(record.outputDocumentId)
    };
    let output: ManifestRecord['output'] = null;

    if (record.disposition === 'release') {
      let file: File;
      if (record.outputDocumentId) {
        const [doc] = await tx
          .select({
            content: documents.content,
            contentType: documents.contentType
          })
          .from(documents)
          .where(eq(documents.id, record.outputDocumentId));
        file = {
          name: `records/record-${pad(number)}.${doc.contentType === 'application/pdf' ? 'pdf' : 'txt'}`,
          contentType: doc.contentType,
          bytes: Buffer.from(doc.content)
        };
      } else {
        const text = applyCuts(record.extractedText ?? '', cuts).text;
        file = render(
          `records/record-${pad(number)}`,
          `Record ${number}`,
          text
        );
        base.asText = file.contentType === 'text/plain';
      }
      files.push(file);
      checks.push({
        file,
        recordId: record.id,
        byEye: needsCheckingByEye(record) && Boolean(record.checkedByEyeAt)
      });
      output = {
        name: file.name,
        contentType: file.contentType,
        sha256: sha256(file.bytes),
        source: record.outputDocumentId ? 'manual' : 'generated'
      };
      const provisions = [
        ...new Set(
          redacted.flatMap((s) => {
            const p = scheduleProvision(g, s);
            return p ? [p] : [];
          })
        )
      ];
      schedule.push({
        ...base,
        outcome: redacted.length
          ? { kind: 'redacted', passages: redacted.length, provisions }
          : record.outputDocumentId && !record.extractedText
            ? { kind: 'by_hand' }
            : { kind: 'full' }
      });
    } else {
      schedule.push({
        ...base,
        manual: false,
        checkedByEye: false,
        outcome:
          record.disposition === 'withhold'
            ? {
                kind: 'withheld',
                provision: record.dispositionReasonWithheld
                  ? null
                  : (reasonFor(g.request, record.dispositionReason ?? '')
                      ?.provision ?? null)
              }
            : record.disposition === 'not_requester'
              ? { kind: 'not_requester' }
              : { kind: 'manual_unstructured' }
      });
    }

    manifest.push({
      id: record.id,
      number,
      disposition: record.disposition,
      reason: record.dispositionReason,
      attestedAt: record.attestedAt?.toISOString() ?? null,
      checkedByEye: Boolean(record.checkedByEyeAt),
      output,
      decision: {
        by: record.disposedBy,
        rationale: record.dispositionRationale,
        reasonWithheld: record.dispositionReasonWithheld
      },
      redactions: mine
        .filter((s) => s.state !== 'pending')
        .map((s) => ({
          id: s.redaction.id,
          state: s.state,
          start: s.span.start,
          end: s.span.end,
          reason: s.reason,
          ...(s.thirdParty && {
            thirdParty: {
              id: s.thirdParty.id,
              consent: s.thirdParty.consent,
              decidedByLabel: s.thirdParty.decidedByLabel,
              rationale: s.thirdParty.rationale
            }
          })
        }))
    });
  }

  const scheduleFile = render(
    'schedule',
    `Schedule - ${g.request.reference}`,
    scheduleText({
      reference: g.request.reference,
      entityName: g.entityName,
      records: schedule
    })
  );
  const { complainTo } = await regulatorOfEntity(
    tx,
    g.request.organisationId,
    g.request.entityId,
    g.request.jurisdiction
  );
  const informationFile = render(
    'how-we-use-your-data',
    `How we use your personal data - ${g.request.reference}`,
    supplementaryText({
      reference: g.request.reference,
      entityName: g.entityName,
      regime: g.request.regime,
      jurisdiction: g.request.jurisdiction,
      complainTo,
      activities: g.activities
    })
  );
  const letterFile = render(
    'covering-letter',
    `Covering letter - ${g.request.reference}`,
    letterText
  );
  for (const file of [letterFile, scheduleFile, informationFile])
    checks.push({ file, recordId: null, byEye: false });

  const leakCheck: LeakCheckResult = {
    checkedAt: new Date().toISOString(),
    outputs: checks.map(({ file, recordId, byEye }) => {
      // A person's comparison stands in only for what the reader cannot do:
      // whatever text an output has is still searched.
      const result: LeakResult = checkOutput(
        file.contentType,
        file.bytes,
        everythingRemoved
      );
      return {
        name: file.name,
        recordId,
        status:
          byEye && result.status !== 'failed'
            ? 'checked_by_eye'
            : result.status,
        searched: result.searched,
        hits: result.status === 'failed' ? result.hits : 0
      };
    })
  };

  const m: DisclosureManifest = {
    records: manifest,
    markerShowsReason: g.markerShowsReason,
    letterSha256: sha256(letterText),
    scheduleSha256: sha256(scheduleFile.bytes),
    informationSha256: sha256(informationFile.bytes)
  };
  return {
    files: [letterFile, scheduleFile, informationFile, ...files],
    manifest: m,
    manifestSha256: sha256(JSON.stringify(m)),
    leakCheck,
    failed: leakCheck.outputs.filter(
      (o) => o.status === 'failed' || o.status === 'unreadable'
    ),
    passages: g.states.filter(
      (s) =>
        s.state === 'redact' &&
        g.records.some(
          (r) =>
            r.record.id === s.redaction.recordId &&
            r.record.disposition === 'release'
        )
    ).length,
    given: g.records.filter((r) => r.record.disposition === 'release').length,
    withheld: g.records.filter(
      (r) =>
        r.record.disposition !== 'release' &&
        r.record.disposition !== 'undecided'
    ).length
  };
}

type Built = Awaited<ReturnType<typeof build>>;

/** Each output that failed the leak check, in words, naming the record. */
function leakMessage(g: Gathered, failed: Built['failed']): string {
  const names = failed.map((o) => {
    const i = g.records.findIndex((r) => r.record.id === o.recordId);
    const what =
      i === -1
        ? o.name.replace(/\.(pdf|txt)$/, '').replace('-', ' ')
        : `Record ${i + 1} (${g.records[i].record.filename})`;
    return o.status === 'unreadable'
      ? `${what} could not be read back`
      : `${what} still holds ${o.hits} redacted ${o.hits === 1 ? 'passage' : 'passages'}`;
  });
  return `The leak check failed: ${names.join('; ')}. A passage redacted in one place and left in another counts, as does a name in the letter. Fix it and try again.`;
}

async function zipped(files: File[], at: Date): Promise<Buffer> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of zip(
    files.map((f) => ({
      name: f.name,
      data: f.bytes,
      compress: f.contentType !== 'application/pdf',
      modifiedAt: at
    }))
  ))
    chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function lockedDisclosure(
  tx: Tx,
  organisationId: string,
  disclosureId: string
) {
  const [disclosure] = await tx
    .select()
    .from(dsrDisclosures)
    .where(
      and(
        eq(dsrDisclosures.id, disclosureId),
        eq(dsrDisclosures.organisationId, organisationId)
      )
    )
    .for('update');
  if (!disclosure) throw new DisclosureRefused('No such disclosure.');
  return disclosure;
}

async function openRequestOf(
  tx: Tx,
  organisationId: string,
  requestId: string
) {
  const [request] = await tx
    .select()
    .from(dataSubjectRequests)
    .where(
      and(
        eq(dataSubjectRequests.id, requestId),
        eq(dataSubjectRequests.organisationId, organisationId)
      )
    )
    .for('update');
  if (!request) throw new DisclosureRefused('No such request.');
  if (request.closedAt) throw new DisclosureRefused('This request is closed.');
  return request;
}

/**
 * Choose who approves the request's disclosure: a second person, or the
 * handler alone with the reason why. Only until a disclosure is submitted:
 * after that it is part of what was submitted and approved.
 */
export async function setDisclosureSignOff(input: {
  organisationId: string;
  requestId: string;
  signOff: SignOff;
  reason?: string | null;
  actor: Actor;
}) {
  const reason = signOffReasonFor(input.signOff, input.reason);
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const request = await openRequestOf(
        tx,
        input.organisationId,
        input.requestId
      );
      if (request.respondedAt)
        throw new DisclosureRefused(
          'A response has already been recorded for this request, so who approves its disclosure no longer matters.'
        );
      const [submitted] = await tx
        .select({ id: dsrDisclosures.id })
        .from(dsrDisclosures)
        .where(eq(dsrDisclosures.requestId, request.id))
        .limit(1);
      if (submitted)
        throw new DisclosureRefused(
          'A disclosure has been submitted for this request, so who approves it can no longer change.'
        );
      if (
        request.disclosureSignOff === input.signOff &&
        request.signOffReason === reason
      )
        return request;
      const [updated] = await tx
        .update(dataSubjectRequests)
        .set({
          disclosureSignOff: input.signOff,
          signOffReason: reason,
          updatedAt: new Date()
        })
        .where(eq(dataSubjectRequests.id, request.id))
        .returning();
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr.sign_off_set',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        before: {
          signOff: request.disclosureSignOff,
          reason: request.signOffReason
        },
        after: { signOff: input.signOff, reason }
      });
      return updated;
    })
  );
}

/** The letter to start from: the one last submitted, or one generated from the request. */
async function defaultLetter(tx: Tx | Pick<Db, 'select'>, g: Gathered) {
  const [last] = await tx
    .select({ letterText: dsrDisclosures.letterText })
    .from(dsrDisclosures)
    .where(eq(dsrDisclosures.requestId, g.request.id))
    .orderBy(desc(dsrDisclosures.version))
    .limit(1);
  if (last) return last.letterText;
  const given = g.records.filter(
    (r) => r.record.disposition === 'release'
  ).length;
  const withheld = g.records.filter(
    (r) => !['release', 'undecided'].includes(r.record.disposition)
  ).length;
  const passages = g.states.filter(
    (s) =>
      s.state === 'redact' &&
      g.records.some(
        (r) =>
          r.record.id === s.redaction.recordId &&
          r.record.disposition === 'release'
      )
  ).length;
  const regulator = await regulatorOfEntity(
    tx as Tx,
    g.request.organisationId,
    g.request.entityId,
    g.request.jurisdiction
  );
  return coveringLetter({
    requesterName: g.request.requesterName,
    reference: g.request.reference,
    receivedAt: g.request.receivedAt,
    entityName: g.entityName,
    regime: g.request.regime,
    jurisdiction: g.request.jurisdiction,
    complainTo: regulator.complainTo,
    given,
    withheld,
    passages,
    automated: automatedIn(g.activities)
  });
}

/** The disclosure page for the handler: what blocks a pack, the letter to start from, and every version so far. */
export async function disclosureFor(organisationId: string, requestId: string) {
  return withOrganisation(organisationId, async () =>
    db.transaction(async (tx) => {
      const g = await gather(tx, organisationId, requestId);
      const versions = await tx
        .select()
        .from(dsrDisclosures)
        .where(
          and(
            eq(dsrDisclosures.organisationId, organisationId),
            eq(dsrDisclosures.requestId, requestId)
          )
        )
        .orderBy(desc(dsrDisclosures.version));
      return {
        request: g.request,
        markerShowsReason: g.markerShowsReason,
        blockers: readiness(g),
        letter: await defaultLetter(tx, g),
        versions
      };
    })
  );
}

/**
 * Submit the pack for approval: built from what is decided now, refused
 * while anything is undecided or unattested or the leak check fails, and
 * stored with its manifest and the seed the approver's sample is drawn from.
 * An earlier version not yet released is superseded.
 */
export async function submitDisclosure(input: {
  organisationId: string;
  requestId: string;
  letterText: string;
  /**
   * Whether the submitter may approve disclosures for the request's entity.
   * Where the handler signs off alone the approval is theirs, so only one who
   * may approve can submit; otherwise nobody could.
   */
  submitterMayApprove?: boolean;
  actor: Actor;
}) {
  const letterText = input.letterText.replace(/\r\n?/g, '\n').trim();
  if (!letterText)
    throw new DisclosureRefused(
      'Write the covering letter: what is enclosed, what was left out and why, and the right to complain.'
    );
  if (letterText.includes(TO_COMPLETE))
    throw new DisclosureRefused(
      `The covering letter still has a passage to complete, marked ${TO_COMPLETE}: say what is needed there, then submit.`
    );
  let failedCheck: {
    entityId: string;
    leakCheck: LeakCheckResult;
    message: string;
  } | null = null;
  const result = await withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const request = await openRequestOf(
        tx,
        input.organisationId,
        input.requestId
      );
      if (request.respondedAt)
        throw new DisclosureRefused(
          'A response has already been recorded for this request.'
        );
      const alone = request.disclosureSignOff === 'handler';
      if (alone && !input.submitterMayApprove)
        throw new DisclosureRefused(
          'This request is approved by the handler alone, so it must be submitted by someone who may approve disclosures: they approve it next.'
        );
      const g = await gather(tx, input.organisationId, input.requestId);
      const blockers = readiness(g);
      if (blockers.length)
        throw new DisclosureRefused(
          `Not ready yet. ${blockers.slice(0, 5).join(' ')}${blockers.length > 5 ? ` And ${blockers.length - 5} more.` : ''}`
        );
      const built = await build(tx, g, letterText);
      if (built.failed.length) {
        failedCheck = {
          entityId: request.entityId,
          leakCheck: built.leakCheck,
          message: leakMessage(g, built.failed)
        };
        return null;
      }

      const earlier = await tx
        .select()
        .from(dsrDisclosures)
        .where(eq(dsrDisclosures.requestId, input.requestId))
        .orderBy(desc(dsrDisclosures.version));
      if (earlier.some((d) => d.status === 'released'))
        throw new DisclosureRefused('This request has already been released.');
      for (const d of earlier.filter(
        (d) => d.status !== 'superseded' && d.status !== 'released'
      )) {
        await tx
          .update(dsrDisclosures)
          .set({ status: 'superseded' })
          .where(eq(dsrDisclosures.id, d.id));
        await retireDeadlineTasks(tx, {
          organisationId: input.organisationId,
          type: 'dsr_disclosure_approval',
          subjectId: d.id,
          at: new Date(),
          actorLabel: input.actor.actorLabel
        });
      }

      const id = randomUUID();
      const version = (earlier[0]?.version ?? 0) + 1;
      const submittedAt = new Date();
      const pack = await zipped(built.files, submittedAt);
      const packSha256 = sha256(pack);
      const document = await insertDocument(tx, {
        organisationId: input.organisationId,
        entityId: request.entityId,
        subjectType: 'dsr_disclosure',
        subjectId: id,
        file: {
          filename: `${request.reference}-disclosure-v${version}.zip`,
          contentType: 'application/zip',
          content: pack,
          sha256: packSha256,
          scan: null
        },
        actor: input.actor
      });
      const seed = randomBytes(16).toString('hex');
      const [disclosure] = await tx
        .insert(dsrDisclosures)
        .values({
          id,
          organisationId: input.organisationId,
          requestId: input.requestId,
          version,
          status: 'awaiting_approval',
          manifest: built.manifest,
          manifestSha256: built.manifestSha256,
          leakCheck: built.leakCheck,
          sampleSeed: seed,
          letterText,
          packDocumentId: document.id,
          packSha256,
          submittedBy: input.actor.actorUserId ?? null,
          submittedByLabel: input.actor.actorLabel,
          submittedAt
        })
        .returning();

      await appendAuditEvent(tx, {
        actorKind: 'system',
        actorLabel: 'leak check',
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_disclosure.leak_checked',
        subjectType: 'data_subject_request',
        subjectId: input.requestId,
        after: { disclosure: id, version, ...counts(built.leakCheck) }
      });
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_disclosure.submitted',
        subjectType: 'data_subject_request',
        subjectId: input.requestId,
        after: {
          disclosure: id,
          version,
          manifestSha256: built.manifestSha256,
          packSha256,
          sampleSeed: seed,
          records: built.manifest.records.length,
          given: built.given,
          withheld: built.withheld,
          passages: built.passages,
          signOff: request.disclosureSignOff
        }
      });
      await raiseTask(tx, {
        organisationId: input.organisationId,
        entityId: request.entityId,
        type: 'dsr_disclosure_approval',
        title: `Approve the disclosure for ${request.reference}`,
        description: alone
          ? 'A subject access disclosure is waiting for you to look at it again, as its approver, before it is released.'
          : 'A subject access disclosure is waiting for a second person to look at it before it is released.',
        subjectType: 'dsr_disclosure',
        subjectId: id,
        // Signed off by the handler alone: the task is theirs.
        ...(alone
          ? { assigneeUserId: input.actor.actorUserId }
          : { assigneeRole: 'approver' as const }),
        idempotencyKey: `dsr-disclosure:${id}`,
        actor: input.actor
      });
      return disclosure;
    })
  );
  if (failedCheck) {
    const failed = failedCheck as {
      entityId: string;
      leakCheck: LeakCheckResult;
      message: string;
    };
    // The failure is recorded even though nothing else is.
    await withOrganisation(input.organisationId, () =>
      db.transaction((tx) =>
        appendAuditEvent(tx, {
          actorKind: 'system',
          actorLabel: 'leak check',
          organisationId: input.organisationId,
          entityId: failed.entityId,
          action: 'dsr_disclosure.leak_checked',
          subjectType: 'data_subject_request',
          subjectId: input.requestId,
          after: { disclosure: null, ...counts(failed.leakCheck) }
        })
      )
    );
    throw new DisclosureRefused(failed.message);
  }
  return result!;
}

function counts(leak: LeakCheckResult) {
  return {
    outputs: leak.outputs.length,
    passed: leak.outputs.filter((o) => o.status === 'passed').length,
    checkedByEye: leak.outputs.filter((o) => o.status === 'checked_by_eye')
      .length,
    failed: leak.outputs.filter((o) => o.status === 'failed').length,
    unreadable: leak.outputs.filter((o) => o.status === 'unreadable').length,
    hits: leak.outputs.reduce((n, o) => n + o.hits, 0)
  };
}

/** Where a rejected suggestion came from, in words for the approver. */
function rejectedSource(g: Gathered, r: Gathered['rejected'][number]): string {
  if (r.origin === 'pattern') return `Pattern match: ${r.kind ?? 'identifier'}`;
  if (r.origin === 'model') return 'Suggested by the model';
  const from = g.states.find((s) => s.redaction.id === r.sourceRedactionId);
  const record = g.records.find(
    (x) => x.record.id === from?.redaction.recordId
  );
  const where = record ? `in ${record.record.filename}` : 'in another record';
  return r.thirdPartyId ? `Marked as a mention ${where}` : `Redacted ${where}`;
}

/** The items this approver must look at, from what is decided now. */
function itemsFor(g: Gathered, seed: string, approverUserId: string) {
  return reviewItems({
    seed,
    approverUserId,
    // Signed off alone, the approver made every decision: their own are
    // sampled, or there would be nothing to sample.
    includeOwn: g.request.disclosureSignOff === 'handler',
    records: g.records.map(({ record }) => ({
      id: record.id,
      disposition: record.disposition,
      disposedBy: record.disposedBy,
      checkedByEye: Boolean(record.checkedByEyeAt)
    })),
    redactions: g.states.map((s) => {
      const latest = s.decisions[s.decisions.length - 1];
      return {
        id: s.redaction.id,
        recordId: s.redaction.recordId,
        state: s.state,
        origin: s.redaction.origin,
        category: s.redaction.category,
        thirdPartyId: s.redaction.thirdPartyId,
        changed: s.decisions.length > 1 || latest?.outcome === 'changed',
        decidedBy: latest?.decidedBy ?? null,
        schedule3: s.reason
          ? Boolean(reasonFor(g.request, s.reason)?.schedule3)
          : false
      };
    }),
    // A rejected suggestion inside a passage redacted anyway is not
    // disclosed, so it is not shown as disclosed against a suggestion.
    rejected: g.rejected
      .filter(
        (r) =>
          !g.states.some(
            (s) =>
              s.state === 'redact' &&
              s.redaction.recordId === r.recordId &&
              s.span.start <= r.start &&
              s.span.end >= r.end
          )
      )
      .map((s) => ({
        id: s.id,
        recordId: s.recordId,
        category: s.category,
        rejectedBy: s.decision?.decidedBy ?? null
      }))
  });
}

const CONTEXT = 160;

/** The disclosure as the approver sees it, for this approver. */
export async function disclosureReview(input: {
  organisationId: string;
  disclosureId: string;
  viewerUserId: string;
}) {
  return withOrganisation(input.organisationId, async () =>
    db.transaction(async (tx) => {
      const [disclosure] = await tx
        .select()
        .from(dsrDisclosures)
        .where(
          and(
            eq(dsrDisclosures.id, input.disclosureId),
            eq(dsrDisclosures.organisationId, input.organisationId)
          )
        );
      if (!disclosure) return null;
      const g = await gather(tx, input.organisationId, disclosure.requestId);
      const review = itemsFor(g, disclosure.sampleSeed, input.viewerUserId);
      const checked = await tx
        .select()
        .from(dsrDisclosureChecks)
        .where(
          and(
            eq(dsrDisclosureChecks.disclosureId, disclosure.id),
            eq(dsrDisclosureChecks.checkedBy, input.viewerUserId)
          )
        );
      const checkedIds = new Set(checked.map((c) => c.itemId));
      const recordNumber = new Map(
        g.records.map(({ record }, i) => [record.id, i + 1])
      );
      const describe = (item: ReviewItem) => {
        const { record } = g.records.find(
          (r) => r.record.id === item.recordId
        )!;
        const base = {
          ...item,
          recordNumber: recordNumber.get(item.recordId)!,
          filename: record.filename,
          checked: checkedIds.has(item.id)
        };
        if (item.kind === 'record')
          return {
            ...base,
            record: {
              disposition: record.disposition,
              reason: record.dispositionReason
                ? (reasonFor(g.request, record.dispositionReason)?.provision ??
                  null)
                : null,
              rationale: record.dispositionRationale,
              reasonWithheld: record.dispositionReasonWithheld,
              decidedBy: record.attestedByLabel,
              text: record.extractedText,
              documentId: record.documentId,
              outputDocumentId: record.outputDocumentId,
              checkedByEyeByLabel: record.checkedByEyeByLabel
            },
            redaction: null,
            suggestion: null
          };
        const text = record.extractedText ?? '';
        if (item.kind === 'suggestion') {
          const r = g.rejected.find((x) => x.id === item.id)!;
          return {
            ...base,
            record: null,
            redaction: null,
            suggestion: {
              before: text.slice(Math.max(0, r.start - CONTEXT), r.start),
              passage: text.slice(r.start, r.end),
              after: text.slice(r.end, r.end + CONTEXT),
              source: rejectedSource(g, r),
              person: r.personLabel,
              modelReason: r.modelReason,
              rationale: r.decision?.rationale ?? null,
              rejectedByLabel: r.decision?.decidedByLabel ?? null
            }
          };
        }
        const s = g.states.find((x) => x.redaction.id === item.id)!;
        const latest = s.decisions[s.decisions.length - 1];
        return {
          ...base,
          record: null,
          redaction: {
            before: text.slice(
              Math.max(0, s.span.start - CONTEXT),
              s.span.start
            ),
            passage: text.slice(s.span.start, s.span.end),
            after: text.slice(s.span.end, s.span.end + CONTEXT),
            state: s.state,
            provision:
              s.reason === NOT_REQUESTER
                ? "Not the requester's personal data"
                : s.reason
                  ? (reasonFor(g.request, s.reason)?.provision ?? s.reason)
                  : null,
            thirdParty: s.thirdParty?.label ?? null,
            rationale: latest?.rationale ?? s.thirdParty?.rationale ?? null,
            decidedByLabel: latest?.decidedByLabel ?? null,
            history: s.decisions.length
          },
          suggestion: null
        };
      };

      // Counts the approver sees: by provision, by reviewer, and the time
      // each reviewer spent between first opening a record and attesting it.
      const released = new Set(
        g.records
          .filter((r) => r.record.disposition === 'release')
          .map((r) => r.record.id)
      );
      const byProvision = new Map<string, number>();
      for (const s of g.states) {
        if (s.state !== 'redact' || !released.has(s.redaction.recordId))
          continue;
        const key =
          s.reason === NOT_REQUESTER
            ? "Not the requester's personal data"
            : (reasonFor(g.request, s.reason ?? '')?.provision ?? 'Other');
        byProvision.set(key, (byProvision.get(key) ?? 0) + 1);
      }
      const withheldByProvision = new Map<string, number>();
      for (const { record } of g.records) {
        if (
          record.disposition === 'release' ||
          record.disposition === 'undecided'
        )
          continue;
        const key =
          record.disposition === 'withhold'
            ? (reasonFor(g.request, record.dispositionReason ?? '')
                ?.provision ?? 'Withheld')
            : record.disposition === 'not_requester'
              ? "Not the requester's personal data"
              : 'DPA 2018 s.24 (manual unstructured data)';
        withheldByProvision.set(key, (withheldByProvision.get(key) ?? 0) + 1);
      }
      const byReviewer = new Map<string, number>();
      for (const s of g.states) {
        const latest = s.decisions[s.decisions.length - 1];
        if (!latest || s.state === 'pending') continue;
        byReviewer.set(
          latest.decidedByLabel,
          (byReviewer.get(latest.decidedByLabel) ?? 0) + 1
        );
      }
      const opens = g.records.length
        ? await tx
            .select()
            .from(dsrOpens)
            .where(
              inArray(
                dsrOpens.subjectId,
                g.records.map((r) => r.record.id)
              )
            )
        : [];
      const timings = g.records.flatMap(({ record }, i) => {
        if (!record.attestedAt || !record.attestedBy) return [];
        const open = opens.find(
          (o) => o.subjectId === record.id && o.userId === record.attestedBy
        );
        return [
          {
            recordNumber: i + 1,
            reviewer: record.attestedByLabel ?? 'Unknown',
            firstOpenedAt: open?.firstOpenedAt ?? null,
            attestedAt: record.attestedAt,
            minutes: open
              ? Math.max(
                  0,
                  Math.round(
                    (record.attestedAt.getTime() -
                      open.firstOpenedAt.getTime()) /
                      60000
                  )
                )
              : null
          }
        ];
      });

      const now = await build(tx, g, disclosure.letterText);
      const items = [...review.full, ...review.sample].map(describe);
      return {
        disclosure,
        request: g.request,
        entityName: g.entityName,
        unchanged: now.manifestSha256 === disclosure.manifestSha256,
        full: items.filter((i) => i.why !== 'sample'),
        sample: items.filter((i) => i.why === 'sample'),
        decisions: review.decisions,
        theirs: review.theirs,
        pool: review.pool,
        byProvision: [...byProvision.entries()],
        withheldByProvision: [...withheldByProvision.entries()],
        byReviewer: [...byReviewer.entries()],
        timings,
        remaining: items.filter((i) => !i.checked).length
      };
    })
  );
}

/**
 * The approver opened an item from the review and looked at it. Each item in
 * the set shown in full and in the sample must be, before approving.
 */
export async function checkDisclosureItem(input: {
  organisationId: string;
  disclosureId: string;
  itemId: string;
  actor: Actor;
}) {
  const userId = input.actor.actorUserId;
  if (!userId) throw new DisclosureRefused('Only a person can check an item.');
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const disclosure = await lockedDisclosure(
        tx,
        input.organisationId,
        input.disclosureId
      );
      if (disclosure.status !== 'awaiting_approval')
        throw new DisclosureRefused(
          'This disclosure is not awaiting approval.'
        );
      const g = await gather(tx, input.organisationId, disclosure.requestId);
      const review = itemsFor(g, disclosure.sampleSeed, userId);
      const item = [...review.full, ...review.sample].find(
        (i) => i.id === input.itemId
      );
      if (!item)
        throw new DisclosureRefused(
          'That is not one of the items for you to look at.'
        );
      const [row] = await tx
        .insert(dsrDisclosureChecks)
        .values({
          organisationId: input.organisationId,
          disclosureId: disclosure.id,
          itemId: item.id,
          checkedBy: userId,
          checkedByLabel: input.actor.actorLabel
        })
        .onConflictDoNothing()
        .returning();
      if (!row) return;
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: g.request.entityId,
        action: 'dsr_disclosure.item_checked',
        subjectType: 'data_subject_request',
        subjectId: disclosure.requestId,
        after: {
          disclosure: disclosure.id,
          version: disclosure.version,
          item: item.id,
          kind: item.kind,
          why: item.why
        }
      });
    })
  );
}

/**
 * Approve the disclosure: by somebody other than who submitted it, once every
 * item shown in full and every sampled item has been opened, and only if the
 * pack built now is the pack that was submitted.
 */
export async function approveDisclosure(input: {
  organisationId: string;
  disclosureId: string;
  note?: string | null;
  actor: Actor;
}) {
  const userId = input.actor.actorUserId;
  if (!userId) throw new DisclosureRefused('Only a person can approve.');
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const disclosure = await lockedDisclosure(
        tx,
        input.organisationId,
        input.disclosureId
      );
      if (disclosure.status !== 'awaiting_approval')
        throw new DisclosureRefused(
          'This disclosure is not awaiting approval.'
        );
      const request = await openRequestOf(
        tx,
        input.organisationId,
        disclosure.requestId
      );
      const alone = request.disclosureSignOff === 'handler';
      if (disclosure.submittedBy === userId && !alone)
        throw new DisclosureRefused(
          'You submitted this disclosure, so somebody else must approve it.'
        );
      const g = await gather(tx, input.organisationId, disclosure.requestId);
      const built = await build(tx, g, disclosure.letterText);
      if (built.manifestSha256 !== disclosure.manifestSha256)
        throw new DisclosureRefused(
          'Something in the disclosure has changed since it was submitted. Return it, so the handler can submit it again.'
        );
      if (built.failed.length)
        throw new DisclosureRefused(leakMessage(g, built.failed));
      const review = itemsFor(g, disclosure.sampleSeed, userId);
      const items = [...review.full, ...review.sample];
      const checked = await tx
        .select({ itemId: dsrDisclosureChecks.itemId })
        .from(dsrDisclosureChecks)
        .where(
          and(
            eq(dsrDisclosureChecks.disclosureId, disclosure.id),
            eq(dsrDisclosureChecks.checkedBy, userId)
          )
        );
      const seen = new Set(checked.map((c) => c.itemId));
      const unseen = items.filter((i) => !seen.has(i.id)).length;
      if (unseen)
        throw new DisclosureRefused(
          `${unseen} ${unseen === 1 ? 'item has' : 'items have'} not been opened yet. Each item shown in full and each sampled item must be.`
        );
      const at = new Date();
      await tx
        .update(dsrDisclosures)
        .set({
          status: 'approved',
          decidedBy: userId,
          decidedByLabel: input.actor.actorLabel,
          decidedAt: at,
          approvalNote: input.note?.trim() || null
        })
        .where(eq(dsrDisclosures.id, disclosure.id));
      await retireDeadlineTasks(tx, {
        organisationId: input.organisationId,
        type: 'dsr_disclosure_approval',
        subjectId: disclosure.id,
        at,
        actorLabel: input.actor.actorLabel
      });
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: g.request.entityId,
        action: 'dsr_disclosure.approved',
        subjectType: 'data_subject_request',
        subjectId: disclosure.requestId,
        after: {
          disclosure: disclosure.id,
          version: disclosure.version,
          manifestSha256: disclosure.manifestSha256,
          sampleSeed: disclosure.sampleSeed,
          shownInFull: review.full.length,
          sampled: review.sample.length,
          pool: review.pool,
          theirs: review.theirs,
          decisions: review.decisions,
          signOff: request.disclosureSignOff,
          selfApproved: disclosure.submittedBy === userId,
          note: input.note?.trim() || null
        }
      });
    })
  );
}

/**
 * Return the disclosure to the handler, with the reason: disagreeing with any
 * item does this. Submitting it again builds a new version, with a fresh
 * sample.
 */
export async function returnDisclosure(input: {
  organisationId: string;
  disclosureId: string;
  reason: string;
  actor: Actor;
}) {
  const reason = input.reason.trim();
  if (!reason)
    throw new DisclosureRefused(
      'Say what needs looking at again, so the handler can put it right.'
    );
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const disclosure = await lockedDisclosure(
        tx,
        input.organisationId,
        input.disclosureId
      );
      if (
        disclosure.status !== 'awaiting_approval' &&
        disclosure.status !== 'approved'
      )
        throw new DisclosureRefused(
          'Only a disclosure awaiting approval, or approved and not yet released, can be returned.'
        );
      const request = await openRequestOf(
        tx,
        input.organisationId,
        disclosure.requestId
      );
      const at = new Date();
      await tx
        .update(dsrDisclosures)
        .set({
          status: 'returned',
          decidedBy: input.actor.actorUserId ?? null,
          decidedByLabel: input.actor.actorLabel,
          decidedAt: at,
          returnReason: reason
        })
        .where(eq(dsrDisclosures.id, disclosure.id));
      await retireDeadlineTasks(tx, {
        organisationId: input.organisationId,
        type: 'dsr_disclosure_approval',
        subjectId: disclosure.id,
        at,
        actorLabel: input.actor.actorLabel
      });
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_disclosure.returned',
        subjectType: 'data_subject_request',
        subjectId: disclosure.requestId,
        before: { status: disclosure.status },
        after: {
          disclosure: disclosure.id,
          version: disclosure.version,
          manifestSha256: disclosure.manifestSha256,
          reason
        }
      });
    })
  );
}

/**
 * Record that the approved pack went to the requester. The pack is built and
 * leak-checked once more and must be what was approved. The request's
 * response is recorded from it, and one decision is written for each
 * provision relied on, so the register and the refusal rules read the same
 * record as everything else.
 */
export async function releaseDisclosure(input: {
  organisationId: string;
  disclosureId: string;
  releasedAt?: Date;
  channel: string;
  lateReason?: string | null;
  actor: Actor;
}) {
  const channel = input.channel.trim();
  if (!channel)
    throw new DisclosureRefused(
      'Say how it was sent: by email, by post, by a secure transfer.'
    );
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const disclosure = await lockedDisclosure(
        tx,
        input.organisationId,
        input.disclosureId
      );
      if (disclosure.status !== 'approved')
        throw new DisclosureRefused(
          'Only an approved disclosure can be released.'
        );
      const g = await gather(tx, input.organisationId, disclosure.requestId);
      const built = await build(tx, g, disclosure.letterText);
      if (built.manifestSha256 !== disclosure.manifestSha256)
        throw new DisclosureRefused(
          'Something in the disclosure has changed since it was approved, so the approval no longer holds. Submit it again.'
        );
      if (built.failed.length)
        throw new DisclosureRefused(leakMessage(g, built.failed));
      const releasedAt = input.releasedAt ?? new Date();
      // The record must show the approval came first: that is its point.
      if (disclosure.decidedAt && releasedAt < disclosure.decidedAt)
        throw new DisclosureRefused(
          'That is before the disclosure was approved. Record when it was actually sent.'
        );
      const leftOut = built.passages > 0 || built.withheld > 0;

      try {
        await recordResponse(tx, {
          organisationId: input.organisationId,
          requestId: disclosure.requestId,
          outcome: leftOut ? 'partly' : 'complied',
          respondedAt: releasedAt,
          channel,
          summary: `Disclosure version ${disclosure.version}: ${built.given} ${built.given === 1 ? 'record' : 'records'} given${built.passages ? `, ${built.passages} ${built.passages === 1 ? 'passage' : 'passages'} left out` : ''}${built.withheld ? `, ${built.withheld} ${built.withheld === 1 ? 'record' : 'records'} not given` : ''}, with a schedule and a covering letter.`,
          toldOfComplaintRight: true,
          lateReason: input.lateReason,
          actor: input.actor
        });
      } catch (error) {
        if (error instanceof RequestRefused)
          throw new DisclosureRefused(error.message);
        throw error;
      }

      // One decision per provision relied on, with how far it was relied on.
      const relied = new Map<
        string,
        { passages: number; records: Set<string>; withheld: number }
      >();
      const rely = (key: string) => {
        const r = relied.get(key) ?? {
          passages: 0,
          records: new Set<string>(),
          withheld: 0
        };
        relied.set(key, r);
        return r;
      };
      for (const s of g.states) {
        const released = g.records.find(
          (r) => r.record.id === s.redaction.recordId
        )?.record.disposition;
        if (s.state !== 'redact' || released !== 'release' || !s.reason)
          continue;
        if (!reasonFor(g.request, s.reason)?.exemption) continue;
        const r = rely(s.reason);
        r.passages += 1;
        r.records.add(s.redaction.recordId);
      }
      for (const { record } of g.records)
        if (record.disposition === 'withhold' && record.dispositionReason)
          rely(record.dispositionReason).withheld += 1;

      const existing = await tx
        .select({ exemption: dataSubjectRequestDecisions.exemption })
        .from(dataSubjectRequestDecisions)
        .where(
          and(
            eq(dataSubjectRequestDecisions.requestId, disclosure.requestId),
            eq(dataSubjectRequestDecisions.kind, 'exemption')
          )
        );
      const recorded = new Set(existing.map((e) => e.exemption));
      for (const [key, use] of relied) {
        const reason = reasonFor(g.request, key)!;
        const exemption = exemptionOf(key);
        // A paragraph with tests of its own was recorded before it was used.
        if (exemption && recorded.has(exemption)) continue;
        const rationale = `Relied on in disclosure version ${disclosure.version}: ${use.passages} ${use.passages === 1 ? 'passage' : 'passages'} in ${use.records.size} ${use.records.size === 1 ? 'record' : 'records'}${use.withheld ? `, and ${use.withheld} ${use.withheld === 1 ? 'record' : 'records'} withheld` : ''}. The reasons for each are in the disclosure's decisions.`;
        const [row] = await tx
          .insert(dataSubjectRequestDecisions)
          .values({
            organisationId: input.organisationId,
            requestId: disclosure.requestId,
            // Part 3 and the EU list have no exemption kind of their own here:
            // the provision is recorded as the basis.
            kind: exemption ? 'exemption' : 'other',
            outcome: 'partly',
            right: 'access',
            statutoryBasis: reason.provision,
            exemption,
            detail: {},
            rationale,
            effectiveAt: releasedAt,
            decidedBy: input.actor.actorUserId ?? null,
            decidedByLabel: input.actor.actorLabel
          })
          .returning();
        await appendAuditEvent(tx, {
          ...input.actor,
          organisationId: input.organisationId,
          entityId: g.request.entityId,
          action: 'dsr.decision_recorded',
          subjectType: 'data_subject_request',
          subjectId: disclosure.requestId,
          after: {
            decision: row.id,
            kind: row.kind,
            outcome: 'partly',
            right: 'access',
            basis: reason.provision,
            exemption,
            disclosure: disclosure.id,
            effectiveAt: releasedAt.toISOString(),
            rationale
          }
        });
      }

      await tx
        .update(dsrDisclosures)
        .set({
          status: 'released',
          releasedAt,
          releaseChannel: channel,
          releasedBy: input.actor.actorUserId ?? null,
          releasedByLabel: input.actor.actorLabel
        })
        .where(eq(dsrDisclosures.id, disclosure.id));
      await appendAuditEvent(tx, {
        actorKind: 'system',
        actorLabel: 'leak check',
        organisationId: input.organisationId,
        entityId: g.request.entityId,
        action: 'dsr_disclosure.leak_checked',
        subjectType: 'data_subject_request',
        subjectId: disclosure.requestId,
        after: {
          disclosure: disclosure.id,
          version: disclosure.version,
          at: 'release',
          ...counts(built.leakCheck)
        }
      });
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: g.request.entityId,
        action: 'dsr_disclosure.released',
        subjectType: 'data_subject_request',
        subjectId: disclosure.requestId,
        after: {
          disclosure: disclosure.id,
          version: disclosure.version,
          manifestSha256: disclosure.manifestSha256,
          packSha256: disclosure.packSha256,
          releasedAt: releasedAt.toISOString(),
          channel,
          provisions: [...relied.keys()]
        }
      });
    })
  );
}

/** The request a disclosure belongs to, and its entity, for an action to check against. Null where it is not this organisation's. */
export async function disclosureEntityOf(
  organisationId: string,
  disclosureId: string
): Promise<{ requestId: string; entityId: string } | null> {
  return withOrganisation(organisationId, async () => {
    const [row] = await db
      .select({
        requestId: dsrDisclosures.requestId,
        entityId: dataSubjectRequests.entityId
      })
      .from(dsrDisclosures)
      .innerJoin(
        dataSubjectRequests,
        eq(dataSubjectRequests.id, dsrDisclosures.requestId)
      )
      .where(
        and(
          eq(dsrDisclosures.id, disclosureId),
          eq(dsrDisclosures.organisationId, organisationId)
        )
      );
    return row ?? null;
  });
}

/** The latest disclosure on a request that is not superseded, for the request page. */
export async function currentDisclosure(
  organisationId: string,
  requestId: string
) {
  return withOrganisation(organisationId, async () => {
    const [row] = await db
      .select()
      .from(dsrDisclosures)
      .where(
        and(
          eq(dsrDisclosures.organisationId, organisationId),
          eq(dsrDisclosures.requestId, requestId),
          notInArray(dsrDisclosures.status, ['superseded'])
        )
      )
      .orderBy(desc(dsrDisclosures.version))
      .limit(1);
    return row ?? null;
  });
}

/** Whether markers name the provision, for the organisation. */
export async function markerShowsReason(organisationId: string) {
  return withOrganisation(organisationId, async () => {
    const [org] = await db
      .select({ value: organisations.dsarMarkerShowsReason })
      .from(organisations)
      .where(eq(organisations.id, organisationId));
    return org?.value ?? false;
  });
}

/**
 * Choose whether redaction markers name the provision relied on. A pack
 * already submitted keeps the markers it was built with; submitting it again
 * builds it with the new choice.
 */
export async function setMarkerShowsReason(input: {
  organisationId: string;
  value: boolean;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const [before] = await tx
        .select({ value: organisations.dsarMarkerShowsReason })
        .from(organisations)
        .where(eq(organisations.id, input.organisationId));
      if (!before) throw new Error('No such organisation');
      if (before.value === input.value) return;
      await tx
        .update(organisations)
        .set({ dsarMarkerShowsReason: input.value })
        .where(eq(organisations.id, input.organisationId));
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'organisation.dsar_marker_set',
        subjectType: 'organisation',
        subjectId: input.organisationId,
        before: { showsReason: before.value },
        after: { showsReason: input.value }
      });
    })
  );
}

/**
 * Whether a document belongs to a disclosure in front of an approver: the
 * pack itself, or a record (its original or its uploaded output) on a request
 * whose disclosure awaits approval or is approved and not yet released.
 */
export async function inDisclosureUnderReview(
  organisationId: string,
  document: { subjectType: string; subjectId: string }
): Promise<boolean> {
  return withOrganisation(organisationId, async () => {
    const requestId =
      document.subjectType === 'dsr_disclosure'
        ? (
            await db
              .select({ id: dsrDisclosures.requestId })
              .from(dsrDisclosures)
              .where(
                and(
                  eq(dsrDisclosures.id, document.subjectId),
                  eq(dsrDisclosures.organisationId, organisationId)
                )
              )
          )[0]?.id
        : document.subjectType === 'dsr_record'
          ? (
              await db
                .select({ id: dsrRecords.requestId })
                .from(dsrRecords)
                .where(
                  and(
                    eq(dsrRecords.id, document.subjectId),
                    eq(dsrRecords.organisationId, organisationId)
                  )
                )
            )[0]?.id
          : undefined;
    if (!requestId) return false;
    const [open] = await db
      .select({ id: dsrDisclosures.id })
      .from(dsrDisclosures)
      .where(
        and(
          eq(dsrDisclosures.requestId, requestId),
          eq(dsrDisclosures.organisationId, organisationId),
          inArray(dsrDisclosures.status, ['awaiting_approval', 'approved'])
        )
      )
      .limit(1);
    return Boolean(open);
  });
}

/** The pack was downloaded: recorded on the request, where its story is told. */
export async function packDownloaded(input: {
  organisationId: string;
  disclosureId: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const [disclosure] = await tx
        .select({
          requestId: dsrDisclosures.requestId,
          version: dsrDisclosures.version,
          entityId: dataSubjectRequests.entityId
        })
        .from(dsrDisclosures)
        .innerJoin(
          dataSubjectRequests,
          eq(dataSubjectRequests.id, dsrDisclosures.requestId)
        )
        .where(
          and(
            eq(dsrDisclosures.id, input.disclosureId),
            eq(dsrDisclosures.organisationId, input.organisationId)
          )
        );
      if (!disclosure) return;
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: disclosure.entityId,
        action: 'dsr_disclosure.downloaded',
        subjectType: 'data_subject_request',
        subjectId: disclosure.requestId,
        after: { disclosure: input.disclosureId, version: disclosure.version }
      });
    })
  );
}
