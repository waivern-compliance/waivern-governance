'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';

import type { RedactionDecisionDetail } from '@/db/schema';
import { refusable, type EditResult } from '@/lib/edit-result';
import { NotPermitted, refusedUnless, requireCapability } from '@/lib/session';
import { proposeAcrossRecords } from '@/services/dsar-propagate';
import { readRecord, rejectSuggestion } from '@/services/dsar-read';
import {
  cancelReading,
  queueReading,
  startReadingQueue
} from '@/services/dsar-read-queue';
import {
  addRecord,
  addRecordOutput,
  attestRecord,
  checkRecordByEye,
  disposeRecord,
  dsarEntityOf,
  recordOpened,
  type Disposition,
  type DsarRecord
} from '@/services/dsar-records';
import {
  addMention,
  addRedaction,
  confirmMentions,
  decideRedaction
} from '@/services/dsar-redactions';
import {
  addThirdParty,
  decideThirdParty,
  type Para17,
  type ThirdParty
} from '@/services/dsar-third-parties';

/**
 * The records found for a subject access request, the redaction workbench
 * and the third parties panel. Each action checks `dsr.handle` on the entity
 * the request belongs to, then calls one service.
 */

const text = (v: FormDataEntryValue | null) => String(v ?? '').trim();
const int = (v: FormDataEntryValue | null) => {
  const n = Number(text(v));
  return Number.isInteger(n) ? n : -1;
};

function actorOf(active: { userId: string; email: string }) {
  return {
    actorKind: 'user' as const,
    actorUserId: active.userId,
    actorLabel: active.email
  };
}

/** The handler, checked against the request's own entity. */
async function handler(of: Parameters<typeof dsarEntityOf>[1]) {
  const active = await requireCapability('dsr.handle');
  const found = await dsarEntityOf(active.membership.organisationId, of);
  if (!found) throw new NotPermitted('dsr.handle');
  await requireCapability('dsr.handle', { entityId: found.entityId });
  return { active, ...found };
}

function revalidate(requestId: string, recordId?: string) {
  revalidatePath(`/app/requests/${requestId}`);
  revalidatePath(`/app/requests/${requestId}/records`);
  revalidatePath(`/app/requests/${requestId}/third-parties`);
  if (recordId)
    revalidatePath(`/app/requests/${requestId}/records/${recordId}`);
}

/** What an upload added, in a sentence: a file, an email with attachments, or a mailbox. */
function uploadSummary(
  records: Array<
    Pick<DsarRecord, 'parentRecordId' | 'textStatus' | 'unreadableReason'>
  >
) {
  const unread = (list: typeof records) =>
    list.filter((r) => r.textStatus !== 'read').length;
  const top = records.filter((r) => !r.parentRecordId);
  const attached = records.length - top.length;
  const first =
    top.length === 1
      ? top[0].textStatus === 'read'
        ? 'added and read.'
        : `added, but it could not be read. ${top[0].unreadableReason ?? ''}`.trim()
      : `${top.length} messages added${unread(top) ? `, ${unread(top)} of them unreadable` : ''}.`;
  const rest = records.filter((r) => r.parentRecordId);
  return attached === 0
    ? first
    : `${first} ${attached} ${attached === 1 ? 'attachment' : 'attachments'} added as records of their own${unread(rest) ? `, ${unread(rest)} unreadable` : ''}.`;
}

/** One file at a time: the upload form sends each file it was given in turn. */
export async function uploadRecordAction(
  requestId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, entityId } = await handler({ requestId });
  const refusal = await refusedUnless('file.upload', { entityId });
  if (refusal) return refusal;
  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0)
    return { ok: false, message: 'Choose a file.' };
  let read = '';
  const result = await refusable(async () => {
    const added = await addRecord({
      organisationId: active.membership.organisationId,
      requestId,
      filename: file.name,
      contentType: file.type,
      content: Buffer.from(await file.arrayBuffer()),
      scopeId: text(formData.get('scopeId')) || null,
      actor: actorOf(active)
    });
    read = [
      `${file.name}: ${uploadSummary(added.records)}`,
      ...added.skipped
    ].join(' ');
  });
  revalidate(requestId);
  return result?.ok ? { ok: true, message: read } : result;
}

