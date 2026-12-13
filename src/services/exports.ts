import { and, asc, eq, inArray } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { db, withOrganisation } from '@/db/client';
import {
  aiUseCases,
  assessments,
  auditEvents,
  entities,
  informationRequestRegulatorEvents,
  informationRequestReviews,
  mitigations,
  riskAcceptances,
  risks,
  templates,
  templateVersions,
  users
} from '@/db/schema';
import { categoryLabel } from '@/lib/ai-frameworks';
import {
  ASSET_GAP_WORDS,
  classificationLabel,
  HOSTING_LABEL
} from '@/lib/assets/register';
import { describeDetails, typeLabel } from '@/lib/assets/types';
import { appendAuditEvent, GENESIS_HASH } from '@/lib/audit';
import { BOM, toCsv } from '@/lib/csv';
import {
  ART9_CONDITIONS,
  describeArt10,
  describeSchedule1
} from '@/lib/dpa2018/schedule-1';
import { consentWords } from '@/lib/dsar/exemption-log';
import { JURISDICTION_SHORT } from '@/lib/dsr/statutory';
import { OUTCOME_LABEL } from '@/lib/foi/report';
import { REGIME } from '@/lib/foi/statutory';
import { describeBases, RECOGNISED_CONDITIONS } from '@/lib/gdpr/lawful-basis';
import { legalRefMap } from '@/lib/legal-refs';
import { PRODUCT_NAME } from '@/lib/product';
import { NOTICE_WORDS } from '@/lib/renewals';
import { questionsOf } from '@/lib/templates/logic';
import { AI_STANDING_LABEL } from '@/lib/thirdparty/ai-procurement';
import { OUTCOME_LABEL as REVIEW_OUTCOME_LABEL } from '@/lib/thirdparty/review';
import { TIER_LABEL } from '@/lib/thirdparty/tier';

import { gapsFor } from './ai-register';
import { aiRiskLog, treatmentWords } from './ai-risk-profile';
import { assetTypology } from './asset-types';
import { breachRegister } from './breaches';
import { contractRegister, type ContractViewer } from './contracts';
import { libraryFor } from './countries';
import { requestMetrics, requestRegister } from './data-subject-requests';
import { exemptionLog } from './dsar-exemption-log';
import { assetRegister } from './information-assets';
import {
  decisionsOf,
  informationRequestRegister
} from './information-requests';
import { GAP_WORDS, listActivities } from './ropa';
import type { Actor } from './templates';
import {
  listSuppliers,
  PRIVACY_STANDING_LABEL,
  GAP_WORDS as SUPPLIER_GAP_WORDS
} from './third-party';
import { trendFor } from './trends';

/**
 * Data out, for people rather than machines.
 *
 * The versioned API under /api/v1/export serves other systems. This serves a
 * person who has been asked for a spreadsheet — by an auditor, a regulator, or
 * a board paper — and it is a different job: flat, readable, and openable in
 * whatever they already have.
 *
 * Documents are not here on purpose. A rendered DPIA belongs to the Waivern
 * Compliance Portal, which generates from the facts this platform exports;
 * building a second document generator would duplicate it and the two would
 * disagree.
 */

export type Dataset =
  | 'risks'
  | 'assessments'
  | 'ai-register'
  | 'ai-risks'
  | 'ropa'
  | 'assets'
  | 'third-parties'
  | 'contracts'
  | 'breaches'
  | 'requests'
  | 'exemptions'
  | 'information-requests'
  | 'trends'
  | 'countries'
  | 'audit';

export const DATASET_LABEL: Record<Dataset, string> = {
  risks: 'Risk register',
  assessments: 'Assessments',
  'ai-register': 'AI register',
  'ai-risks': 'AI risk log',
  ropa: 'Processing register (Article 30)',
  assets: 'Information asset register',
  'third-parties': 'Third parties (Article 28)',
  contracts: 'Supplier contracts',
  breaches: 'Breach register (Article 33(5))',
  requests: 'Data subject requests',
  exemptions: 'Subject access exemption log',
  'information-requests': 'Freedom of information requests',
  trends: 'Trends by month',
  countries: 'Country library',
  audit: 'Audit log'
};

export type ExportResult = {
  filename: string;
  body: string;
  contentType: string;
  rows: number;
  /** Said out loud when the export cannot stand on its own. See `audit`. */
  caveat?: string;
};

