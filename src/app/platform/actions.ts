'use server';

import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';

import { auth } from '@/auth';
import { refusable } from '@/lib/edit-result';
import {
  alertPlatformAdmins,
  describeTestOutcome,
  testEmail
} from '@/lib/email/platform-alerts';
import { log } from '@/lib/log';
import { isPlatformAdmin, platformAdmins } from '@/lib/platform';
import { ROLE_LABEL, ROLES, type AppRole } from '@/lib/rbac';
import { requestOrigin } from '@/lib/request-origin';
import {
  grantOperatorRole,
  LastOwnerRemains,
  OperatorRefused,
  revokeOperatorRole
} from '@/services/access';
import { setEntityEmailAuthorisation } from '@/services/entity-email';
import {
  approveRequest,
  createOrganisation,
  declineRequest,
  RequestRefused
} from '@/services/organisation-requests';
import { TrialRestricted } from '@/services/trial-guard';
import { decideTrialRequest, TrialRefused } from '@/services/trials';

export type DecisionResult = { ok: boolean; message: string } | null;

/** The operator deciding, or a 404: the page's existence is not advertised. */
async function operator(): Promise<string> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email || !isPlatformAdmin(email)) notFound();
  return email;
}

async function decide(work: () => Promise<string>): Promise<DecisionResult> {
  try {
    const message = await work();
    revalidatePath('/platform');
    return { ok: true, message };
  } catch (error) {
    if (error instanceof RequestRefused)
      return { ok: false, message: error.message };
    throw error;
  }
}

export async function approveAction(
  requestId: string,
  _prev: DecisionResult
): Promise<DecisionResult> {
  const email = await operator();
  return decide(async () => {
    const { organisation } = await approveRequest({
      requestId,
      decidedByEmail: email
    });
    return `${organisation.name} is set up. Its owner can sign in now.`;
  });
}

export async function createOrganisationAction(
  _prev: DecisionResult,
  formData: FormData
): Promise<DecisionResult> {
  const email = await operator();
  return decide(async () => {
    const owner = String(formData.get('ownerEmail') ?? '');
    const organisation = await createOrganisation({
      organisationName: String(formData.get('organisationName') ?? ''),
      entityName: String(formData.get('entityName') ?? ''),
      ownerEmail: owner,
      createdByEmail: email,
      sameNameConfirmed: formData.get('sameNameConfirmed') === 'on'
    });
    const ownerEmail = owner.trim().toLowerCase();
    // Nothing is sent to the owner, as an invitation sends nothing: whoever
    // set it up tells them.
    return ownerEmail === email.toLowerCase()
      ? `${organisation.name} is set up, with you as its owner. Switch to it from the organisation menu.`
      : `${organisation.name} is set up. Nothing has been sent to ${ownerEmail}: let them know to sign in at ${await requestOrigin()}/sign-in with that address, and they will find it there as its owner.`;
  });
}

export async function declineAction(
  requestId: string,
  _prev: DecisionResult,
  formData: FormData
): Promise<DecisionResult> {
  const email = await operator();
  return decide(async () => {
    const declined = await declineRequest({
      requestId,
      decidedByEmail: email,
      note: String(formData.get('note') ?? '')
    });
    return `Declined ${declined.organisationName}.`;
  });
}

/**
 * Send a test email to the platform administrators, and say what happened.
 * Only ever to that list, never to an address typed in, so it cannot be used
 * to send mail anywhere else.
 */
export async function sendTestEmailAction(): Promise<DecisionResult> {
  const email = await operator();
  const outcome = await alertPlatformAdmins(testEmail(email));
  log('info', 'email.test', {
    sent: outcome.sent,
    reason: outcome.sent ? null : outcome.reason
  });
  return describeTestOutcome(outcome, platformAdmins().length);
}

/** Extend a trial, convert it to a full account, or decline what it asked. */
export async function decideTrialAction(
  requestId: string,
  _prev: DecisionResult,
  formData: FormData
): Promise<DecisionResult> {
  const email = await operator();
  const decision = String(formData.get('decision') ?? '');
  try {
    if (decision === 'extend') {
      const days = Number(formData.get('days'));
      await decideTrialRequest({
        requestId,
        decidedByEmail: email,
        decision: 'extend',
        days
      });
      revalidatePath('/platform');
      return { ok: true, message: `Extended by ${days} days.` };
    }
    if (decision === 'convert') {
      await decideTrialRequest({
        requestId,
        decidedByEmail: email,
        decision: 'convert'
      });
      revalidatePath('/platform');
      return {
        ok: true,
        message:
          'Converted. It is a full account now, with nothing withheld and no end.'
      };
    }
    await decideTrialRequest({
      requestId,
      decidedByEmail: email,
      decision: 'decline',
      note: String(formData.get('note') ?? '')
    });
    revalidatePath('/platform');
    return { ok: true, message: 'Declined. They will see why.' };
  } catch (error) {
    if (error instanceof TrialRefused)
      return { ok: false, message: error.message };
    throw error;
  }
}

/**
 * Authorise a legal entity's people to be sent alert and action emails, or
 * withdraw it. Waivern's decision, so a platform administrator's alone.
 */
export async function setEntityEmailAction(
  entityId: string,
  authorised: boolean,
  _prev: DecisionResult
): Promise<DecisionResult> {
  const email = await operator();
  let entityName = '';
  const result = await refusable(async () => {
    ({ entityName } = await setEntityEmailAuthorisation({
      entityId,
      authorised,
      operatorEmail: email
    }));
  });
  if (!result?.ok) return result;
  revalidatePath('/platform');
  return {
    ok: true,
    message: authorised
      ? `Email is on for ${entityName}. Its people get what they have asked for on their profiles.`
      : `Email is off for ${entityName}.`
  };
}

/**
 * Give yourself a role in an organisation, to test or troubleshoot it. Your
 * own access only, written to that organisation's audit trail.
 */
export async function grantOwnRoleAction(
  organisationId: string,
  _prev: DecisionResult,
  formData: FormData
): Promise<DecisionResult> {
  const email = await operator();
  const role = String(formData.get('role') ?? '') as AppRole;
  if (!ROLES.includes(role)) return { ok: false, message: 'Choose a role.' };
  let granted: boolean;
  try {
    ({ granted } = await grantOperatorRole({
      organisationId,
      role,
      operatorEmail: email
    }));
  } catch (error) {
    if (error instanceof OperatorRefused)
      return { ok: false, message: error.message };
    if (error instanceof TrialRestricted)
      return {
        ok: false,
        message:
          'A trial is for one person, so nobody else can join it. Convert it to a full account first.'
      };
    throw error;
  }
  revalidatePath('/platform');
  return {
    ok: true,
    message: granted
      ? `You are now ${ROLE_LABEL[role]} there. Switch to it from the organisation menu.`
      : `You already held ${ROLE_LABEL[role]} there.`
  };
}

/** Remove a role you gave yourself. */
export async function revokeOwnRoleAction(
  organisationId: string,
  roleAssignmentId: string,
  _prev: DecisionResult
): Promise<DecisionResult> {
  const email = await operator();
  try {
    await revokeOperatorRole({
      organisationId,
      roleAssignmentId,
      operatorEmail: email
    });
  } catch (error) {
    if (error instanceof OperatorRefused)
      return { ok: false, message: error.message };
    if (error instanceof LastOwnerRemains)
      return {
        ok: false,
        message:
          'You are its only owner. Make somebody else an owner there first.'
      };
    throw error;
  }
  revalidatePath('/platform');
  return { ok: true, message: 'Removed.' };
}