/** Note that the person opened a record, once each time the page is mounted. */
export async function recordOpenedAction(
  requestId: string,
  subject: { kind: 'record' | 'disclosure'; id: string }
): Promise<void> {
  const { active } = await handler({ requestId });
  await recordOpened({
    organisationId: active.membership.organisationId,
    requestId,
    subject,
    userId: active.userId,
    actor: actorOf(active)
  });
}

const DISPOSITIONS: readonly Disposition[] = [
  'release',
  'withhold',
  'not_requester',
  'manual_unstructured'
];

export async function disposeRecordAction(
  recordId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, requestId } = await handler({ recordId });
  const disposition = text(formData.get('disposition')) as Disposition;
  const result = await refusable(async () => {
    if (!DISPOSITIONS.includes(disposition))
      throw new Error('Choose what happens to the record.');
    const withholdReason = formData.get('withholdReason') === 'on';
    const reasonWithheld = text(formData.get('reasonWithheld'));
    if (withholdReason && !reasonWithheld)
      throw new Error(
        'Say why telling them the provision would undermine its purpose.'
      );
    await disposeRecord({
      organisationId: active.membership.organisationId,
      recordId,
      disposition,
      reason: text(formData.get('reason')) || null,
      rationale: text(formData.get('rationale')) || null,
      reasonWithheld: withholdReason ? reasonWithheld : null,
      actor: actorOf(active)
    });
  });
  revalidate(requestId, recordId);
  return result;
}

export async function attestRecordAction(
  recordId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, requestId } = await handler({ recordId });
  if (formData.get('statement') !== 'on')
    return {
      ok: false,
      message:
        'Tick the statement if it is true. It is recorded under your name.'
    };
  const result = await refusable(() =>
    attestRecord({
      organisationId: active.membership.organisationId,
      recordId,
      actor: actorOf(active)
    })
  );
  revalidate(requestId, recordId);
  return result;
}

/** The manual route: the record redacted outside the platform, uploaded to be released in its place. */
export async function uploadOutputAction(
  recordId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, requestId, entityId } = await handler({ recordId });
  const refusal = await refusedUnless('file.upload', { entityId });
  if (refusal) return refusal;
  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0)
    return { ok: false, message: 'Choose the redacted file.' };
  let message = '';
  const result = await refusable(async () => {
    const { readable, byEye } = await addRecordOutput({
      organisationId: active.membership.organisationId,
      recordId,
      filename: file.name,
      contentType: file.type,
      content: Buffer.from(await file.arrayBuffer()),
      actor: actorOf(active)
    });
    message = !byEye
      ? 'Uploaded. The leak check reads it when the disclosure is submitted.'
      : readable
        ? 'Uploaded. The original had no text to search for, so compare the two yourself and say so below.'
        : 'Uploaded, but its text cannot be read, so the leak check cannot rely on it: compare it with the original and say so below.';
  });
  revalidate(requestId, recordId);
  return result?.ok ? { ok: true, message } : result;
}

/** "Image only, checked by eye": the reviewer's statement under their name. */
export async function checkByEyeAction(
  recordId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, requestId } = await handler({ recordId });
  if (formData.get('statement') !== 'on')
    return {
      ok: false,
      message:
        'Tick the statement if it is true. It is recorded under your name.'
    };
  const result = await refusable(() =>
    checkRecordByEye({
      organisationId: active.membership.organisationId,
      recordId,
      actor: actorOf(active)
    })
  );
  revalidate(requestId, recordId);
  return result;
}

function detailFrom(formData: FormData): RedactionDecisionDetail {
  return {
    opinionDecisionId: text(formData.get('opinionDecisionId')) || undefined,
    memberStateProvision:
      text(formData.get('memberStateProvision')) || undefined,
    memberStateTest: text(formData.get('memberStateTest')) || undefined,
    reasonWithheld:
      formData.get('withholdReason') === 'on'
        ? text(formData.get('reasonWithheld')) || ' '
        : undefined
  };
}

