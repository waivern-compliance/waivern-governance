import { and, asc, desc, eq, inArray, notExists, sql } from 'drizzle-orm';

import { db, withOrganisation } from '@/db/client';
import {
  approvals,
  assessmentAnswers,
  assessmentRevisions,
  assessments,
  cyberScopes,
  entities,
  suppliers,
  templates,
  templateVersions,
  users
} from '@/db/schema';
import { SUBJECT_REQUIRED } from '@/lib/assessment-subjects';
import { appendAuditEvent } from '@/lib/audit';
import { editionAnswered } from '@/lib/cyber-essentials/readiness';
import type { DataProtectionLaw } from '@/lib/dpa2018/applies';
import { nextReference } from '@/lib/references';
import {
  checkForSubmission,
  problemWith,
  validateAnswer,
  type AnswerProblem
} from '@/lib/templates/answers';
import {
  countriesUnder,
  OBLIGATIONS_WHERE
} from '@/lib/templates/library/ai-obligations';
import {
  evaluate,
  questionsOf,
  type Answers,
  type AnswerValue
} from '@/lib/templates/logic';
import type { TemplateDefinition } from '@/lib/templates/schema';
import { score } from '@/lib/templates/scoring';

import type { Actor } from './templates';
import {
  assertEntityIn,
  assertMemberOf,
  assertRecordIn
} from './tenancy-guards';

/** Statuses in which answers may still be changed. */
const EDITABLE = ['draft', 'in_progress', 'returned'] as const;

const REFERENCE_PREFIX: Record<string, string> = {
  dpia: 'DPIA',
  tra: 'TRA',
  tia: 'TIA',
  ai_risk: 'AIRA',
  screening: 'SCR',
  supplier_record: 'TPR',
  eia: 'EIA',
  breach: 'BR',
  cyber_essentials: 'CER',
  ai_obligations: 'AIO',
  custom: 'ASMT'
};

/** The prefix of an assessment's reference, by its template's kind. */
export const referencePrefixFor = (kind: string) =>
  REFERENCE_PREFIX[kind] ?? 'ASMT';

export class AssessmentNotEditable extends Error {
  constructor(status: string, imported = false) {
    super(
      imported
        ? "An assessment imported from another platform is read only: its questions were that platform's. Start a reassessment here instead."
        : `An assessment with status "${status}" cannot be edited`
    );
  }
}

export class AnswersRejected extends Error {
  constructor(readonly problems: AnswerProblem[]) {
    // Worded for the person whose answers they were (`problemWith`): the
    // question keys mean nothing to them.
    super(`Not saved. ${problems.map((p) => p.message).join('. ')}.`);
  }
}

export class SubmissionIncomplete extends Error {
  constructor(
    readonly missing: AnswerProblem[],
    readonly invalid: AnswerProblem[]
  ) {
    // What is wrong with each answer, not just which ones: a list of keys left
    // people unable to tell what would be accepted.
    super(
      `Not ready to submit. ${[...missing, ...invalid]
        .map((p) => p.message)
        .join('. ')}.`
    );
  }
}

/**
 * What a new assessment starts with already answered: for the AI obligations
 * check, the countries whose data protection law its entity is under. A
 * starting point to correct, never the answer: customers may be elsewhere.
 */
async function startingAnswers(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  kind: string,
  definition: TemplateDefinition,
  entityId: string
): Promise<Answers> {
  if (kind !== 'ai_obligations') return {};
  // A copy the organisation has rewritten may no longer ask it.
  const asked = definition.schema.sections.some((s) =>
    s.questions.some((q) => q.key === OBLIGATIONS_WHERE)
  );
  if (!asked) return {};
  const [entity] = await tx
    .select({
      dataProtectionLaw: entities.dataProtectionLaw,
      dataProtectionLawApplies: entities.dataProtectionLawApplies
    })
    .from(entities)
    .where(eq(entities.id, entityId));
  const countries = entity ? countriesUnder(entity) : [];
  return countries.length > 0 ? { [OBLIGATIONS_WHERE]: countries } : {};
}

