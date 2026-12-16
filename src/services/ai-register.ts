import { and, desc, eq, inArray } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { db, withOrganisation, type Db } from '@/db/client';
import {
  aiChanges,
  aiUseCases,
  assessmentRevisions,
  assessments,
  entities,
  processingActivities,
  recordLinks,
  suppliers,
  templates,
  templateVersions,
  users
} from '@/db/schema';
import {
  atLeast,
  effectiveLevel,
  triageTierOf,
  type AffectedGroup,
  type CompetenceLevel,
  type TriageTier
} from '@/lib/ai-frameworks/levels/levels';
import {
  systemTriggers,
  type SystemFacts
} from '@/lib/ai-frameworks/levels/triggers';
import type { AssuranceSummary } from '@/lib/ai/assurance';
import { appendAuditEvent } from '@/lib/audit';
import type { DataProtectionLaw } from '@/lib/dpa2018/applies';
import {
  ADM_GAP_WORDS,
  admGaps,
  type AdmGap
} from '@/lib/gdpr/automated-decisions';
import { appliesEu, unionOfLaws } from '@/lib/gdpr/regimes';
import { nextReference } from '@/lib/references';

import { assuranceByUseCase } from './ai-assurance';
import { competenceLevelOf } from './ai-framework';
import { systemsWithUnresolvedHarm } from './ai-incidents';
import { lastMaterialChanges } from './ai-lifecycle';
import { systemsWithCurrentRecord } from './atrs';
import type { Actor } from './templates';
import {
  assertEntityIn,
  assertMemberOf,
  assertRecordIn
} from './tenancy-guards';
import { aiSupplierAssessments } from './third-party';
import { trainedOwners as ownersWithTraining } from './training';

/** The database, or a transaction to run inside. */
type Executor = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * The AI register.
 *
 * Two things kept apart on purpose. The register records what exists. The
 * assessment records what somebody judged about it. Where the two would
 * disagree — because a system changed after it was assessed — the register says
 * so rather than quietly showing the newer fact under the older judgement.
 */

export type SystemType = 'predictive' | 'generative' | 'agentic' | 'hybrid';
export type Provenance =
  'built_in_house' | 'fine_tuned' | 'third_party_api' | 'embedded_vendor';
export type LifecycleStage =
  'proposed' | 'development' | 'pilot' | 'production' | 'retiring' | 'retired';
export type TransparencyScope = 'required' | 'voluntary' | 'not_in_scope';
export type DeploymentPattern =
  | 'public_web_app'
  | 'embedded'
  | 'public_api'
  | 'privately_hosted'
  | 'local'
  | 'trained_here';

export const SYSTEM_TYPE_LABEL: Record<SystemType, string> = {
  predictive: 'Predictive / classic ML',
  generative: 'Generative',
  agentic: 'Agentic',
  hybrid: 'Hybrid'
};

export const PROVENANCE_LABEL: Record<Provenance, string> = {
  built_in_house: 'Built here',
  fine_tuned: 'Third-party model, adapted here',
  third_party_api: 'Third-party service',
  embedded_vendor: 'Embedded in a bought product'
};

export const STAGE_LABEL: Record<LifecycleStage, string> = {
  proposed: 'Proposed',
  development: 'In development',
  pilot: 'Piloting',
  production: 'In production',
  retiring: 'Being retired',
  retired: 'Retired'
};

/**
 * The UK government AI Playbook's deployment patterns, worded as somebody
 * filling in the register would recognise their own system.
 */
export const DEPLOYMENT_PATTERN_LABEL: Record<DeploymentPattern, string> = {
  public_web_app: 'Public AI app or website, used as-is',
  embedded: 'AI features inside software we bought',
  public_api: "A provider's public API, called from our code",
  privately_hosted: 'A model hosted on infrastructure we control',
  local: "A model running on people's own devices",
  trained_here: 'A model trained or fine-tuned here'
};

/** Whether the Algorithmic Transparency Recording Standard applies. */
export const TRANSPARENCY_SCOPE_LABEL: Record<TransparencyScope, string> = {
  required: 'Required - we must publish an ATRS record',
  voluntary: 'Not required, but we publish one',
  not_in_scope: 'Not in scope'
};

/** Stages where the system is actually touching people. */
export const LIVE_STAGES: LifecycleStage[] = ['pilot', 'production'];

/**
 * The question keys this reads out of an approved AI risk assessment.
 *
 * Coupling to the shipped AI template, and deliberately explicit about it: if a
 * client rewrites their template these stop resolving, and the register says
 * "not recorded" rather than guessing. The alternative — copying the answers
 * into the register at submission — creates a second source of truth that
 * drifts from the judgement somebody actually signed.
 */