/** Redact a selection with a reason, or mark it as a mention of a third party. */
export async function addRedactionAction(
  recordId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, requestId } = await handler({ recordId });
  const start = int(formData.get('start'));
  const end = int(formData.get('end'));
  const result = await refusable(async () => {
    if (text(formData.get('mode')) === 'mention') {
      const thirdPartyId = text(formData.get('thirdPartyId'));
      if (!thirdPartyId)
        throw new Error(
          'Choose the person this mentions, or add them in the panel first.'
        );
      await addMention({
        organisationId: active.membership.organisationId,
        recordId,
        thirdPartyId,
        start,
        end,
        special: formData.get('special') === 'on',
        suggestionId: text(formData.get('suggestionId')) || undefined,
        actor: actorOf(active)
      });
    } else {
      const detail = detailFrom(formData);
      if (detail.reasonWithheld === ' ')
        throw new Error(
          'Say why telling them the reason would undermine its purpose.'
        );
      await addRedaction({
        organisationId: active.membership.organisationId,
        recordId,
        start,
        end,
        reason: text(formData.get('reason')),
        detail,
        rationale: text(formData.get('rationale')),
        suggestionId: text(formData.get('suggestionId')) || undefined,
        actor: actorOf(active)
      });
    }
  });
  revalidate(requestId, recordId);
  return result;
}

export async function decideRedactionAction(
  redactionId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, requestId } = await handler({ redactionId });
  const outcome = text(formData.get('outcome'));
  const result = await refusable(async () => {
    if (outcome !== 'redact' && outcome !== 'disclose' && outcome !== 'changed')
      throw new Error('Choose what to do with it.');
    const detail = detailFrom(formData);
    if (detail.reasonWithheld === ' ')
      throw new Error(
        'Say why telling them the reason would undermine its purpose.'
      );
    const start = text(formData.get('start'));
    const end = text(formData.get('end'));
    await decideRedaction({
      organisationId: active.membership.organisationId,
      redactionId,
      outcome,
      reason: text(formData.get('reason')) || null,
      start: start ? int(start) : null,
      end: end ? int(end) : null,
      detail,
      rationale: text(formData.get('rationale')) || null,
      actor: actorOf(active)
    });
  });
  revalidate(requestId);
  return result;
}

export async function confirmMentionsAction(
  recordId: string,
  thirdPartyId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, requestId } = await handler({ recordId });
  const result = await refusable(() =>
    confirmMentions({
      organisationId: active.membership.organisationId,
      recordId,
      thirdPartyId,
      redactionIds: formData.getAll('redactionId').map(String),
      actor: actorOf(active)
    })
  );
  revalidate(requestId, recordId);
  return result;
}

export async function addThirdPartyAction(
  requestId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active } = await handler({ requestId });
  const result = await refusable(() =>
    addThirdParty({
      organisationId: active.membership.organisationId,
      requestId,
      label: text(formData.get('label')),
      actor: actorOf(active)
    })
  );
  revalidate(requestId);
  return result;
}

const CAPACITIES: readonly ThirdParty['capacity'][] = [
  'official',
  'private',
  'unknown'
];
const CONSENTS: readonly ThirdParty['consent'][] = [
  'not_sought',
  'sought',
  'given',
  'refused',
  'not_possible'
];

export async function decideThirdPartyAction(
  thirdPartyId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, requestId } = await handler({ thirdPartyId });
  const capacity = text(formData.get('capacity')) as ThirdParty['capacity'];
  const consent = text(formData.get('consent')) as ThirdParty['consent'];
  const decision = text(formData.get('decision'));
  const result = await refusable(async () => {
    if (!CAPACITIES.includes(capacity) || !CONSENTS.includes(consent))
      throw new Error(
        'Say in what capacity they appear, and where consent stands.'
      );
    if (decision !== 'disclose' && decision !== 'redact')
      throw new Error('Decide: disclose or redact.');
    await decideThirdParty({
      organisationId: active.membership.organisationId,
      thirdPartyId,
      capacity,
      para17: (text(formData.get('para17')) || null) as Para17 | null,
      information: text(formData.get('information')) || null,
      consent,
      consentNote: text(formData.get('consentNote')) || null,
      decision,
      rationale: text(formData.get('rationale')),
      actor: actorOf(active)
    });
  });
  revalidate(requestId);
  return result;
}