export async function createAssessment(input: {
  organisationId: string;
  entityId: string;
  templateVersionId: string;
  title: string;
  subjectType?: (typeof assessments.$inferInsert)['subjectType'];
  subjectId?: string;
  ownerId?: string;
  dueAt?: Date;
  supersedesId?: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, async () => {
    return db.transaction(async (tx) => {
      const [version] = await tx
        .select({ version: templateVersions, template: templates })
        .from(templateVersions)
        .innerJoin(templates, eq(templates.id, templateVersions.templateId))
        .where(eq(templateVersions.id, input.templateVersionId));

      if (!version) throw new Error('No such template version');
      if (version.version.status !== 'published') {
        // Starting work against a draft would mean the questions could change
        // underneath the person answering them.
        throw new Error(
          'Assessments can only be started from a published template version'
        );
      }
      if (version.template.organisationId !== input.organisationId) {
        throw new Error('That template belongs to a different organisation');
      }
      const needs = SUBJECT_REQUIRED[version.template.kind];
      if (needs && (input.subjectType !== needs || !input.subjectId)) {
        throw new Error(
          'An assessment of this kind is started from the record it is about'
        );
      }
      await assertEntityIn(input.organisationId, input.entityId, tx);
      if (input.subjectType && input.subjectId) {
        await assertRecordIn(
          input.organisationId,
          input.subjectType,
          input.subjectId,
          tx
        );
      }
      if (input.subjectType === 'cyber_scope' && input.subjectId) {
        // Requirement codes carry over between editions while what they ask
        // changes, so answers given for one edition say nothing about another.
        const [scope] = await tx
          .select({ edition: cyberScopes.edition })
          .from(cyberScopes)
          .where(eq(cyberScopes.id, input.subjectId));
        const answered = editionAnswered(version.version.definition);
        if (scope && answered !== scope.edition) {
          throw new Error(
            answered
              ? `This template asks against requirements ${answered}, and the scope is prepared against ${scope.edition}. Use a template for ${scope.edition}, or change the scope's edition.`
              : 'This template does not ask against a Cyber Essentials edition.'
          );
        }
      }
      if (input.ownerId)
        await assertMemberOf(input.organisationId, input.ownerId, tx);
      if (input.supersedesId)
        await assertRecordIn(
          input.organisationId,
          'assessment',
          input.supersedesId,
          tx
        );

      const reference = await nextReference(
        tx,
        input.organisationId,
        referencePrefixFor(version.template.kind),
        new Date().getUTCFullYear()
      );

      const [assessment] = await tx
        .insert(assessments)
        .values({
          organisationId: input.organisationId,
          entityId: input.entityId,
          templateVersionId: input.templateVersionId,
          reference,
          title: input.title,
          subjectType: input.subjectType,
          subjectId: input.subjectId,
          ownerId: input.ownerId,
          dueAt: input.dueAt,
          supersedesId: input.supersedesId,
          status: 'draft'
        })
        .returning();
      const prefilled = await startingAnswers(
        tx,
        version.template.kind,
        version.version.definition,
        input.entityId
      );
      if (Object.keys(prefilled).length > 0)
        await tx.insert(assessmentAnswers).values(
          Object.entries(prefilled).map(([questionKey, value]) => ({
            assessmentId: assessment.id,
            questionKey,
            value,
            answeredByLabel: "Taken from the entity's data protection law"
          }))
        );

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'assessment.created',
        subjectType: 'assessment',
        subjectId: assessment.id,
        entityId: input.entityId,
        after: {
          reference,
          title: assessment.title,
          template: version.template.name,
          templateVersion: version.version.version,
          ...(Object.keys(prefilled).length > 0 ? { prefilled } : {})
        }
      });

      return assessment;
    });
  });
}

export type LoadedAssessment = {
  assessment: typeof assessments.$inferSelect;
  /** The law its entity is under, which decides the articles shown beside questions. */
  entityLaw: DataProtectionLaw;
  definition: (typeof templateVersions.$inferSelect)['definition'];
  templateName: string;
  templateKind: string;
  answers: Answers;
  answerMeta: Record<string, { by: string; at: Date }>;
};

/** An assessment with its frozen questions and current answers. */
export async function loadAssessment(
  assessmentId: string,
  organisationId: string
): Promise<LoadedAssessment | null> {
  return withOrganisation(organisationId, async () => {
    const [row] = await db
      .select({
        assessment: assessments,
        version: templateVersions,
        template: templates,
        entityLaw: entities.dataProtectionLaw
      })
      .from(assessments)
      .innerJoin(
        templateVersions,
        eq(templateVersions.id, assessments.templateVersionId)
      )
      .innerJoin(templates, eq(templates.id, templateVersions.templateId))
      .innerJoin(entities, eq(entities.id, assessments.entityId))
      .where(
        and(
          eq(assessments.id, assessmentId),
          eq(assessments.organisationId, organisationId)
        )
      );
    if (!row) return null;

    const stored = await db
      .select()
      .from(assessmentAnswers)
      .where(eq(assessmentAnswers.assessmentId, assessmentId));

    const answers: Answers = {};
    const answerMeta: Record<string, { by: string; at: Date }> = {};
    for (const a of stored) {
      answers[a.questionKey] = a.value;
      answerMeta[a.questionKey] = { by: a.answeredByLabel, at: a.answeredAt };
    }

    return {
      assessment: row.assessment,
      entityLaw: row.entityLaw,
      definition: row.version.definition,
      templateName: row.template.name,
      templateKind: row.template.kind,
      answers,
      answerMeta
    };
  });
}