const ASSESSMENT_KEYS = {
  consequence: 'consequence',
  humanOversight: 'human_oversight',
  monitoring: 'monitoring',
  biasConsidered: 'bias_considered',
  contestability: 'contestability',
  // The competence levels' assessments (`templates/library/ai-levels.ts`).
  consequential: 'consequential_area',
  unreviewedOutput: 'unreviewed_output',
  biasAuditRequired: 'bias_audit_required'
} as const;

export type AssessedFacts = {
  reference: string;
  approvedAt: Date | null;
  tier: string | null;
  band: string | null;
  consequence: string | null;
  humanOversight: string | null;
  monitoring: string[] | null;
  biasConsidered: string | null;
  contestability: string | null;
  /**
   * The tier the latest assessment scores, approved or not: a triage still
   * under way already says whether a Tier 3 system is planned.
   */
  provisionalTier?: string | null;
  /** Its output could affect a decision about someone's job, money, housing, health, education, insurance or legal position. */
  consequential?: boolean | null;
  /** Starter's triage: output reaches people without a person reviewing it. */
  unreviewedOutput?: string | null;
  biasAuditRequired?: boolean | null;
};

/** Every reason a use case might need somebody's attention. */
export type Gap =
  | 'never_assessed'
  | 'assessment_not_approved'
  | 'no_owner'
  | 'live_without_monitoring'
  | 'decides_without_oversight'
  | 'bias_not_assessed'
  | 'review_overdue'
  | 'transparency_record_missing'
  | 'changed_since_assessment'
  | 'never_tested'
  | 'not_independently_tested'
  | 'last_test_failed'
  | 'unresolved_harm'
  | 'supplier_unrecorded'
  | 'supplier_not_assessed'
  | 'supplier_advised_against'
  | 'owner_not_trained'
  | 'import_unconfirmed'
  | 'no_output_reviewer'
  | 'no_switch_off'
  | 'tier3_at_starter'
  | 'escalation_due'
  | AdmGap;

export const GAP_WORDS: Record<Gap, string> = {
  never_assessed: 'Never assessed',
  assessment_not_approved: 'Assessment not finished',
  no_owner: 'No named owner',
  live_without_monitoring: 'Live, nothing monitored',
  decides_without_oversight: 'Decides with no human oversight',
  bias_not_assessed: 'Bias never assessed',
  review_overdue: 'Review overdue',
  transparency_record_missing: 'No transparency record',
  changed_since_assessment: 'Changed since assessed',
  never_tested: 'Live, never tested',
  not_independently_tested: 'No independent testing',
  last_test_failed: 'Failed its last test',
  unresolved_harm: 'Reported harm unresolved',
  supplier_unrecorded: 'Bought in; supplier not on the register',
  supplier_not_assessed: "Supplier's AI never assessed",
  supplier_advised_against:
    "Supplier's AI assessment recommends not proceeding",
  owner_not_trained: "Owner's AI learning not current",
  import_unconfirmed:
    'Imported from another platform and not yet confirmed by a person',
  no_output_reviewer: 'Nobody named to review its output',
  no_switch_off: 'No way to switch it off recorded',
  tier3_at_starter:
    'Tier 3 at Starter: not to be deployed until raised or reviewed',
  escalation_due: 'Needs a higher competence level',
  ...ADM_GAP_WORDS
};

/**
 * Whether somebody else supplies the system — called over their API, used as
 * their web app, or switched on inside their product. Either field can say so:
 * provenance is always set, and deployment may be known where provenance was
 * recorded loosely.
 */
export function suppliedByThirdParty(
  useCase: typeof aiUseCases.$inferSelect
): boolean {
  return (
    useCase.provenance === 'third_party_api' ||
    useCase.provenance === 'embedded_vendor' ||
    ['public_web_app', 'embedded', 'public_api'].includes(
      useCase.deploymentPattern ?? ''
    )
  );
}

/**
 * Gaps that mean the system is running unexamined, rather than merely untidy —
 * or that its record describes something the law does not allow: solely
 * automated significant decisions on special category data with no Article
 * 22B condition. Unconfirmed safeguards and unanswered questions are not here;
 * they are unknowns, not prohibitions.
 */
export const SERIOUS_GAPS: Gap[] = [
  'never_assessed',
  'live_without_monitoring',
  'decides_without_oversight',
  'last_test_failed',
  'unresolved_harm',
  'adm_special_no_condition',
  'tier3_at_starter'
];