/** Search a record for identifiers, or have the organisation's model read it. */
export async function readRecordAction(
  recordId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, requestId, entityId } = await handler({ recordId });
  const withModel = text(formData.get('mode')) === 'model';
  if (withModel) {
    // The record leaves the platform, for the organisation's own model.
    const refusal = await refusedUnless('contact.outside', { entityId });
    if (refusal) return refusal;
  }
  let outcome: EditResult = null;
  const result = await refusable(async () => {
    const { run, suggested } = await readRecord({
      organisationId: active.membership.organisationId,
      recordId,
      withModel,
      actor: actorOf(active)
    });
    const found =
      suggested === 0
        ? 'Nothing new to suggest.'
        : `${suggested} ${suggested === 1 ? 'suggestion' : 'suggestions'} to decide.`;
    const dropped = run.droppedFindings
      ? ` ${run.droppedFindings} of the model's findings could not be found in the text and were left out.`
      : '';
    outcome = run.failure
      ? { ok: false, message: `${run.failure} ${found}` }
      : { ok: true, message: `${found}${dropped}` };
  });
  revalidate(requestId, recordId);
  return result?.ok ? outcome : result;
}

/** Reject a suggestion, with the reason. */
export async function rejectSuggestionAction(
  recordId: string,
  suggestionId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, requestId } = await handler({ suggestionId });
  const result = await refusable(() =>
    rejectSuggestion({
      organisationId: active.membership.organisationId,
      suggestionId,
      rationale: text(formData.get('rationale')),
      actor: actorOf(active)
    })
  );
  revalidate(requestId, recordId);
  return result;
}

/** Read every record of the request not yet read this way, in the background. */
export async function queueReadingAction(
  requestId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, entityId } = await handler({ requestId });
  const withModel = text(formData.get('mode')) === 'model';
  if (withModel) {
    // The records leave the platform, for the organisation's own model.
    const refusal = await refusedUnless('contact.outside', { entityId });
    if (refusal) return refusal;
  }
  const organisationId = active.membership.organisationId;
  let queued = 0;
  const result = await refusable(async () => {
    ({ queued } = await queueReading({
      organisationId,
      requestId,
      withModel,
      actor: actorOf(active)
    }));
  });
  // After the response, so nobody waits on the page for a model.
  if (queued > 0) after(() => startReadingQueue(organisationId));
  revalidate(requestId);
  if (!result?.ok) return result;
  return queued === 0
    ? {
        ok: true,
        message: withModel
          ? 'Every record with text has already been read by this model with this version of the instructions.'
          : 'Every record with text has already been searched for identifiers.'
      }
    : {
        ok: true,
        message: `${queued} ${queued === 1 ? 'record' : 'records'} queued. They are read in the background; this page shows how far it has got.`
      };
}

/** Stop reading the records that have not started. */
export async function cancelReadingAction(
  requestId: string,
  _prev: EditResult,
  _formData: FormData
): Promise<EditResult> {
  const { active } = await handler({ requestId });
  let cancelled = 0;
  const result = await refusable(async () => {
    ({ cancelled } = await cancelReading({
      organisationId: active.membership.organisationId,
      requestId,
      actor: actorOf(active)
    }));
  });
  revalidate(requestId);
  if (!result?.ok) return result;
  return {
    ok: true,
    message:
      cancelled === 0
        ? 'Nothing was waiting to be read.'
        : `${cancelled} ${cancelled === 1 ? 'record' : 'records'} taken off the queue. Any being read now are finished.`
  };
}

/** Propose decided text wherever it appears again with nothing decided about it. */
export async function proposeAcrossRecordsAction(
  requestId: string,
  _prev: EditResult,
  _formData: FormData
): Promise<EditResult> {
  const { active } = await handler({ requestId });
  let proposed = 0;
  let records = 0;
  const result = await refusable(async () => {
    ({ proposed, records } = await proposeAcrossRecords({
      organisationId: active.membership.organisationId,
      requestId,
      actor: actorOf(active)
    }));
  });
  revalidate(requestId);
  if (!result?.ok) return result;
  return {
    ok: true,
    message:
      proposed === 0
        ? 'Nothing to propose: everywhere decided text appears, something is decided about it.'
        : `${proposed} ${proposed === 1 ? 'suggestion' : 'suggestions'} proposed in ${records} ${records === 1 ? 'record' : 'records'}. Decide each in its record.`
  };
}
