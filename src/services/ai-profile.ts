import { and, count, eq, inArray, isNotNull } from 'drizzle-orm';

import { db, withOrganisation, type Db } from '@/db/client';
import {
  aiAssuranceRecords,
  aiIncidents,
  aiUseCaseRequests,
  aiUseCases,
  assessments,
  atrsRecords,
  frameworkProfileItems,
  organisations,
  riskAppetites,
  risks,
  templates,
  templateVersions,
  trainingRecords,
  workflowDefinitions,
  workflowStages
} from '@/db/schema';
import { GOVERN_FEATURES_TO_NIST } from '@/lib/ai-frameworks/crosswalk';
import {
  COVERAGE_LABEL,
  inScope,
  suggestedTarget,
  type SubcategoryCoverage
} from '@/lib/ai-frameworks/levels/coverage';
import {
  LEVEL_LABEL,
  type CompetenceLevel
} from '@/lib/ai-frameworks/levels/levels';
import { subcategoryId } from '@/lib/ai-frameworks/nist-ai-rmf';
import {
  isNistEdition,
  NIST_EDITIONS,
  type NistEdition
} from '@/lib/ai-frameworks/nist-editions';
import {
  meaningChanged,
  SI_RMF_CHANGE_LABEL,
  type SiRmfChange
} from '@/lib/ai-frameworks/nist-si-rmf';
import {
  isGap,
  isProfileStatus,
  PROFILE_STATUS_LABEL,
  tally,
  type ProfileStatus
} from '@/lib/ai-frameworks/profile';
import { appendAuditEvent } from '@/lib/audit';
import { exportFilename, toCsv } from '@/lib/csv';
import { isAiSupplierDefinition } from '@/lib/thirdparty/ai-procurement';

import { competenceLevelOf, nistEditionOf } from './ai-framework';
import type { Actor } from './templates';

/**
 * The organisation's NIST AI RMF profile: for each of the 72 subcategories,
 * where it stands now and where it means to be, with what Govern already holds
 * towards it.
 *
 * The statuses are people's judgement and are recorded as such, with who set
 * them. The evidence is counted, never inferred into a status: twenty AI
 * systems on the register goes towards GOVERN 1.6, but whether that inventory
 * is "resourced according to organizational risk priorities" is for someone
 * to say.
 *
 * An organisation that opts in to the SI RMF 2.0 draft gets a second profile,
 * kept apart from the first. It opens on what 1.0 holds: a status stands where
 * the outcome means the same, and waits to be confirmed where it does not.
 */

const PREVIOUS = NIST_EDITIONS.ai_rmf_1_0.profileFramework;

type Stored = typeof frameworkProfileItems.$inferSelect;

/** Where one outcome stands under an edition, and where that comes from. */
type Standing = {
  /** Its own row under this edition, if anybody has set one. */
  own: Stored | null;
  /** Whether that row says where the outcome stands, rather than only holding a target. */
  judged: boolean;
  current: ProfileStatus | null;
  target: ProfileStatus | null;
  notes: string | null;
  /** The status 1.0 holds, where the draft's outcome means something else and nobody has judged it yet. */
  toConfirm: ProfileStatus | null;
  updatedByLabel: string | null;
  updatedAt: Date | null;
};

/** The rows an edition's profile is read from: its own, and 1.0's beneath the draft's. */
export const frameworksRead = (edition: NistEdition) => [
  ...new Set([NIST_EDITIONS[edition].profileFramework, PREVIOUS])
];

function standings(
  edition: NistEdition,
  stored: readonly Stored[]
): Map<string, Standing> {
  const { profileFramework, subcategories, textEdition } =
    NIST_EDITIONS[edition];
  const find = (framework: string) =>
    new Map(
      stored.filter((i) => i.framework === framework).map((i) => [i.code, i])
    );
  const ownRows = find(profileFramework);
  const earlierRows = find(PREVIOUS);
  return new Map(
    subcategories.map((s) => {
      const code = subcategoryId(s);
      const own = ownRows.get(code) ?? null;
      const from = own ?? earlierRows.get(code) ?? null;
      // A row that only holds a target names no text, so the status is still
      // read from 1.0 and follows it if it changes there.
      const judged = own !== null && own.edition === textEdition;
      const status = judged ? own : (earlierRows.get(code) ?? null);
      const changed = s.change !== undefined && meaningChanged(s.change);
      const current =
        !judged && changed ? null : (status?.currentStatus ?? null);
      return [
        code,
        {
          own,
          judged,
          current,
          target: from?.targetStatus ?? null,
          notes: status?.notes ?? null,
          toConfirm:
            changed && current === null
              ? (earlierRows.get(code)?.currentStatus ?? null)
              : null,
          updatedByLabel: from?.updatedByLabel ?? null,
          updatedAt: from?.updatedAt ?? null
        }
      ];
    })
  );
}

