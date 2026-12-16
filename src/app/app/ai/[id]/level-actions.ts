'use server';

import { revalidatePath } from 'next/cache';

import { refusable, type EditResult } from '@/lib/edit-result';
import { requireCapability } from '@/lib/session';
import { setSystemLevel } from '@/services/ai-competence';
import { loadUseCase } from '@/services/ai-register';

/**
 * Raise one AI system above the organisation's competence level, or return it
 * to the organisation's. Whoever configures the AI risk workflow for its
 * entity decides, as they decide what its assessments ask.
 */
export async function setSystemLevelAction(
  useCaseId: string,
  _previous: EditResult,
  formData: FormData
): Promise<EditResult> {
  return refusable(async () => {
    const session = await requireCapability('record.read');
    const organisationId = session.membership.organisationId;
    const loaded = await loadUseCase(useCaseId, organisationId);
    if (!loaded) throw new Error('No such AI system.');
    const active = await requireCapability('workflow.configure', {
      entityId: loaded.useCase.entityId
    });
    await setSystemLevel({
      organisationId,
      useCaseId,
      to: String(formData.get('level') ?? '') || null,
      actor: {
        actorKind: 'user',
        actorUserId: active.userId,
        actorLabel: active.email
      }
    });
    revalidatePath(`/app/ai/${useCaseId}`);
    revalidatePath('/app/ai');
  });
}