export async function exportRisks(
  organisationId: string,
  entityIds: string[] | null
) {
  return withOrganisation(organisationId, async () => {
    const rows = await db
      .select({ risk: risks, entity: entities.name, owner: users.email })
      .from(risks)
      .innerJoin(entities, eq(entities.id, risks.entityId))
      .leftJoin(users, eq(users.id, risks.ownerId))
      .where(
        entityIds === null
          ? eq(risks.organisationId, organisationId)
          : and(
              eq(risks.organisationId, organisationId),
              inArray(risks.entityId, entityIds)
            )
      )
      .orderBy(asc(risks.reference));

    const treatments = rows.length
      ? await db
          .select()
          .from(mitigations)
          .where(
            inArray(
              mitigations.riskId,
              rows.map((r) => r.risk.id)
            )
          )
      : [];
    const live = rows.length
      ? await db
          .select()
          .from(riskAcceptances)
          .where(
            inArray(
              riskAcceptances.riskId,
              rows.map((r) => r.risk.id)
            )
          )
      : [];

    return {
      columns: [
        'Reference',
        'Entity',
        'Title',
        'Description',
        'Status',
        'Owner',
        'Inherent likelihood',
        'Inherent impact',
        'Inherent score',
        'Inherent tier',
        'Residual likelihood',
        'Residual impact',
        'Residual score',
        'Residual tier',
        'Mitigations',
        'Mitigations verified',
        'Accepted by',
        'Acceptance rationale',
        'Acceptance expires',
        'Acceptance lapsed',
        'Next review',
        'Opened',
        'Closed'
      ],
      rows: rows.map(({ risk, entity, owner }) => {
        const mine = treatments.filter((m) => m.riskId === risk.id);
        const acceptance = live.find(
          (a) => a.riskId === risk.id && !a.supersededAt && !a.revokedAt
        );
        return [
          risk.reference,
          entity,
          risk.title,
          risk.description,
          risk.status,
          owner,
          risk.inherentLikelihood,
          risk.inherentImpact,
          risk.inherentScore,
          risk.inherentTier,
          risk.residualLikelihood,
          risk.residualImpact,
          risk.residualScore,
          risk.residualTier,
          mine.length,
          mine.filter((m) => m.status === 'verified').length,
          acceptance?.acceptedByLabel ?? null,
          acceptance?.rationale ?? null,
          acceptance?.expiresAt ?? null,
          // Stated rather than left to be worked out from a date, so a lapsed
          // acceptance cannot read as current in a spreadsheet either.
          acceptance
            ? acceptance.expiresAt.getTime() <= Date.now()
              ? 'yes'
              : 'no'
            : null,
          risk.nextReviewAt,
          risk.openedAt,
          risk.closedAt
        ];
      })
    };
  });
}