/** What the audit trail says of the text a change was made under: nothing for 1.0, as before there was a choice. */
const editionMetadata = (edition: NistEdition) =>
  edition === 'ai_rmf_1_0'
    ? {}
    : {
        nistEdition: edition,
        textEdition: NIST_EDITIONS[edition].textEdition
      };

export class ProfileRefused extends Error {}

type Feature = (typeof GOVERN_FEATURES_TO_NIST)[number]['feature'];

/** How many of each kind of record Govern holds towards the features the crosswalk names. */
export async function featureEvidence(
  organisationId: string
): Promise<Record<string, number>> {
  return withOrganisation(organisationId, async () => {
    const n = async (query: Promise<Array<{ n: number }>>) =>
      Number((await query)[0]?.n ?? 0);
    const approvedOfKind = async (kinds: string[]) =>
      n(
        db
          .select({ n: count() })
          .from(assessments)
          .innerJoin(
            templateVersions,
            eq(templateVersions.id, assessments.templateVersionId)
          )
          .innerJoin(templates, eq(templates.id, templateVersions.templateId))
          .where(
            and(
              eq(assessments.organisationId, organisationId),
              eq(assessments.status, 'approved'),
              inArray(
                templates.kind,
                kinds as Array<(typeof templates.kind.enumValues)[number]>
              )
            )
          )
      );
    // Supplier records include security and privacy due diligence, which says
    // nothing about AI; only assessments built on the AI supplier questions
    // count towards it.
    const approvedAiSupplierAssessments = async () => {
      // One row per template version, so each definition is read once however
      // many assessments ran against it.
      const versions = await db
        .select({ definition: templateVersions.definition, n: count() })
        .from(assessments)
        .innerJoin(
          templateVersions,
          eq(templateVersions.id, assessments.templateVersionId)
        )
        .innerJoin(templates, eq(templates.id, templateVersions.templateId))
        .where(
          and(
            eq(assessments.organisationId, organisationId),
            eq(assessments.status, 'approved'),
            eq(templates.kind, 'supplier_record')
          )
        )
        .groupBy(templateVersions.id);
      return versions
        .filter((v) => isAiSupplierDefinition(v.definition))
        .reduce((sum, v) => sum + Number(v.n), 0);
    };
    const stagesOf = (
      stages: Array<'pilot' | 'production' | 'retiring' | 'retired'>
    ) =>
      n(
        db
          .select({ n: count() })
          .from(aiUseCases)
          .where(
            and(
              eq(aiUseCases.organisationId, organisationId),
              inArray(aiUseCases.lifecycleStage, stages)
            )
          )
      );
    const all = (
      table:
        | typeof aiUseCases
        | typeof aiUseCaseRequests
        | typeof risks
        | typeof trainingRecords
        | typeof aiIncidents
        | typeof atrsRecords
        | typeof aiAssuranceRecords
    ) =>
      n(
        db
          .select({ n: count() })
          .from(table)
          .where(eq(table.organisationId, organisationId))
      );

    const [
      register,
      intake,
      aiAssessed,
      riskRows,
      appetite,
      chains,
      boards,
      live,
      retired,
      training,
      suppliers,
      incidents,
      atrs,
      eia,
      dpia,
      assurance
    ] = await Promise.all([
      all(aiUseCases),
      all(aiUseCaseRequests),
      approvedOfKind(['ai_risk']),
      all(risks),
      n(
        db
          .select({ n: count() })
          .from(riskAppetites)
          .where(
            and(
              eq(riskAppetites.organisationId, organisationId),
              eq(riskAppetites.status, 'approved')
            )
          )
      ),
      n(
        db
          .select({ n: count() })
          .from(workflowDefinitions)
          .where(eq(workflowDefinitions.organisationId, organisationId))
      ),
      n(
        db
          .select({ n: count() })
          .from(workflowStages)
          .innerJoin(
            workflowDefinitions,
            eq(workflowDefinitions.id, workflowStages.workflowDefinitionId)
          )
          .where(
            and(
              eq(workflowDefinitions.organisationId, organisationId),
              isNotNull(workflowStages.boardName)
            )
          )
      ),
      stagesOf(['pilot', 'production']),
      stagesOf(['retiring', 'retired']),
      all(trainingRecords),
      approvedAiSupplierAssessments(),
      all(aiIncidents),
      all(atrsRecords),
      approvedOfKind(['eia']),
      approvedOfKind(['dpia']),
      all(aiAssuranceRecords)
    ]);

    const counts: Record<Feature, number> = {
      ai_register: register,
      ai_intake: intake,
      ai_risk_assessment: aiAssessed,
      risk_register: riskRows,
      risk_appetite: appetite,
      approval_chains: chains,
      ai_board: boards,
      ai_assurance: assurance,
      lifecycle_gates: live,
      retirement: retired,
      training,
      ai_suppliers: suppliers,
      ai_incidents: incidents,
      atrs,
      eia,
      dpia
    };
    return counts;
  });
}

