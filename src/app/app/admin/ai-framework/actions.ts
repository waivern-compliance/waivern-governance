'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { isAiFramework } from '@/lib/ai-frameworks';
import { isCompetenceLevel } from '@/lib/ai-frameworks/levels/levels';
import { mayChooseAiFramework, mayChooseNistEdition } from '@/lib/rbac';
import { NotPermitted, requireCapability } from '@/lib/session';
import {
  CompetenceRefused,
  confirmCompetenceLevel,
  setCompetenceLevel,
  setEscalationDeclarations
} from '@/services/ai-competence';
import {
  FrameworkSwitchRefused,
  switchAiFramework
} from '@/services/ai-framework-switch';
import { NistEditionRefused, setNistEdition } from '@/services/nist-edition';

import type { AdminResult } from '../actions';

export async function switchAiFrameworkAction(
  to: string,
  _prev: AdminResult
): Promise<AdminResult> {
  const active = await requireCapability('workflow.configure');
  if (!mayChooseAiFramework(active.membership.grants))
    throw new NotPermitted('workflow.configure');
  if (!isAiFramework(to)) return { ok: false, message: 'Choose a framework.' };

  let done;
  try {
    done = await switchAiFramework({
      organisationId: active.membership.organisationId,
      to,
      actor: {
        actorKind: 'user',
        actorUserId: active.userId,
        actorLabel: active.email
      }
    });
  } catch (error) {
    if (error instanceof FrameworkSwitchRefused)
      return { ok: false, message: error.message };
    throw error;
  }
  revalidatePath('/app', 'layout');
  // Back to the page without a preview, which now has nothing to compare;
  // the outcome travels in the address so the page can say what happened.
  const outcome = new URLSearchParams({
    switched: to,
    refiled: String(done.refiled),
    proposed: String(done.appetiteProposed.length),
    installed: String(done.installed.length)
  });
  redirect(`/app/admin/ai-framework?${outcome}`);
}

/** Switch the SI RMF 2.0 draft features on or off. */
export async function setNistEditionAction(
  to: string,
  _prev: AdminResult
): Promise<AdminResult> {
  const active = await requireCapability('workflow.configure');
  if (!mayChooseNistEdition(active.membership.grants))
    throw new NotPermitted('workflow.configure');
  try {
    await setNistEdition({
      organisationId: active.membership.organisationId,
      to,
      actor: actorOf(active)
    });
  } catch (error) {
    if (error instanceof NistEditionRefused)
      return { ok: false, message: error.message };
    throw error;
  }
  revalidatePath('/app', 'layout');
  redirect(
    `/app/admin/ai-framework?${new URLSearchParams({ editionSet: to })}#edition`
  );
}

export async function setCompetenceLevelAction(
  to: string,
  _prev: AdminResult
): Promise<AdminResult> {
  const active = await requireCapability('workflow.configure');
  if (!mayChooseAiFramework(active.membership.grants))
    throw new NotPermitted('workflow.configure');
  if (!isCompetenceLevel(to)) return { ok: false, message: 'Choose a level.' };

  try {
    await setCompetenceLevel({
      organisationId: active.membership.organisationId,
      to,
      actor: actorOf(active)
    });
  } catch (error) {
    if (error instanceof CompetenceRefused)
      return { ok: false, message: error.message };
    throw error;
  }
  revalidatePath('/app', 'layout');
  redirect(
    `/app/admin/ai-framework?${new URLSearchParams({ levelSet: to })}#level`
  );
}

/** Stay at the level the organisation is at, as a decision rather than a default. */
export async function confirmCompetenceLevelAction(
  shown: string,
  _prev: AdminResult
): Promise<AdminResult> {
  const active = await requireCapability('workflow.configure');
  if (!mayChooseAiFramework(active.membership.grants))
    throw new NotPermitted('workflow.configure');
  let level: string;
  try {
    level = await confirmCompetenceLevel({
      organisationId: active.membership.organisationId,
      level: shown,
      actor: actorOf(active)
    });
  } catch (error) {
    if (error instanceof CompetenceRefused)
      return { ok: false, message: error.message };
    throw error;
  }
  revalidatePath('/app', 'layout');
  redirect(
    `/app/admin/ai-framework?${new URLSearchParams({ levelKept: level })}#level`
  );
}

export async function setEscalationDeclarationsAction(
  _prev: AdminResult,
  formData: FormData
): Promise<AdminResult> {
  const active = await requireCapability('workflow.configure');
  if (!mayChooseAiFramework(active.membership.grants))
    throw new NotPermitted('workflow.configure');
  const declared = formData.getAll('declared').map(String);
  const { changed } = await setEscalationDeclarations({
    organisationId: active.membership.organisationId,
    declared,
    actor: actorOf(active)
  });
  revalidatePath('/app', 'layout');
  return {
    ok: true,
    message: changed
      ? 'Answers saved. The triggers above now reflect them.'
      : 'No change to the answers. A level is saved with its own button above.'
  };
}

function actorOf(active: { userId: string; email: string }) {
  return {
    actorKind: 'user' as const,
    actorUserId: active.userId,
    actorLabel: active.email
  };
}