export async function exportAssessments(
  organisationId: string,
  entityIds: string[] | null
) {
  return withOrganisation(organisationId, async () => {
    const rows = await db
      .select({
        assessment: assessments,
        entity: entities.name,
        kind: templates.kind,
        templateName: templates.name,
        version: templateVersions.version,
        definition: templateVersions.definition,
        owner: users.email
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
        entityIds === null
          ? eq(assessments.organisationId, organisationId)
          : and(
              eq(assessments.organisationId, organisationId),
              inArray(assessments.entityId, entityIds)
            )
      )
      .orderBy(asc(assessments.reference));

    // Resolved once, not per row: an organisation has one reference library and
    // most assessments cite the same handful of articles.
    const refs = await legalRefMap();

    /**
     * The law an assessment was answered against.
     *
     * Read from the version it actually ran on rather than from the template as
     * it stands today, so an export of an assessment approved last year cites
     * what it was assessed against. A lawyer reviewing it should not have to
     * work out which questions were on the page at the time.
     */
    const citationsFor = (definition: (typeof rows)[number]['definition']) => {
      const codes = new Set<string>();
      for (const { question } of questionsOf(definition.schema)) {
        for (const code of question.legalRefs ?? []) codes.add(code);
      }
      return [...codes]
        .map((code) => {
          const ref = refs[code];
          return ref ? `${ref.regime} ${ref.citation}` : `${code} (unknown)`;
        })
        .sort()
        .join('; ');
    };

    return {
      columns: [
        'Reference',
        'Entity',
        'Title',
        'Type',
        'Template',
        'Template version',
        'Status',
        'Owner',
        'Score',
        'Band',
        'Tier',
        'Legal references',
        'Created',
        'Submitted',
        'Completed'
      ],
      rows: rows.map((r) => [
        r.assessment.reference,
        r.entity,
        r.assessment.title,
        r.kind,
        r.templateName,
        r.version,
        r.assessment.status,
        r.owner,
        r.assessment.scoreValue,
        r.assessment.scoreBand,
        r.assessment.scoreTier,
        citationsFor(r.definition),
        r.assessment.createdAt,
        r.assessment.submittedAt,
        r.assessment.completedAt
      ])
    };
  });
}

export async function exportAiRegister(
  organisationId: string,
  entityIds: string[] | null
) {
  return withOrganisation(organisationId, async () => {
    const officers = alias(users, 'governance_officer');
    const rows = await db
      .select({
        useCase: aiUseCases,
        entity: entities.name,
        owner: users.email,
        officer: officers.email
      })
      .from(aiUseCases)
      .innerJoin(entities, eq(entities.id, aiUseCases.entityId))
      .leftJoin(users, eq(users.id, aiUseCases.ownerId))
      .leftJoin(officers, eq(officers.id, aiUseCases.governanceOfficerId))
      .where(
        entityIds === null
          ? eq(aiUseCases.organisationId, organisationId)
          : and(
              eq(aiUseCases.organisationId, organisationId),
              inArray(aiUseCases.entityId, entityIds)
            )
      )
      .orderBy(asc(aiUseCases.reference));

    return {
      columns: [
        'Reference',
        'Entity',
        'Name',
        'Purpose',
        'Type',
        'Provenance',
        'Stage',
        'Deployment',
        'Vendor',
        'Model',
        'Owner',
        'AI governance officer',
        'Team',
        'Processes personal data',
        'Outstanding',
        'Live since',
        'Next review',
        'Retired'
      ],
      rows: rows.map(({ useCase, entity, owner, officer }) => [
        useCase.reference,
        entity,
        useCase.name,
        useCase.purpose,
        useCase.systemType,
        useCase.provenance,
        useCase.lifecycleStage,
        useCase.deploymentPattern,
        useCase.vendor,
        useCase.modelName,
        owner,
        officer,
        useCase.responsibleTeam,
        useCase.processesPersonalData === null
          ? null
          : useCase.processesPersonalData
            ? 'yes'
            : 'no',
        // Computed at export, matching what the register shows — a stored copy
        // would disagree with the screen the moment anything changed.
        gapsFor(useCase, null).join('; ') || 'nothing',
        useCase.liveSince,
        useCase.nextReviewAt,
        useCase.retiredAt
      ])
    };
  });
}

export async function exportCountries(organisationId: string) {
  return withOrganisation(organisationId, async () => {
    const library = await libraryFor(organisationId);
    return {
      columns: [
        'Code',
        'Country',
        'UK approval (Article 45A)',
        'UK note',
        'EU adequacy',
        'EU note',
        'Government access',
        'Redress',
        'Summary',
        'Source of this entry',
        'Last checked',
        'Checked by',
        'Next review',
        'Overdue'
      ],
      rows: library.map((c) => [
        c.code,
        c.name,
        c.ukAdequacy,
        c.ukAdequacyNote,
        c.euAdequacy,
        c.euAdequacyNote,
        c.governmentAccess,
        c.redress,
        c.summary,
        c.isOverride ? 'your organisation' : 'shared library',
        c.reviewedAt,
        c.reviewedBy,
        c.nextReviewAt,
        c.stale ? 'yes' : 'no'
      ])
    };
  });
}

/**
 * The audit log, and what an extract of it can and cannot prove.
 *
 * Each event carries the hash of its predecessor, so a *complete* chain can be
 * recomputed by anyone holding it — which is the point of exporting it at all.
 * A filtered extract cannot: the events between the ones you kept are missing,
 * so the links do not join up, and recomputing it will fail on the first gap.
 *
 * Both are useful and the difference matters, so the export says which one this
 * is rather than leaving a recipient to discover it when verification fails.
 */
export async function exportAudit(
  organisationId: string,
  entityIds: string[] | null
) {
  return withOrganisation(organisationId, async () => {
    const complete = entityIds === null;

    const rows = await db
      .select()
      .from(auditEvents)
      .where(
        complete
          ? eq(auditEvents.organisationId, organisationId)
          : and(
              eq(auditEvents.organisationId, organisationId),
              inArray(auditEvents.entityId, entityIds)
            )
      )
      .orderBy(asc(auditEvents.seq));

    return {
      complete,
      columns: [
        'Sequence',
        'At',
        'Actor kind',
        'Actor',
        'Action',
        'Subject type',
        'Subject',
        'Entity',
        'Before',
        'After',
        'Metadata',
        'Previous hash',
        'Hash',
        'Actor user',
        'Scheme',
        'Content digest',
        'Contents erased at',
        'Erased by',
        'Id'
      ],
      rows: rows.map((e) => [
        e.seq,
        e.at,
        e.actorKind,
        e.actorLabel,
        e.action,
        e.subjectType,
        e.subjectId,
        e.entityId,
        e.before,
        e.after,
        e.metadata,
        e.prevHash,
        e.hash,
        e.actorUserId,
        e.scheme,
        e.contentDigest,
        e.erasedAt,
        e.erasedBy,
        e.id
      ]),
      caveat: complete
        ? undefined
        : 'This is an extract filtered to the entities you can see. The hash chain ' +
          'cannot be verified from it, because the events in between are missing. ' +
          'A verifiable export requires organisation-wide audit access.'
    };
  });
}

/**
 * How a recipient checks the chain themselves.
 *
 * Shipped with a complete export, because tamper-evidence that only we can
 * check is not evidence — it is a claim. Anyone with the file and a SHA-256
 * implementation can reproduce it.
 */
export function verificationManifest(
  organisationName: string,
  rows: number
): string {
  return [
    `${PRODUCT_NAME} - audit log export`,
    `Organisation: ${organisationName}`,
    `Events: ${rows}`,
    ``,
    `Each event carries the SHA-256 of its predecessor. To verify this export`,
    `without trusting us:`,
    ``,
    `  1. Sort the events by Sequence, ascending. It starts at 1 with no gaps.`,
    `  2. For the first event, Previous hash must be:`,
    `     ${GENESIS_HASH}`,
    `  3. Where an event has a Content digest and its contents have not been`,
    `     erased, recompute the digest: SHA-256 of the JSON array`,
    `     [before | null, after | null, metadata]. It must equal Content digest.`,
    `  4. Recompute the hash, by the event's Scheme:`,
    ``,
    `     Scheme 1 (events written before digests were introduced):`,
    `     [organisationId, seq, at (ISO-8601), actorKind, actorUserId | null,`,
    `      actorLabel, action, subjectType, subjectId, entityId | null,`,
    `      before | null, after | null, metadata, prevHash]`,
    ``,
    `     Scheme 2:`,
    `     ["govern-audit-2", organisationId, seq, at (ISO-8601), actorKind,`,
    `      actorUserId | null, actorLabel, action, subjectType, subjectId,`,
    `      entityId | null, contentDigest, prevHash]`,
    ``,
    `     Serialise with object keys sorted, undefined dropped, dates as ISO`,
    `     strings, then SHA-256, hex encoded. It must equal Hash. Actor user is`,
    `     the actorUserId; Entity is the entityId.`,
    `  5. Each event's Previous hash must equal the preceding event's Hash.`,
    ``,
    `Erased contents. An event with "Contents erased at" set had its before,`,
    `after and metadata erased, because the records it describes were deleted`,
    `for good. Erased by is the Id of an audit.contents_erased event whose`,
    `metadata lists its sequence number; without one, the erasure is not`,
    `genuine. Events of that action, and audit.scheme_changed, are never`,
    `erased: their metadata is what this check reads. Skip`,
    `step 3 for it. Under scheme 2, step 4 still applies, from its digest.`,
    ``,
    `Moving from scheme 1. Where a chain began under scheme 1, the first scheme 2`,
    `event is audit.scheme_changed. Its metadata names the old head hash (its own`,
    `Previous hash) and a commitmentRoot: the SHA-256 of the JSON array of every`,
    `scheme 1 event's commitment, in order, where a commitment is the scheme 2`,
    `hash computed over that event's own fields and Content digest. Recompute`,
    `it. This is how a scheme 1 event whose contents were later erased is`,
    `checked, since its scheme 1 hash needs the contents.`,
    ``,
    `Any mismatch means the record was altered after it was written, and names`,
    `the first event where that happened.`
  ].join('\n');
}

/**
 * Exporting governance data is itself an act worth recording.
 *
 * Somebody took the risk register out of the building. In a platform whose
 * whole argument is an unbroken record of who did what, leaving that particular
 * thing unrecorded would be a strange omission.
 */
export async function recordExport(input: {
  organisationId: string;
  dataset: Dataset;
  rows: number;
  complete?: boolean;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, async () => {
    return db.transaction((tx) =>
      appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'data.exported',
        subjectType: 'organisation',
        subjectId: input.organisationId,
        after: {
          dataset: input.dataset,
          rows: input.rows,
          ...(input.complete === undefined
            ? {}
            : { completeChain: input.complete })
        }
      })
    );
  });
}

