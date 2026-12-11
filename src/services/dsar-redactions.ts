import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';

import { db, withOrganisation, type Db } from '@/db/client';
import {
  dataSubjectRequestDecisions,
  dsrRedactionDecisions,
  dsrRedactions,
  dsrSuggestionDecisions,
  dsrSuggestions,
  dsrThirdParties,
  type RedactionDecisionDetail
} from '@/db/schema';
import { appendAuditEvent } from '@/lib/audit';
import { opinionInPeriod, type HealthOpinion } from '@/lib/dpa2018/exemptions';
import {
  exemptionOf,
  reasonFor,
  thirdPartyReason,
  type Reason
} from '@/lib/dsar/reasons';
import { trimSpan, validSpan, type Span } from '@/lib/dsar/spans';

import { refuseDecided } from './dsar-read';
import {
  clearAttestation,
  lockedRecord,
  RecordRefused,
  redactionStates,
  type DsarRecord
} from './dsar-records';
import type { Actor } from './templates';

/**
 * What a person decided to redact from a record, and why.
 *
 * Every redaction is decided by a person: one added by hand is decided as it
 * is added, and a mention of another person is confirmed against the decision
 * made about that person. Decisions are appended, never rewritten. The audit
 * trail holds positions and hashes, never the text.
 */

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Request = Awaited<ReturnType<typeof lockedRecord>>['request'];

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export type RedactionCategory = 'not_requester' | 'exemption';

/** The record's text and a span inside it, trimmed, or refused. */
function spanIn(record: DsarRecord, span: Span) {
  const text = record.extractedText;
  if (record.textStatus !== 'read' || text === null)
    throw new RecordRefused('This record has no text to redact.');
  if (!validSpan(span, text.length))
    throw new RecordRefused('Select the text to redact first.');
  const trimmed = trimSpan(text, span);
  if (trimmed.end <= trimmed.start)
    throw new RecordRefused('The selection is only spaces. Select the words.');
  return { span: trimmed, quoted: text.slice(trimmed.start, trimmed.end) };
}

/**
 * The suggestion a redaction takes up, where it takes one up: on this record,
 * and not yet decided.
 */
async function suggestionToTake(
  tx: Tx,
  record: DsarRecord,
  suggestionId: string | undefined
) {
  if (!suggestionId) return null;
  const [suggestion] = await tx
    .select()
    .from(dsrSuggestions)
    .where(
      and(
        eq(dsrSuggestions.id, suggestionId),
        eq(dsrSuggestions.recordId, record.id)
      )
    );
  if (!suggestion)
    throw new RecordRefused('That suggestion is not on this record.');
  await refuseDecided(tx, suggestion.id);
  return suggestion;
}

/** Record that a suggestion became this redaction or mention. */
async function markTaken(
  tx: Tx,
  organisationId: string,
  suggestion: typeof dsrSuggestions.$inferSelect | null,
  redactionId: string,
  actor: Actor
) {
  if (!suggestion) return;
  await tx.insert(dsrSuggestionDecisions).values({
    organisationId,
    suggestionId: suggestion.id,
    outcome: 'taken',
    redactionId,
    decidedBy: actor.actorUserId ?? null,
    decidedByLabel: actor.actorLabel
  });
}

/** What the audit trail says about a suggestion taken up. */
function takenFrom(
  suggestion: typeof dsrSuggestions.$inferSelect | null,
  span: Span,
  reason: string | null
) {
  if (!suggestion) return {};
  return {
    suggestion: suggestion.id,
    origin: suggestion.origin,
    promptVersion: suggestion.promptVersion,
    departsFromSuggestion:
      suggestion.start !== span.start ||
      suggestion.end !== span.end ||
      (reason !== null && suggestion.proposedReason !== reason)
  };
}

/**
 * Check a reason against what it needs before it can be relied on, and keep
 * only the detail it asks for. Refuses in words for the person deciding.
 */
