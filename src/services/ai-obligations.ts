import { and, asc, desc, eq, inArray } from 'drizzle-orm';

import { db, withOrganisation } from '@/db/client';
import {
  approvals,
  assessmentAnswers,
  assessments,
  entities,
  organisations,
  templates,
  templateVersions
} from '@/db/schema';
import { addMonths } from '@/lib/dates';
import { OBLIGATIONS_WHERE } from '@/lib/templates/library/ai-obligations';

import {
  installShippedWorkflows,
  shippedWorkflowsMissing
} from './approval-routing';
import { createAssessment } from './assessments';
import { installShippedTemplates, type Actor } from './templates';

/**
 * The organisation's legal and obligations check (control S2): an assessment
 * of kind `ai_obligations`, about the organisation rather than one system.
 */

const KIND = 'ai_obligations' as const;
const UNDER_WAY = ['draft', 'in_progress', 'returned', 'in_review'] as const;

/** How long an approved check counts for. The laws it names change yearly. */
const GOOD_FOR_MONTHS = 12;

export class ObligationsRefused extends Error {}

export type ObligationsCheck = {
  /** The one being worked on or waiting for approval. */
  open: {
    id: string;
    reference: string;
    status: string;
    entityId: string;
  } | null;
  /** The one approved most recently, and whether it still counts. */
  approved: {
    id: string;
    reference: string;
    entityId: string;
    reviewedBy: string | null;
    reviewedAt: Date;
    current: boolean;
  } | null;
  /** Whether the check being relied on, or else the open one, has people in the EU. */
  inEu: boolean;
  /** The entity a new one is recorded under. Null before any is added. */
  recordedUnder: string | null;
};

export async function obligationsCheck(
  organisationId: string,
  now = new Date()
): Promise<ObligationsCheck> {
  return withOrganisation(organisationId, async () => {
    const rows = await db
      .select({
        id: assessments.id,
        reference: assessments.reference,
        status: assessments.status,
        entityId: assessments.entityId,
        completedAt: assessments.completedAt
      })
      .from(assessments)
      .innerJoin(
        templateVersions,
        eq(templateVersions.id, assessments.templateVersionId)
      )
      .innerJoin(templates, eq(templates.id, templateVersions.templateId))
      .where(
        and(
          eq(assessments.organisationId, organisationId),
          eq(templates.kind, KIND),
          inArray(assessments.status, [...UNDER_WAY, 'approved'])
        )
      )
      .orderBy(desc(assessments.createdAt));

    const recordedUnder = await defaultEntity(organisationId);
    const open = rows.find((r) => r.status !== 'approved') ?? null;
    const latest = rows
      .flatMap((r) =>
        r.status === 'approved' && r.completedAt
          ? [{ ...r, completedAt: r.completedAt }]
          : []
      )
      .sort((a, b) => b.completedAt.getTime() - a.completedAt.getTime())
      .at(0);
    const reliedOn = latest ?? open;
    if (!reliedOn)
      return { open: null, approved: null, inEu: false, recordedUnder };

    const [[decision], [where]] = await Promise.all([
      latest
        ? db
            .select({ by: approvals.decidedByLabel })
            .from(approvals)
            .where(
              and(
                eq(approvals.assessmentId, latest.id),
                eq(approvals.status, 'approved')
              )
            )
            .orderBy(desc(approvals.position))
            .limit(1)
        : [],
      db
        .select({ value: assessmentAnswers.value })
        .from(assessmentAnswers)
        .where(
          and(
            eq(assessmentAnswers.assessmentId, reliedOn.id),
            eq(assessmentAnswers.questionKey, OBLIGATIONS_WHERE)
          )
        )
    ]);
    return {
      open: open && {
        id: open.id,
        reference: open.reference,
        status: open.status,
        entityId: open.entityId
      },
      approved: latest
        ? {
            id: latest.id,
            reference: latest.reference,
            entityId: latest.entityId,
            reviewedBy: decision?.by ?? null,
            reviewedAt: latest.completedAt,
            current:
              addMonths(latest.completedAt, GOOD_FOR_MONTHS).getTime() >
              now.getTime()
          }
        : null,
      inEu: Array.isArray(where?.value) && where.value.includes('eu'),
      recordedUnder
    };
  });
}

/** The published check to start from: Waivern's, before any copy of it. */
async function publishedCheck(organisationId: string) {
  return withOrganisation(organisationId, async () => {
    const [row] = await db
      .select({ versionId: templateVersions.id })
      .from(templates)
      .innerJoin(
        templateVersions,
        eq(templateVersions.templateId, templates.id)
      )
      .where(
        and(
          eq(templates.organisationId, organisationId),
          eq(templates.kind, KIND),
          eq(templateVersions.status, 'published')
        )
      )
      .orderBy(desc(templates.isSystem), asc(templates.createdAt))
      .limit(1);
    return row ?? null;
  });
}

/** The entity a check is recorded under: the default one, or the first. */
async function defaultEntity(organisationId: string) {
  const [entity] = await db
    .select({ id: entities.id })
    .from(entities)
    .where(eq(entities.organisationId, organisationId))
    .orderBy(desc(entities.isDefault), asc(entities.createdAt))
    .limit(1);
  return entity?.id ?? null;
}

/** The same, refused in words where there is none yet. */
export async function obligationsEntity(organisationId: string) {
  return withOrganisation(organisationId, async () => {
    const id = await defaultEntity(organisationId);
    if (!id)
      throw new ObligationsRefused(
        'Add your organisation as an entity first: the check is recorded under it.'
      );
    return id;
  });
}

/**
 * Start the check, or find the one already under way.
 *
 * An organisation set up before the check shipped has neither its template nor
 * its approval route. Both are added here when the person may add them,
 * because the guide sends people straight to this step; anybody else is told
 * who can.
 *
 * One transaction with the organisation locked, so two people starting it at
 * once end up on the same check rather than with one each.
 */
export async function startObligationsCheck(input: {
  organisationId: string;
  entityId: string;
  ownerId: string;
  /** Whether this person may publish this kind of template and set its route. */
  mayInstall: boolean;
  actor: Actor;
}): Promise<string> {
  return withOrganisation(input.organisationId, async () => {
    await db
      .select({ id: organisations.id })
      .from(organisations)
      .where(eq(organisations.id, input.organisationId))
      .for('update');
    const { open } = await obligationsCheck(input.organisationId);
    if (open) return open.id;

    let check = await publishedCheck(input.organisationId);
    const unrouted = (await shippedWorkflowsMissing(input.organisationId)).some(
      (w) => w.templateKind === KIND
    );
    if ((!check || unrouted) && !input.mayInstall)
      throw new ObligationsRefused(
        'The obligations check has not been added here yet. Ask an owner or an AI governance lead to start it.'
      );
    const adding = {
      organisationId: input.organisationId,
      kinds: [KIND],
      actor: input.actor
    };
    if (unrouted) await installShippedWorkflows(adding);
    if (!check) {
      await installShippedTemplates(adding);
      check = await publishedCheck(input.organisationId);
    }
    if (!check)
      throw new ObligationsRefused(
        'The obligations check is not published. Publish it under Assessment templates, then start it.'
      );

    const created = await createAssessment({
      organisationId: input.organisationId,
      entityId: input.entityId,
      templateVersionId: check.versionId,
      title: `AI obligations check ${new Date().getUTCFullYear()}`,
      ownerId: input.ownerId,
      actor: input.actor
    });
    return created.id;
  });
}