export { toCsv };

/**
 * One dataset as the CSV a person downloads, whoever asks for it: the export
 * page for one spreadsheet, or the whole-organisation archive for all of them.
 *
 * @param entityIds the entities the person can see, or null for all of them
 */
export async function renderDataset(
  key: Dataset,
  organisationId: string,
  organisationName: string,
  entityIds: string[] | null,
  /** Who is exporting, for the contract terms they may see. Without one, none. */
  viewer?: ContractViewer
): Promise<{ body: string; rows: number; complete?: boolean }> {
  if (key === 'audit') {
    const result = await exportAudit(organisationId, entityIds);
    // The manifest travels with the data. Tamper-evidence a recipient cannot
    // check without asking us is a claim, not evidence.
    const header = result.complete
      ? verificationManifest(organisationName, result.rows.length)
      : `${PRODUCT_NAME} - audit log extract\n\n${result.caveat}`;
    // The mark leads the file, ahead of the commentary — it only works at byte
    // zero, and anywhere else it silently becomes part of the first column name.
    const body =
      BOM +
      header
        .split('\n')
        .map((line) => `# ${line}`)
        .join('\n') +
      '\n\n' +
      toCsv(result.columns, result.rows, false);
    return { body, rows: result.rows.length, complete: result.complete };
  }
  const result = await DATASET_EXPORT[key](organisationId, entityIds, viewer);
  return { body: toCsv(result.columns, result.rows), rows: result.rows.length };
}

type Table = { columns: string[]; rows: unknown[][] };

const DATASET_EXPORT: Record<
  Exclude<Dataset, 'audit'>,
  (
    organisationId: string,
    entityIds: string[] | null,
    viewer?: ContractViewer
  ) => Promise<Table>
> = {
  risks: exportRisks,
  assessments: exportAssessments,
  'ai-register': exportAiRegister,
  'ai-risks': exportAiRiskLog,
  ropa: exportRopa,
  assets: exportAssets,
  'third-parties': (org) => exportThirdParties(org),
  contracts: exportContracts,
  breaches: exportBreaches,
  requests: exportRequests,
  exemptions: exportExemptionLog,
  'information-requests': exportInformationRequests,
  trends: exportTrends,
  countries: (org) => exportCountries(org)
};

/**
 * The Article 30 register, as a regulator would ask for it.
 *
 * Column order follows Article 30(1) so a reader can check it off against the
 * Regulation, and the completeness columns come from the same code the screen
 * uses — an export that quietly disagreed with the screen about which records
 * were deficient would be worse than no export.
 */