export type RegisterEntry = {
  useCase: typeof aiUseCases.$inferSelect;
  /** The competence level it is governed at. */
  level: CompetenceLevel;
  /** Governed above the organisation's level, because somebody raised it. */
  raised: boolean;
  /** The data protection laws it is under (`lawsOfUseCase`). */
  laws: DataProtectionLaw | null;
  ownerEmail: string | null;
  assessed: AssessedFacts | null;
  gaps: Gap[];
};

export async function createUseCase(
  input: {
    organisationId: string;
    entityId: string;
    name: string;
    purpose: string;
    description?: string;
    systemType: SystemType;
    provenance: Provenance;
    lifecycleStage?: LifecycleStage;
    deploymentPattern?: DeploymentPattern | null;
    vendor?: string;
    modelName?: string;
    ownerId?: string | null;
    governanceOfficerId?: string | null;
    responsibleTeam?: string;
    deployedIn?: string[];
    processesPersonalData?: boolean;
    nextReviewAt?: Date;
    dataCategories?: string[];
    supplierId?: string | null;
    affectedGroups?: AffectedGroup[];
    outputReviewer?: string | null;
    switchOffMethod?: string | null;
    /** Where it came from, when an integration recorded it. */
    source?: { connectionId: string; externalRef: string };
    actor: Actor;
  },
  executor: Executor = db
) {
  return withOrganisation(input.organisationId, async () => {
    const reference = await nextReference(
      executor,
      input.organisationId,
      'AI',
      new Date().getUTCFullYear()
    );
    const stage = input.lifecycleStage ?? 'proposed';

    // Nested inside a caller's transaction where one is passed, so registering
    // a system and recording why stand or fall together.
    return executor.transaction(async (tx) => {
      await assertEntityIn(input.organisationId, input.entityId, tx);
      if (input.ownerId)
        await assertMemberOf(input.organisationId, input.ownerId, tx);
      if (input.governanceOfficerId)
        await assertMemberOf(
          input.organisationId,
          input.governanceOfficerId,
          tx
        );
      if (input.supplierId)
        await assertRecordIn(
          input.organisationId,
          'supplier',
          input.supplierId,
          tx
        );
      const [row] = await tx
        .insert(aiUseCases)
        .values({
          organisationId: input.organisationId,
          entityId: input.entityId,
          reference,
          name: input.name,
          purpose: input.purpose,
          description: input.description,
          systemType: input.systemType,
          provenance: input.provenance,
          lifecycleStage: stage,
          deploymentPattern: input.deploymentPattern ?? null,
          vendor: input.vendor,
          modelName: input.modelName,
          ownerId: input.ownerId ?? null,
          governanceOfficerId: input.governanceOfficerId ?? null,
          responsibleTeam: input.responsibleTeam,
          deployedIn: input.deployedIn ?? [],
          processesPersonalData: input.processesPersonalData,
          dataCategories: input.dataCategories ?? [],
          supplierId: input.supplierId ?? null,
          affectedGroups: input.affectedGroups ?? [],
          outputReviewer: input.outputReviewer ?? null,
          switchOffMethod: input.switchOffMethod ?? null,
          sourceConnectionId: input.source?.connectionId ?? null,
          externalRef: input.source?.externalRef ?? null,
          nextReviewAt: input.nextReviewAt,
          // Registered already live is the common case for an inventory being
          // built after the fact. The date is when it was recorded as live, not
          // a guess at when it started — the register says what it knows.
          liveSince: LIVE_STAGES.includes(stage) ? new Date() : null
        })
        .returning();

      // The history starts with the stage it was registered at.
      await tx.insert(aiChanges).values({
        organisationId: input.organisationId,
        entityId: input.entityId,
        aiUseCaseId: row.id,
        kind: 'stage',
        fromStage: null,
        toStage: stage,
        summary: 'Added to the register.',
        recordedByUserId: input.actor.actorUserId ?? null,
        recordedByLabel: input.actor.actorLabel
      });

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'ai_use_case.registered',
        subjectType: 'ai_use_case',
        subjectId: row.id,
        entityId: input.entityId,
        after: {
          reference,
          name: row.name,
          systemType: row.systemType,
          lifecycleStage: row.lifecycleStage,
          deploymentPattern: row.deploymentPattern
        }
      });

      return row;
    });
  });
}

/** Suppliers whose AI supply has an approved assessment, and those it advised against. */
async function approvedAiSuppliers(organisationId: string) {
  const assessed = [...(await aiSupplierAssessments(organisationId))].filter(
    ([, a]) => a.approved
  );
  return {
    approved: new Set(assessed.map(([id]) => id)),
    advisedAgainst: new Set(
      assessed
        .filter(([, a]) => a.recommendation === 'do_not_proceed')
        .map(([id]) => id)
    )
  };
}