/**
 * Write a batch of answers.
 *
 * `allowedSection` confines the write to one section, which is how a contributor
 * link is enforced: the scope is checked here, at the write, rather than only
 * being reflected in what the page chose to render.
 */
export async function saveAnswers(input: {
  assessmentId: string;
  organisationId: string;
  answers: Record<string, AnswerValue>;
  allowedSection?: string | null;
  /** Through a contributor link, which may not answer the organisation's own sections. */
  byContributor?: boolean;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, async () => {
    const loaded = await loadAssessment(
      input.assessmentId,
      input.organisationId
    );
    if (!loaded) throw new Error('No such assessment');
    // Imported ones never take answers here, whatever their status.
    if (loaded.assessment.importSourceId)
      throw new AssessmentNotEditable(loaded.assessment.status, true);
    if (
      !EDITABLE.includes(loaded.assessment.status as (typeof EDITABLE)[number])
    ) {
      throw new AssessmentNotEditable(loaded.assessment.status);
    }

    const schema = loaded.definition.schema;
    const index = new Map(
      questionsOf(schema).map(({ question, section }) => [
        question.key,
        { question, section }
      ])
    );

    const problems: AnswerProblem[] = [];
    for (const key of Object.keys(input.answers)) {
      const entry = index.get(key);
      if (!entry) {
        problems.push({
          questionKey: key,
          message: `'${key}' is not a question in this template`
        });
        continue;
      }
      if (input.allowedSection && entry.section.key !== input.allowedSection) {
        problems.push(
          problemWith(
            entry.question,
            'outside the section you were asked about'
          )
        );
      } else if (input.byContributor && entry.section.organisationOnly) {
        problems.push(
          problemWith(
            entry.question,
            'this section is for the organisation to answer'
          )
        );
      }
    }
    if (problems.length) throw new AnswersRejected(problems);

    // Visibility is judged against the merged state, because a batch can both set
    // a trigger and answer what it reveals.
    const merged: Answers = { ...loaded.answers, ...input.answers };
    const evaluation = evaluate(schema, merged);

    const shapeProblems: AnswerProblem[] = [];
    for (const [key, value] of Object.entries(input.answers)) {
      const entry = index.get(key)!;
      if (!evaluation.questions[key]?.visible) {
        shapeProblems.push(
          problemWith(
            entry.question,
            'this question is not currently being asked'
          )
        );
        continue;
      }
      const problem = validateAnswer(entry.question, value);
      if (problem)
        shapeProblems.push(problemWith(entry.question, problem.message));
    }
    if (shapeProblems.length) throw new AnswersRejected(shapeProblems);

    const now = new Date();

    return db.transaction(async (tx) => {
      for (const [key, value] of Object.entries(input.answers)) {
        await tx
          .insert(assessmentAnswers)
          .values({
            assessmentId: input.assessmentId,
            questionKey: key,
            value,
            answeredByUserId: input.actor.actorUserId ?? null,
            answeredByLabel: input.actor.actorLabel,
            answeredAt: now
          })
          .onConflictDoUpdate({
            target: [
              assessmentAnswers.assessmentId,
              assessmentAnswers.questionKey
            ],
            set: {
              value,
              answeredByUserId: input.actor.actorUserId ?? null,
              answeredByLabel: input.actor.actorLabel,
              answeredAt: now
            }
          });
      }

      const nextStatus =
        loaded.assessment.status === 'draft'
          ? 'in_progress'
          : loaded.assessment.status;
      await tx
        .update(assessments)
        .set({ updatedAt: now, status: nextStatus })
        .where(eq(assessments.id, input.assessmentId));

      // One event per batch rather than per field. A per-keystroke audit trail is
      // unreadable, and an unreadable trail is not evidence of anything.
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'assessment.answers_saved',
        subjectType: 'assessment',
        subjectId: input.assessmentId,
        entityId: loaded.assessment.entityId,
        after: {
          questions: Object.keys(input.answers).sort(),
          values: input.answers
        },
        metadata: input.allowedSection ? { section: input.allowedSection } : {}
      });

      return { saved: Object.keys(input.answers).length, evaluation };
    });
  });
}

