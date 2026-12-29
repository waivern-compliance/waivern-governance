import {
  and,
  count,
  countDistinct,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  notExists,
  or,
  sql
} from 'drizzle-orm';

import { db, withOrganisation } from '@/db/client';
import {
  aiIncidents,
  aiUseCaseRequests,
  aiUseCases,
  assessments,
  auditEvents,
  dpas,
  entities,
  frameworkProfileItems,
  memberships,
  organisations,
  processingActivities,
  riskAppetites,
  roleAssignments,
  suppliers,
  tasks,
  templates,
  templateVersions
} from '@/db/schema';
import {
  AI_LITERACY_NOTE,
  PROGRAMME_STEPS,
  type Programme,
  type Stage,
  type Step
} from '@/lib/guidance/steps';
import { can, canInScope, type Grant } from '@/lib/rbac';
import { requireSession } from '@/lib/session';

import { escalationStatus, LEVEL_DECISIONS } from './ai-competence';
import { competenceLevelOf, nistEditionOf } from './ai-framework';
import { OPEN as OPEN_INCIDENTS } from './ai-incidents';
import { obligationsCheck } from './ai-obligations';
import { frameworksRead } from './ai-profile';
import { listRegister, type Gap } from './ai-register';
import {
  aiUsePolicies,
  aiUsePolicyGaps,
  peopleWithoutAiUsePolicy,
  policyBriefings
} from './policies';
import { programmeScope, type ProgrammeScope } from './programme-scope';
import { EXPIRING_WITHIN_DAYS } from './third-party';
import { OPEN_TASK } from './workflow';

/**
 * The guide, and how far through it this organisation actually is.
 *
 * Progress is measured, never remembered. A checklist that stores its own
 * ticks tells you what somebody clicked; this reads the registers, so it tells
 * you what exists. That matters because the people this is for are precisely
 * the people who cannot tell whether a step is really finished — and a guide
 * that congratulates them for a box they ticked would be worse than none.
 */

export type Mode = 'off' | Stage;

/**
 * Where a step's button goes, and what it says: a screen, or, for the
 * obligations check, starting one.
 */
export type StepButton =
  { label: string; href: string } | { label: string; start: 'ai-obligations' };

/** Who the guide is for, so that it offers them only what they may use. */
export type GuidanceViewer = { userId: string; grants: readonly Grant[] };

export type StepState = Step & {
  done: boolean;
  button: StepButton;
  /** Said instead of the button, to somebody it would only refuse. */
  ask?: string;
  /** Something true of this organisation that bears on the step. */
  note?: string;
  /** What was counted, said in the words of the step rather than as a number. */
  measure: string;
};

export type Guidance = {
  /** Whose steps these are: the privacy programme's, or AI governance alone. */
  programme: Programme;
  /** Whether to show each step's NIST AI RMF function beside it. */
  functions: boolean;
  mode: Mode;
  /** Whether the mode was chosen by this person or derived from the registers. */
  chosen: boolean;
  stage: Stage;
  steps: StepState[];
  remaining: number;
};

/**
 * One count per register.
 *
 * Written as separate typed queries rather than one hand-rolled block of SQL.
 * The first version was the latter, and it silently produced `where  = $1` for
 * the one table whose organisation is reached through a parent — a class of
 * mistake the query builder cannot make.
 */
const OVERSIGHT_GAPS: readonly Gap[] = ['no_output_reviewer', 'no_switch_off'];

/**
 * What the register says about the steps shown only below GRC Professional:
 * systems missing S8 or S9, and the escalation triggers met. At GRC
 * Professional no trigger calls for more and the steps are not shown, so the
 * register is not read.
 */
async function lighterLevelFacts(organisationId: string) {
  if ((await competenceLevelOf(organisationId)) === 'professional')
    return { withoutOversight: 0, triggersMet: 0 };
  const register = await listRegister(organisationId, null);
  const { met } = await escalationStatus(organisationId, register);
  return {
    withoutOversight: register.filter(
      (e) =>
        e.useCase.lifecycleStage !== 'retired' &&
        e.gaps.some((g) => OVERSIGHT_GAPS.includes(g))
    ).length,
    triggersMet: met.length
  };
}