/** The fields an update may touch, and which of them the audit record shows. */
const TRACKED_FIELDS = [
  'deploymentPattern',
  'ownerId',
  'governanceOfficerId',
  'responsibleTeam',
  'vendor',
  'supplierId',
  'modelName',
  'processesPersonalData',
  'nextReviewAt',
  'transparencyScope',
  'affectedGroups',
  'outputReviewer',
  'switchOffMethod'
] as const;

export async function updateUseCase(input: {
  useCaseId: string;
  organisationId: string;
  /** Not the stage: that goes through `changeStage`, which checks the gate. */
  changes: Partial<{
    deploymentPattern: DeploymentPattern | null;
    ownerId: string | null;
    governanceOfficerId: string | null;
    responsibleTeam: string | null;
    transparencyScope: TransparencyScope | null;
    vendor: string;
    supplierId: string | null;
    modelName: string;
    deployedIn: string[];
    processesPersonalData: boolean;
    nextReviewAt: Date | null;
    affectedGroups: AffectedGroup[];
    outputReviewer: string | null;
    switchOffMethod: string | null;
  }>;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, async () => {
    return db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(aiUseCases)
        .where(
          and(
            eq(aiUseCases.id, input.useCaseId),
            eq(aiUseCases.organisationId, input.organisationId)
          )
        );
      if (!before) throw new Error('No such AI use case');
      if (input.changes.ownerId)
        await assertMemberOf(input.organisationId, input.changes.ownerId, tx);
      if (input.changes.governanceOfficerId) {
        await assertMemberOf(
          input.organisationId,
          input.changes.governanceOfficerId,
          tx
        );
      }

      // Another organisation's supplier would be a link nobody here can follow,
      // and a leak of its name into this register.
      if (input.changes.supplierId) {
        const [own] = await tx
          .select({ id: suppliers.id })
          .from(suppliers)
          .where(
            and(
              eq(suppliers.id, input.changes.supplierId),
              eq(suppliers.organisationId, input.organisationId)
            )
          );
        if (!own) throw new Error('No such supplier');
      }

      const [after] = await tx
        .update(aiUseCases)
        .set({ ...input.changes, updatedAt: new Date() })
        .where(eq(aiUseCases.id, input.useCaseId))
        .returning();

      // Only what actually moved, so the log reads as a list of changes rather
      // than a dump of the record with the change somewhere inside it.
      const changed = TRACKED_FIELDS.filter(
        (f) =>
          f in input.changes &&
          String(before[f] ?? '') !== String(after[f] ?? '')
      );
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'ai_use_case.updated',
        subjectType: 'ai_use_case',
        subjectId: input.useCaseId,
        entityId: before.entityId,
        before: Object.fromEntries(changed.map((f) => [f, before[f]])),
        after: Object.fromEntries(changed.map((f) => [f, after[f]]))
      });

      return after;
    });
  });
}

const yes = (v: string | null) =>
  v === 'yes' ? true : v === 'no' ? false : null;

/** The most recent assessment bound to this use case, and what it concluded. */
async function latestAssessment(
  useCaseId: string
): Promise<AssessedFacts | null> {
  const [row] = await db
    .select({ assessment: assessments })
    .from(assessments)
    .where(
      and(
        eq(assessments.subjectType, 'ai_use_case'),
        eq(assessments.subjectId, useCaseId)
      )
    )
    .orderBy(desc(assessments.updatedAt))
    .limit(1);
  if (!row) return null;

  const [snapshot] = await db
    .select()
    .from(assessmentRevisions)
    .where(eq(assessmentRevisions.assessmentId, row.assessment.id))
    .orderBy(desc(assessmentRevisions.revision))
    .limit(1);

  const answers = (snapshot?.answers ?? {}) as Record<string, unknown>;
  const read = (key: string) => {
    const v = answers[key];
    return typeof v === 'string' ? v : null;
  };

  return {
    reference: row.assessment.reference,
    approvedAt: row.assessment.completedAt,
    tier:
      row.assessment.status === 'approved' ? row.assessment.scoreTier : null,
    band:
      row.assessment.status === 'approved' ? row.assessment.scoreBand : null,
    consequence: read(ASSESSMENT_KEYS.consequence),
    humanOversight: read(ASSESSMENT_KEYS.humanOversight),
    monitoring: Array.isArray(answers[ASSESSMENT_KEYS.monitoring])
      ? (answers[ASSESSMENT_KEYS.monitoring] as string[])
      : null,
    biasConsidered: read(ASSESSMENT_KEYS.biasConsidered),
    contestability: read(ASSESSMENT_KEYS.contestability),
    provisionalTier: row.assessment.scoreTier,
    consequential: yes(read(ASSESSMENT_KEYS.consequential)),
    unreviewedOutput: read(ASSESSMENT_KEYS.unreviewedOutput),
    biasAuditRequired:
      typeof answers[ASSESSMENT_KEYS.biasAuditRequired] === 'boolean'
        ? (answers[ASSESSMENT_KEYS.biasAuditRequired] as boolean)
        : null
  };
}