export async function exportRopa(
  organisationId: string,
  entityIds: string[] | null
) {
  return withOrganisation(organisationId, async () => {
    // The register as it stands, as the screen shows it: retired records are
    // kept, and go out in the organisation's full export, not in this one.
    const rows = (await listActivities(organisationId, entityIds)).filter(
      (r) => !r.activity.retiredAt
    );

    return {
      columns: [
        'Reference',
        'Entity',
        'Activity',
        'Description',
        'Controller role',
        'Controller acted for',
        'Owner',
        'Purposes',
        'Lawful basis',
        'Annex 1 condition',
        'Note on the basis',
        'Categories of data subject',
        'Categories of personal data',
        'Special category condition',
        'Criminal offence condition',
        'Retention followed the policy document',
        'Categories of recipient',
        'Transfers',
        'Retention',
        'Security measures',
        'Systems',
        'Article 30 gaps',
        'Would fail an inspection',
        'Last updated'
      ],
      rows: rows.map(({ activity, entityName, ownerEmail, gaps, hardGaps }) => [
        activity.reference,
        entityName,
        activity.name,
        activity.description,
        activity.controllerRole,
        activity.controllerName,
        ownerEmail,
        (activity.purposes ?? []).join('; '),
        describeBases(activity.lawfulBases ?? []),
        activity.recognisedCondition
          ? RECOGNISED_CONDITIONS[activity.recognisedCondition].label
          : '',
        activity.lawfulBasis,
        (activity.subjectCategories ?? []).join('; '),
        (activity.dataCategories ?? []).join('; '),
        // Schedule 1 paragraph 41: the condition, and whether retention followed the policy document.
        activity.specialCategory === null
          ? 'not yet known'
          : !activity.specialCategory
            ? 'none'
            : [
                activity.art9Condition
                  ? ART9_CONDITIONS[activity.art9Condition].point
                  : 'none chosen',
                activity.schedule1Condition
                  ? describeSchedule1(activity.schedule1Condition)
                  : ''
              ]
                .filter(Boolean)
                .join('; '),
        activity.criminalOffence === null
          ? 'not yet known'
          : !activity.criminalOffence
            ? 'none'
            : activity.art10Condition
              ? describeArt10(activity.art10Condition)
              : 'none chosen',
        activity.retentionFollowsPolicy === null
          ? ''
          : activity.retentionFollowsPolicy
            ? 'yes'
            : `no${activity.retentionPolicyNote ? `: ${activity.retentionPolicyNote}` : ''}`,
        (activity.recipients ?? []).join('; '),
        (activity.transfers ?? [])
          .map((t) =>
            t.mechanism
              ? `${t.country} (${t.mechanism})`
              : `${t.country} (none recorded)`
          )
          .join('; '),
        activity.retention,
        activity.securityMeasures,
        (activity.systems ?? []).join('; '),
        gaps.map((g) => GAP_WORDS[g]).join('; ') || 'nothing',
        hardGaps.length > 0 ? 'yes' : 'no',
        activity.updatedAt
      ])
    };
  });
}

/**
 * The information asset register: each system or repository, where it is,
 * who owns it, and what it links to. Retired assets are included and say so.
 */
export async function exportAssets(
  organisationId: string,
  entityIds: string[] | null
) {
  const [rows, types] = await Promise.all([
    assetRegister(organisationId, entityIds, { links: true }),
    assetTypology(organisationId)
  ]);
  return {
    columns: [
      'Reference',
      'Entity',
      'Asset',
      'Type',
      'Description',
      'Information asset owner',
      'Hosting',
      'Hosted by',
      'Region',
      'Countries',
      'Classification',
      'Retention',
      'Details',
      'Expires',
      'Notice by',
      'Renews automatically',
      'Renewal',
      'Processing activities',
      'Third parties',
      'Risks',
      'Contracts',
      'Last reviewed',
      'Next review',
      'Outstanding',
      'Retired',
      'Retired because'
    ],
    rows: rows.map((r) => [
      r.asset.reference,
      r.entityName,
      r.asset.name,
      typeLabel(types, r.asset.assetType),
      r.asset.description,
      r.ownerEmail,
      r.asset.hosting ? HOSTING_LABEL[r.asset.hosting] : null,
      r.asset.hostedBy,
      r.asset.region,
      r.asset.countries.join('; '),
      classificationLabel(r.asset.classification),
      r.asset.retention,
      describeDetails(
        types.find((t) => t.key === r.asset.assetType),
        r.asset.details
      )
        .map((d) => `${d.label}: ${d.value}`)
        .join('; '),
      r.asset.expiresAt,
      r.asset.expiresAt ? r.noticeBy : null,
      r.asset.expiresAt ? (r.asset.autoRenews ? 'yes' : 'no') : null,
      r.asset.expiresAt ? NOTICE_WORDS[r.renewal] : null,
      r.activities.map((a) => `${a.reference} ${a.name}`).join('; '),
      r.suppliers.map((s) => s.name).join('; '),
      r.risks.map((k) => `${k.reference} ${k.title}`).join('; '),
      r.contracts.map((c) => `${c.reference} ${c.title}`).join('; '),
      r.asset.lastReviewedAt,
      r.asset.nextReviewAt,
      r.gaps.map((g) => ASSET_GAP_WORDS[g]).join('; ') || 'nothing',
      r.asset.retiredAt,
      r.asset.retiredReason
    ])
  };
}

/**
 * Third parties with the state of their Article 28 cover.
 *
 * The agreement columns describe the one in force, since that is what a
 * question about cover is actually asking. Superseded agreements stay in the
 * register and are reachable on the record.
 */
export async function exportThirdParties(organisationId: string) {
  return withOrganisation(organisationId, async () => {
    const rows = await listSuppliers(organisationId);

    return {
      columns: [
        'Third party',
        'Tier',
        'Why the tier differs from the suggestion',
        'Last review',
        'Review outcome',
        'Review conditions',
        'Next review',
        'Categories',
        'Description',
        'Owner',
        'Source',
        'Confirmed by a person',
        'Agreement',
        'Document reference',
        'Signed',
        'Expires',
        'Transfer mechanism',
        'Sub-processors',
        'Outstanding',
        'Not under contract',
        'Privacy standing',
        'AI standing',
        'AI conditions'
      ],
      rows: rows.map(
        ({ supplier, current, ownerEmail, gaps, hardGaps, privacy, ai }) => [
          supplier.name,
          supplier.tier ? TIER_LABEL[supplier.tier] : null,
          supplier.tierReason,
          supplier.lastReviewedAt,
          supplier.reviewOutcome
            ? REVIEW_OUTCOME_LABEL[supplier.reviewOutcome]
            : null,
          supplier.reviewConditions,
          supplier.nextReviewAt,
          (supplier.categories ?? []).join('; '),
          supplier.description,
          ownerEmail,
          supplier.sourceConnectionId ? 'connected tool' : 'person',
          supplier.reviewedAt,
          current?.title ?? null,
          current?.documentRef ?? null,
          current?.signedAt ?? null,
          current?.expiresAt ?? null,
          current?.transferMechanism ?? null,
          (current?.subProcessors ?? []).join('; '),
          gaps.map((g) => SUPPLIER_GAP_WORDS[g]).join('; ') || 'nothing',
          // Outside UK and EU law no contract is owed, so "no" would read as
          // a contract in force.
          privacy === 'out_of_scope'
            ? 'not applicable'
            : hardGaps.length > 0
              ? 'yes'
              : 'no',
          PRIVACY_STANDING_LABEL[privacy],
          AI_STANDING_LABEL[ai.standing],
          ai.assessed?.approved ? ai.assessed.conditions : null
        ]
      )
    };
  });
}