async function tally(organisationId: string) {
  const now = new Date();
  const horizon = new Date(now.getTime() + EXPIRING_WITHIN_DAYS * 86_400_000);
  const rows = async (query: Promise<Array<{ n: number }>>) =>
    (await query)[0]?.n ?? 0;
  const n = { n: count() };
  const profileFrameworks = frameworksRead(await nistEditionOf(organisationId));

  const [
    entityCount,
    people,
    published,
    activities,
    supplierCount,
    agreements,
    uncovered,
    untriaged,
    expiring,
    ai,
    all,
    approved,
    scheduled,
    overdueReviews,
    overdueTasks,
    openTasks,
    aiTemplates,
    approvedAppetites,
    aiActive,
    aiWithoutSupplier,
    aiAssessed,
    profileTargets,
    intakeWaiting,
    openIncidents,
    obligations,
    aiPolicies,
    briefings,
    uncoveredPeople,
    policyGaps,
    lighter,
    aiLeads,
    levelSet
  ] = await Promise.all([
    rows(
      db
        .select(n)
        .from(entities)
        .where(eq(entities.organisationId, organisationId))
    ),
    rows(
      db
        .select(n)
        .from(memberships)
        .where(eq(memberships.organisationId, organisationId))
    ),
    rows(
      db
        .select(n)
        .from(templateVersions)
        .innerJoin(templates, eq(templates.id, templateVersions.templateId))
        .where(
          and(
            eq(templates.organisationId, organisationId),
            eq(templateVersions.status, 'published')
          )
        )
    ),
    rows(
      db
        .select(n)
        .from(processingActivities)
        .where(
          and(
            eq(processingActivities.organisationId, organisationId),
            isNull(processingActivities.retiredAt)
          )
        )
    ),
    rows(
      db
        .select(n)
        .from(suppliers)
        .where(
          and(
            eq(suppliers.organisationId, organisationId),
            isNull(suppliers.retiredAt)
          )
        )
    ),
    rows(
      db
        .select(n)
        .from(dpas)
        .where(
          and(eq(dpas.organisationId, organisationId), isNull(dpas.archivedAt))
        )
    ),
    // A third party with no live agreement is the Article 28 gap this step is
    // really about, so it is counted rather than inferred from two totals.
    rows(
      db
        .select(n)
        .from(suppliers)
        .where(
          and(
            eq(suppliers.organisationId, organisationId),
            isNull(suppliers.retiredAt),
            notExists(
              db
                .select({ one: sql`1` })
                .from(dpas)
                .where(
                  and(
                    eq(dpas.supplierId, suppliers.id),
                    isNull(dpas.archivedAt)
                  )
                )
            )
          )
        )
    ),
    rows(
      db
        .select(n)
        .from(suppliers)
        .where(
          and(
            eq(suppliers.organisationId, organisationId),
            isNotNull(suppliers.sourceConnectionId),
            isNull(suppliers.reviewedAt),
            isNull(suppliers.retiredAt)
          )
        )
    ),
    rows(
      db
        .select(n)
        .from(dpas)
        .where(
          and(
            eq(dpas.organisationId, organisationId),
            isNull(dpas.archivedAt),
            isNotNull(dpas.expiresAt),
            lte(dpas.expiresAt, horizon)
          )
        )
    ),
    rows(
      db
        .select(n)
        .from(aiUseCases)
        .where(eq(aiUseCases.organisationId, organisationId))
    ),
    rows(
      db
        .select(n)
        .from(assessments)
        .where(eq(assessments.organisationId, organisationId))
    ),
    rows(
      db
        .select(n)
        .from(assessments)
        .where(
          and(
            eq(assessments.organisationId, organisationId),
            eq(assessments.status, 'approved')
          )
        )
    ),
    rows(
      db
        .select(n)
        .from(assessments)
        .where(
          and(
            eq(assessments.organisationId, organisationId),
            eq(assessments.status, 'approved'),
            isNotNull(assessments.reviewDueAt)
          )
        )
    ),
    rows(
      db
        .select(n)
        .from(assessments)
        .where(
          and(
            eq(assessments.organisationId, organisationId),
            eq(assessments.status, 'approved'),
            lt(assessments.reviewDueAt, now)
          )
        )
    ),
    rows(
      db
        .select(n)
        .from(tasks)
        .where(
          and(
            eq(tasks.organisationId, organisationId),
            inArray(tasks.status, OPEN_TASK),
            lt(tasks.dueAt, now)
          )
        )
    ),
    rows(
      db
        .select(n)
        .from(tasks)
        .where(
          and(
            eq(tasks.organisationId, organisationId),
            inArray(tasks.status, OPEN_TASK)
          )
        )
    ),
    rows(
      db
        .select(n)
        .from(templateVersions)
        .innerJoin(templates, eq(templates.id, templateVersions.templateId))
        .where(
          and(
            eq(templates.organisationId, organisationId),
            eq(templates.kind, 'ai_risk'),
            eq(templateVersions.status, 'published')
          )
        )
    ),
    rows(
      db
        .select(n)
        .from(riskAppetites)
        .where(
          and(
            eq(riskAppetites.organisationId, organisationId),
            eq(riskAppetites.status, 'approved')
          )
        )
    ),
    rows(
      db
        .select(n)
        .from(aiUseCases)
        .where(
          and(
            eq(aiUseCases.organisationId, organisationId),
            ne(aiUseCases.lifecycleStage, 'retired')
          )
        )
    ),
    // The register's own rule for a bought-in system (`suppliedByThirdParty`).
    rows(
      db
        .select(n)
        .from(aiUseCases)
        .where(
          and(
            eq(aiUseCases.organisationId, organisationId),
            ne(aiUseCases.lifecycleStage, 'retired'),
            isNull(aiUseCases.supplierId),
            or(
              inArray(aiUseCases.provenance, [
                'third_party_api',
                'embedded_vendor'
              ]),
              inArray(aiUseCases.deploymentPattern, [
                'public_web_app',
                'embedded',
                'public_api'
              ])
            )
          )
        )
    ),
    rows(
      db
        .select({ n: countDistinct(assessments.subjectId) })
        .from(assessments)
        .innerJoin(
          templateVersions,
          eq(templateVersions.id, assessments.templateVersionId)
        )
        .innerJoin(templates, eq(templates.id, templateVersions.templateId))
        // Retired systems need nothing, as on the register, so they count on
        // neither side of "every system has an approved assessment".
        .innerJoin(aiUseCases, eq(aiUseCases.id, assessments.subjectId))
        .where(
          and(
            eq(assessments.organisationId, organisationId),
            eq(assessments.subjectType, 'ai_use_case'),
            eq(assessments.status, 'approved'),
            eq(templates.kind, 'ai_risk'),
            ne(aiUseCases.lifecycleStage, 'retired')
          )
        )
    ),
    db
      .select({ code: frameworkProfileItems.code })
      .from(frameworkProfileItems)
      .where(
        and(
          eq(frameworkProfileItems.organisationId, organisationId),
          inArray(frameworkProfileItems.framework, profileFrameworks),
          isNotNull(frameworkProfileItems.targetStatus)
        )
      ),
    rows(
      db
        .select(n)
        .from(aiUseCaseRequests)
        .where(
          and(
            eq(aiUseCaseRequests.organisationId, organisationId),
            eq(aiUseCaseRequests.status, 'submitted')
          )
        )
    ),
    rows(
      db
        .select(n)
        .from(aiIncidents)
        .where(
          and(
            eq(aiIncidents.organisationId, organisationId),
            inArray(aiIncidents.status, OPEN_INCIDENTS)
          )
        )
    ),
    obligationsCheck(organisationId, now),
    aiUsePolicies(organisationId),
    policyBriefings(organisationId),
    peopleWithoutAiUsePolicy(organisationId),
    aiUsePolicyGaps(organisationId),
    // What the register flags, so the step and the register agree: S8 and S9
    // are asked of Tier 2 and Tier 3 systems only, and only below GRC
    // Professional, where the step is shown.
    lighterLevelFacts(organisationId),
    rows(
      db
        .select(n)
        .from(roleAssignments)
        .innerJoin(
          memberships,
          eq(memberships.id, roleAssignments.membershipId)
        )
        .where(
          and(
            eq(memberships.organisationId, organisationId),
            eq(roleAssignments.role, 'ai_governance_lead')
          )
        )
    ),
    // Chosen, rather than left at the default: somebody set it, or it is
    // not the default.
    rows(
      db
        .select(n)
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.organisationId, organisationId),
            inArray(auditEvents.action, LEVEL_DECISIONS)
          )
        )
    ).then(async (set) =>
      set > 0
        ? true
        : (
            await db
              .select({ level: organisations.aiCompetenceLevel })
              .from(organisations)
              .where(eq(organisations.id, organisationId))
          )[0]?.level !== 'professional'
    )
  ]);

  return {
    entities: entityCount,
    people,
    published,
    activities,
    suppliers: supplierCount,
    agreements,
    uncovered,
    untriaged,
    expiring,
    ai,
    assessments: all,
    approved,
    scheduled,
    overdueReviews,
    overdueTasks,
    openTasks,
    aiTemplates,
    approvedAppetites,
    aiWithoutSupplier,
    aiActive,
    aiAssessed,
    // Functions with at least one target set: "GOVERN 1.1" files under GOVERN.
    functionsTargeted: new Set(profileTargets.map((r) => r.code.split(' ')[0]))
      .size,
    intakeWaiting,
    openIncidents,
    obligations,
    aiPolicies,
    briefings,
    withoutPolicy: uncoveredPeople.length,
    policyGaps,
    aiWithoutOversight: lighter.withoutOversight,
    triggersMet: lighter.triggersMet,
    aiLeads,
    levelSet
  };
}