export type ProfileRow = {
  id: string;
  fn: string;
  category: number;
  text: string;
  current: ProfileStatus | null;
  target: ProfileStatus | null;
  notes: string | null;
  /** The status under 1.0 that nobody has yet judged against the draft's wording. */
  toConfirm: ProfileStatus | null;
  /** The draft's title, and how its outcome compares with 1.0's. Null under 1.0. */
  draft: {
    title: string | null;
    change: SiRmfChange;
    asks: string | null;
    dropped: string | null;
  } | null;
  updatedBy: string | null;
  updatedAt: Date | null;
  evidence: Array<{ feature: string; label: string; count: number }>;
  /** What the organisation's competence level claims towards it. */
  coverage: SubcategoryCoverage;
};

function storedItems(
  tx: Pick<Db, 'select'>,
  organisationId: string,
  edition: NistEdition
) {
  return tx
    .select()
    .from(frameworkProfileItems)
    .where(
      and(
        eq(frameworkProfileItems.organisationId, organisationId),
        inArray(frameworkProfileItems.framework, frameworksRead(edition))
      )
    );
}

/**
 * Where each function stands, without the evidence counts or the rows: what
 * the home page shows, read from the profile items alone so the home does not
 * pay for the whole profile page.
 */
export async function nistProfileTally(organisationId: string) {
  const [level, edition] = await Promise.all([
    competenceLevelOf(organisationId),
    nistEditionOf(organisationId)
  ]);
  const { functions, subcategories, coverageOf } = NIST_EDITIONS[edition];
  return withOrganisation(organisationId, async () => {
    const standing = await standingsOf(db, organisationId, edition);
    return {
      edition,
      functions: functions.map((f) => ({
        fn: f.fn,
        label: f.label,
        // Against the level's scope: a Starter organisation is not shown the
        // outcomes it has deferred as work it has not started.
        tally: tally(
          subcategories
            .map(subcategoryId)
            .filter(
              (code) =>
                code.startsWith(`${f.fn} `) &&
                inScope(coverageOf(code, level).coverage)
            )
            .map((code) => standing.get(code)!)
        )
      }))
    };
  });
}

/** Where every outcome of an edition stands, inside the caller's transaction and organisation. */
export async function standingsOf(
  tx: Pick<Db, 'select'>,
  organisationId: string,
  edition: NistEdition
) {
  return standings(edition, await storedItems(tx, organisationId, edition));
}

/**
 * The edition that may be asked for whichever is in force: 1.0, which the draft
 * leaves readable. The draft is opted in to, so nobody reads it by asking.
 */
export type AskableEdition = Extract<NistEdition, 'ai_rmf_1_0'>;

/**
 * The whole profile, grouped by function and category, with a tally for each
 * function: against the edition the organisation works to, or the one asked for.
 */
