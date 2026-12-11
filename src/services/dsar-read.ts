import { createHash } from 'node:crypto';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';

import { db, withOrganisation } from '@/db/client';
import {
  dsrReadRuns,
  dsrRedactions,
  dsrSuggestionDecisions,
  dsrSuggestions
} from '@/db/schema';
import { send } from '@/lib/assistant/providers';
import { appendAuditEvent } from '@/lib/audit';
import { anchor } from '@/lib/dsar/anchor';
import { chunks } from '@/lib/dsar/chunk';
import { findIdentifiers, identifierKey } from '@/lib/dsar/patterns';
import {
  buildTurn,
  DSAR_PROMPT_VERSION,
  readAnswer,
  SYSTEM
} from '@/lib/dsar/prompt';
import {
  onlyRequester,
  pseudonymise,
  toOriginal
} from '@/lib/dsar/pseudonymise';
import {
  candidateReason,
  NOT_REQUESTER,
  thirdPartyReason
} from '@/lib/dsar/reasons';
import { trimSpan, type Span } from '@/lib/dsar/spans';

import { providerFor } from './assistant';
import { clearAttestation, lockedRecord, RecordRefused } from './dsar-records';
import type { Actor } from './templates';
import { refuseDuringTrial } from './trial-guard';

/**
 * Reading a subject access record for suggestions (issue #117, sections 4.2
 * and 7).
 *
 * Identifiers are found by shape first, with no model. Where the
 * organisation's own model is set up and its terms confirmed for this, the
 * record is then pseudonymised, sent a chunk at a time, and every finding is
 * tied back to the text or dropped and counted. Everything found is a
 * suggestion: inert until a person takes it up or rejects it.
 */

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export const READING_UNAVAILABLE =
  "Automated reading is not set up for this organisation. An administrator can connect your organisation's own model under Settings, Assistant. You can still review and redact each record yourself.";

/** A model may take a while over a long chunk; a person is told to wait. */
const CHUNK_TIMEOUT_MS = 120_000;
const CHUNK_MAX_TOKENS = 4096;
/**
 * The reading runs while the person waits on the page, so it must end well
 * inside what a browser and the proxy in front of the app will hold a request
 * open for. Parts are sent a few at a time, and what is not read by then is
 * recorded as not read, never silently skipped.
 */
const READ_BUDGET_MS = 240_000;
const PARALLEL_PARTS = 3;

/** Which parts were not read, from the first that was not, in words. */
function unread(index: number, total: number): string {
  return index + 1 === total
    ? `Part ${total} of ${total} was not read.`
    : `Parts ${index + 1} to ${total} of ${total} were not read.`;
}

/** Run `work` over `items`, a few at a time, keeping results in order. */
async function inParallel<T, R>(
  items: readonly T[],
  limit: number,
  work: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index], index);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker)
  );
  return results;
}

type Found = Span & {
  origin: 'pattern' | 'model';
  category:
    'third_party' | 'third_party_special' | 'not_requester' | 'exemption';
  kind?: string;
  personLabel?: string;
  capacity?: 'official' | 'private' | 'unknown';
  para17?: string | null;
  proposedReason: string | null;
  modelReason?: string;
};

/** The requester's own identifiers, from how they asked to be contacted. */
function ownIdentifiers(contact: string | null): string[] {
  return contact ? [contact] : [];
}

/** Whether the organisation can read records with its model now. */
export async function readingAvailable(organisationId: string) {
  const configured = await providerFor(organisationId);
  return Boolean(configured?.surfaces.includes('dsar_redaction'));
}

/**
 * Read one record. `withModel` false finds identifiers by shape alone.
 *
 * The model is called outside any transaction, so a slow model never holds a
 * lock on the request. The record's text is read again inside the
 * transaction that stores the run, and the run is refused if it changed.
 */