type Tally = Awaited<ReturnType<typeof tally>>;

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/**
 * Whether each step is finished, and the sentence that says why.
 *
 * The measure is always a fact about the registers, phrased so somebody can
 * check it themselves. "3 activities recorded" invites a look; "step complete"
 * invites trust the platform has not earned.
 */
function measure(step: Step, t: Tally): { done: boolean; measure: string } {
  switch (step.id) {
    case 'entities':
      return {
        done: t.entities > 0,
        measure: `${plural(t.entities, 'entity', 'entities')} recorded`
      };
    case 'people':
      return {
        done: t.people > 1,
        measure: `${plural(t.people, 'person', 'people')} with access`
      };
    case 'templates':
      return {
        done: t.published > 0,
        measure: `${plural(t.published, 'template')} published`
      };
    case 'activities':
      return {
        done: t.activities > 0,
        measure: `${plural(t.activities, 'activity', 'activities')} recorded`
      };
    case 'third-parties':
      return {
        done: t.suppliers > 0 && t.uncovered === 0,
        measure:
          t.suppliers === 0
            ? 'no third parties recorded'
            : `${plural(t.suppliers, 'third party', 'third parties')}, ${t.uncovered} without an agreement`
      };
    case 'ai':
      return {
        done: t.ai > 0,
        measure: `${plural(t.ai, 'AI system')} recorded`
      };
    case 'assessments':
      return {
        done: t.approved > 0,
        measure: `${plural(t.assessments, 'assessment')}, ${t.approved} approved`
      };
    case 'reviews':
      return {
        done: t.approved > 0 && t.scheduled === t.approved,
        measure:
          t.approved === 0
            ? 'nothing approved yet'
            : `${t.scheduled} of ${plural(t.approved, 'approved assessment')} have a review date`
      };

    case 'tasks':
      return {
        done: t.overdueTasks === 0,
        measure: `${plural(t.openTasks, 'open task')}, ${t.overdueTasks} overdue`
      };
    case 'due-reviews':
      return {
        done: t.overdueReviews === 0,
        measure: `${plural(t.overdueReviews, 'assessment')} past a review date`
      };
    case 'expiring':
      return {
        done: t.expiring === 0,
        measure: `${plural(t.expiring, 'agreement')} expiring within six months`
      };
    case 'untriaged':
      return {
        done: t.untriaged === 0,
        measure: `${plural(t.untriaged, 'third party', 'third parties')} never reviewed`
      };
    case 'records-current':
      return {
        done: t.activities > 0,
        measure: `${plural(t.activities, 'activity', 'activities')} recorded`
      };
    case 'risks':
      // Deliberately never marked done: "no open risk" is a snapshot, and a
      // tick would suggest risk work is a thing you finish.
      return {
        done: false,
        measure: 'an ongoing judgement, not a box to tick'
      };
    case 'breach':
    case 'requests':
    case 'complaints':
      return { done: false, measure: 'read it before you need it' };
    case 'cookies':
      return { done: false, measure: 'kept current as the sites change' };
    case 'marketing':
      return {
        done: false,
        measure: 'kept current as campaigns start and stop'
      };
    case 'evidence':
    case 'ai-evidence':
      return { done: false, measure: 'worth doing before somebody asks' };

    case 'ai-entities':
      return {
        done: t.entities > 0,
        measure: `${plural(t.entities, 'entity', 'entities')} recorded`
      };
    case 'ai-level':
      return {
        done: t.levelSet,
        measure: !t.levelSet
          ? 'not chosen yet'
          : t.triggersMet
            ? `a level is chosen; ${plural(t.triggersMet, 'trigger')} calling for more`
            : 'a level is chosen'
      };
    case 'ai-owner':
      return {
        done: t.aiLeads > 0 && t.people > 1,
        measure: t.aiLeads
          ? `${plural(t.people, 'person', 'people')} with access, an AI governance lead among them`
          : 'nobody is an AI governance lead yet'
      };
    case 'ai-obligations':
      return {
        done: t.obligations.approved?.current ?? false,
        measure: obligationsMeasure(t.obligations)
      };
    case 'ai-policy':
      return policyMeasure(t);
    case 'ai-triage':
      return {
        done: t.aiActive > 0 && t.aiAssessed >= t.aiActive,
        measure: `${t.aiAssessed} of ${plural(t.aiActive, 'system')} in use with an approved triage`
      };
    case 'ai-oversight':
      return {
        done: t.aiActive > 0 && t.aiWithoutOversight === 0,
        measure: `${plural(t.aiWithoutOversight, 'Tier 2 or Tier 3 system')} without a reviewer or switch-off recorded`
      };
    case 'ai-quarterly':
      return { done: false, measure: 'every quarter' };
    case 'ai-people':
      return {
        done: t.people > 1,
        measure: `${plural(t.people, 'person', 'people')} with access`
      };
    case 'ai-appetite':
      return {
        done: t.approvedAppetites > 0,
        measure: `${plural(t.approvedAppetites, 'appetite statement')} approved`
      };
    case 'ai-templates':
      return {
        done: t.aiTemplates > 0,
        measure: `${plural(t.aiTemplates, 'AI template')} published`
      };
    case 'ai-register':
      return {
        done: t.ai > 0,
        measure: `${plural(t.ai, 'AI system')} recorded`
      };
    case 'ai-suppliers':
      return {
        done: t.ai > 0 && t.aiWithoutSupplier === 0,
        measure:
          t.ai === 0
            ? 'no AI systems recorded'
            : `${plural(t.aiWithoutSupplier, 'bought-in system')} without a supplier`
      };
    case 'ai-assessments':
      return {
        done: t.aiActive > 0 && t.aiAssessed >= t.aiActive,
        measure: `${t.aiAssessed} of ${plural(t.aiActive, 'system')} in use with an approved assessment`
      };
    case 'ai-profile':
      return {
        done: t.functionsTargeted === 4,
        measure: `targets set in ${t.functionsTargeted} of 4 functions`
      };
    case 'ai-intake':
      return {
        done: t.intakeWaiting === 0,
        measure: `${plural(t.intakeWaiting, 'proposal')} waiting for a decision`
      };
    case 'ai-changes':
    case 'ai-testing':
      return { done: false, measure: 'the register flags what is outstanding' };
    case 'ai-incidents':
      return {
        done: t.openIncidents === 0,
        measure: `${plural(t.openIncidents, 'open incident')}`
      };
    case 'ai-reviews':
      return {
        done: t.overdueReviews === 0,
        measure: `${plural(t.overdueReviews, 'assessment')} past a review date`
      };
    default:
      return { done: false, measure: '' };
  }
}