export async function nistProfile(
  organisationId: string,
  asked?: AskableEdition
) {
  const [level, inForce] = await Promise.all([
    competenceLevelOf(organisationId),
    nistEditionOf(organisationId)
  ]);
  const edition = asked ?? inForce;
  const text = NIST_EDITIONS[edition];
  return withOrganisation(organisationId, async () => {
    const [stored, counts] = await Promise.all([
      storedItems(db, organisationId, edition),
      featureEvidence(organisationId)
    ]);
    const standing = standings(edition, stored);

    const rows: ProfileRow[] = text.subcategories.map((s) => {
      const id = subcategoryId(s);
      const at = standing.get(id)!;
      return {
        id,
        fn: s.fn,
        category: s.category,
        text: s.text,
        current: at.current,
        target: at.target,
        notes: at.notes,
        toConfirm: at.toConfirm,
        draft: s.change
          ? {
              title: s.title ?? null,
              change: s.change,
              asks: s.asks ?? null,
              dropped: s.dropped ?? null
            }
          : null,
        updatedBy: at.updatedByLabel,
        updatedAt: at.updatedAt,
        evidence: GOVERN_FEATURES_TO_NIST.filter((f) =>
          f.subcategories.includes(id)
        ).map((f) => ({
          feature: f.feature,
          label: f.label,
          count: counts[f.feature] ?? 0
        })),
        coverage: text.coverageOf(id, level)
      };
    });

    const functions = text.functions.map((f) => {
      const inFn = rows.filter((r) => r.fn === f.fn);
      return {
        ...f,
        tally: tally(inFn),
        categories: text.categories
          .filter((c) => c.fn === f.fn)
          .map((c) => ({
            ...c,
            rows: inFn.filter((r) => r.category === c.category)
          }))
      };
    });
    const scoped = rows.filter((r) => inScope(r.coverage.coverage));
    return {
      functions,
      tally: tally(rows),
      rows,
      level,
      edition,
      inForce,
      /** Against the subcategories the level claims towards. */
      scope: {
        count: scoped.length,
        partial: scoped.filter((r) => r.coverage.coverage === 'partial').length,
        tally: tally(scoped)
      }
    };
  });
}

/** Record where the organisation stands on one subcategory, and where it means to be. */
export async function setProfileItem(input: {
  organisationId: string;
  code: string;
  /** The edition the person was reading: a status means nothing against another text. */
  edition: string;
  current: string | null;
  target: string | null;
  notes?: string | null;
  actor: Actor;
}) {
  const { edition } = input;
  if (!isNistEdition(edition))
    throw new ProfileRefused('No such edition of the framework.');
  const text = NIST_EDITIONS[edition];
  if (!text.subcategories.some((s) => subcategoryId(s) === input.code))
    throw new ProfileRefused('No such NIST AI RMF subcategory.');
  const current = input.current || null;
  const target = input.target || null;
  if (current !== null && !isProfileStatus(current))
    throw new ProfileRefused('Choose where it stands now.');
  if (target !== null && !isProfileStatus(target))
    throw new ProfileRefused('Choose the target.');
  const notes = input.notes?.trim() || null;
  if (notes && notes.length > 2000)
    throw new ProfileRefused('Keep the notes under 2,000 characters.');

  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      if ((await nistEditionOf(input.organisationId, tx)) !== edition)
        throw new ProfileRefused(
          'The organisation has changed which edition of the framework it works to since this page was opened. Reload it before saving.'
        );
      const at = standings(
        edition,
        await storedItems(tx, input.organisationId, edition).for('update')
      ).get(input.code)!;
      const before = at.own;
      const unchanged =
        at.current === current && at.target === target && at.notes === notes;
      if (unchanged) return { changed: false };

      // Saving only a target judges nothing, so a status showing from 1.0 is
      // not copied into the draft's row as if somebody had.
      const judged = at.judged || at.current !== current || at.notes !== notes;
      const values = {
        currentStatus: judged ? current : null,
        targetStatus: target,
        notes: judged ? notes : null,
        edition: judged ? text.textEdition : null,
        updatedByUserId: input.actor.actorUserId ?? null,
        updatedByLabel: input.actor.actorLabel,
        updatedAt: new Date()
      };
      const [row] = before
        ? await tx
            .update(frameworkProfileItems)
            .set(values)
            .where(eq(frameworkProfileItems.id, before.id))
            .returning()
        : await tx
            .insert(frameworkProfileItems)
            .values({
              organisationId: input.organisationId,
              framework: text.profileFramework,
              code: input.code,
              ...values
            })
            .returning();

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'ai_profile.item_set',
        subjectType: 'framework_profile_item',
        subjectId: row.id,
        before: before
          ? {
              current: before.currentStatus,
              target: before.targetStatus,
              notes: before.notes
            }
          : null,
        after: { code: input.code, current, target, notes },
        metadata: {
          ...editionMetadata(edition),
          ...(at.toConfirm ? { statusUnderAiRmf1: at.toConfirm } : {})
        }
      });
      return { changed: true };
    })
  );
}