export async function readRecord(input: {
  organisationId: string;
  recordId: string;
  withModel: boolean;
  actor: Actor;
}) {
  // Sending a record to a model is reaching outside, which a trial may not do.
  if (input.withModel)
    await refuseDuringTrial(input.organisationId, 'contact.outside');
  const configured = input.withModel
    ? await providerFor(input.organisationId)
    : null;
  if (input.withModel && !configured?.surfaces.includes('dsar_redaction'))
    throw new RecordRefused(READING_UNAVAILABLE);

  const { record, request } = await withOrganisation(input.organisationId, () =>
    db.transaction((tx) =>
      lockedRecord(tx, input.organisationId, input.recordId)
    )
  );
  const text = record.extractedText;
  if (record.textStatus !== 'read' || text === null || !record.textSha256)
    throw new RecordRefused(
      'This record has no text to read. Review it by hand, or use the manual route.'
    );

  const previous = await withOrganisation(input.organisationId, () =>
    db
      .select()
      .from(dsrReadRuns)
      .where(
        and(
          eq(dsrReadRuns.recordId, record.id),
          eq(dsrReadRuns.textSha256, record.textSha256!)
        )
      )
  );
  if (!input.withModel && previous.length > 0)
    throw new RecordRefused(
      'This record has already been searched for identifiers. Its suggestions are shown with it.'
    );
  if (
    input.withModel &&
    previous.some(
      (r) =>
        r.model === configured!.config.model &&
        r.promptVersion === DSAR_PROMPT_VERSION &&
        !r.failure
    )
  )
    throw new RecordRefused(
      'This record has already been read by this model with this version of the instructions. Its suggestions are shown with it.'
    );

  const own = ownIdentifiers(request.requesterContact);
  const identifiers = findIdentifiers(text, own);
  const ownFound = findIdentifiers(text).filter((f) =>
    own.map(identifierKey).includes(identifierKey(f.quoted))
  );
  const thirdParty = thirdPartyReason(request).key;

  const found: Found[] = identifiers.map((f) => ({
    start: f.start,
    end: f.end,
    origin: 'pattern',
    category: 'third_party',
    kind: f.kind,
    proposedReason: thirdParty
  }));

  let model: {
    model: string;
    kind: string;
    chunks: number;
    inputSha256: string;
    pseudonymised: Record<string, number>;
    findings: number;
    dropped: number;
    failure: string | null;
    diagnostics: Record<string, unknown>;
  } | null = null;

  if (input.withModel && configured) {
    const p = pseudonymise(text, request.requesterName, identifiers, ownFound);
    const pieces = chunks(p.text);
    const sent = createHash('sha256');
    let findings = 0;
    let dropped = 0;
    let aboutRequester = 0;
    let failure: string | null = null;
    const diagnostics: Record<string, unknown> = {};
    const turns = pieces.map((piece) => buildTurn(piece.text));
    for (const turn of turns) sent.update(turn);
    const deadline = Date.now() + READ_BUDGET_MS;
    const answers = await inParallel(turns, PARALLEL_PARTS, (turn) => {
      const left = deadline - Date.now();
      if (left <= 1000) return Promise.resolve(null);
      return send(configured.config, {
        system: SYSTEM,
        turns: [{ role: 'user', content: turn }],
        maxTokens: CHUNK_MAX_TOKENS,
        timeoutMs: Math.min(CHUNK_TIMEOUT_MS, left),
        neverLogBodies: true
      });
    });
    // In order, stopping at the first part that was not read: what follows
    // it is recorded as not read even if it came back.
    for (const [i, piece] of pieces.entries()) {
      const answer = answers[i];
      if (!answer) {
        failure = `The reading ran out of time. ${unread(i, pieces.length)}`;
        diagnostics.timedOut = true;
        break;
      }
      if (!answer.ok) {
        failure = `${answer.reason} ${unread(i, pieces.length)}`;
        diagnostics.detail = answer.detail ?? null;
        diagnostics.timedOut = answer.timedOut ?? false;
        break;
      }
      const read = readAnswer(answer.text);
      if (!read.ok) {
        failure =
          answer.stopReason === 'max_tokens' || answer.stopReason === 'length'
            ? `The model's answer for part ${i + 1} of ${pieces.length} was cut short, so it could not be read.`
            : `The model's answer for part ${i + 1} of ${pieces.length} was not in the expected form.`;
        diagnostics.stopReason = answer.stopReason ?? null;
        diagnostics.replyChars = answer.text.length;
        break;
      }
      dropped += read.malformed;
      for (const f of read.findings) {
        // The requester is not someone else, whatever the model says.
        if (
          (f.category === 'third_party' ||
            f.category === 'third_party_special') &&
          onlyRequester(f.quote)
        ) {
          aboutRequester += 1;
          continue;
        }
        const at = anchor(piece.text, f.quote, f.start);
        if (!at) {
          dropped += 1;
          continue;
        }
        const original = trimSpan(
          text,
          toOriginal(p, {
            start: piece.start + at.start,
            end: piece.start + at.end
          })
        );
        if (original.end <= original.start) {
          dropped += 1;
          continue;
        }
        findings += 1;
        found.push({
          ...original,
          origin: 'model',
          category: f.category,
          personLabel: f.person?.label,
          capacity: f.person?.capacity,
          para17: f.person?.para17 ?? null,
          proposedReason:
            f.category === 'exemption'
              ? candidateReason(request, f.candidate)
              : f.category === 'not_requester'
                ? NOT_REQUESTER
                : thirdParty,
          modelReason: f.reason || undefined
        });
      }
    }
    if (aboutRequester) diagnostics.aboutRequester = aboutRequester;
    model = {
      model: configured.config.model,
      kind: configured.config.kind,
      chunks: pieces.length,
      inputSha256: sent.digest('hex'),
      pseudonymised: p.counts,
      findings,
      dropped,
      failure,
      diagnostics
    };
  }

  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const locked = await lockedRecord(
        tx,
        input.organisationId,
        input.recordId
      );
      if (locked.record.textSha256 !== record.textSha256)
        throw new RecordRefused(
          'The record changed while it was being read. Read it again.'
        );

      // What is already proposed or redacted at the same place is not
      // proposed again: a second run, or the overlap between chunks.
      const existing = await tx
        .select({
          start: dsrSuggestions.start,
          end: dsrSuggestions.end,
          category: dsrSuggestions.category
        })
        .from(dsrSuggestions)
        .where(eq(dsrSuggestions.recordId, record.id));
      const redacted = await tx
        .select({ start: dsrRedactions.start, end: dsrRedactions.end })
        .from(dsrRedactions)
        .where(eq(dsrRedactions.recordId, record.id));
      const seen = new Set([
        ...existing.map((e) => `${e.start}:${e.end}:${e.category}`),
        ...redacted.map((r) => `${r.start}:${r.end}`)
      ]);
      const fresh = found.filter((f) => {
        const keys = [
          `${f.start}:${f.end}:${f.category}`,
          `${f.start}:${f.end}`
        ];
        if (keys.some((k) => seen.has(k))) return false;
        seen.add(keys[0]);
        return true;
      });

      const [run] = await tx
        .insert(dsrReadRuns)
        .values({
          organisationId: input.organisationId,
          requestId: request.id,
          recordId: record.id,
          textSha256: record.textSha256!,
          model: model?.model ?? null,
          providerKind: model?.kind ?? null,
          promptVersion: model ? DSAR_PROMPT_VERSION : null,
          chunks: model?.chunks ?? 0,
          inputSha256: model?.inputSha256 ?? null,
          pseudonymised: model?.pseudonymised ?? {},
          patternFindings: identifiers.length,
          modelFindings: model?.findings ?? 0,
          droppedFindings: model?.dropped ?? 0,
          failure: model?.failure ?? null,
          diagnostics: model?.diagnostics ?? {},
          requestedBy: input.actor.actorUserId ?? null,
          requestedByLabel: input.actor.actorLabel
        })
        .returning();

      if (fresh.length > 0)
        await tx.insert(dsrSuggestions).values(
          fresh.map((f) => {
            const quoted = text.slice(f.start, f.end);
            return {
              organisationId: input.organisationId,
              requestId: request.id,
              recordId: record.id,
              runId: run.id,
              origin: f.origin,
              category: f.category,
              start: f.start,
              end: f.end,
              quotedText: quoted,
              quotedSha256: sha256(quoted),
              kind: f.kind ?? null,
              personLabel: f.personLabel ?? null,
              capacity: f.capacity ?? null,
              para17: f.para17 ?? null,
              proposedReason: f.proposedReason,
              modelReason: f.modelReason ?? null,
              promptVersion: f.origin === 'model' ? DSAR_PROMPT_VERSION : null
            };
          })
        );
      // New suggestions are undecided, so the statement that the record was
      // read in full no longer covers it.
      const cleared =
        fresh.length > 0
          ? await clearAttestation(tx, locked.record, { outputUnchanged: true })
          : false;

      const byCategory: Record<string, number> = {};
      for (const f of fresh)
        byCategory[`${f.origin}:${f.category}`] =
          (byCategory[`${f.origin}:${f.category}`] ?? 0) + 1;

      await appendAuditEvent(tx, {
        actorKind: model ? 'assistant' : input.actor.actorKind,
        actorUserId: input.actor.actorUserId,
        actorLabel: model
          ? `${model.model} (asked by ${input.actor.actorLabel})`
          : input.actor.actorLabel,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_record.read',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        after: {
          record: record.id,
          run: run.id,
          textSha256: record.textSha256,
          model: run.model,
          promptVersion: run.promptVersion,
          chunks: run.chunks,
          inputSha256: run.inputSha256,
          pseudonymised: run.pseudonymised,
          patternFindings: run.patternFindings,
          modelFindings: run.modelFindings,
          droppedFindings: run.droppedFindings,
          failure: run.failure,
          suggested: byCategory,
          attestationCleared: cleared
        }
      });
      return { run, suggested: fresh.length };
    })
  );
}