/**
 * Submit for review.
 *
 * Everything that decides the outcome is recomputed here from the stored
 * answers rather than trusted from the client: visibility, completeness and the
 * score. A submission is the moment the record starts being relied on.
 */
export async function submitAssessment(input: {
  assessmentId: string;
  organisationId: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, async () => {
    const loaded = await loadAssessment(
      input.assessmentId,
      input.organisationId
    );
    if (!loaded) throw new Error('No such assessment');
    // Imported ones never take answers here, whatever their status.
    if (loaded.assessment.importSourceId)
      throw new AssessmentNotEditable(loaded.assessment.status, true);
    if (
      !EDITABLE.includes(loaded.assessment.status as (typeof EDITABLE)[number])
    ) {
      throw new AssessmentNotEditable(loaded.assessment.status);
    }

    const { schema, scoring } = loaded.definition;
    const check = checkForSubmission(schema, loaded.answers);
    if (!check.ready)
      throw new SubmissionIncomplete(check.missing, check.invalid);

    const scored = score(scoring, schema, loaded.answers, check.evaluation);
    const now = new Date();

    return db.transaction(async (tx) => {
      const [{ revision }] = await tx
        .select({
          revision: sql<number>`coalesce(max(${assessmentRevisions.revision}), 0) + 1`
        })
        .from(assessmentRevisions)
        .where(eq(assessmentRevisions.assessmentId, input.assessmentId));

      await tx.insert(assessmentRevisions).values({
        assessmentId: input.assessmentId,
        revision: Number(revision),
        reason: 'submitted',
        answers: loaded.answers as Record<string, AnswerValue>,
        evaluation: check.evaluation,
        score: scored,
        createdByUserId: input.actor.actorUserId ?? null,
        createdByLabel: input.actor.actorLabel,
        createdAt: now
      });

      const [updated] = await tx
        .update(assessments)
        .set({
          status: 'in_review',
          submittedAt: now,
          updatedAt: now,
          scoreValue: scored.scored ? scored.score : null,
          scoreBand: scored.scored ? scored.band.label : null,
          scoreTier: scored.scored ? scored.band.tier : null
        })
        .where(eq(assessments.id, input.assessmentId))
        .returning();

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'assessment.submitted',
        subjectType: 'assessment',
        subjectId: input.assessmentId,
        entityId: loaded.assessment.entityId,
        before: { status: loaded.assessment.status },
        after: {
          status: 'in_review',
          revision: Number(revision),
          score: scored.scored
            ? {
                value: scored.score,
                band: scored.band.label,
                tier: scored.band.tier
              }
            : null
        }
      });

      return { assessment: updated, revision: Number(revision), score: scored };
    });
  });
}

/** Send a submitted assessment back for more work, with a reason. */
export async function returnAssessment(input: {
  assessmentId: string;
  organisationId: string;
  reason: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, async () => {
    if (!input.reason.trim()) {
      // Returning work without saying why wastes the next person's time and is
      // the most common reason these loops go round more than once.
      throw new Error('A reason is required when returning an assessment');
    }

    const loaded = await loadAssessment(
      input.assessmentId,
      input.organisationId
    );
    if (!loaded) throw new Error('No such assessment');
    if (loaded.assessment.status !== 'in_review') {
      throw new Error('Only an assessment in review can be returned');
    }

    const now = new Date();
    return db.transaction(async (tx) => {
      const [{ revision }] = await tx
        .select({
          revision: sql<number>`coalesce(max(${assessmentRevisions.revision}), 0) + 1`
        })
        .from(assessmentRevisions)
        .where(eq(assessmentRevisions.assessmentId, input.assessmentId));

      await tx.insert(assessmentRevisions).values({
        assessmentId: input.assessmentId,
        revision: Number(revision),
        reason: 'returned',
        answers: loaded.answers as Record<string, AnswerValue>,
        evaluation: evaluate(loaded.definition.schema, loaded.answers),
        score: null,
        createdByUserId: input.actor.actorUserId ?? null,
        createdByLabel: input.actor.actorLabel,
        createdAt: now
      });

      const [updated] = await tx
        .update(assessments)
        .set({ status: 'returned', updatedAt: now })
        .where(eq(assessments.id, input.assessmentId))
        .returning();

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'assessment.returned',
        subjectType: 'assessment',
        subjectId: input.assessmentId,
        entityId: loaded.assessment.entityId,
        before: { status: 'in_review' },
        after: { status: 'returned', reason: input.reason }
      });

      return updated;
    });
  });
}