/**
 * Supplier contracts with their dates and notice. The value and currency are
 * filled in only where the person exporting may see that contract's terms,
 * and say so where they may not, so a blank is never read as "no value".
 */
export async function exportContracts(
  organisationId: string,
  entityIds: string[] | null,
  viewer?: ContractViewer
) {
  const rows = await contractRegister(
    organisationId,
    entityIds,
    viewer ?? { userId: '', grants: [] }
  );
  const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
  return {
    columns: [
      'Reference',
      'Entity',
      'Third party',
      'Contract',
      'Owner',
      'Value',
      'Currency',
      'Starts',
      'Ends',
      'Notice period (days)',
      'Notice by',
      'Renews automatically',
      'Notice',
      'Ended',
      'Ended because'
    ],
    rows: rows.map((r) => [
      r.contract.reference,
      r.entityName,
      r.supplierName,
      r.contract.title,
      r.ownerEmail,
      r.termsVisible ? r.contract.value : 'withheld',
      r.termsVisible ? r.contract.currency : 'withheld',
      day(r.contract.startsAt),
      day(r.contract.endsAt),
      r.contract.noticeDays,
      day(r.noticeBy),
      r.contract.autoRenews ? 'yes' : 'no',
      NOTICE_WORDS[r.notice],
      day(r.contract.endedAt),
      r.contract.endedReason
    ])
  };
}

/** The trend figures, for a board pack that needs numbers rather than a screenshot. */
export async function exportTrends(
  organisationId: string,
  entityIds: string[] | null
) {
  return withOrganisation(organisationId, async () => {
    const [{ points }, requests] = await Promise.all([
      trendFor(organisationId, entityIds, 12),
      requestMetrics(organisationId, entityIds, 12)
    ]);
    return {
      columns: [
        'Month',
        'Risks open at month end',
        'Risks raised',
        'Risks closed',
        'Assessments started',
        'Assessments decided',
        'Median days to decide',
        'Tasks completed',
        'Tasks breached',
        'Acceptances granted',
        'Acceptances lapsed',
        'Data subject requests received',
        'Requests answered',
        'Answered on time',
        'Answered late'
      ],
      // Counts only, so they ride along with the rest of the posture for
      // anybody who may read records; the register itself needs dsr.handle.
      rows: points.map((p, i) => [
        p.period,
        p.risksOpen,
        p.risksOpened,
        p.risksClosed,
        p.assessmentsStarted,
        p.assessmentsApproved,
        p.daysToDecide,
        p.tasksCompleted,
        p.tasksBreached,
        p.acceptancesGranted,
        p.acceptancesExpired,
        requests.byMonth[i]?.received ?? 0,
        requests.byMonth[i]?.answered ?? 0,
        requests.byMonth[i]?.onTime ?? 0,
        requests.byMonth[i]?.late ?? 0
      ])
    };
  });
}

/**
 * The Article 33(5) register.
 *
 * Every breach, including the ones judged not notifiable, with the reasoning
 * for each decision in its own column. That is the point of the record: a
 * regulator asking why something was not reported is asking about a sentence
 * somebody wrote, and an export that carried only outcomes would leave them
 * asking us instead of reading it.
 */