async function checkReason(
  tx: Tx,
  request: Request,
  key: string | null,
  detail: RedactionDecisionDetail
): Promise<{ reason: Reason; detail: RedactionDecisionDetail }> {
  const reason = key ? reasonFor(request, key) : null;
  if (!reason)
    throw new RecordRefused(
      'Choose the reason from the list for this request.'
    );
  const kept: RedactionDecisionDetail = {};
  if (reason.needs === 'health_opinion') {
    // Sch 3 para 5: withholding health data for serious harm needs the
    // appropriate health professional's opinion, within six months, that
    // the test is met (unless the controller is one itself, which a
    // redaction here does not decide).
    const opinions = await tx
      .select()
      .from(dataSubjectRequestDecisions)
      .where(
        and(
          eq(dataSubjectRequestDecisions.requestId, request.id),
          eq(dataSubjectRequestDecisions.kind, 'health_opinion')
        )
      );
    const chosen = opinions.find((o) => o.id === detail.opinionDecisionId);
    const opinion = chosen?.detail as HealthOpinion | undefined;
    if (!opinion)
      throw new RecordRefused(
        "Redacting health data for serious harm needs the appropriate health professional's opinion (Schedule 3 paragraph 5). Record it on the request, then choose it here."
      );
    if (!opinion.testMet)
      throw new RecordRefused(
        'That opinion is that the serious harm test is not met, so the exemption is not available.'
      );
    if (!opinionInPeriod(opinion, new Date()))
      throw new RecordRefused(
        `That opinion, given on ${opinion.givenOn}, is older than six months, so it does not count (paragraph 5(3)). Consult them again.`
      );
    kept.opinionDecisionId = chosen!.id;
  }
  if (reason.needs === 'recorded_exemption') {
    const decisions = await tx
      .select()
      .from(dataSubjectRequestDecisions)
      .where(eq(dataSubjectRequestDecisions.requestId, request.id));
    const exemption = exemptionOf(reason.key);
    const recorded = decisions.some((d) =>
      exemption
        ? d.kind === 'exemption' && d.exemption === exemption
        : d.kind === 'part3_restriction' &&
          (d.detail as { provision?: string }).provision === 's78a'
    );
    if (!recorded)
      throw new RecordRefused(
        `${reason.provision} has tests of its own. Record it as a decision on the request first, where they are checked; then redact under it here.`
      );
  }
  if (reason.needs === 'member_state') {
    const provision = detail.memberStateProvision?.trim();
    const test = detail.memberStateTest?.trim();
    if (!provision || !test)
      throw new RecordRefused(
        'Name the Member State provision relied on, and its test in words, so the record says exactly what was applied.'
      );
    kept.memberStateProvision = provision;
    kept.memberStateTest = test;
  }
  const withheld = detail.reasonWithheld?.trim();
  if (withheld) {
    if (!reason.exemption)
      throw new RecordRefused(
        "Leaving out the reason is for an exemption whose explanation would itself prejudice its purpose. Not the requester's data has nothing to hide."
      );
    kept.reasonWithheld = withheld;
  }
  return { reason, detail: kept };
}

/**
 * Select text and redact it, with the reason relied on and why. Added and
 * decided by the same person, in one go.
 */
export async function addRedaction(input: {
  organisationId: string;
  recordId: string;
  start: number;
  end: number;
  reason: string;
  detail?: RedactionDecisionDetail;
  rationale: string;
  /** The suggestion this takes up, if it takes one up. */
  suggestionId?: string;
  actor: Actor;
}) {
  const rationale = input.rationale.trim();
  if (!rationale)
    throw new RecordRefused(
      'Say why. Every redaction has to be explainable to the requester or the regulator.'
    );
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const { record, request } = await lockedRecord(
        tx,
        input.organisationId,
        input.recordId
      );
      const suggestion = await suggestionToTake(tx, record, input.suggestionId);
      const { span, quoted } = spanIn(record, input);
      const checked = await checkReason(
        tx,
        request,
        input.reason,
        input.detail ?? {}
      );
      if (checked.reason.key === thirdPartyReason(request).key)
        throw new RecordRefused(
          "For another person's information, add them to the third parties and mark this as a mention of them: the decision about them is made once, for every place they appear."
        );
      const quotedSha256 = sha256(quoted);
      const [redaction] = await tx
        .insert(dsrRedactions)
        .values({
          organisationId: input.organisationId,
          requestId: request.id,
          recordId: record.id,
          origin: suggestion?.origin ?? 'manual',
          category:
            checked.reason.key === 'not_requester'
              ? 'not_requester'
              : 'exemption',
          start: span.start,
          end: span.end,
          quotedText: quoted,
          quotedSha256,
          proposedReason: checked.reason.key,
          createdBy: input.actor.actorUserId ?? null,
          createdByLabel: input.actor.actorLabel
        })
        .returning();
      const [decision] = await tx
        .insert(dsrRedactionDecisions)
        .values({
          organisationId: input.organisationId,
          redactionId: redaction.id,
          outcome: 'redact',
          reason: checked.reason.key,
          detail: checked.detail,
          rationale,
          decidedBy: input.actor.actorUserId ?? null,
          decidedByLabel: input.actor.actorLabel
        })
        .returning();
      await markTaken(
        tx,
        input.organisationId,
        suggestion,
        redaction.id,
        input.actor
      );
      const cleared = await clearAttestation(tx, record);
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_redaction.added',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        after: {
          record: record.id,
          redaction: redaction.id,
          decision: decision.id,
          ...takenFrom(suggestion, span, checked.reason.key),
          start: span.start,
          end: span.end,
          quotedSha256,
          reason: checked.reason.key,
          provision: checked.reason.provision || null,
          reasonWithheld: Boolean(checked.detail.reasonWithheld),
          rationale,
          attestationCleared: cleared
        }
      });
      return redaction;
    })
  );
}