export async function listAssessments(
  organisationId: string,
  entityIds: string[] | null
) {
  return withOrganisation(organisationId, async () => {
    return db
      .select({ assessment: assessments, templateName: templates.name })
      .from(assessments)
      .innerJoin(
        templateVersions,
        eq(templateVersions.id, assessments.templateVersionId)
      )
      .innerJoin(templates, eq(templates.id, templateVersions.templateId))
      .where(
        entityIds === null
          ? eq(assessments.organisationId, organisationId)
          : and(
              eq(assessments.organisationId, organisationId),
              inArray(assessments.entityId, entityIds)
            )
      )
      .orderBy(desc(assessments.updatedAt));
  });
}

export async function assessmentHistory(assessmentId: string) {
  return db
    .select()
    .from(assessmentRevisions)
    .where(eq(assessmentRevisions.assessmentId, assessmentId))
    .orderBy(asc(assessmentRevisions.revision));
}

/**
 * Approved assessments and when they come round again.
 *
 * Scoped to what the viewer may read rather than to what is assigned to them,
 * which is the point: an overdue review is an organisational exposure, not one
 * person's task. An administrator with organisation-wide read sees every one,
 * including those belonging to colleagues who have not acted.
 */
export async function reviewSchedule(
  organisationId: string,
  entityIds: string[] | null,
  now = new Date()
) {
  return withOrganisation(organisationId, async () => {
    const scope =
      entityIds === null
        ? and(
            eq(assessments.organisationId, organisationId),
            eq(assessments.status, 'approved')
          )
        : and(
            eq(assessments.organisationId, organisationId),
            eq(assessments.status, 'approved'),
            inArray(assessments.entityId, entityIds)
          );

    const rows = await db
      .select({
        assessment: assessments,
        entityName: entities.name,
        templateName: templates.name,
        kind: templates.kind,
        ownerEmail: users.email
      })
      .from(assessments)
      .innerJoin(entities, eq(entities.id, assessments.entityId))
      .innerJoin(
        templateVersions,
        eq(templateVersions.id, assessments.templateVersionId)
      )
      .innerJoin(templates, eq(templates.id, templateVersions.templateId))
      .leftJoin(users, eq(users.id, assessments.ownerId))
      .where(
        and(
          scope,
          // A supplier's current review is listed with the suppliers, by its
          // tier's cycle, rather than here as well.
          notExists(
            db
              .select({ id: suppliers.id })
              .from(suppliers)
              .where(eq(suppliers.reviewAssessmentId, assessments.id))
          )
        )
      )
      .orderBy(asc(assessments.reviewDueAt));

    // Who signed each one off. Shown because a reassessment needs them back, and
    // "who approved this" is otherwise a question requiring somebody to dig.
    const ids = rows.map((r) => r.assessment.id);
    const signatories = ids.length
      ? await db
          .select({
            assessmentId: approvals.assessmentId,
            name: approvals.name,
            label: approvals.decidedByLabel,
            decidedAt: approvals.decidedAt
          })
          .from(approvals)
          .where(
            and(
              inArray(approvals.assessmentId, ids),
              eq(approvals.status, 'approved')
            )
          )
          .orderBy(asc(approvals.position))
      : [];

    const byAssessment = new Map<string, typeof signatories>();
    for (const s of signatories) {
      const list = byAssessment.get(s.assessmentId) ?? [];
      list.push(s);
      byAssessment.set(s.assessmentId, list);
    }

    const items = rows.map((r) => {
      const due = r.assessment.reviewDueAt;
      const days = due
        ? Math.floor((due.getTime() - now.getTime()) / 86_400_000)
        : null;
      return {
        ...r,
        approvedBy: byAssessment.get(r.assessment.id) ?? [],
        daysUntilDue: days,
        state:
          due === null
            ? ('unscheduled' as const)
            : days! < 0
              ? ('overdue' as const)
              : days! <= 60
                ? ('due_soon' as const)
                : ('scheduled' as const)
      };
    });

    return {
      overdue: items.filter((i) => i.state === 'overdue'),
      dueSoon: items.filter((i) => i.state === 'due_soon'),
      scheduled: items.filter((i) => i.state === 'scheduled'),
      /**
       * Approved with no review date. Either the template declares no cycle, or
       * it was approved before this existed — worth showing rather than hiding,
       * since an assessment nobody will revisit looks identical to one nobody
       * needs to.
       */
      unscheduled: items.filter((i) => i.state === 'unscheduled')
    };
  });
}
