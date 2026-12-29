'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { and, eq } from 'drizzle-orm';

import { db, scoped } from '@/db/client';
import {
  aiUseCases,
  cyberScopes,
  entities,
  suppliers,
  templates,
  templateVersions
} from '@/db/schema';
import { KINDS_FOR, type AssessableSubject } from '@/lib/assessment-subjects';
import { refusable, type EditResult } from '@/lib/edit-result';
import { canForKind } from '@/lib/rbac';
import { requireCapability } from '@/lib/session';
import {
  obligationsEntity,
  startObligationsCheck
} from '@/services/ai-obligations';
import { createAssessment } from '@/services/assessments';

export async function startAssessment(formData: FormData) {
  const templateVersionId = String(formData.get('templateVersionId') ?? '');
  const entityId = String(formData.get('entityId') ?? '');
  const title = String(formData.get('title') ?? '').trim();
  if (!templateVersionId || !entityId || !title) return;

  const active = await requireCapability('assessment.create', { entityId });

  // The entity must belong to the caller's organisation. Without this, a valid
  // capability check still lets a crafted form point at another tenant's entity.
  const [entity] = await scoped(active.membership.organisationId, () =>
    db
      .select()
      .from(entities)
      .where(
        and(
          eq(entities.id, entityId),
          eq(entities.organisationId, active.membership.organisationId)
        )
      )
  );
  if (!entity) throw new Error('No such entity');

  const [version] = await scoped(active.membership.organisationId, () =>
    db
      .select({ v: templateVersions })
      .from(templateVersions)
      .innerJoin(templates, eq(templates.id, templateVersions.templateId))
      .where(
        and(
          eq(templateVersions.id, templateVersionId),
          eq(templates.organisationId, active.membership.organisationId)
        )
      )
  );
  if (!version) throw new Error('No such template');

  const assessment = await createAssessment({
    organisationId: active.membership.organisationId,
    entityId,
    templateVersionId,
    title,
    ownerId: active.userId,
    actor: {
      actorKind: 'user',
      actorUserId: active.userId,
      actorLabel: active.email
    }
  });

  revalidatePath('/app/assessments');
  redirect(`/app/assessments/${assessment.id}`);
}

/**
 * Start an assessment about one record — an AI system, a supplier — so the
 * record's register can read back what it concludes.
 *
 * The subject decides the entity: an AI system's own, a Cyber Essentials
 * scope's home entity, or for a supplier, which belongs to the whole
 * organisation, the default entity.
 */
export async function startAssessmentFor(
  subjectType: AssessableSubject,
  subjectId: string,
  formData: FormData
) {
  const session = await requireCapability('assessment.create');
  const org = session.membership.organisationId;
  const templateVersionId = String(formData.get('templateVersionId') ?? '');

  let entityId: string;
  let name: string;
  if (subjectType === 'ai_use_case') {
    const [row] = await scoped(org, () =>
      db
        .select()
        .from(aiUseCases)
        .where(
          and(eq(aiUseCases.id, subjectId), eq(aiUseCases.organisationId, org))
        )
    );
    if (!row) throw new Error('No such AI system');
    entityId = row.entityId;
    name = row.name;
  } else if (subjectType === 'cyber_scope') {
    // Readiness belongs with the scope, in its home entity (decision 9).
    const [row] = await scoped(org, () =>
      db
        .select()
        .from(cyberScopes)
        .where(
          and(
            eq(cyberScopes.id, subjectId),
            eq(cyberScopes.organisationId, org)
          )
        )
    );
    if (!row) throw new Error('No such Cyber Essentials scope');
    entityId = row.entityId;
    name = `${row.reference} ${row.name}`;
  } else {
    const [row] = await scoped(org, () =>
      db
        .select()
        .from(suppliers)
        .where(
          and(eq(suppliers.id, subjectId), eq(suppliers.organisationId, org))
        )
    );
    if (!row) throw new Error('No such supplier');
    const [home] = await scoped(org, () =>
      db
        .select()
        .from(entities)
        .where(
          and(eq(entities.organisationId, org), eq(entities.isDefault, true))
        )
    );
    if (!home) throw new Error('The organisation has no default entity');
    entityId = home.id;
    name = row.name;
  }

  const active = await requireCapability('assessment.create', { entityId });

  const [version] = await scoped(org, () =>
    db
      .select({ kind: templates.kind, templateName: templates.name })
      .from(templateVersions)
      .innerJoin(templates, eq(templates.id, templateVersions.templateId))
      .where(
        and(
          eq(templateVersions.id, templateVersionId),
          eq(templates.organisationId, org)
        )
      )
  );
  if (!version || !KINDS_FOR[subjectType].includes(version.kind)) {
    throw new Error('That template does not fit this record');
  }

  const assessment = await createAssessment({
    organisationId: org,
    entityId,
    templateVersionId,
    title: `${version.templateName}: ${name}`,
    ownerId: active.userId,
    subjectType,
    subjectId,
    actor: {
      actorKind: 'user',
      actorUserId: active.userId,
      actorLabel: active.email
    }
  });

  revalidatePath('/app/assessments');
  redirect(`/app/assessments/${assessment.id}`);
}

/** Start the AI obligations check, or open the one already under way. */
export async function startObligationsCheckAction(
  _prev: EditResult
): Promise<EditResult> {
  return refusable(async () => {
    const session = await requireCapability('assessment.create');
    const organisationId = session.membership.organisationId;
    const entityId = await obligationsEntity(organisationId);
    const active = await requireCapability('assessment.create', { entityId });
    const grants = active.membership.grants;
    const id = await startObligationsCheck({
      organisationId,
      entityId,
      ownerId: active.userId,
      mayInstall:
        canForKind(grants, 'template.publish', 'ai_obligations') &&
        canForKind(grants, 'workflow.configure', 'ai_obligations'),
      actor: {
        actorKind: 'user',
        actorUserId: active.userId,
        actorLabel: active.email
      }
    });
    revalidatePath('/app/assessments');
    redirect(`/app/assessments/${id}`);
  });
}