/**
 * The data protection laws a use case is under: those of the processing it is
 * used in, or failing that its entity's. Null where neither applies - an
 * entity recorded as outside UK and EU law, with no processing linked.
 */
export function lawsOfUseCase(
  linked: ReadonlyArray<DataProtectionLaw>,
  entity: { law: DataProtectionLaw; applies: boolean }
): DataProtectionLaw | null {
  if (linked.length === 0 && !entity.applies) return null;
  return unionOfLaws(linked, entity.law);
}

/**
 * The laws of the processing activities each use case is used in, the same
 * links the use case page reads, so the register and the page judge a use
 * case under the same laws. Called inside the caller's withOrganisation.
 */
async function linkedLawsOf(
  useCaseIds: string[]
): Promise<Map<string, DataProtectionLaw[]>> {
  const out = new Map<string, DataProtectionLaw[]>();
  if (useCaseIds.length === 0) return out;
  const rows = await db
    .select({ id: recordLinks.fromId, laws: processingActivities.laws })
    .from(recordLinks)
    .innerJoin(
      processingActivities,
      eq(processingActivities.id, recordLinks.toId)
    )
    .where(
      and(
        eq(recordLinks.fromType, 'ai_use_case'),
        inArray(recordLinks.fromId, useCaseIds),
        eq(recordLinks.toType, 'processing_activity'),
        eq(recordLinks.relation, 'used_in')
      )
    );
  for (const r of rows) out.set(r.id, [...(out.get(r.id) ?? []), r.laws]);
  return out;
}

/**
 * Deployments that run a supplier's model. Hosting on our own infrastructure
 * or on people's devices says nothing about whose model it is, so those are
 * not among them.
 */
const SUPPLIER_MODEL_DEPLOYMENTS: ReadonlySet<string> = new Set([
  'public_web_app',
  'embedded',
  'public_api'
]);

/**
 * Whose model a system runs, which is what the build trigger asks. Built here
 * covers a tool written in-house on a supplier's model as much as a model
 * trained here, so a deployment that runs a supplier's model counts as theirs.
 * Any other built here system is still read as a model built here.
 */
function modelProvenance(
  useCase: typeof aiUseCases.$inferSelect
): SystemFacts['provenance'] {
  if (useCase.deploymentPattern === 'trained_here') return 'fine_tuned';
  if (
    useCase.provenance === 'built_in_house' &&
    useCase.deploymentPattern &&
    SUPPLIER_MODEL_DEPLOYMENTS.has(useCase.deploymentPattern)
  )
    return 'third_party_api';
  return useCase.provenance;
}

/** What the escalation triggers ask of one system. */
export function systemFactsFor(
  useCase: typeof aiUseCases.$inferSelect,
  assessed: AssessedFacts | null,
  level: CompetenceLevel,
  laws: DataProtectionLaw | null
): SystemFacts {
  return {
    id: useCase.id,
    entityId: useCase.entityId,
    reference: useCase.reference,
    name: useCase.name,
    level,
    tier: triageTierOf(
      assessed?.tier ?? assessed?.provisionalTier
    ) as TriageTier | null,
    consequential: assessed?.consequential ?? null,
    affectedGroups: useCase.affectedGroups,
    euLaw: appliesEu(laws),
    provenance: modelProvenance(useCase),
    systemType: useCase.systemType,
    humanOversight: assessed?.humanOversight ?? null,
    // Starter's triage asks whether output reaches people unreviewed rather
    // than how strong the consequence is; reaching people unreviewed is the
    // same as deciding without review.
    consequence:
      assessed?.consequence ??
      (assessed?.unreviewedOutput === 'yes_affects_people' ? 'decides' : null),
    biasAuditRequired: assessed?.biasAuditRequired ?? null,
    retired: useCase.lifecycleStage === 'retired'
  };
}

/**
 * What is wrong with this entry, if anything.
 *
 * Deliberately computed rather than stored. A gap is a fact about the present —
 * a system moved into production yesterday is unmonitored today whether or not
 * anybody re-saved the record.
 */