export async function exportBreaches(
  organisationId: string,
  entityIds: string[] | null
) {
  return withOrganisation(organisationId, async () => {
    const register = await breachRegister(organisationId, entityIds);

    const decision = (
      row: (typeof register.rows)[number],
      kind: string
    ): [string, string, string] => {
      // The latest decision of that kind: decisions are appended, and the most
      // recent is the position the organisation currently holds.
      const found = [...row.decisions].reverse().find((d) => d.kind === kind);
      if (!found) return ['', '', ''];
      return [
        found.outcome,
        found.statutoryBasis ?? 'not required by law',
        found.rationale
      ];
    };

    return {
      columns: [
        'Reference',
        'Entity',
        'What happened',
        'Description',
        'Breach or near miss',
        'Our role',
        'Became aware',
        'Known to be a breach',
        'Occurred',
        'Contained',
        'Kind',
        'Categories of data subject',
        'Categories of personal data',
        'People affected',
        'Records affected',
        'Special category',
        'Likely consequences',
        'Measures taken',
        'Data unintelligible',
        'Risk assessed as',
        'Seventy-two hour position',
        'Authority - outcome',
        'Authority - basis',
        'Authority - reasoning',
        'Data subjects - outcome',
        'Data subjects - basis',
        'Data subjects - reasoning',
        'Other decisions',
        'Status',
        'Closed',
        'Closure reasoning'
      ],
      rows: register.rows.map((row) => {
        const b = row.breach;
        const [aOut, aBasis, aWhy] = decision(row, 'supervisory_authority');
        const [sOut, sBasis, sWhy] = decision(row, 'data_subjects');
        const others = row.decisions
          .filter(
            (d) => !['supervisory_authority', 'data_subjects'].includes(d.kind)
          )
          .map(
            (d) => `${d.kind.replace(/_/g, ' ')}: ${d.outcome} - ${d.rationale}`
          )
          .join(' | ');

        return [
          b.reference,
          row.entityName,
          b.title,
          b.description,
          b.classification === 'near_miss' ? 'near miss' : 'breach',
          b.controllerRole,
          b.discoveredAt,
          // Only where it was first recorded as a near miss and its clock was
          // started later than its discovery.
          b.awareAt,
          b.occurredAt,
          b.containedAt,
          (b.categories ?? []).join('; '),
          (b.subjectCategories ?? []).join('; '),
          (b.dataCategories ?? []).join('; '),
          b.subjectsAffected,
          b.recordsAffected,
          b.specialCategory === null
            ? 'not known'
            : b.specialCategory
              ? 'yes'
              : 'no',
          b.likelyConsequences,
          b.measuresTaken,
          b.dataUnintelligible === null
            ? 'not known'
            : b.dataUnintelligible
              ? 'yes'
              : 'no',
          row.risk ?? 'not assessed',
          row.clock.words,
          aOut,
          aBasis,
          aWhy,
          sOut,
          sBasis,
          sWhy,
          others,
          b.status,
          b.closedAt,
          b.closureRationale
        ];
      })
    };
  });
}

/**
 * The register of data subject requests.
 *
 * Who asked, how to reach them and what they wrote stay behind: the reference
 * finds the record in Govern for anybody entitled to it, and a spreadsheet
 * sent to an auditor should not become a second copy of every requester's
 * personal data. What is kept is what an auditor asks about — the dates, the
 * deadline, and each decision with its reasoning.
 */
export async function exportRequests(
  organisationId: string,
  entityIds: string[] | null
) {
  return withOrganisation(organisationId, async () => {
    const register = await requestRegister(organisationId, entityIds);
    return {
      columns: [
        'Reference',
        'Entity',
        'Law',
        'Our role',
        'Rights',
        'Arrived by',
        'Received',
        'Identity asked for',
        'Identity confirmed',
        'Clock',
        'Extended',
        'Decisions',
        'Responded',
        'Response sent by',
        'On time',
        'Told of the right to complain',
        'Late because',
        'Status',
        'Closed',
        'Closure reasoning'
      ],
      rows: register.rows.map(
        ({ request: r, entityName, clock, extended, decisions }) => [
          r.reference,
          entityName,
          JURISDICTION_SHORT[r.jurisdiction],
          r.controllerRole,
          r.rights.join('; '),
          r.channel,
          r.receivedAt,
          r.identityRequestedAt,
          r.identityVerifiedAt,
          clock.words,
          extended ? 'yes' : 'no',
          decisions
            .map(
              (d) =>
                `${d.kind.replace(/_/g, ' ')}: ${d.outcome.replace(/_/g, ' ')}${d.statutoryBasis ? ` (${d.statutoryBasis})` : ''} - ${d.rationale}`
            )
            .join(' | '),
          r.respondedAt,
          r.responseChannel,
          clock.state === 'met' ? 'yes' : clock.state === 'late' ? 'no' : '',
          r.toldOfComplaintRight === null
            ? ''
            : r.toldOfComplaintRight
              ? 'yes'
              : 'no',
          r.lateReason,
          r.status,
          r.closedAt,
          r.closureRationale
        ]
      )
    };
  });
}

/**
 * The subject access exemption log (issue #117, section 4.8): one row per
 * provision relied on in each released disclosure, for the regulator. Built
 * from the released decisions; it never holds the redacted text.
 */
export async function exportExemptionLog(
  organisationId: string,
  entityIds: string[] | null
) {
  const rows = await exemptionLog(organisationId, entityIds);
  return {
    columns: [
      'Reference',
      'Entity',
      'Law',
      'Released',
      'Disclosure version',
      'Provision',
      'Reason',
      'Passages redacted',
      'Records with redactions',
      'Records withheld entirely',
      'Third parties',
      'Consent',
      'Decided by',
      'Approved by',
      'Approved by a second person',
      'Rationale',
      'Requester told the reason'
    ],
    rows: rows.map((r) => [
      r.reference,
      r.entityName,
      `${JURISDICTION_SHORT[r.jurisdiction]}${r.regime === 'dpa_part3' ? ', Part 3' : ''}`,
      r.releasedAt,
      r.version,
      r.provision,
      r.label,
      r.passages,
      r.records,
      r.withheld,
      r.thirdParties,
      consentWords(r.consent),
      r.decidedBy.join('; '),
      r.approvedBy,
      r.selfApproved ? 'no, by the handler alone' : 'yes',
      r.rationales.join(' | '),
      r.notTold === 0
        ? 'yes'
        : `not for ${r.notTold}: ${r.notToldBecause.join(' | ')}`
    ])
  };
}

/**
 * Every freedom of information request, as `exportRequests` exports data
 * subject requests: the dates, the deadline, each decision with its reasoning,
 * what the response came to, and its reviews. Who asked, how to reach them,
 * what they asked for and what was sent stay in Govern, for the same reason.
 */