/**
 * The profile as a spreadsheet, one row per subcategory, for a board pack or
 * for the Portal to write up. Recorded, as every export is.
 */
export async function exportNistProfile(input: {
  organisationId: string;
  organisationName: string;
  /** The edition on screen, where it is not the one the organisation works to. */
  edition?: AskableEdition;
  actor: Actor;
}) {
  const { rows, edition } = await nistProfile(
    input.organisationId,
    input.edition
  );
  const { publication, dataset } = NIST_EDITIONS[edition];
  const isDraft = edition === 'si_rmf_2_0_draft';
  const label = (s: ProfileStatus | null) =>
    s ? PROFILE_STATUS_LABEL[s] : 'Not assessed';
  const body = toCsv(
    [
      'Function',
      'Subcategory',
      'Outcome',
      'Current',
      'Target',
      'Gap',
      'Scope at this level',
      'Notes',
      'Evidence in Govern',
      'Updated by',
      'Updated at',
      ...(isDraft
        ? [
            'Title',
            'Compared with AI RMF 1.0',
            'AI RMF 1.0 status to confirm',
            'Edition'
          ]
        : [])
    ],
    rows.map((r) => [
      r.fn,
      r.id,
      r.text,
      label(r.current),
      r.target ? PROFILE_STATUS_LABEL[r.target] : 'Not set',
      isGap(r.current, r.target) ? 'Yes' : '',
      COVERAGE_LABEL[r.coverage.coverage],
      r.notes ?? '',
      r.evidence.map((e) => `${e.label}: ${e.count}`).join('; '),
      r.updatedBy ?? '',
      r.updatedAt ? r.updatedAt.toISOString() : '',
      ...(isDraft && r.draft
        ? [
            r.draft.title ?? '',
            SI_RMF_CHANGE_LABEL[r.draft.change],
            r.toConfirm ? PROFILE_STATUS_LABEL[r.toConfirm] : '',
            publication
          ]
        : [])
    ])
  );

  await withOrganisation(input.organisationId, () =>
    db.transaction((tx) =>
      appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'data.exported',
        subjectType: 'organisation',
        subjectId: input.organisationId,
        after: { dataset, format: 'csv', rows: rows.length },
        metadata: editionMetadata(edition)
      })
    )
  );
  return {
    body,
    filename: exportFilename(dataset, input.organisationName, new Date())
  };
}

/** The shape of the Integration API's profile export; bump on any change, minor when additive. */
export const PROFILE_EXPORT_VERSION = '1.1';

/**
 * The profile for the Integration API (`GET /api/v1/export/ai-profile`), for
 * the Portal to write an AI RMF profile document from. Always AI RMF 1.0, which
 * the API promises, whichever edition the organisation works to.
 *
 * Recorded like the CSV download: the profile is people's own account of where
 * the organisation falls short, and who took it out of Govern belongs on the
 * record whether that was a person or a connection.
 */