const day = (d: Date) => d.toISOString().slice(0, 10);

function obligationsMeasure({ open, approved }: Tally['obligations']): string {
  const reviewed = approved
    ? `reviewed${approved.reviewedBy ? ` by ${approved.reviewedBy}` : ''} on ${day(approved.reviewedAt)}`
    : null;
  if (reviewed && approved?.current) return reviewed;
  if (open)
    return open.status === 'in_review' ? 'waiting for approval' : 'under way';
  return reviewed ? `last ${reviewed}, over a year ago` : 'not started';
}

/**
 * Done when everybody is covered and has confirmed every policy covering
 * them. People are counted once each, however many entities they work for.
 */
function policyMeasure(t: Tally): { done: boolean; measure: string } {
  const covered = new Set(
    t.briefings.flatMap((b) => b.covered.map((p) => p.id))
  );
  const outstanding = new Set(
    t.briefings.flatMap((b) => b.outstanding.map((p) => p.id))
  );
  const uncovered = t.withoutPolicy
    ? `; ${plural(t.withoutPolicy, 'person', 'people')} not covered by one`
    : '';
  if (t.briefings.length)
    return {
      // Nobody covered is nobody briefed.
      done: covered.size > 0 && outstanding.size === 0 && t.withoutPolicy === 0,
      measure: `in force; ${covered.size - outstanding.size} of ${plural(covered.size, 'person', 'people')} confirmed${uncovered}`
    };
  return {
    done: false,
    measure: t.aiPolicies.some((p) => p.status === 'in_force')
      ? // Brought in from another platform, without its text.
        'in force, but no version of it is approved here'
      : t.aiPolicies.length
        ? 'started, not yet in force'
        : 'not started'
  };
}