export function gapsFor(
  useCase: typeof aiUseCases.$inferSelect,
  assessed: AssessedFacts | null,
  /**
   * What else is known about the system. Each is optional, and a gap that
   * depends on something not supplied is not reported — an export that does
   * not load testing records should not claim nothing was tested.
   */
  context: {
    transparency?: { hasCurrentRecord: boolean };
    lastMaterialChangeAt?: Date | null;
    assurance?: AssuranceSummary | null;
    unresolvedHarm?: boolean;
    /** Suppliers whose AI supply has an approved assessment. */
    assessedSuppliers?: ReadonlySet<string>;
    /** Of those, the ones whose assessment recommends not proceeding. */
    advisedAgainstSuppliers?: ReadonlySet<string>;
    /** Owners whose owner-level AI learning is current. */
    trainedOwners?: ReadonlySet<string>;
    /**
     * The laws the use case is under: those of the processing it is used in,
     * or failing that its entity's (`lawsOfUseCase`). EU law adds Article 22(2).
     * Null: under neither, so Articles 22 and 22A-22D ask nothing of it.
     */
    laws?: DataProtectionLaw | null;
    /**
     * The competence level the system is governed at (`effectiveLevel`).
     * Absent: GRC Professional, which asks for everything.
     */
    level?: CompetenceLevel;
  } = {}
): Gap[] {
  const level = context.level ?? 'professional';
  const tier = triageTierOf(assessed?.tier ?? assessed?.provisionalTier);
  // At the lighter levels some practice is asked only of systems that could
  // do harm (Tier 2 and 3). Not knowing the tier yet is already reported as
  // never assessed, so it asks nothing more here.
  const lighter = level !== 'professional';
  const tiered = !lighter || (tier !== null && tier >= 2);
  const {
    transparency,
    lastMaterialChangeAt,
    assurance,
    unresolvedHarm,
    assessedSuppliers,
    advisedAgainstSuppliers,
    trainedOwners
  } = context;
  const gaps: Gap[] = [];
  const live = LIVE_STAGES.includes(useCase.lifecycleStage as LifecycleStage);
  const retired = useCase.lifecycleStage === 'retired';

  // A retired system needs nothing. Reporting gaps against it is noise that
  // trains people to ignore the list.
  if (retired) return gaps;

  // Brought in from another platform: nobody here has checked it yet.
  if (useCase.importBatchId && !useCase.importConfirmedAt)
    gaps.push('import_unconfirmed');

  if (!assessed) gaps.push('never_assessed');
  else if (!assessed.approvedAt) gaps.push('assessment_not_approved');

  if (!useCase.ownerId) gaps.push('no_owner');
  // The Playbook asks the senior responsible owners of AI systems to understand
  // its risks. Untidy rather than serious: the system may be well run anyway.
  else if (
    atLeast(level, 'basic') &&
    trainedOwners &&
    !trainedOwners.has(useCase.ownerId)
  )
    gaps.push('owner_not_trained');

  // Starter's S8 and S9, kept by Basic: somebody checks what a Tier 2 or
  // Tier 3 system produces, and somebody can stop it. At Professional the
  // assessment's oversight and fallback questions ask the same.
  if (lighter && tiered && tier !== null) {
    if (!useCase.outputReviewer?.trim()) gaps.push('no_output_reviewer');
    if (!useCase.switchOffMethod?.trim()) gaps.push('no_switch_off');
  }

  // Starter's rule for Tier 3: not deployed until it has the Basic controls
  // or a practitioner has reviewed it. Raising the system clears this.
  if (level === 'starter' && tier === 3) gaps.push('tier3_at_starter');

  if (lighter) {
    const due = systemTriggers(
      systemFactsFor(useCase, assessed, level, context.laws ?? null)
    ).filter((t) => t.id !== 'tier3_system');
    if (due.length) gaps.push('escalation_due');
  }

  // Monitoring is Basic's B7, for Tier 2 and Tier 3; Starter spot-checks.
  if (live && assessed && atLeast(level, 'basic') && tiered) {
    const monitored = assessed.monitoring?.filter((m) => m !== 'none') ?? [];
    if (monitored.length === 0) gaps.push('live_without_monitoring');
  }

  if (
    assessed?.consequence === 'decides' &&
    assessed.humanOversight === 'none'
  ) {
    gaps.push('decides_without_oversight');
  }

  if (
    assessed &&
    atLeast(level, 'basic') &&
    ['not_done', 'planned'].includes(assessed.biasConsidered ?? '')
  ) {
    gaps.push('bias_not_assessed');
  }

  if (useCase.nextReviewAt && useCase.nextReviewAt.getTime() <= Date.now()) {
    gaps.push('review_overdue');
  }

  // The model, its data or its use changed after the judgement was made, so the
  // judgement is about a system that no longer exists in that form.
  if (
    lastMaterialChangeAt &&
    assessed?.approvedAt &&
    lastMaterialChangeAt.getTime() > assessed.approvedAt.getTime()
  ) {
    gaps.push('changed_since_assessment');
  }

  // Testing gaps, once testing records are known. The toolkit asks for
  // independent testing; asked of every system it would be noise, so it is
  // asked of the ones rated high or critical.
  // Technical testing is deferred below GRC Professional: a buyer relies on
  // the supplier's evidence (B4) and its own spot-checks instead.
  if (assurance !== undefined && live && level === 'professional') {
    if (!assurance?.tested) gaps.push('never_tested');
    else {
      const serious =
        assessed?.tier === 'high' || assessed?.tier === 'critical';
      if (serious && !assurance.independentlyTested)
        gaps.push('not_independently_tested');
      if (assurance.failing.length > 0) gaps.push('last_test_failed');
    }
  }

  // Articles 22A–22C. The use case has no lawful basis of its own, so whether
  // it relies on recognised legitimate interests (22B(4)) is shown on the page
  // from the processing activities it is linked to, not reported here.
  if (context.laws !== null)
    gaps.push(...admGaps(useCase, undefined, undefined, context.laws ?? 'uk'));

  // Somebody reported actual harm and nobody has said how it was put right.
  if (unresolvedHarm) gaps.push('unresolved_harm');

  // A bought-in system is only as well governed as the supplier behind it. The
  // Playbook and the toolkit both put the supplier's data use, testing and
  // contract inside the buyer's risk, so a system whose supplier nobody has
  // looked at is not fully examined however good its own assessment.
  if (assessedSuppliers && suppliedByThirdParty(useCase) && tiered) {
    if (!useCase.supplierId) gaps.push('supplier_unrecorded');
    else if (!assessedSuppliers.has(useCase.supplierId))
      gaps.push('supplier_not_assessed');
    else if (advisedAgainstSuppliers?.has(useCase.supplierId))
      gaps.push('supplier_advised_against');
  }

  // Only where a record is required and the system is reaching people. A
  // voluntary record not yet written is a choice, not a gap; one required for
  // a system still in development is not due until it goes live.
  if (
    transparency &&
    useCase.transparencyScope === 'required' &&
    live &&
    !transparency.hasCurrentRecord
  ) {
    gaps.push('transparency_record_missing');
  }

  return gaps;
}