export async function aiProfileExport(input: {
  organisationId: string;
  actor: Actor;
}) {
  const [profile, [org]] = await Promise.all([
    nistProfile(input.organisationId, 'ai_rmf_1_0'),
    withOrganisation(input.organisationId, () =>
      db
        .select({
          name: organisations.name,
          slug: organisations.slug,
          aiFramework: organisations.aiFramework
        })
        .from(organisations)
        .where(eq(organisations.id, input.organisationId))
    )
  ]);

  await withOrganisation(input.organisationId, () =>
    db.transaction((tx) =>
      appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'data.exported',
        subjectType: 'organisation',
        subjectId: input.organisationId,
        after: {
          dataset: 'nist-ai-rmf-profile',
          format: 'json',
          rows: profile.rows.length
        }
      })
    )
  );

  return {
    profileVersion: PROFILE_EXPORT_VERSION,
    generatedAt: new Date().toISOString(),
    organisation: {
      name: org.name,
      slug: org.slug,
      aiFramework: org.aiFramework,
      competenceLevel: profile.level
    },
    framework: {
      id: NIST_EDITIONS.ai_rmf_1_0.profileFramework,
      name: 'NIST AI Risk Management Framework',
      edition: '1.0',
      publication: NIST_EDITIONS.ai_rmf_1_0.publication,
      source: NIST_EDITIONS.ai_rmf_1_0.source
    },
    summary: { subcategories: profile.rows.length, ...profile.tally },
    functions: profile.functions.map((f) => ({
      function: f.fn,
      label: f.label,
      summary: f.summary,
      tally: f.tally
    })),
    subcategories: profile.rows.map((r) => ({
      id: r.id,
      function: r.fn,
      category: `${r.fn} ${r.category}`,
      outcome: r.text,
      current: r.current,
      target: r.target,
      gap: isGap(r.current, r.target),
      scope: r.coverage.coverage,
      notes: r.notes,
      evidence: r.evidence,
      updatedBy: r.updatedBy,
      updatedAt: r.updatedAt ? r.updatedAt.toISOString() : null
    }))
  };
}

/**
 * Set a target on every subcategory the organisation's level claims towards
 * that has none yet: achieved where the level covers it fully, partly where
 * only partly. A target somebody already set is theirs and is left alone, and
 * nothing deferred is given one. Each target set is recorded as if set by
 * hand, with the reason.
 */
export async function setTargetsForLevel(input: {
  organisationId: string;
  actor: Actor;
}): Promise<{ set: number; level: CompetenceLevel }> {
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      // Read with the targets, so a level changed meanwhile is not applied.
      const level = await competenceLevelOf(input.organisationId, tx);
      // GRC Professional claims every subcategory: suggesting Achieved for
      // all 72 would be a target nobody chose.
      if (level === 'professional')
        throw new ProfileRefused(
          'Targets are suggested only at Starter and Basic GRC competence. At GRC Professional, set each one.'
        );
      const edition = await nistEditionOf(input.organisationId, tx);
      const text = NIST_EDITIONS[edition];
      const standing = standings(
        edition,
        await storedItems(tx, input.organisationId, edition).for('update')
      );
      let set = 0;
      for (const s of text.subcategories) {
        const code = subcategoryId(s);
        const target = suggestedTarget(text.coverageOf(code, level).coverage);
        const at = standing.get(code)!;
        const before = at.own;
        if (!target || at.target) continue;
        const values = {
          targetStatus: target,
          updatedByUserId: input.actor.actorUserId ?? null,
          updatedByLabel: input.actor.actorLabel,
          updatedAt: new Date()
        };
        const [row] = before
          ? await tx
              .update(frameworkProfileItems)
              .set(values)
              .where(eq(frameworkProfileItems.id, before.id))
              .returning()
          : await tx
              .insert(frameworkProfileItems)
              .values({
                organisationId: input.organisationId,
                framework: text.profileFramework,
                code,
                ...values
              })
              .returning();
        await appendAuditEvent(tx, {
          ...input.actor,
          organisationId: input.organisationId,
          action: 'ai_profile.item_set',
          subjectType: 'framework_profile_item',
          subjectId: row.id,
          before: before
            ? {
                current: before.currentStatus,
                target: before.targetStatus,
                notes: before.notes
              }
            : null,
          after: {
            code,
            current: at.current,
            target,
            notes: at.notes
          },
          metadata: {
            reason: 'targets_for_level',
            level: LEVEL_LABEL[level],
            ...editionMetadata(edition)
          }
        });
        set += 1;
      }
      return { set, level };
    })
  );
}