const CANNOT_START =
  'Your role here cannot start this. Ask an owner or an AI governance lead to.';
const CANNOT_OPEN =
  'Your role here cannot open this. Ask an owner or an AI governance lead about it.';

type Offer = Pick<StepState, 'button' | 'ask'>;

const offer = (button: StepButton, allowed: boolean, ask: string): Offer =>
  allowed ? { button } : { button, ask };

/**
 * The button for a step, named for what it opens where that depends on what
 * exists, or who to ask where it would refuse the person reading.
 */
function offerFor(step: Step, t: Tally, viewer?: GuidanceViewer): Offer {
  if (step.id === 'ai-obligations') return obligationsOffer(t, viewer);
  if (step.id === 'ai-policy') return policyOffer(t, viewer);
  return { button: { label: 'Go there', href: step.href } };
}

function obligationsOffer(
  { obligations: { open, approved, recordedUnder } }: Tally,
  viewer?: GuidanceViewer
): Offer {
  const go = open ?? (approved?.current ? approved : null);
  if (go)
    return offer(
      {
        label: 'Open the obligations check',
        href: `/app/assessments/${go.id}`
      },
      !viewer ||
        can(viewer.grants, 'record.read', go.entityId) ||
        can(viewer.grants, 'assessment.answer', go.entityId),
      CANNOT_OPEN
    );
  return offer(
    { label: 'Start the obligations check', start: 'ai-obligations' },
    !viewer ||
      can(viewer.grants, 'assessment.create', recordedUnder ?? undefined),
    CANNOT_START
  );
}

