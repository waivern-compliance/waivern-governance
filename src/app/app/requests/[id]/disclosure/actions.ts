'use server';

import { revalidatePath } from 'next/cache';

import { isSignOff } from '@/lib/dsar/sign-off';
import { refusable, type EditResult } from '@/lib/edit-result';
import { can, mayConfigureRequests } from '@/lib/rbac';
import {
  NotPermitted,
  refusedUnless,
  requireCapability,
  requireSession
} from '@/lib/session';
import {
  approveDisclosure,
  checkDisclosureItem,
  disclosureEntityOf,
  releaseDisclosure,
  returnDisclosure,
  setDisclosureSignOff,
  setMarkerShowsReason,
  submitDisclosure
} from '@/services/dsar-disclosure';
import { dsarEntityOf, recordOpened } from '@/services/dsar-records';

/**
 * The disclosure pack: submitted by a handler (`dsr.handle`), approved or
 * returned by a second person (`dsr.approve_disclosure`), released by a
 * handler. Each action checks its capability on the request's own entity.
 */

const text = (v: FormDataEntryValue | null) => String(v ?? '').trim();

function actorOf(active: { userId: string; email: string }) {
  return {
    actorKind: 'user' as const,
    actorUserId: active.userId,
    actorLabel: active.email
  };
}

async function onDisclosure(
  disclosureId: string,
  capability: 'dsr.handle' | 'dsr.approve_disclosure'
) {
  const active = await requireCapability(capability);
  const found = await disclosureEntityOf(
    active.membership.organisationId,
    disclosureId
  );
  if (!found) throw new NotPermitted(capability);
  await requireCapability(capability, { entityId: found.entityId });
  return { active, ...found };
}

function revalidate(requestId: string) {
  revalidatePath(`/app/requests/${requestId}`);
  revalidatePath(`/app/requests/${requestId}/disclosure`);
  revalidatePath(`/app/requests/${requestId}/records`);
  revalidatePath('/app/tasks');
}

/** Note that the person opened the disclosure, once each time the page is mounted. */
export async function disclosureOpenedAction(
  disclosureId: string
): Promise<void> {
  const active = await requireSession();
  const found = await disclosureEntityOf(
    active.membership.organisationId,
    disclosureId
  );
  const grants = active.membership.grants;
  if (
    !found ||
    !(
      can(grants, 'dsr.handle', found.entityId) ||
      can(grants, 'dsr.approve_disclosure', found.entityId)
    )
  )
    return;
  await recordOpened({
    organisationId: active.membership.organisationId,
    requestId: found.requestId,
    subject: { kind: 'disclosure', id: disclosureId },
    userId: active.userId,
    actor: actorOf(active)
  });
}

export async function submitDisclosureAction(
  requestId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const active = await requireCapability('dsr.handle');
  const found = await dsarEntityOf(active.membership.organisationId, {
    requestId
  });
  if (!found) throw new NotPermitted('dsr.handle');
  await requireCapability('dsr.handle', { entityId: found.entityId });
  const result = await refusable(() =>
    submitDisclosure({
      organisationId: active.membership.organisationId,
      requestId,
      letterText: String(formData.get('letter') ?? ''),
      submitterMayApprove: can(
        active.membership.grants,
        'dsr.approve_disclosure',
        found.entityId
      ),
      actor: actorOf(active)
    })
  );
  revalidate(requestId);
  return result?.ok
    ? {
        ok: true,
        message: 'Submitted. It now waits to be approved before it is released.'
      }
    : result;
}

/**
 * Choose who approves the request's disclosure, until one is submitted.
 * Signing off alone is the approver's decision, so it takes their capability.
 */
export async function setSignOffAction(
  requestId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const active = await requireCapability('dsr.handle');
  const found = await dsarEntityOf(active.membership.organisationId, {
    requestId
  });
  if (!found) throw new NotPermitted('dsr.handle');
  await requireCapability('dsr.handle', { entityId: found.entityId });
  const signOff = text(formData.get('signOff'));
  if (!isSignOff(signOff))
    return { ok: false, message: 'Choose who approves the disclosure.' };
  if (signOff === 'handler') {
    const refusal = await refusedUnless('dsr.approve_disclosure', {
      entityId: found.entityId
    });
    if (refusal) return refusal;
  }
  const result = await refusable(() =>
    setDisclosureSignOff({
      organisationId: active.membership.organisationId,
      requestId,
      signOff,
      reason: text(formData.get('signOffReason')) || null,
      actor: actorOf(active)
    })
  );
  revalidate(requestId);
  return result?.ok ? { ok: true, message: 'Saved.' } : result;
}

/** The approver opened an item and looked at it. */
export async function checkItemAction(
  disclosureId: string,
  itemId: string,
  _prev: EditResult
): Promise<EditResult> {
  const { active, requestId } = await onDisclosure(
    disclosureId,
    'dsr.approve_disclosure'
  );
  const result = await refusable(() =>
    checkDisclosureItem({
      organisationId: active.membership.organisationId,
      disclosureId,
      itemId,
      actor: actorOf(active)
    })
  );
  revalidate(requestId);
  return result?.ok ? { ok: true, message: 'Looked at.' } : result;
}

export async function approveDisclosureAction(
  disclosureId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, requestId } = await onDisclosure(
    disclosureId,
    'dsr.approve_disclosure'
  );
  const result = await refusable(() =>
    approveDisclosure({
      organisationId: active.membership.organisationId,
      disclosureId,
      note: text(formData.get('note')) || null,
      actor: actorOf(active)
    })
  );
  revalidate(requestId);
  return result?.ok ? { ok: true, message: 'Approved.' } : result;
}

export async function returnDisclosureAction(
  disclosureId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, requestId } = await onDisclosure(
    disclosureId,
    'dsr.approve_disclosure'
  );
  const result = await refusable(() =>
    returnDisclosure({
      organisationId: active.membership.organisationId,
      disclosureId,
      reason: text(formData.get('reason')),
      actor: actorOf(active)
    })
  );
  revalidate(requestId);
  return result?.ok
    ? { ok: true, message: 'Returned to the handler.' }
    : result;
}

export async function releaseDisclosureAction(
  disclosureId: string,
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const { active, requestId } = await onDisclosure(disclosureId, 'dsr.handle');
  const on = text(formData.get('releasedAt'));
  const result = await refusable(async () => {
    const releasedAt = on ? new Date(on) : undefined;
    if (releasedAt && Number.isNaN(releasedAt.getTime()))
      throw new Error('That date could not be read.');
    if (releasedAt && releasedAt > new Date())
      throw new Error('Record the release once it has been sent.');
    await releaseDisclosure({
      organisationId: active.membership.organisationId,
      disclosureId,
      releasedAt,
      channel: text(formData.get('channel')),
      lateReason: text(formData.get('lateReason')) || null,
      actor: actorOf(active)
    });
  });
  revalidate(requestId);
  return result?.ok
    ? { ok: true, message: 'Released, and the response recorded.' }
    : result;
}

export async function setMarkerAction(
  _prev: EditResult,
  formData: FormData
): Promise<EditResult> {
  const active = await requireCapability('dsr.handle');
  if (!mayConfigureRequests(active.membership.grants))
    return {
      ok: false,
      message:
        'Only somebody who configures the whole organisation can change this.'
    };
  const result = await refusable(() =>
    setMarkerShowsReason({
      organisationId: active.membership.organisationId,
      value: text(formData.get('marker')) === 'reason',
      actor: actorOf(active)
    })
  );
  revalidatePath('/app/requests');
  return result;
}