/**
 * Mark a span as a mention of another person on the request's list. It is
 * not redacted or disclosed until it is confirmed against the decision about
 * that person.
 */
export async function addMention(input: {
  organisationId: string;
  recordId: string;
  thirdPartyId: string;
  start: number;
  end: number;
  /** Special category or criminal offence data about them: always shown to the approver in full. */
  special: boolean;
  /** The suggestion this takes up, if it takes one up. */
  suggestionId?: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const { record, request } = await lockedRecord(
        tx,
        input.organisationId,
        input.recordId
      );
      const [party] = await tx
        .select()
        .from(dsrThirdParties)
        .where(
          and(
            eq(dsrThirdParties.id, input.thirdPartyId),
            eq(dsrThirdParties.requestId, request.id)
          )
        );
      if (!party)
        throw new RecordRefused('That person is not on this request.');
      const suggestion = await suggestionToTake(tx, record, input.suggestionId);
      const { span, quoted } = spanIn(record, input);
      const quotedSha256 = sha256(quoted);
      const special =
        input.special || suggestion?.category === 'third_party_special';
      const [redaction] = await tx
        .insert(dsrRedactions)
        .values({
          organisationId: input.organisationId,
          requestId: request.id,
          recordId: record.id,
          thirdPartyId: party.id,
          origin: suggestion?.origin ?? 'manual',
          category: special ? 'third_party_special' : 'third_party',
          start: span.start,
          end: span.end,
          quotedText: quoted,
          quotedSha256,
          proposedReason: thirdPartyReason(request).key,
          createdBy: input.actor.actorUserId ?? null,
          createdByLabel: input.actor.actorLabel
        })
        .returning();
      await markTaken(
        tx,
        input.organisationId,
        suggestion,
        redaction.id,
        input.actor
      );
      const cleared = await clearAttestation(tx, record);
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_redaction.added',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        after: {
          record: record.id,
          redaction: redaction.id,
          thirdParty: party.id,
          ...takenFrom(suggestion, span, null),
          category: redaction.category,
          start: span.start,
          end: span.end,
          quotedSha256,
          attestationCleared: cleared
        }
      });
      return redaction;
    })
  );
}

/**
 * Confirm mentions of one person in one record against the decision about
 * them: each named, so the person confirming has looked at each. A run for
 * one person in one record, never across the request.
 */
export async function confirmMentions(input: {
  organisationId: string;
  recordId: string;
  thirdPartyId: string;
  redactionIds: string[];
  actor: Actor;
}) {
  if (input.redactionIds.length === 0)
    throw new RecordRefused('Tick the mentions you have checked.');
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const { record, request } = await lockedRecord(
        tx,
        input.organisationId,
        input.recordId
      );
      const [party] = await tx
        .select()
        .from(dsrThirdParties)
        .where(
          and(
            eq(dsrThirdParties.id, input.thirdPartyId),
            eq(dsrThirdParties.requestId, request.id)
          )
        );
      if (!party)
        throw new RecordRefused('That person is not on this request.');
      if (party.decision === 'undecided' || !party.decidedAt)
        throw new RecordRefused(
          `Decide about ${party.label} first, in the third parties panel: whether they consented, or it is reasonable to disclose without their consent.`
        );
      const states = await redactionStates(tx, [record.id]);
      const chosen = states.filter((s) =>
        input.redactionIds.includes(s.redaction.id)
      );
      if (
        chosen.length !== new Set(input.redactionIds).size ||
        chosen.some((s) => s.redaction.thirdPartyId !== party.id)
      )
        throw new RecordRefused(
          `Only mentions of ${party.label} in this record can be confirmed here.`
        );
      const reason = thirdPartyReason(request);
      const outcome = party.decision === 'redact' ? 'redact' : 'disclose';
      // A mention already confirmed against this decision is not decided
      // again: a second, identical decision would read as a changed one.
      const pending = chosen.filter((c) => c.state === 'pending');
      for (const s of pending) {
        const [decision] = await tx
          .insert(dsrRedactionDecisions)
          .values({
            organisationId: input.organisationId,
            redactionId: s.redaction.id,
            outcome,
            reason: outcome === 'redact' ? reason.key : null,
            detail: { thirdPartyDecidedAt: party.decidedAt.toISOString() },
            rationale: null,
            decidedBy: input.actor.actorUserId ?? null,
            decidedByLabel: input.actor.actorLabel
          })
          .returning();
        await appendAuditEvent(tx, {
          ...input.actor,
          organisationId: input.organisationId,
          entityId: request.entityId,
          action: 'dsr_redaction.decided',
          subjectType: 'data_subject_request',
          subjectId: request.id,
          after: {
            record: record.id,
            redaction: s.redaction.id,
            decision: decision.id,
            origin: s.redaction.origin,
            thirdParty: party.id,
            outcome,
            reason: decision.reason,
            provision: outcome === 'redact' ? reason.provision : null,
            departsFromSuggestion: false,
            quotedSha256: s.redaction.quotedSha256
          }
        });
      }
      if (pending.length) await clearAttestation(tx, record);
      return pending.length;
    })
  );
}