/** Reject a suggestion, with the reason. Kept as evidence that someone looked. */
export async function rejectSuggestion(input: {
  organisationId: string;
  suggestionId: string;
  rationale: string;
  actor: Actor;
}) {
  const rationale = input.rationale.trim();
  if (!rationale)
    throw new RecordRefused(
      'Say why it is not to be redacted: the approver sees rejected suggestions too.'
    );
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const [suggestion] = await tx
        .select()
        .from(dsrSuggestions)
        .where(
          and(
            eq(dsrSuggestions.id, input.suggestionId),
            eq(dsrSuggestions.organisationId, input.organisationId)
          )
        );
      if (!suggestion) throw new RecordRefused('No such suggestion.');
      const { request } = await lockedRecord(
        tx,
        input.organisationId,
        suggestion.recordId
      );
      await refuseDecided(tx, suggestion.id);
      const [decision] = await tx
        .insert(dsrSuggestionDecisions)
        .values({
          organisationId: input.organisationId,
          suggestionId: suggestion.id,
          outcome: 'rejected',
          rationale,
          decidedBy: input.actor.actorUserId ?? null,
          decidedByLabel: input.actor.actorLabel
        })
        .returning();
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_suggestion.rejected',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        after: {
          record: suggestion.recordId,
          suggestion: suggestion.id,
          decision: decision.id,
          origin: suggestion.origin,
          category: suggestion.category,
          proposedReason: suggestion.proposedReason,
          promptVersion: suggestion.promptVersion,
          quotedSha256: suggestion.quotedSha256,
          rationale
        }
      });
      return decision;
    })
  );
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** A suggestion is decided once. */
export async function refuseDecided(tx: Tx, suggestionId: string) {
  const [done] = await tx
    .select({ id: dsrSuggestionDecisions.id })
    .from(dsrSuggestionDecisions)
    .where(eq(dsrSuggestionDecisions.suggestionId, suggestionId));
  if (done)
    throw new RecordRefused('That suggestion has already been decided.');
}