export async function exportInformationRequests(
  organisationId: string,
  entityIds: string[] | null
) {
  return withOrganisation(organisationId, async () => {
    const register = await informationRequestRegister(
      organisationId,
      entityIds
    );
    const ids = register.rows.map((r) => r.id);
    const [decisions, reviews, events] = await Promise.all([
      decisionsOf(organisationId, ids),
      ids.length
        ? db
            .select()
            .from(informationRequestReviews)
            .where(inArray(informationRequestReviews.requestId, ids))
            .orderBy(asc(informationRequestReviews.requestedAt))
        : [],
      ids.length
        ? db
            .select()
            .from(informationRequestRegulatorEvents)
            .where(inArray(informationRequestRegulatorEvents.requestId, ids))
            .orderBy(asc(informationRequestRegulatorEvents.occurredAt))
        : []
    ]);
    const day = (d: Date) => d.toISOString().slice(0, 10);
    const byRequest = <T extends { requestId: string }>(rows: T[]) => {
      const out = new Map<string, T[]>();
      for (const row of rows)
        out.set(row.requestId, [...(out.get(row.requestId) ?? []), row]);
      return out;
    };
    const reviewsOf = byRequest(reviews);
    const eventsOf = byRequest(events);
    return {
      columns: [
        'Reference',
        'Entity',
        'Under',
        'Time allowed',
        'Arrived by',
        'Received',
        'Clarification sought',
        'Clarification received',
        'Clock',
        'Decisions',
        'Responded',
        'Outcome',
        'On time',
        'Late because',
        'Published',
        'Reviews',
        'Before the regulator',
        'Status',
        'Closed',
        'Closure reasoning'
      ],
      rows: register.rows.map((r) => {
        return [
          r.reference,
          r.entityName,
          r.regimes.map((g) => REGIME[g].short).join('; '),
          r.timeProfile,
          r.channel,
          r.receivedAt,
          r.clarificationSoughtAt,
          r.clarificationReceivedAt,
          r.clock.words,
          (decisions.get(r.id) ?? [])
            .map(
              (d) =>
                `${d.kind.replace(/_/g, ' ')}${d.regime ? ` (${REGIME[d.regime].short})` : ''}${d.provision ? ` ${d.provision}` : ''} - ${d.rationale}`
            )
            .join(' | '),
          r.respondedAt,
          r.outcome ? OUTCOME_LABEL[r.outcome] : '',
          r.clock.state === 'met'
            ? 'yes'
            : r.clock.state === 'late'
              ? 'no'
              : '',
          r.lateReason,
          r.published === null ? '' : r.published ? 'yes' : 'no',
          (reviewsOf.get(r.id) ?? [])
            .map(
              (v) =>
                `asked ${day(v.requestedAt)}: ${v.outcome ?? v.status}${v.decidedAt ? ` ${day(v.decidedAt)}` : ''}`
            )
            .join(' | '),
          (eventsOf.get(r.id) ?? [])
            .map(
              (e) =>
                `${day(e.occurredAt)}: ${e.kind.replace(/_/g, ' ')}${e.caseReference ? ` (${e.caseReference})` : ''}`
            )
            .join(' | '),
          r.status,
          r.closedAt,
          r.closureRationale
        ];
      })
    };
  });
}

/**
 * The central AI risk log DSIT's toolkit asks departments to keep and share
 * with GDS and DSIT. One row per risk per system, judged against the appetite
 * in force at export.
 */
export async function exportAiRiskLog(
  organisationId: string,
  entityIds: string[] | null
) {
  return withOrganisation(organisationId, async () => {
    const rows = await aiRiskLog(organisationId, entityIds);
    return {
      columns: [
        'System',
        'System name',
        'Stage',
        'Deployment',
        'Risk',
        'Title',
        'Description',
        'Category',
        'Scale',
        'Inherent likelihood',
        'Inherent impact',
        'Inherent score',
        'Inherent tier',
        'Residual likelihood',
        'Residual impact',
        'Residual score',
        'Residual tier',
        'Judged against',
        'Tolerated tier',
        'Within appetite',
        'Treatments',
        'Accepted until',
        'Status',
        'Owner'
      ],
      rows: rows.map(
        ({ system, risk, treatments, acceptance, appetite, ownerEmail }) => [
          system.reference,
          system.name,
          system.lifecycleStage,
          system.deploymentPattern,
          risk.reference,
          risk.title,
          risk.description,
          categoryLabel(risk.category),
          risk.scale,
          risk.inherentLikelihood,
          risk.inherentImpact,
          risk.inherentScore,
          risk.inherentTier,
          risk.residualLikelihood,
          risk.residualImpact,
          risk.residualScore,
          risk.residualTier,
          appetite.state === 'closed'
            ? null
            : appetite.basis.source === 'platform'
              ? 'platform default (no appetite signed off)'
              : appetite.basis.source === 'category'
                ? `appetite for ${categoryLabel(appetite.basis.scope)}`
                : 'organisation default appetite',
          appetite.state === 'closed' ? null : appetite.basis.toleratedTier,
          appetite.state === 'within'
            ? 'yes'
            : appetite.state === 'outside'
              ? 'no'
              : appetite.state === 'unrated'
                ? 'not rated'
                : null,
          treatments.map(treatmentWords).join('; ') || null,
          acceptance?.expiresAt ?? null,
          risk.status,
          ownerEmail
        ]
      )
    };
  });
}