/**
 * Decide a redaction again: keep it, disclose the text after all, or change
 * its span or reason. Disclosing or changing needs a reason, because it
 * departs from what was decided before. A mention of another person follows
 * the decision about that person instead.
 */
export async function decideRedaction(input: {
  organisationId: string;
  redactionId: string;
  outcome: 'redact' | 'disclose' | 'changed';
  reason?: string | null;
  start?: number | null;
  end?: number | null;
  detail?: RedactionDecisionDetail;
  rationale?: string | null;
  actor: Actor;
}) {
  const rationale = input.rationale?.trim() || null;
  if (input.outcome !== 'redact' && !rationale)
    throw new RecordRefused(
      input.outcome === 'disclose'
        ? 'Say why it is to be disclosed after all.'
        : 'Say why the span or the reason changed.'
    );
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const [redaction] = await tx
        .select()
        .from(dsrRedactions)
        .where(
          and(
            eq(dsrRedactions.id, input.redactionId),
            eq(dsrRedactions.organisationId, input.organisationId)
          )
        );
      if (!redaction) throw new RecordRefused('No such redaction.');
      const { record, request } = await lockedRecord(
        tx,
        input.organisationId,
        redaction.recordId
      );
      if (redaction.thirdPartyId)
        throw new RecordRefused(
          'This is a mention of a third party. It follows the decision about them: change that in the third parties panel, then confirm the mention again.'
        );
      const [state] = await redactionStates(tx, [record.id]).then((all) =>
        all.filter((s) => s.redaction.id === redaction.id)
      );
      let span: Span | null = null;
      let reasonKey: string | null = null;
      let detail: RedactionDecisionDetail = {};
      if (input.outcome !== 'disclose') {
        const checked = await checkReason(
          tx,
          request,
          input.reason ?? state.reason ?? redaction.proposedReason,
          input.detail ?? {}
        );
        reasonKey = checked.reason.key;
        detail = checked.detail;
        if (reasonKey === thirdPartyReason(request).key)
          throw new RecordRefused(
            "For another person's information, add them to the third parties and mark this as a mention of them: the decision about them is made once, for every place they appear."
          );
      }
      if (input.outcome === 'changed') {
        if (
          input.start !== null &&
          input.start !== undefined &&
          input.end !== null &&
          input.end !== undefined
        )
          span = spanIn(record, { start: input.start, end: input.end }).span;
        if (
          (!span ||
            (span.start === state.span.start && span.end === state.span.end)) &&
          reasonKey === state.reason
        )
          throw new RecordRefused(
            'Nothing changed. Choose a new reason or select a new span.'
          );
      }
      const [decision] = await tx
        .insert(dsrRedactionDecisions)
        .values({
          organisationId: input.organisationId,
          redactionId: redaction.id,
          outcome: input.outcome,
          start: span?.start ?? null,
          end: span?.end ?? null,
          reason: reasonKey,
          detail,
          rationale,
          decidedBy: input.actor.actorUserId ?? null,
          decidedByLabel: input.actor.actorLabel
        })
        .returning();
      const cleared = await clearAttestation(tx, record);
      const text = record.extractedText ?? '';
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_redaction.decided',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        after: {
          record: record.id,
          redaction: redaction.id,
          decision: decision.id,
          origin: redaction.origin,
          outcome: input.outcome,
          reason: reasonKey,
          provision: reasonKey
            ? reasonFor(request, reasonKey)?.provision
            : null,
          departsFromSuggestion:
            input.outcome !== 'redact' ||
            reasonKey !== redaction.proposedReason,
          start: span?.start ?? null,
          end: span?.end ?? null,
          quotedSha256: span
            ? sha256(text.slice(span.start, span.end))
            : redaction.quotedSha256,
          rationale,
          attestationCleared: cleared
        }
      });
      return decision;
    })
  );
}