export async function listRegister(
  organisationId: string,
  entityIds: string[] | null,
  /** Judge it as if the organisation were at this level: a level change's preview. */
  asLevel?: CompetenceLevel
): Promise<RegisterEntry[]> {
  return withOrganisation(organisationId, async () => {
    const rows = await db
      .select({
        useCase: aiUseCases,
        ownerEmail: users.email,
        laws: entities.dataProtectionLaw,
        lawApplies: entities.dataProtectionLawApplies
      })
      .from(aiUseCases)
      .innerJoin(entities, eq(entities.id, aiUseCases.entityId))
      .leftJoin(users, eq(users.id, aiUseCases.ownerId))
      .where(
        entityIds === null
          ? eq(aiUseCases.organisationId, organisationId)
          : and(
              eq(aiUseCases.organisationId, organisationId),
              inArray(aiUseCases.entityId, entityIds)
            )
      )
      .orderBy(aiUseCases.reference);
    const [
      recorded,
      changed,
      tested,
      harmed,
      verdicts,
      trainedOwners,
      orgLevel
    ] = await Promise.all([
      systemsWithCurrentRecord(organisationId),
      lastMaterialChanges(organisationId),
      assuranceByUseCase(organisationId),
      systemsWithUnresolvedHarm(organisationId),
      approvedAiSuppliers(organisationId),
      ownersWithTraining(organisationId),
      asLevel ?? competenceLevelOf(organisationId)
    ]);

    const linkedLaws = await linkedLawsOf(rows.map((r) => r.useCase.id));
    return Promise.all(
      rows.map(async ({ useCase, ownerEmail, laws: entityLaw, lawApplies }) => {
        const assessed = await latestAssessment(useCase.id);
        const level = effectiveLevel(orgLevel, useCase.competenceLevel);
        const laws = lawsOfUseCase(linkedLaws.get(useCase.id) ?? [], {
          law: entityLaw,
          applies: lawApplies
        });
        return {
          useCase,
          ownerEmail,
          assessed,
          level,
          raised: level !== orgLevel,
          laws,
          gaps: gapsFor(useCase, assessed, {
            level,
            laws,
            transparency: { hasCurrentRecord: recorded.has(useCase.id) },
            lastMaterialChangeAt: changed.get(useCase.id) ?? null,
            assurance: tested.get(useCase.id) ?? null,
            unresolvedHarm: harmed.has(useCase.id),
            assessedSuppliers: verdicts.approved,
            advisedAgainstSuppliers: verdicts.advisedAgainst,
            trainedOwners
          })
        };
      })
    );
  });
}