function policyOffer(t: Tally, viewer?: GuidanceViewer): Offer {
  const { everyEntity, entities: without } = t.policyGaps;
  // The one holding the step up: waiting for people, or not finished.
  const waiting = t.briefings.find((b) => b.outstanding.length > 0)?.policy.id;
  const unfinished = t.aiPolicies.find(
    (p) => !t.briefings.some((b) => b.policy.id === p.id)
  )?.id;
  const startable = everyEntity || (t.withoutPolicy > 0 && without.length > 0);
  const id =
    waiting ?? unfinished ?? (startable ? undefined : t.aiPolicies[0]?.id);
  if (!id)
    return offer(
      {
        label: 'Start the AI use policy',
        href: '/app/policies#ai-use-policy'
      },
      !viewer ||
        (everyEntity && canInScope(viewer.grants, 'record.write', null)) ||
        without.some((e) => can(viewer.grants, 'record.write', e.id)),
      CANNOT_START
    );
  const entityId = t.aiPolicies.find((p) => p.id === id)?.entityId;
  return offer(
    { label: 'Go to the AI use policy', href: `/app/policies/${id}` },
    !viewer ||
      can(viewer.grants, 'record.read', entityId ?? undefined) ||
      t.briefings.some(
        (b) =>
          b.policy.id === id && b.covered.some((p) => p.id === viewer.userId)
      ),
    CANNOT_OPEN
  );
}