export type Suggestion = typeof dsrSuggestions.$inferSelect & {
  decision: typeof dsrSuggestionDecisions.$inferSelect | null;
};

/** The suggestions for some records, with what was done with each. */
export async function suggestionsFor(
  executor: Pick<typeof db, 'select'>,
  recordIds: string[]
): Promise<Suggestion[]> {
  if (recordIds.length === 0) return [];
  const rows = await executor
    .select({ suggestion: dsrSuggestions, decision: dsrSuggestionDecisions })
    .from(dsrSuggestions)
    .leftJoin(
      dsrSuggestionDecisions,
      eq(dsrSuggestionDecisions.suggestionId, dsrSuggestions.id)
    )
    .where(inArray(dsrSuggestions.recordId, recordIds))
    .orderBy(asc(dsrSuggestions.start), asc(dsrSuggestions.end));
  return rows.map((r) => ({ ...r.suggestion, decision: r.decision }));
}

/** One record's suggestions, for the workbench. */
export async function recordSuggestions(
  organisationId: string,
  recordId: string
): Promise<Suggestion[]> {
  return withOrganisation(organisationId, async () =>
    (await suggestionsFor(db, [recordId])).filter(
      (s) => s.organisationId === organisationId
    )
  );
}

/** The record's readings, newest first, for the workbench. */
export async function runsFor(organisationId: string, recordId: string) {
  return withOrganisation(organisationId, () =>
    db
      .select()
      .from(dsrReadRuns)
      .where(
        and(
          eq(dsrReadRuns.recordId, recordId),
          eq(dsrReadRuns.organisationId, organisationId)
        )
      )
      .orderBy(desc(dsrReadRuns.createdAt))
  );
}