export async function loadUseCase(useCaseId: string, organisationId: string) {
  return withOrganisation(organisationId, async () => {
    const officers = alias(users, 'governance_officer');
    const [row] = await db
      .select({
        useCase: aiUseCases,
        ownerEmail: users.email,
        officerEmail: officers.email,
        laws: entities.dataProtectionLaw,
        lawApplies: entities.dataProtectionLawApplies
      })
      .from(aiUseCases)
      .innerJoin(entities, eq(entities.id, aiUseCases.entityId))
      .leftJoin(users, eq(users.id, aiUseCases.ownerId))
      .leftJoin(officers, eq(officers.id, aiUseCases.governanceOfficerId))
      .where(
        and(
          eq(aiUseCases.id, useCaseId),
          eq(aiUseCases.organisationId, organisationId)
        )
      );
    if (!row) return null;

    const [
      assessed,
      related,
      recorded,
      changed,
      tested,
      harmed,
      verdicts,
      supplier,
      trainedOwners,
      orgLevel
    ] = await Promise.all([
      latestAssessment(useCaseId),
      db
        .select({ assessment: assessments, kind: templates.kind })
        .from(assessments)
        .innerJoin(
          templateVersions,
          eq(templateVersions.id, assessments.templateVersionId)
        )
        .innerJoin(templates, eq(templates.id, templateVersions.templateId))
        .where(
          and(
            eq(assessments.subjectType, 'ai_use_case'),
            eq(assessments.subjectId, useCaseId)
          )
        )
        .orderBy(desc(assessments.createdAt)),
      systemsWithCurrentRecord(organisationId),
      lastMaterialChanges(organisationId),
      assuranceByUseCase(organisationId),
      systemsWithUnresolvedHarm(organisationId),
      approvedAiSuppliers(organisationId),
      row.useCase.supplierId
        ? db
            .select({ id: suppliers.id, name: suppliers.name })
            .from(suppliers)
            .where(eq(suppliers.id, row.useCase.supplierId))
            .then((r) => r[0] ?? null)
        : null,
      ownersWithTraining(organisationId),
      competenceLevelOf(organisationId)
    ]);
    const level = effectiveLevel(orgLevel, row.useCase.competenceLevel);
    const laws = lawsOfUseCase(
      (await linkedLawsOf([row.useCase.id])).get(row.useCase.id) ?? [],
      { law: row.laws, applies: row.lawApplies }
    );

    return {
      useCase: row.useCase,
      supplier,
      ownerEmail: row.ownerEmail,
      officerEmail: row.officerEmail,
      assessed,
      assessments: related,
      organisationLevel: orgLevel,
      level,
      triggers: systemTriggers(
        systemFactsFor(row.useCase, assessed, level, laws)
      ),
      gaps: gapsFor(row.useCase, assessed, {
        level,
        laws,
        transparency: { hasCurrentRecord: recorded.has(useCaseId) },
        lastMaterialChangeAt: changed.get(useCaseId) ?? null,
        assurance: tested.get(useCaseId) ?? null,
        unresolvedHarm: harmed.has(useCaseId),
        assessedSuppliers: verdicts.approved,
        advisedAgainstSuppliers: verdicts.advisedAgainst,
        trainedOwners
      })
    };
  });
}

/** The headline an AI governance lead wants: what is running, and what is unexamined. */
export async function registerSummary(
  organisationId: string,
  entityIds: string[] | null
) {
  return withOrganisation(organisationId, async () => {
    const entries = await listRegister(organisationId, entityIds);
    const active = entries.filter(
      (e) => e.useCase.lifecycleStage !== 'retired'
    );

    return {
      // Active only. A retired system is history: counting it under a heading
      // that says "excluding retired" is the kind of small dishonesty that makes
      // a reader stop trusting every other number on the page.
      total: active.length,
      retired: entries.length - active.length,
      live: active.filter((e) =>
        LIVE_STAGES.includes(e.useCase.lifecycleStage as LifecycleStage)
      ).length,
      neverAssessed: active.filter((e) => e.gaps.includes('never_assessed'))
        .length,
      serious: active.filter((e) =>
        e.gaps.some((g) => SERIOUS_GAPS.includes(g))
      ).length,
      withGaps: active.filter((e) => e.gaps.length > 0).length,
      entries: active
    };
  });
}