/**
 * Which stage an organisation is in, when nobody has said.
 *
 * Derived from whether the registers hold anything, rather than asked. A new
 * organisation should be guided without somebody first discovering that a
 * guide exists.
 */
export function derivedStage(
  t: Pick<Tally, 'activities' | 'approved'> &
    Partial<Pick<Tally, 'ai' | 'aiAssessed'>>,
  programme: Programme = 'privacy'
): Stage {
  // AI governance alone keeps no processing register, so its stage is read
  // from the AI register instead, or it would never leave setting up.
  if (programme === 'ai')
    return (t.ai ?? 0) > 0 && (t.aiAssessed ?? 0) > 0 ? 'maintain' : 'setup';
  return t.activities > 0 && t.approved > 0 ? 'maintain' : 'setup';
}

export async function guidanceFor(input: {
  organisationId: string;
  chosen: Mode | null;
  /** Passed by a page that has already worked it out. */
  scope?: ProgrammeScope;
  /** Left out, every button is offered. */
  viewer?: GuidanceViewer;
}): Promise<Guidance> {
  return withOrganisation(input.organisationId, async () => {
    const [t, scope] = await Promise.all([
      tally(input.organisationId),
      input.scope ?? programmeScope(input.organisationId)
    ]);
    // An organisation with any entity under data protection law is guided
    // through the privacy programme, which has AI in it; one with none is
    // guided through AI governance alone.
    const programme: Programme = scope.privacy ? 'privacy' : 'ai';
    const nist = scope.aiFramework === 'nist_ai_rmf';
    const stage =
      input.chosen && input.chosen !== 'off'
        ? input.chosen
        : derivedStage(t, programme);
    const steps = PROGRAMME_STEPS[programme][stage]
      .filter((step) => scope.ukLaw || !step.ukLaw)
      .filter((step) => scope.eprivacy || !step.eprivacy)
      .filter((step) => nist || !step.nist)
      .filter(
        (step) =>
          programme !== 'ai' ||
          !step.levels ||
          step.levels.includes(scope.competenceLevel)
      )
      .map((step) => ({
        ...step,
        ...measure(step, t),
        ...offerFor(step, t, input.viewer),
        ...(step.id === 'ai-policy' && t.obligations.inEu
          ? { note: AI_LITERACY_NOTE }
          : {})
      }));

    return {
      programme,
      functions: programme === 'ai' && nist,
      mode: input.chosen ?? stage,
      chosen: input.chosen !== null,
      stage,
      steps,
      remaining: steps.filter((s) => !s.done).length
    };
  });
}

/** A person's own choice. Grants nothing, so it needs no capability. */
export async function setOwnGuidance(mode: Mode) {
  if (!['off', 'setup', 'maintain'].includes(mode))
    throw new Error('No such guidance mode');
  const active = await requireSession();

  await db
    .update(memberships)
    .set({ guidance: mode })
    .where(
      and(
        eq(memberships.organisationId, active.membership.organisationId),
        eq(memberships.userId, active.userId)
      )
    );
}
