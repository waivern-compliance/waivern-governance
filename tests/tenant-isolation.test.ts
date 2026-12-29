/**
 * Tenant isolation.
 *
 * Every organisation's records must be invisible and untouchable from every
 * other. Today that rests on each service filtering by organisation, so this
 * builds one organisation (B) with something in every register, then attacks it
 * from another (A) the four ways a missed filter would show:
 *
 *  - reading B's records by id while acting for A;
 *  - changing B's records while acting for A — refused, and B unchanged;
 *  - linking A's records to B's (B's template, B's supplier, B's people);
 *  - A's lists turning up anything of B's.
 *
 * A new service that takes an id belongs here. The list at the bottom checks
 * that every exported service function is accounted for, so one cannot be
 * added without somebody deciding how it is isolated.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { eq, sql } from 'drizzle-orm';

import { db, sql as pg, withOrganisation } from '@/db/client';
import {
  aiConversations,
  auditEvents,
  dsrDisclosures,
  dsrReadJobs,
  dsrReadRuns,
  dsrSuggestions,
  entities,
  entityErasures,
  memberships,
  organisations,
  roleAssignments,
  suppliers,
  trialRequests,
  trials,
  users
} from '@/db/schema';
import { currentDocument } from '@/lib/legal/documents';
import * as access from '@/services/access';
import * as advicePromptsSvc from '@/services/advice-prompts';
import * as agreements from '@/services/agreements';
import * as aiAssurance from '@/services/ai-assurance';
import * as aiCompetence from '@/services/ai-competence';
import * as aiIncidents from '@/services/ai-incidents';
import * as aiIntake from '@/services/ai-intake';
import * as aiLifecycle from '@/services/ai-lifecycle';
import * as obligationsSvc from '@/services/ai-obligations';
import * as aiRegister from '@/services/ai-register';
import * as aiRiskProfile from '@/services/ai-risk-profile';
import * as appetite from '@/services/appetite-in-force';
import * as routing from '@/services/approval-routing';
import * as assessmentsSvc from '@/services/assessments';
import * as assetTypesSvc from '@/services/asset-types';
import * as assistant from '@/services/assistant';
import * as assistantTerms from '@/services/assistant-terms';
import * as atrs from '@/services/atrs';
import * as adm from '@/services/automated-decisions';
import * as breachesSvc from '@/services/breaches';
import * as collaboration from '@/services/collaboration';
import * as complaintsSvc from '@/services/complaints';
import * as connections from '@/services/connections';
import * as analyserSvc from '@/services/consent-analyser';
import * as contractsSvc from '@/services/contracts';
import * as contributorLinks from '@/services/contributor-links';
import * as countries from '@/services/countries';
import * as cyberSvc from '@/services/cyber-essentials';
import * as dsr from '@/services/data-subject-requests';
import * as documentsSvc from '@/services/documents';
import * as domains from '@/services/domains';
import * as dsarAcceptance from '@/services/dsar-acceptance';
import * as disclosureSvc from '@/services/dsar-disclosure';
import * as dsarExemptionLog from '@/services/dsar-exemption-log';
import * as dsarPropagate from '@/services/dsar-propagate';
import * as dsarRead from '@/services/dsar-read';
import * as dsarQueue from '@/services/dsar-read-queue';
import * as dsarRecords from '@/services/dsar-records';
import * as dsarRedactions from '@/services/dsar-redactions';
import * as dsarThirdParties from '@/services/dsar-third-parties';
import * as dsrIntake from '@/services/dsr-intake';
import * as entitiesSvc from '@/services/entities';
import * as entityErasure from '@/services/entity-erasure';
import * as entraTenants from '@/services/entra-tenants';
import * as evidenceSvc from '@/services/evidence';
import * as exportSvc from '@/services/export';
import * as exportsSvc from '@/services/exports';
import * as extraction from '@/services/extraction';
import * as foiReporting from '@/services/foi-reporting';
import * as formAppearance from '@/services/form-appearance';
import * as graph from '@/services/graph';
import * as guidance from '@/services/guidance';
import * as handover from '@/services/handover';
import * as importsSvc from '@/services/imports';
import * as assetsSvc from '@/services/information-assets';
import * as foiReviews from '@/services/information-request-reviews';
import * as foi from '@/services/information-requests';
import * as ingest from '@/services/ingest';
import * as marketingSvc from '@/services/marketing';
import * as memberGrantsSvc from '@/services/member-grants';
import * as metrics from '@/services/metrics';
import * as policiesSvc from '@/services/policies';
import * as policyDocs from '@/services/policy-documents';
import * as renewalsSvc from '@/services/renewals';
import * as riskPolicy from '@/services/risk-policy';
import * as risksSvc from '@/services/risks';
import * as ropa from '@/services/ropa';
import * as sharingSvc from '@/services/sharing-agreements';
import * as inventory from '@/services/storage-inventory';
import * as reviewSvc from '@/services/supplier-review';
import * as tierSvc from '@/services/supplier-tier';
import * as sweep from '@/services/sweep';
import * as templatesSvc from '@/services/templates';
import * as thirdParty from '@/services/third-party';
import * as tourSvc from '@/services/tour';
import * as training from '@/services/training';
import * as trends from '@/services/trends';
import * as trialGuard from '@/services/trial-guard';
import * as trialsSvc from '@/services/trials';
import * as webhooks from '@/services/webhooks';
import * as workflow from '@/services/workflow';

const SYSTEM = {
  actorKind: 'system' as const,
  actorUserId: null,
  actorLabel: 'isolation test'
};
const DAY = 86_400_000;
const PDF = Buffer.from('%PDF-1.7\nisolation test\n');

const DPIA_ANSWERS = {
  activity_name: 'Audience personalisation',
  nature: 'Collect viewing history and rank recommendations.',
  purpose: 'Improve relevance.',
  lawful_basis: 'public_task',
  data_categories: ['viewing_history'],
  special_category: false,
  subject_groups: 'Signed-in audience.',
  children_likely: false,
  dpo_consulted: 'no_dpo',
  criminal_offence: false,
  volume: 100000,
  retention: 'Thirteen months.',
  necessity: 'Required for ranking.',
  alternatives: 'Editorial-only ranking rejected.',
  transparency: 'Privacy notice.',
  rights_support: 'Self-service controls.',
  controller_role: 'controller',
  sources_and_flows: 'Viewing events from the player, held in the UK.',
  views_sought: 'Audience panel consulted.',
  uses_ai: false,
  transfers_abroad: false,
  risk_description: 'Inference of interests.',
  measures: 'Exclude sensitive topics.',
  residual_accepted: false,
  likelihood: 'remote',
  impact: 'minimal'
};

type Org = Awaited<ReturnType<typeof organisation>>;

async function person(
  orgId: string,
  label: string,
  role: 'owner' | 'approver' | 'privacy_admin'
) {
  const [u] = await db
    .insert(users)
    .values({
      email: `${label}-${crypto.randomUUID().slice(0, 8)}@example.test`
    })
    .returning();
  const [m] = await db
    .insert(memberships)
    .values({ organisationId: orgId, userId: u.id })
    .returning();
  const [grant] = await db
    .insert(roleAssignments)
    .values({ membershipId: m.id, role, scope: 'organisation' })
    .returning();
  return {
    user: u,
    membership: m,
    grant,
    actor: {
      actorKind: 'user' as const,
      actorUserId: u.id,
      actorLabel: u.email
    }
  };
}

async function organisation(label: string) {
  const [org] = await db
    .insert(organisations)
    .values({
      name: `Iso ${label}`,
      slug: `iso-${label}-${crypto.randomUUID().slice(0, 8)}`
    })
    .returning();
  const [entity] = await db
    .insert(entities)
    .values({ organisationId: org.id, name: 'Main', isDefault: true })
    .returning();
  const owner = await person(org.id, `${label}-owner`, 'owner');
  const approver = await person(org.id, `${label}-approver`, 'approver');
  return { org, entity, owner, approver };
}

/** Organisation B, with something in every register. */
async function populated() {
  const o = await organisation('b');
  const id = o.org.id;
  await templatesSvc.installShippedTemplates({
    organisationId: id,
    actor: SYSTEM
  });
  await routing.installShippedWorkflows({ organisationId: id, actor: SYSTEM });

  const library = await templatesSvc.availableTemplates(id, 'dpia');
  const dpiaVersion = library[0].version.id;
  const template = library[0].template.id;
  const workflows = await routing.workflowsFor(id);
  const stage = workflows[0].stages[0];

  const risk = await risksSvc.createRisk({
    organisationId: id,
    entityId: o.entity.id,
    title: "B's risk",
    description: 'Secret to B.',
    category: 'security',
    likelihood: 3,
    impact: 3,
    actor: SYSTEM
  });
  const mitigation = await risksSvc.addMitigation({
    riskId: risk.id,
    organisationId: id,
    description: "B's control",
    actor: SYSTEM
  });
  await risksSvc.setResidual({
    riskId: risk.id,
    organisationId: id,
    likelihood: 1,
    impact: 1,
    actor: SYSTEM
  });
  const acceptance = await risksSvc.acceptRisk({
    riskId: risk.id,
    organisationId: id,
    rationale: 'Low.',
    expiresAt: new Date(Date.now() + 90 * DAY),
    actor: o.approver.actor
  });
  const appetite = await riskPolicy.proposeAppetite({
    organisationId: id,
    scope: 'security',
    level: 'cautious',
    toleratedTier: 'medium',
    statement: "B's appetite.",
    actor: o.owner.actor
  });

  const supplier = await thirdParty.createSupplier({
    organisationId: id,
    name: 'B Supplier',
    actor: SYSTEM
  });
  const dpa = await thirdParty.recordDpa({
    organisationId: id,
    supplierId: supplier.id,
    title: "B's agreement",
    signedAt: new Date(),
    actor: SYSTEM
  });
  const activity = await ropa.createActivity({
    organisationId: id,
    entityId: o.entity.id,
    name: "B's processing",
    actor: SYSTEM
  });
  const breach = await breachesSvc.recordBreach({
    organisationId: id,
    entityId: o.entity.id,
    title: "B's breach",
    description: 'Secret.',
    discoveredAt: new Date(),
    actor: SYSTEM
  });
  const subjectRequest = await dsr.recordRequest({
    organisationId: id,
    entityId: o.entity.id,
    rights: ['access'],
    channel: 'email',
    receivedAt: new Date(),
    description: "B's requester's secret request.",
    requesterName: "B's requester",
    actor: SYSTEM
  });
  const {
    records: [dsarRecord]
  } = await dsarRecords.addRecord({
    organisationId: id,
    requestId: subjectRequest.id,
    filename: 'b-record.txt',
    contentType: 'text/plain',
    content: Buffer.from("B's record names B's neighbour, Mr Secret."),
    actor: SYSTEM
  });
  const dsarParty = await dsarThirdParties.addThirdParty({
    organisationId: id,
    requestId: subjectRequest.id,
    label: "B's neighbour",
    actor: SYSTEM
  });
  const dsarMention = await dsarRedactions.addMention({
    organisationId: id,
    recordId: dsarRecord.id,
    thirdPartyId: dsarParty.id,
    start: 31,
    end: 40,
    special: false,
    actor: SYSTEM
  });
  const dsarRedaction = await dsarRedactions.addRedaction({
    organisationId: id,
    recordId: dsarRecord.id,
    start: 0,
    end: 3,
    reason: 'not_requester',
    rationale: 'x',
    actor: SYSTEM
  });
  // A reading's suggestion, inserted as it stands: a model is not needed to
  // show that A cannot reach it.
  const [dsarRun] = await db
    .insert(dsrReadRuns)
    .values({
      organisationId: id,
      requestId: subjectRequest.id,
      recordId: dsarRecord.id,
      textSha256: dsarRecord.textSha256!,
      requestedByLabel: 'system'
    })
    .returning();
  const [dsarSuggestion] = await db
    .insert(dsrSuggestions)
    .values({
      organisationId: id,
      requestId: subjectRequest.id,
      recordId: dsarRecord.id,
      runId: dsarRun.id,
      origin: 'model',
      category: 'third_party',
      start: 31,
      end: 40,
      quotedText: 'Mr Secret',
      quotedSha256: 'x',
      modelReason: "B's neighbour"
    })
    .returning();
  // A record waiting to be read in the background.
  const [dsarJob] = await db
    .insert(dsrReadJobs)
    .values({
      organisationId: id,
      requestId: subjectRequest.id,
      recordId: dsarRecord.id,
      withModel: false,
      requestedByLabel: 'system'
    })
    .returning();
  // A disclosure waiting for approval, inserted as it stands rather than
  // built: what matters here is that A cannot reach it.
  const [dsarPack] = await db
    .insert(dsrDisclosures)
    .values({
      organisationId: id,
      requestId: subjectRequest.id,
      version: 1,
      status: 'awaiting_approval',
      manifest: {
        records: [],
        markerShowsReason: false,
        letterSha256: 'x',
        scheduleSha256: 'x'
      },
      manifestSha256: 'x',
      leakCheck: { checkedAt: new Date().toISOString(), outputs: [] },
      sampleSeed: 'seed',
      letterText: "B's letter to B's requester",
      packSha256: 'x',
      submittedByLabel: 'B'
    })
    .returning();
  const intakeLink = await dsrIntake.issueIntakeLink({
    organisationId: id,
    entityId: o.entity.id,
    label: "B's form",
    actor: SYSTEM
  });
  const importBatch = await importsSvc.uploadImport({
    organisationId: id,
    recordType: 'supplier',
    sourceName: "B's old platform",
    filename: 'vendors.csv',
    contentType: 'text/csv',
    bytes: new TextEncoder().encode('Name\nB vendor\n'),
    actor: SYSTEM
  });
  // A council of B's that answers freedom of information requests, kept
  // apart from B's main entity so nothing else here sees it as a public
  // authority.
  const [foiEntity] = await db
    .insert(entities)
    .values({ organisationId: id, name: "B's council" })
    .returning();
  await entitiesSvc.setFreedomOfInformation({
    organisationId: id,
    entityId: foiEntity.id,
    act: 'foia',
    timeProfile: 'standard',
    actor: SYSTEM
  });
  const foiRequest = await foi.recordInformationRequest({
    organisationId: id,
    entityId: foiEntity.id,
    channel: 'email',
    receivedAt: new Date(),
    description: "B's requester's secret FOI request.",
    requesterName: "B's FOI requester",
    actor: SYSTEM
  });
  const foiToConvert = await foi.recordInformationRequest({
    organisationId: id,
    entityId: foiEntity.id,
    channel: 'email',
    receivedAt: new Date(),
    description: 'Everything about me.',
    requesterName: "B's other FOI requester",
    actor: SYSTEM
  });
  const { dataSubjectRequest: foiConvertedDsr } =
    await foi.convertToSubjectAccessRequest({
      organisationId: id,
      requestId: foiToConvert.id,
      actor: SYSTEM
    });
  const foiAnswered = await foi.recordInformationRequest({
    organisationId: id,
    entityId: foiEntity.id,
    channel: 'email',
    receivedAt: new Date(),
    description: "B's answered FOI request.",
    requesterName: "B's reviewing requester",
    actor: SYSTEM
  });
  await foi.respondToInformationRequest({
    outcome: 'released_in_full',
    organisationId: id,
    requestId: foiAnswered.id,
    respondedAt: new Date(),
    summary: 'Released.',
    actor: SYSTEM
  });
  const foiReview = await foiReviews.requestInformationRequestReview({
    organisationId: id,
    requestId: foiAnswered.id,
    requestedAt: new Date(),
    channel: 'email',
    grounds: "B's requester's secret grounds.",
    actor: SYSTEM
  });
  await foiReviews.recordRegulatorEvent({
    organisationId: id,
    requestId: foiAnswered.id,
    kind: 'application',
    note: "B's case.",
    occurredAt: new Date(),
    actor: SYSTEM
  });
  const requestScope = await dsr.addScopeEntry({
    requestId: subjectRequest.id,
    organisationId: id,
    kind: 'recipient',
    label: "B's recipient",
    actor: SYSTEM
  });
  const webProperty = await inventory.createProperty({
    organisationId: id,
    entityId: o.entity.id,
    name: "B's site",
    url: 'https://b.example.com',
    actor: SYSTEM
  });
  const storageItem = await inventory.addItem({
    propertyId: webProperty.id,
    organisationId: id,
    name: 'b_secret_cookie',
    domain: 'b.example.com',
    actor: SYSTEM
  });
  await inventory.ingestAnalyserReport({
    propertyId: webProperty.id,
    organisationId: id,
    source: 'upload',
    actor: SYSTEM,
    report: {
      schema_version: '2.0',
      run_id: 'b-run',
      summary: {},
      metadata: { target_url: 'https://b.example.com' },
      checklist: [
        {
          item_id: 'G.1',
          evidence: [{ name: 'b_scanned_cookie', domain: 'b.example.com' }]
        }
      ]
    }
  });
  const storageProposal = (await inventory.loadProperty(webProperty.id, id))!
    .proposals[0];
  const consentScan = (await inventory.loadProperty(webProperty.id, id))!
    .scans[0];
  const marketingActivity = await marketingSvc.createMarketingActivity({
    organisationId: id,
    entityId: o.entity.id,
    name: "B's secret call list",
    channel: 'live_call',
    processingActivityId: activity.id,
    actor: SYSTEM
  });
  await marketingSvc.recordMarketingDecision({
    activityId: marketingActivity.id,
    organisationId: id,
    basis: 'screened_calls',
    rationale: "B's reasons",
    actor: SYSTEM
  });
  const partner = await thirdParty.createSupplier({
    organisationId: id,
    name: "B's partner council",
    actor: SYSTEM
  });
  await thirdParty.updateSupplier({
    supplierId: partner.id,
    organisationId: id,
    changes: { role: 'controller' },
    actor: SYSTEM
  });
  const sharing = await sharingSvc.createSharingAgreement({
    organisationId: id,
    entityId: o.entity.id,
    title: "B's sharing agreement",
    actor: SYSTEM
  });
  const sharingParty = await sharingSvc.addSharingParty({
    agreementId: sharing.id,
    organisationId: id,
    supplierId: partner.id,
    actor: SYSTEM
  });
  const asset = await assetsSvc.createAsset({
    organisationId: id,
    entityId: o.entity.id,
    details: {
      name: "B's HR system",
      description: null,
      assetType: 'saas_application',
      ownerId: null,
      hosting: 'saas',
      hostedBy: null,
      region: null,
      countries: [],
      classification: 'confidential',
      retention: null,
      nextReviewAt: null
    },
    actor: SYSTEM
  });
  const contract = await contractsSvc.createContract({
    organisationId: id,
    entityId: o.entity.id,
    supplierId: partner.id,
    details: {
      title: "B's hosting contract",
      ownerId: null,
      startsAt: null,
      endsAt: new Date(Date.now() + 30 * DAY),
      noticeDays: 0,
      autoRenews: true
    },
    terms: { value: '424242', currency: 'GBP' },
    viewerIds: [],
    actor: o.owner.actor
  });
  const assetType = await assetTypesSvc.createAssetType({
    organisationId: id,
    type: {
      label: "B's ledger book",
      definition: "B's secret ledgers.",
      hasExpiry: true
    },
    actor: SYSTEM
  });
  const datedAsset = await assetsSvc.createAsset({
    organisationId: id,
    entityId: o.entity.id,
    details: {
      name: "B's ledger",
      description: null,
      assetType: assetType.key,
      ownerId: null,
      hosting: null,
      hostedBy: null,
      region: null,
      countries: [],
      classification: null,
      retention: null,
      nextReviewAt: null,
      expiresAt: new Date(Date.now() + 10 * DAY),
      noticeDays: 0
    },
    actor: SYSTEM
  });
  for (const [kind, targetId] of [
    ['activity', activity.id],
    ['supplier', partner.id],
    ['risk', risk.id],
    ['contract', contract.id]
  ] as const) {
    await assetsSvc.linkAsset({
      assetId: asset.id,
      organisationId: id,
      kind,
      targetId,
      actor: SYSTEM
    });
  }
  const policyDoc = await policyDocs.createPolicyDocument({
    organisationId: id,
    entityId: o.entity.id,
    title: "B's policy document",
    conditions: ['para6', 'para18'],
    actor: SYSTEM
  });
  const policy = await policiesSvc.createPolicy({
    organisationId: id,
    entityId: o.entity.id,
    title: "B's information security policy",
    actor: SYSTEM
  });
  const policyVersion = (await policiesSvc.loadPolicy(policy.id, id))!
    .versions[0].version;
  const complaint = await complaintsSvc.recordComplaint({
    organisationId: id,
    entityId: o.entity.id,
    channel: 'email',
    receivedAt: new Date(),
    subject: 'request_handling',
    description: "B's complainant's secret grievance.",
    complainantName: "B's complainant",
    requestId: subjectRequest.id,
    actor: SYSTEM
  });

  const useCase = await aiRegister.createUseCase({
    organisationId: id,
    entityId: o.entity.id,
    name: "B's model",
    purpose: 'Secret purpose.',
    systemType: 'generative',
    provenance: 'third_party_api',
    supplierId: supplier.id,
    actor: SYSTEM
  });
  await adm.linkUseCaseToActivity({
    organisationId: id,
    useCaseId: useCase.id,
    activityId: activity.id,
    actor: SYSTEM
  });
  await adm.setAutomatedDecisions({
    organisationId: id,
    side: 'processing_activity',
    id: activity.id,
    record: { automatedDecisions: true },
    actor: SYSTEM
  });
  const change = await aiLifecycle.recordChange({
    useCaseId: useCase.id,
    organisationId: id,
    kind: 'data',
    summary: "B's change",
    actor: SYSTEM
  });
  const assurance = await aiAssurance.recordAssurance({
    useCaseId: useCase.id,
    organisationId: id,
    kind: 'evaluation',
    title: "B's evaluation",
    performedAt: new Date(Date.now() - DAY),
    performedBy: 'B team',
    independent: false,
    metrics: [],
    result: 'passed',
    actor: SYSTEM
  });
  const incident = await aiIncidents.reportIncident({
    organisationId: id,
    useCaseId: useCase.id,
    kind: 'challenge',
    source: 'public',
    summary: "B's incident",
    harm: 'actual',
    confidential: false,
    reportedByLabel: 'someone',
    actor: SYSTEM
  });
  const atrsRecord = await atrs.startRecord({
    useCaseId: useCase.id,
    organisationId: id,
    actor: o.owner.actor
  });
  const request = await aiIntake.submitRequest({
    organisationId: id,
    title: "B's idea",
    problem: 'p',
    whyAi: 'w',
    benefits: 'b',
    environmentalImpact: 'e',
    publicFacing: false,
    significantDecisions: false,
    requestedByLabel: 'b@example.test',
    actor: SYSTEM
  });
  const trainingRecord = await training.recordTraining({
    organisationId: id,
    userId: o.owner.user.id,
    courseKey: 'ai_fundamentals',
    completedAt: new Date(Date.now() - DAY),
    actor: o.owner.actor
  });

  const assessment = await assessmentsSvc.createAssessment({
    organisationId: id,
    entityId: o.entity.id,
    templateVersionId: dpiaVersion,
    title: "B's DPIA",
    actor: SYSTEM
  });
  await assessmentsSvc.saveAnswers({
    assessmentId: assessment.id,
    organisationId: id,
    answers: DPIA_ANSWERS as never,
    actor: SYSTEM
  });
  await workflow.submitForApproval({
    assessmentId: assessment.id,
    organisationId: id,
    actor: SYSTEM
  });
  const [approval] = await workflow.approvalsFor(assessment.id);
  const link = await contributorLinks.issueContributorLink({
    organisationId: id,
    assessmentId: assessment.id,
    email: 'helper@example.test',
    actor: SYSTEM
  });

  const comment = await collaboration.postComment({
    organisationId: id,
    entityId: o.entity.id,
    subjectType: 'risk',
    subjectId: risk.id,
    subjectLabel: risk.reference,
    body: "B's comment",
    actor: o.owner.actor
  });
  const document = await documentsSvc.attachDocument({
    organisationId: id,
    entityId: null,
    subjectType: 'supplier',
    subjectId: supplier.id,
    filename: 'b.pdf',
    contentType: 'application/pdf',
    content: PDF,
    actor: SYSTEM
  });
  const scanner = await connections.createConnection({
    organisationId: id,
    kind: 'har_analyser',
    name: 'B scanner',
    defaultEntityId: o.entity.id,
    actor: SYSTEM
  });
  await ingest.ingestScan(
    {
      id: scanner.id,
      organisationId: id,
      kind: 'har_analyser',
      name: 'B scanner',
      defaultEntityId: o.entity.id
    },
    {
      scanRef: 's1',
      summary: {},
      findings: [
        {
          externalRef: 'f1',
          category: 'cookie',
          severity: 'high',
          title: "B's finding",
          advisory: {}
        }
      ]
    }
  );
  const [finding] = await ingest.openFindings(id, null);
  const [task] = await workflow.openTasks(id, { entityIds: null });
  const draft = await templatesSvc.createDraftFrom({
    organisationId: id,
    templateId: template,
    actor: SYSTEM
  });
  const domainClaim = await domains.claimDomain({
    organisationId: id,
    domain: `b-${crypto.randomUUID().slice(0, 8)}.example.gov.uk`,
    actor: SYSTEM
  });
  const [conversation] = await db
    .insert(aiConversations)
    .values({
      organisationId: id,
      surface: 'assessment',
      userLabel: o.owner.user.email,
      retainUntil: new Date(Date.now() + 30 * DAY)
    })
    .returning();

  return {
    ...o,
    template,
    dpiaVersion,
    workflow: workflows[0],
    stage,
    risk,
    mitigation,
    acceptance,
    appetite,
    supplier,
    dpa,
    activity,
    breach,
    subjectRequest,
    dsarRecord,
    dsarParty,
    dsarMention,
    dsarRedaction,
    dsarSuggestion,
    dsarJob,
    dsarPack,
    foiEntity,
    foiRequest,
    foiConvertedDsr,
    foiAnswered,
    foiReview,
    requestScope,
    complaint,
    webProperty,
    storageItem,
    storageProposal,
    consentScan,
    marketingActivity,
    policyDoc,
    policy,
    policyVersion,
    partner,
    sharing,
    sharingParty,
    asset,
    contract,
    assetType,
    datedAsset,
    intakeLink,
    importBatch,
    useCase,
    change,
    assurance,
    incident,
    atrsRecord,
    request,
    trainingRecord,
    assessment,
    approval,
    link,
    comment,
    document,
    scanner,
    finding: finding.finding,
    conversation,
    task,
    draft,
    domainClaim
  };
}

let A: Org;
let B: Awaited<ReturnType<typeof populated>>;

let mine: {
  sharing: { id: string };
  asset: { id: string };
  supplier: { id: string };
  policyDoc: { id: string };
  policy: { id: string };
  policyVersion: string;
  risk: { id: string };
  breach: { id: string };
  subjectRequest: { id: string };
  complaint: { id: string };
  webProperty: { id: string };
  marketingActivity: { id: string };
  activity: { id: string };
  useCase: { id: string };
  incident: { id: string };
  document: { id: string };
  dpiaVersion: string;
};

before(async () => {
  B = await populated();
  A = await organisation('a');
  await templatesSvc.installShippedTemplates({
    organisationId: A.org.id,
    actor: SYSTEM
  });
  const [dpia] = await templatesSvc.availableTemplates(A.org.id, 'dpia');
  const risk = await risksSvc.createRisk({
    organisationId: A.org.id,
    entityId: A.entity.id,
    title: "A's risk",
    description: 'Mine.',
    likelihood: 2,
    impact: 2,
    actor: SYSTEM
  });
  const breach = await breachesSvc.recordBreach({
    organisationId: A.org.id,
    entityId: A.entity.id,
    title: "A's breach",
    description: 'Mine.',
    discoveredAt: new Date(),
    actor: SYSTEM
  });
  const subjectRequest = await dsr.recordRequest({
    organisationId: A.org.id,
    entityId: A.entity.id,
    rights: ['access'],
    channel: 'email',
    receivedAt: new Date(),
    description: 'Mine.',
    requesterName: "A's requester",
    actor: SYSTEM
  });
  const webProperty = await inventory.createProperty({
    organisationId: A.org.id,
    entityId: A.entity.id,
    name: "A's site",
    url: 'https://a.example.com',
    actor: SYSTEM
  });
  const marketingActivity = await marketingSvc.createMarketingActivity({
    organisationId: A.org.id,
    entityId: A.entity.id,
    name: "A's newsletter",
    channel: 'email',
    actor: SYSTEM
  });
  const complaint = await complaintsSvc.recordComplaint({
    organisationId: A.org.id,
    entityId: A.entity.id,
    channel: 'email',
    receivedAt: new Date(),
    subject: 'other',
    description: 'Mine.',
    complainantName: "A's complainant",
    actor: SYSTEM
  });
  const useCase = await aiRegister.createUseCase({
    organisationId: A.org.id,
    entityId: A.entity.id,
    name: "A's model",
    purpose: 'Mine.',
    systemType: 'predictive',
    provenance: 'built_in_house',
    actor: SYSTEM
  });
  const incident = await aiIncidents.reportIncident({
    organisationId: A.org.id,
    useCaseId: useCase.id,
    kind: 'challenge',
    source: 'public',
    summary: "A's incident",
    harm: 'potential',
    confidential: false,
    reportedByLabel: 'someone',
    actor: SYSTEM
  });
  const document = await documentsSvc.attachDocument({
    organisationId: A.org.id,
    entityId: null,
    subjectType: 'risk',
    subjectId: risk.id,
    filename: 'a.pdf',
    contentType: 'application/pdf',
    content: PDF,
    actor: SYSTEM
  });
  const activity = await ropa.createActivity({
    organisationId: A.org.id,
    entityId: A.entity.id,
    name: "A's processing",
    actor: SYSTEM
  });
  const policyDoc = await policyDocs.createPolicyDocument({
    organisationId: A.org.id,
    entityId: A.entity.id,
    title: "A's policy document",
    conditions: ['para6'],
    actor: SYSTEM
  });
  const policy = await policiesSvc.createPolicy({
    organisationId: A.org.id,
    entityId: null,
    title: "A's policy",
    actor: SYSTEM
  });
  const policyVersion = (await policiesSvc.loadPolicy(policy.id, A.org.id))!
    .versions[0].version.id;
  const sharing = await sharingSvc.createSharingAgreement({
    organisationId: A.org.id,
    entityId: A.entity.id,
    title: "A's agreement",
    actor: SYSTEM
  });
  const asset = await assetsSvc.createAsset({
    organisationId: A.org.id,
    entityId: A.entity.id,
    details: {
      name: "A's file share",
      description: null,
      assetType: 'file_share',
      ownerId: null,
      hosting: null,
      hostedBy: null,
      region: null,
      countries: [],
      classification: null,
      retention: null,
      nextReviewAt: null
    },
    actor: SYSTEM
  });
  const supplier = await thirdParty.createSupplier({
    organisationId: A.org.id,
    name: "A's own supplier",
    actor: SYSTEM
  });
  mine = {
    sharing,
    asset,
    supplier,
    policyDoc,
    policy,
    policyVersion,
    risk,
    breach,
    subjectRequest,
    complaint,
    webProperty,
    marketingActivity,
    activity,
    useCase,
    incident,
    document,
    dpiaVersion: dpia.version.id
  };
});
after(() => pg.end());

/** True when a read gave A nothing: refused, null, or empty. */
async function nothing(read: Promise<unknown>): Promise<boolean> {
  try {
    const r = await read;
    if (r === null || r === undefined || r === false) return true;
    if (Array.isArray(r)) return r.length === 0;
    if (r instanceof Map || r instanceof Set) return r.size === 0;
    return false;
  } catch {
    return true;
  }
}

/** B's audit trail, which no attempt from A may add to. */
async function bAuditCount() {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(auditEvents)
    .where(eq(auditEvents.organisationId, B.org.id));
  return r.n;
}

/** Everything B holds, as one comparable value. */
async function bSnapshot() {
  const tables = await db.execute<{ table_name: string }>(sql`
    select c.table_name from information_schema.columns c
    join information_schema.tables t on t.table_name = c.table_name and t.table_schema = c.table_schema
    where c.table_schema = 'public' and c.column_name = 'organisation_id' and t.table_type = 'BASE TABLE'
    order by c.table_name`);
  const out: Record<string, unknown> = {};
  for (const { table_name } of tables) {
    const rows = await db.execute(
      sql`select * from ${sql.identifier(table_name)} where organisation_id = ${B.org.id} order by 1`
    );
    out[table_name] = rows;
  }
  // Children reached through a parent rather than carrying the organisation.
  out.template_version = await db.execute(sql`
    select v.* from template_version v join template t on t.id = v.template_id
    where t.organisation_id = ${B.org.id} order by v.id`);
  out.workflow_stage = await db.execute(sql`
    select s.* from workflow_stage s join workflow_definition d on d.id = s.workflow_definition_id
    where d.organisation_id = ${B.org.id} order by s.id`);
  out.approval = await db.execute(sql`
    select a.* from approval a join assessment s on s.id = a.assessment_id
    where s.organisation_id = ${B.org.id} order by a.id`);
  out.mitigation = await db.execute(sql`
    select m.* from mitigation m join risk r on r.id = m.risk_id
    where r.organisation_id = ${B.org.id} order by m.id`);
  out.risk_acceptance = await db.execute(sql`
    select a.* from risk_acceptance a join risk r on r.id = a.risk_id
    where r.organisation_id = ${B.org.id} order by a.id`);
  out.role_assignment = await db.execute(sql`
    select g.* from role_assignment g join membership m on m.id = g.membership_id
    where m.organisation_id = ${B.org.id} order by g.id`);
  // Sorted here rather than by SQL: `order by 1` is organisation_id on tables
  // keyed by it (reference_counter, audit_chain_head, sharing_agreement_activity),
  // which leaves B's rows in whatever order the planner returns — and that
  // shifts when other test files write to the same table concurrently.
  return Object.fromEntries(
    Object.entries(out).map(([k, v]) => [
      k,
      JSON.stringify(
        (v as unknown[])
          .map((r) => JSON.stringify(r))
          .sort()
          .map((r) => JSON.parse(r))
      )
    ])
  );
}

/** Which of B's tables differ, and the first changed row of each, for a readable failure. */
function changed(
  before: Record<string, string>,
  after: Record<string, string>
) {
  return Object.keys(before)
    .filter((t) => before[t] !== after[t])
    .map((t) => {
      const b = JSON.parse(before[t]) as Array<Record<string, unknown>>;
      const a = JSON.parse(after[t]) as Array<Record<string, unknown>>;
      const row = a.find(
        (r) => !b.some((x) => JSON.stringify(x) === JSON.stringify(r))
      );
      return `${t}: ${b.length} -> ${a.length} rows${row ? `, e.g. ${JSON.stringify(row).slice(0, 300)}` : ''}`;
    });
}

const as = () => A.owner.actor;
/** A, with every capability: the strongest reader there is. */
const aViewer = () => ({
  userId: A.owner.user.id,
  grants: [{ role: 'owner' as const, scope: 'organisation' as const }]
});

describe("reading another organisation's records", () => {
  const reads: Array<[string, () => Promise<unknown>]> = [
    ['assuranceFor', () => aiAssurance.assuranceFor(B.useCase.id, A.org.id)],
    [
      'dsar recordsFor',
      () => dsarRecords.recordsFor(A.org.id, B.subjectRequest.id)
    ],
    [
      'dsar loadRecord',
      () => dsarRecords.loadRecord(A.org.id, B.dsarRecord.id)
    ],
    [
      'dsar opensFor',
      () => dsarRecords.opensFor(A.org.id, B.subjectRequest.id)
    ],
    ['dsar unreadableCounts', () => dsarRecords.unreadableCounts(A.org.id)],
    [
      'dsarEntityOf',
      () => dsarRecords.dsarEntityOf(A.org.id, { recordId: B.dsarRecord.id })
    ],
    [
      'dsarEntityOf a request',
      () =>
        dsarRecords.dsarEntityOf(A.org.id, { requestId: B.subjectRequest.id })
    ],
    [
      'dsarEntityOf a redaction',
      () =>
        dsarRecords.dsarEntityOf(A.org.id, { redactionId: B.dsarRedaction.id })
    ],
    [
      'dsarEntityOf a suggestion',
      () =>
        dsarRecords.dsarEntityOf(A.org.id, {
          suggestionId: B.dsarSuggestion.id
        })
    ],
    [
      'dsar recordSuggestions',
      () => dsarRead.recordSuggestions(A.org.id, B.dsarRecord.id)
    ],
    ['dsar runsFor', () => dsarRead.runsFor(A.org.id, B.dsarRecord.id)],
    [
      'dsar propagationFor',
      () =>
        dsarPropagate
          .propagationFor(A.org.id, B.subjectRequest.id)
          .then((p) =>
            p.toPropose === 0 && p.inconsistent.length === 0 ? null : p
          )
    ],
    [
      'dsar carriedFrom',
      () => dsarPropagate.carriedFrom(A.org.id, [B.dsarRedaction.id])
    ],
    [
      'dsar readingQueueFor',
      () =>
        dsarQueue
          .readingQueueFor(A.org.id, B.subjectRequest.id)
          .then((q) =>
            q.queued + q.running + q.done + q.failed.length === 0 ? null : q
          )
    ],
    [
      'dsar recordQueued',
      () => dsarQueue.recordQueued(A.org.id, B.dsarRecord.id)
    ],
    [
      'dsar disclosureFor',
      () => disclosureSvc.disclosureFor(A.org.id, B.subjectRequest.id)
    ],
    [
      'dsar disclosureReview',
      () =>
        disclosureSvc.disclosureReview({
          organisationId: A.org.id,
          disclosureId: B.dsarPack.id,
          viewerUserId: A.owner.user.id
        })
    ],
    [
      'dsar disclosureEntityOf',
      () => disclosureSvc.disclosureEntityOf(A.org.id, B.dsarPack.id)
    ],
    [
      'dsar currentDisclosure',
      () => disclosureSvc.currentDisclosure(A.org.id, B.subjectRequest.id)
    ],
    [
      'dsar inDisclosureUnderReview',
      () =>
        disclosureSvc.inDisclosureUnderReview(A.org.id, {
          subjectType: 'dsr_disclosure',
          subjectId: B.dsarPack.id
        })
    ],
    [
      'dsar inDisclosureUnderReview a record',
      () =>
        disclosureSvc.inDisclosureUnderReview(A.org.id, {
          subjectType: 'dsr_record',
          subjectId: B.dsarRecord.id
        })
    ],
    // A's own setting: B's is never read.
    ['dsar markerShowsReason', () => disclosureSvc.markerShowsReason(A.org.id)],
    [
      'dsarEntityOf a third party',
      () => dsarRecords.dsarEntityOf(A.org.id, { thirdPartyId: B.dsarParty.id })
    ],
    [
      'thirdPartiesFor',
      () => dsarThirdParties.thirdPartiesFor(A.org.id, B.subjectRequest.id)
    ],
    ['loadIncident', () => aiIncidents.loadIncident(B.incident.id, A.org.id)],
    ['gateContext', () => aiLifecycle.gateContext(B.useCase.id, A.org.id)],
    ['historyFor', () => aiLifecycle.historyFor(B.useCase.id, A.org.id)],
    ['loadUseCase', () => aiRegister.loadUseCase(B.useCase.id, A.org.id)],
    [
      'linkedActivitiesOf',
      () =>
        adm.linkedActivitiesOf(A.org.id, {
          id: B.useCase.id,
          automatedDecisions: null,
          admSpecialCategory: null,
          admSpecialCondition: null,
          admSafeguards: {}
        })
    ],
    [
      'linkedUseCasesOf',
      () =>
        adm.linkedUseCasesOf(A.org.id, {
          id: B.activity.id,
          automatedDecisions: null,
          admSpecialCategory: null,
          admSpecialCondition: null,
          admSafeguards: {}
        })
    ],
    [
      'loadAssessment',
      () => assessmentsSvc.loadAssessment(B.assessment.id, A.org.id)
    ],
    [
      'conversationMessages',
      () => assistant.conversationMessages(B.conversation.id, A.org.id)
    ],
    ['prefillFor', () => atrs.prefillFor(B.useCase.id, A.org.id)],
    ['loadRecord', () => atrs.loadRecord(B.atrsRecord.id, A.org.id)],
    ['recordsFor', () => atrs.recordsFor(B.useCase.id, A.org.id)],
    ['loadBreach', () => breachesSvc.loadBreach(B.breach.id, A.org.id)],
    ['dsr.loadRequest', () => dsr.loadRequest(B.subjectRequest.id, A.org.id)],
    [
      'foi.loadInformationRequest',
      () => foi.loadInformationRequest(B.foiRequest.id, A.org.id)
    ],
    [
      'foi.convertedFrom',
      () => foi.convertedFrom(B.foiConvertedDsr.id, A.org.id)
    ],
    [
      'foi.decisionsOf',
      () => foi.decisionsOf(A.org.id, [B.foiRequest.id, B.foiAnswered.id])
    ],
    ['foi.lockedRequest', () => foi.lockedRequest(A.org.id, B.foiAnswered.id)],
    [
      'foiReviews.reviewsAndRegulator',
      () =>
        foiReviews
          .reviewsAndRegulator(A.org.id, {
            ...B.foiAnswered,
            clock: { state: 'met', dueAt: new Date() }
          })
          .then((r) => [...r.reviews, ...r.events])
    ],
    [
      'foiReviews.reviewsNeedingAttention',
      () =>
        foiReviews
          .reviewsNeedingAttention(A.org.id)
          .then((r) => [...r.reviews, ...r.steps])
    ],
    [
      'complaintsSvc.loadComplaint',
      () => complaintsSvc.loadComplaint(B.complaint.id, A.org.id)
    ],
    [
      'inventory.loadProperty',
      () => inventory.loadProperty(B.webProperty.id, A.org.id)
    ],
    [
      'analyserSvc.checkPropertyScan',
      () =>
        analyserSvc.checkPropertyScan({
          scanId: B.consentScan.id,
          organisationId: A.org.id
        })
    ],
    [
      'inventory.inventoryEntity',
      () => inventory.inventoryEntity({ property: B.webProperty.id }, A.org.id)
    ],
    [
      'marketingSvc.loadMarketingActivity',
      () => marketingSvc.loadMarketingActivity(B.marketingActivity.id, A.org.id)
    ],
    [
      'marketingSvc.marketingEntity',
      () => marketingSvc.marketingEntity(B.marketingActivity.id, A.org.id)
    ],
    [
      'documentsFor',
      () => documentsSvc.documentsFor(A.org.id, 'supplier', B.supplier.id)
    ],
    ['readDocument', () => documentsSvc.readDocument(B.document.id, A.org.id)],
    ['latestExtraction', () => extraction.latestExtraction(A.org.id, B.dpa.id)],
    ['loadRisk', () => risksSvc.loadRisk(B.risk.id, A.org.id)],
    ['loadActivity', () => ropa.loadActivity(B.activity.id, A.org.id)],
    ['loadImport', () => importsSvc.loadImport(B.importBatch.id, A.org.id)],
    [
      'agreementsToRead',
      () => importsSvc.agreementsToRead(A.org.id, B.importBatch.id)
    ],
    ['loadTemplate', () => templatesSvc.loadTemplate(B.template, A.org.id)],
    ['loadSupplier', () => thirdParty.loadSupplier(B.supplier.id, A.org.id)],
    [
      "coverage of B's person",
      () => training.coverage(A.org.id, B.owner.user.id)
    ],
    [
      "mentionsFor B's person",
      () => collaboration.mentionsFor(A.org.id, B.owner.user.id)
    ],
    ['loadRequest', () => aiIntake.loadRequest(B.request.id, A.org.id)],
    [
      'commentsFor',
      () => collaboration.commentsFor(A.org.id, 'risk', B.risk.id)
    ],
    [
      'extractionHistory',
      () => extraction.extractionHistory(A.org.id, B.dpa.id)
    ],
    [
      'risksForAssessment',
      () => risksSvc.risksForAssessment(B.assessment.id, A.org.id)
    ],
    [
      "historyOf B's person",
      () => training.historyOf(A.org.id, B.owner.user.id)
    ],
    [
      'loadPolicyDocument',
      () => policyDocs.loadPolicyDocument(B.policyDoc.id, A.org.id)
    ],
    ['loadPolicy', () => policiesSvc.loadPolicy(B.policy.id, A.org.id)],
    [
      'loadSharingAgreement',
      () => sharingSvc.loadSharingAgreement(B.sharing.id, A.org.id)
    ],
    [
      "agreementsFor B's activity",
      () => sharingSvc.agreementsFor(A.org.id, { activityId: B.activity.id })
    ],
    [
      "agreementsFor B's partner",
      () => sharingSvc.agreementsFor(A.org.id, { supplierId: B.partner.id })
    ],
    ['loadAsset', () => assetsSvc.loadAsset(B.asset.id, A.org.id)],
    [
      'loadContract',
      () => contractsSvc.loadContract(B.contract.id, A.org.id, aViewer())
    ],
    [
      "contractsFor B's partner",
      () => contractsSvc.contractsFor(A.org.id, B.partner.id, null, aViewer())
    ],
    [
      "mayReadContractTerms of B's contract",
      () =>
        contractsSvc.mayReadContractTerms(A.org.id, B.contract.id, aViewer())
    ],
    [
      "mayReadContractDocument of B's document",
      () =>
        contractsSvc.mayReadContractDocument(A.org.id, B.document.id, aViewer())
    ],
    [
      "contractPeople in B's entity",
      () => contractsSvc.contractPeople(A.org.id, B.entity.id)
    ],
    [
      "supplierTier of B's partner",
      () => tierSvc.supplierTier(A.org.id, B.partner.id)
    ],
    [
      "assetsFor B's activity",
      () => assetsSvc.assetsFor(A.org.id, { activityId: B.activity.id }, null)
    ],
    [
      "assetsFor B's partner",
      () => assetsSvc.assetsFor(A.org.id, { supplierId: B.partner.id }, null)
    ],
    [
      "assetsFor B's risk",
      () => assetsSvc.assetsFor(A.org.id, { riskId: B.risk.id }, null)
    ],
    [
      "assetsFor B's contract",
      () => assetsSvc.assetsFor(A.org.id, { contractId: B.contract.id }, null)
    ],
    [
      "linkOptions for B's entity",
      () =>
        assetsSvc
          .linkOptions(A.org.id, B.entity.id)
          .then((o) => [...o.activity, ...o.risk, ...o.contract])
    ],
    [
      "B's types among A's own",
      () =>
        assetTypesSvc
          .assetTypology(A.org.id)
          .then((types) => types.filter((t) => t.key === B.assetType.key))
    ]
  ];
  for (const [name, read] of reads) {
    it(`gives nothing: ${name}`, async () => {
      assert.ok(await nothing(read()), `${name} returned B's data to A`);
    });
  }

  it("gives nothing: importSourceNames for B's platform", async () => {
    const { batch } = (await importsSvc.loadImport(
      B.importBatch.id,
      B.org.id
    ))!;
    const names = await importsSvc.importSourceNames(A.org.id, [
      batch.sourceId
    ]);
    assert.equal(names.size, 0);
  });

  it("gives nothing: valuesToTranslate for B's import", async () => {
    const offered = await importsSvc.valuesToTranslate(
      A.org.id,
      B.importBatch.id
    );
    assert.deepEqual(offered.fields, []);
  });

  it('gives nothing: riskProfileFor', async () => {
    try {
      const profile = await aiRiskProfile.riskProfileFor(
        B.useCase.id,
        A.org.id
      );
      assert.ok(
        !JSON.stringify(profile).includes(B.risk.id),
        "riskProfileFor exposed B's risk"
      );
    } catch {
      // refused
    }
  });

  it("gives nothing: holdingsOf B's person", async () => {
    const h = await handover.holdingsOf(A.org.id, B.owner.user.id);
    assert.ok(
      Object.values(h).every(
        (v) => !v || v === 0 || (Array.isArray(v) && v.length === 0)
      )
    );
  });
});

describe("changing another organisation's records", () => {
  const writes: Array<[string, () => Promise<unknown>]> = [
    [
      'revokeRole',
      () =>
        access.revokeRole({
          organisationId: A.org.id,
          roleAssignmentId: B.approver.grant.id,
          actor: as()
        })
    ],
    [
      'setMembershipActive',
      () =>
        access.setMembershipActive({
          organisationId: A.org.id,
          membershipId: B.approver.membership.id,
          isActive: false,
          actor: as()
        })
    ],
    [
      'setPersona',
      () =>
        access.setPersona({
          organisationId: A.org.id,
          membershipId: B.owner.membership.id,
          persona: 'engineering',
          actor: as()
        })
    ],
    [
      'recordAssurance',
      () =>
        aiAssurance.recordAssurance({
          useCaseId: B.useCase.id,
          organisationId: A.org.id,
          kind: 'evaluation',
          title: 'x',
          performedAt: new Date(Date.now() - DAY),
          performedBy: 'x',
          independent: false,
          metrics: [],
          result: 'failed',
          actor: as()
        })
    ],
    [
      'triageIncident',
      () =>
        aiIncidents.triageIncident({
          incidentId: B.incident.id,
          organisationId: A.org.id,
          severity: 'low',
          harm: 'none_known',
          assignedToUserId: null,
          note: 'x',
          actor: as()
        })
    ],
    [
      'advanceIncident',
      () =>
        aiIncidents.advanceIncident({
          incidentId: B.incident.id,
          organisationId: A.org.id,
          to: 'investigating',
          note: 'x',
          actor: as()
        })
    ],
    [
      'scoreRequest',
      () =>
        aiIntake.scoreRequest({
          requestId: B.request.id,
          organisationId: A.org.id,
          value: 1,
          feasibility: 1,
          actor: as()
        })
    ],
    [
      'decideRequest',
      () =>
        aiIntake.decideRequest({
          requestId: B.request.id,
          organisationId: A.org.id,
          decision: 'declined',
          reason: 'x',
          actor: as()
        })
    ],
    [
      'recordChange',
      () =>
        aiLifecycle.recordChange({
          useCaseId: B.useCase.id,
          organisationId: A.org.id,
          kind: 'data',
          summary: 'x',
          actor: as()
        })
    ],
    [
      'setSystemLevel',
      () =>
        aiCompetence.setSystemLevel({
          organisationId: A.org.id,
          useCaseId: B.useCase.id,
          to: 'professional',
          actor: as()
        })
    ],
    [
      'updateUseCase',
      () =>
        aiRegister.updateUseCase({
          useCaseId: B.useCase.id,
          organisationId: A.org.id,
          changes: { responsibleTeam: 'taken' },
          actor: as()
        })
    ],
    [
      'updateStage',
      () =>
        routing.updateStage({
          organisationId: A.org.id,
          stageId: B.stage.id,
          name: 'taken',
          requiredRole: 'owner',
          slaHours: null,
          actor: as()
        })
    ],
    [
      'addStage',
      () =>
        routing.addStage({
          organisationId: A.org.id,
          workflowDefinitionId: B.workflow.id,
          name: 'taken',
          requiredRole: 'owner',
          condition: { op: 'always' },
          actor: as()
        })
    ],
    [
      'saveAnswers',
      () =>
        assessmentsSvc.saveAnswers({
          assessmentId: B.assessment.id,
          organisationId: A.org.id,
          answers: { purpose: 'taken' } as never,
          actor: as()
        })
    ],
    [
      'submitAssessment',
      () =>
        assessmentsSvc.submitAssessment({
          assessmentId: B.assessment.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'returnAssessment',
      () =>
        assessmentsSvc.returnAssessment({
          assessmentId: B.assessment.id,
          organisationId: A.org.id,
          reason: 'x',
          actor: as()
        })
    ],
    [
      'saveDraft (ATRS)',
      () =>
        atrs.saveDraft({
          recordId: B.atrsRecord.id,
          organisationId: A.org.id,
          fields: {},
          actor: as()
        })
    ],
    [
      'approveRecord',
      () =>
        atrs.approveRecord({
          recordId: B.atrsRecord.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'markPublished',
      () =>
        atrs.markPublished({
          recordId: B.atrsRecord.id,
          organisationId: A.org.id,
          publicationUrl: 'https://example.test',
          actor: as()
        })
    ],
    [
      'discardDraft',
      () =>
        atrs.discardDraft({
          recordId: B.atrsRecord.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'exportRecord',
      () =>
        atrs.exportRecord({
          recordId: B.atrsRecord.id,
          organisationId: A.org.id,
          format: 'json',
          actor: as()
        })
    ],
    [
      'updateBreach',
      () =>
        breachesSvc.updateBreach({
          breachId: B.breach.id,
          organisationId: A.org.id,
          changes: { title: 'taken' },
          actor: as()
        })
    ],
    [
      'recordDecision',
      () =>
        breachesSvc.recordDecision({
          organisationId: A.org.id,
          breachId: B.breach.id,
          kind: 'insurer',
          outcome: 'not_required',
          rationale: 'x',
          actor: as()
        })
    ],
    [
      'reclassifyBreach',
      () =>
        breachesSvc.reclassifyBreach({
          breachId: B.breach.id,
          organisationId: A.org.id,
          classification: 'near_miss',
          rationale: 'x',
          actor: as()
        })
    ],
    [
      'closeBreach',
      () =>
        breachesSvc.closeBreach({
          breachId: B.breach.id,
          organisationId: A.org.id,
          rationale: 'x',
          actor: as()
        })
    ],
    [
      'updateRequest',
      () =>
        dsr.updateRequest({
          requestId: B.subjectRequest.id,
          organisationId: A.org.id,
          changes: { description: 'taken' },
          actor: as()
        })
    ],
    [
      'recordIdentity',
      () =>
        dsr.recordIdentity({
          requestId: B.subjectRequest.id,
          organisationId: A.org.id,
          step: 'requested',
          actor: as()
        })
    ],
    [
      'dsar submitDisclosure',
      () =>
        disclosureSvc.submitDisclosure({
          organisationId: A.org.id,
          requestId: B.subjectRequest.id,
          letterText: 'x',
          actor: as()
        })
    ],
    [
      'dsar setDisclosureSignOff',
      () =>
        disclosureSvc.setDisclosureSignOff({
          organisationId: A.org.id,
          requestId: B.subjectRequest.id,
          signOff: 'handler',
          reason: 'x',
          actor: as()
        })
    ],
    [
      'dsar checkDisclosureItem',
      () =>
        disclosureSvc.checkDisclosureItem({
          organisationId: A.org.id,
          disclosureId: B.dsarPack.id,
          itemId: B.dsarRecord.id,
          actor: as()
        })
    ],
    [
      'dsar approveDisclosure',
      () =>
        disclosureSvc.approveDisclosure({
          organisationId: A.org.id,
          disclosureId: B.dsarPack.id,
          actor: as()
        })
    ],
    [
      'dsar returnDisclosure',
      () =>
        disclosureSvc.returnDisclosure({
          organisationId: A.org.id,
          disclosureId: B.dsarPack.id,
          reason: 'x',
          actor: as()
        })
    ],
    [
      'dsar releaseDisclosure',
      () =>
        disclosureSvc.releaseDisclosure({
          organisationId: A.org.id,
          disclosureId: B.dsarPack.id,
          channel: 'email',
          actor: as()
        })
    ],
    [
      'dsar packDownloaded',
      () =>
        disclosureSvc.packDownloaded({
          organisationId: A.org.id,
          disclosureId: B.dsarPack.id,
          actor: as()
        })
    ],
    [
      'dsar setMarkerShowsReason (its own organisation only)',
      () =>
        disclosureSvc.setMarkerShowsReason({
          organisationId: A.org.id,
          value: true,
          actor: as()
        })
    ],
    [
      'dsar addRecordOutput',
      () =>
        dsarRecords.addRecordOutput({
          organisationId: A.org.id,
          recordId: B.dsarRecord.id,
          filename: 'x.txt',
          contentType: 'text/plain',
          content: Buffer.from('x'),
          actor: as()
        })
    ],
    [
      'dsar checkRecordByEye',
      () =>
        dsarRecords.checkRecordByEye({
          organisationId: A.org.id,
          recordId: B.dsarRecord.id,
          actor: as()
        })
    ],
    [
      'dsar addRecord',
      () =>
        dsarRecords.addRecord({
          organisationId: A.org.id,
          requestId: B.subjectRequest.id,
          filename: 'x.txt',
          contentType: 'text/plain',
          content: Buffer.from('x'),
          actor: as()
        })
    ],
    [
      'dsar addRecord, an email',
      () =>
        dsarRecords.addRecord({
          organisationId: A.org.id,
          requestId: B.subjectRequest.id,
          filename: 'x.eml',
          contentType: 'message/rfc822',
          content: Buffer.from(
            'From: a@example.com\r\nSubject: x\r\n\r\nA message long enough to read as one.\r\n'
          ),
          actor: as()
        })
    ],
    [
      'dsar recordOpened',
      () =>
        dsarRecords.recordOpened({
          organisationId: A.org.id,
          requestId: B.subjectRequest.id,
          subject: { kind: 'record', id: B.dsarRecord.id },
          userId: A.owner.user.id,
          actor: as()
        })
    ],
    [
      'dsar disposeRecord',
      () =>
        dsarRecords.disposeRecord({
          organisationId: A.org.id,
          recordId: B.dsarRecord.id,
          disposition: 'release',
          actor: as()
        })
    ],
    [
      'dsar attestRecord',
      () =>
        dsarRecords.attestRecord({
          organisationId: A.org.id,
          recordId: B.dsarRecord.id,
          actor: as()
        })
    ],
    [
      'dsar addRedaction',
      () =>
        dsarRedactions.addRedaction({
          organisationId: A.org.id,
          recordId: B.dsarRecord.id,
          start: 0,
          end: 5,
          reason: 'not_requester',
          rationale: 'x',
          actor: as()
        })
    ],
    [
      'dsar addMention',
      () =>
        dsarRedactions.addMention({
          organisationId: A.org.id,
          recordId: B.dsarRecord.id,
          thirdPartyId: B.dsarParty.id,
          start: 0,
          end: 5,
          special: false,
          actor: as()
        })
    ],
    [
      'dsar confirmMentions',
      () =>
        dsarRedactions.confirmMentions({
          organisationId: A.org.id,
          recordId: B.dsarRecord.id,
          thirdPartyId: B.dsarParty.id,
          redactionIds: [B.dsarMention.id],
          actor: as()
        })
    ],
    [
      'dsar readRecord',
      () =>
        dsarRead.readRecord({
          organisationId: A.org.id,
          recordId: B.dsarRecord.id,
          withModel: false,
          actor: as()
        })
    ],
    [
      'dsar proposeAcrossRecords',
      () =>
        dsarPropagate.proposeAcrossRecords({
          organisationId: A.org.id,
          requestId: B.subjectRequest.id,
          actor: as()
        })
    ],
    [
      'dsar queueReading',
      () =>
        dsarQueue.queueReading({
          organisationId: A.org.id,
          requestId: B.subjectRequest.id,
          withModel: false,
          actor: as()
        })
    ],
    [
      'dsar cancelReading',
      () =>
        dsarQueue.cancelReading({
          organisationId: A.org.id,
          requestId: B.subjectRequest.id,
          actor: as()
        })
    ],
    [
      'dsar rejectSuggestion',
      () =>
        dsarRead.rejectSuggestion({
          organisationId: A.org.id,
          suggestionId: B.dsarSuggestion.id,
          rationale: 'x',
          actor: as()
        })
    ],
    [
      'dsar addRedaction taking up a suggestion',
      () =>
        dsarRedactions.addRedaction({
          organisationId: A.org.id,
          recordId: B.dsarRecord.id,
          start: 31,
          end: 40,
          reason: 'not_requester',
          rationale: 'x',
          suggestionId: B.dsarSuggestion.id,
          actor: as()
        })
    ],
    [
      'dsar decideRedaction',
      () =>
        dsarRedactions.decideRedaction({
          organisationId: A.org.id,
          redactionId: B.dsarRedaction.id,
          outcome: 'disclose',
          rationale: 'x',
          actor: as()
        })
    ],
    [
      'dsar addThirdParty',
      () =>
        dsarThirdParties.addThirdParty({
          organisationId: A.org.id,
          requestId: B.subjectRequest.id,
          label: 'x',
          actor: as()
        })
    ],
    [
      'dsar decideThirdParty',
      () =>
        dsarThirdParties.decideThirdParty({
          organisationId: A.org.id,
          thirdPartyId: B.dsarParty.id,
          capacity: 'private',
          para17: null,
          information: null,
          consent: 'refused',
          consentNote: null,
          decision: 'disclose',
          rationale: 'x',
          actor: as()
        })
    ],
    [
      'recordRequestDecision',
      () =>
        dsr.recordRequestDecision({
          organisationId: A.org.id,
          requestId: B.subjectRequest.id,
          kind: 'other',
          rationale: 'x',
          actor: as()
        })
    ],
    [
      'respondToRequest',
      () =>
        dsr.respondToRequest({
          requestId: B.subjectRequest.id,
          organisationId: A.org.id,
          outcome: 'complied',
          channel: 'email',
          summary: 'x',
          actor: as()
        })
    ],
    [
      'seedRequestScope',
      () =>
        dsr.seedRequestScope({
          requestId: B.subjectRequest.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'addScopeEntry',
      () =>
        dsr.addScopeEntry({
          requestId: B.subjectRequest.id,
          organisationId: A.org.id,
          kind: 'other',
          label: 'taken',
          actor: as()
        })
    ],
    [
      'previewImport',
      () =>
        importsSvc.previewImport({
          organisationId: A.org.id,
          batchId: B.importBatch.id,
          mapping: { fields: { name: 'Name' }, keepUnmapped: true },
          actor: as()
        })
    ],
    [
      'commitImport',
      () =>
        importsSvc.commitImport({
          organisationId: A.org.id,
          batchId: B.importBatch.id,
          actor: as()
        })
    ],
    [
      'undoImport',
      () =>
        importsSvc.undoImport({
          organisationId: A.org.id,
          batchId: B.importBatch.id,
          actor: as()
        })
    ],
    [
      'confirmImportedRecord',
      () =>
        importsSvc.confirmImportedRecord({
          organisationId: A.org.id,
          type: 'processing_activity',
          id: B.activity.id,
          actor: as()
        })
    ],
    [
      'addImportFiles',
      () =>
        importsSvc.addImportFiles({
          organisationId: A.org.id,
          batchId: B.importBatch.id,
          files: [
            {
              filename: 'x.txt',
              contentType: 'text/plain',
              bytes: new TextEncoder().encode('planted')
            }
          ],
          actor: as()
        })
    ],
    [
      'removeImportFile',
      () =>
        importsSvc.removeImportFile({
          organisationId: A.org.id,
          batchId: B.importBatch.id,
          fileId: crypto.randomUUID(),
          actor: as()
        })
    ],
    [
      'readImportedAgreements',
      () =>
        importsSvc.readImportedAgreements({
          organisationId: A.org.id,
          batchId: B.importBatch.id,
          actor: as()
        })
    ],
    [
      'uploadImport into B entity',
      () =>
        importsSvc.uploadImport({
          organisationId: A.org.id,
          recordType: 'processing_activity',
          sourceName: 'Planted',
          entityId: B.entity.id,
          filename: 'x.csv',
          contentType: 'text/csv',
          bytes: new TextEncoder().encode('Name\nX\n'),
          actor: as()
        })
    ],
    [
      'recordScopeResult',
      () =>
        dsr.recordScopeResult({
          scopeId: B.requestScope.id,
          organisationId: A.org.id,
          status: 'not_held',
          actor: as()
        })
    ],
    [
      'recordRecipientNotice',
      () =>
        dsr.recordRecipientNotice({
          scopeId: B.requestScope.id,
          organisationId: A.org.id,
          notice: 'notified',
          actor: as()
        })
    ],
    [
      'revokeIntakeLink',
      () =>
        dsrIntake.revokeIntakeLink({
          linkId: B.intakeLink.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'setIntakeLinkComplaints',
      () =>
        dsrIntake.setIntakeLinkComplaints({
          linkId: B.intakeLink.id,
          organisationId: A.org.id,
          takesComplaints: false,
          actor: as()
        })
    ],
    [
      'setIntakeLinkFrameOrigins',
      () =>
        dsrIntake.setIntakeLinkFrameOrigins({
          linkId: B.intakeLink.id,
          organisationId: A.org.id,
          kind: 'data_protection',
          origins: 'https://planted.example.org',
          actor: as()
        })
    ],
    [
      'setFormAppearance',
      () =>
        formAppearance.setFormAppearance({
          organisationId: A.org.id,
          linkId: B.intakeLink.id,
          kind: 'data_protection',
          showPoweredBy: false,
          accent: '#000000',
          background: '',
          actor: as()
        })
    ],
    [
      'clearFormAppearance',
      () =>
        formAppearance.clearFormAppearance({
          organisationId: A.org.id,
          linkId: B.intakeLink.id,
          kind: 'data_protection',
          actor: as()
        })
    ],
    [
      'passToController',
      () =>
        dsr.passToController({
          requestId: B.subjectRequest.id,
          organisationId: A.org.id,
          controllerName: 'taken',
          actor: as()
        })
    ],
    [
      'updateProperty',
      () =>
        inventory.updateProperty({
          propertyId: B.webProperty.id,
          organisationId: A.org.id,
          changes: { name: 'taken' },
          actor: as()
        })
    ],
    [
      'addItem',
      () =>
        inventory.addItem({
          propertyId: B.webProperty.id,
          organisationId: A.org.id,
          name: 'taken',
          actor: as()
        })
    ],
    [
      'updateItem',
      () =>
        inventory.updateItem({
          itemId: B.storageItem.id,
          organisationId: A.org.id,
          changes: { purpose: 'taken' },
          actor: as()
        })
    ],
    [
      'recordStorageDecision',
      () =>
        inventory.recordStorageDecision({
          itemId: B.storageItem.id,
          organisationId: A.org.id,
          basis: 'consent',
          rationale: 'x',
          actor: as()
        })
    ],
    [
      'ingestAnalyserReport',
      () =>
        inventory.ingestAnalyserReport({
          propertyId: B.webProperty.id,
          organisationId: A.org.id,
          report: {
            schema_version: '2.0',
            checklist: [],
            summary: {},
            metadata: {}
          },
          source: 'upload',
          actor: as()
        })
    ],
    [
      'startPropertyScan',
      () =>
        analyserSvc.startPropertyScan({
          propertyId: B.webProperty.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'decideProposal',
      () =>
        inventory.decideProposal({
          proposalId: B.storageProposal.id,
          organisationId: A.org.id,
          accept: true,
          actor: as()
        })
    ],
    [
      'updateMarketingActivity',
      () =>
        marketingSvc.updateMarketingActivity({
          activityId: B.marketingActivity.id,
          organisationId: A.org.id,
          changes: { name: 'taken' },
          actor: as()
        })
    ],
    [
      'recordTpsScreening',
      () =>
        marketingSvc.recordTpsScreening({
          activityId: B.marketingActivity.id,
          organisationId: A.org.id,
          screenedAt: new Date(),
          actor: as()
        })
    ],
    [
      'recordNddScreening',
      () =>
        marketingSvc.recordNddScreening({
          activityId: B.marketingActivity.id,
          organisationId: A.org.id,
          screenedAt: new Date(),
          actor: as()
        })
    ],
    [
      'recordMarketingDecision',
      () =>
        marketingSvc.recordMarketingDecision({
          activityId: B.marketingActivity.id,
          organisationId: A.org.id,
          basis: 'none',
          rationale: 'x',
          actor: as()
        })
    ],
    [
      'updateComplaint',
      () =>
        complaintsSvc.updateComplaint({
          complaintId: B.complaint.id,
          organisationId: A.org.id,
          changes: { description: 'taken' },
          actor: as()
        })
    ],
    [
      'recordComplaintEvent',
      () =>
        complaintsSvc.recordComplaintEvent({
          complaintId: B.complaint.id,
          organisationId: A.org.id,
          kind: 'acknowledged',
          note: '',
          channel: 'email',
          actor: as()
        })
    ],
    [
      'recordComplaintOutcome',
      () =>
        complaintsSvc.recordComplaintOutcome({
          complaintId: B.complaint.id,
          organisationId: A.org.id,
          outcome: 'upheld',
          channel: 'email',
          summary: 'x',
          actor: as()
        })
    ],
    [
      'closeComplaint',
      () =>
        complaintsSvc.closeComplaint({
          complaintId: B.complaint.id,
          organisationId: A.org.id,
          rationale: 'x',
          withdrawn: true,
          actor: as()
        })
    ],
    [
      'closeRequest',
      () =>
        dsr.closeRequest({
          requestId: B.subjectRequest.id,
          organisationId: A.org.id,
          rationale: 'x',
          withdrawn: true,
          actor: as()
        })
    ],
    [
      "linkAssessment (B's breach)",
      () =>
        breachesSvc.linkAssessment({
          breachId: B.breach.id,
          organisationId: A.org.id,
          assessmentId: null,
          actor: as()
        })
    ],
    [
      'withdrawComment',
      () =>
        collaboration.withdrawComment({
          commentId: B.comment.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'rotateSecret',
      () =>
        connections.rotateSecret({
          connectionId: B.scanner.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'completeContributorLink',
      () =>
        contributorLinks.completeContributorLink({
          linkId: B.link.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'revokeContributorLink',
      () =>
        contributorLinks.revokeContributorLink({
          linkId: B.link.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'removeDocument',
      () =>
        documentsSvc.removeDocument({
          id: B.document.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      "moveDocument (B's)",
      () =>
        documentsSvc.moveDocument({
          id: B.document.id,
          organisationId: A.org.id,
          subjectType: 'risk',
          subjectId: mine.risk.id,
          actor: as()
        })
    ],
    [
      'convertFindingToRisk',
      () =>
        ingest.convertFindingToRisk({
          findingId: B.finding.id,
          organisationId: A.org.id,
          title: 'x',
          description: 'x',
          likelihood: 1,
          impact: 1,
          actor: as()
        })
    ],
    [
      'dismissFinding',
      () =>
        ingest.dismissFinding({
          findingId: B.finding.id,
          organisationId: A.org.id,
          reason: 'x',
          actor: as()
        })
    ],
    [
      'decideAppetite',
      () =>
        riskPolicy.decideAppetite({
          appetiteId: B.appetite.id,
          organisationId: A.org.id,
          decision: 'rejected',
          rejectionReason: 'x',
          actor: as()
        })
    ],
    [
      'setResidual',
      () =>
        risksSvc.setResidual({
          riskId: B.risk.id,
          organisationId: A.org.id,
          likelihood: 5,
          impact: 5,
          actor: as()
        })
    ],
    [
      'addMitigation',
      () =>
        risksSvc.addMitigation({
          riskId: B.risk.id,
          organisationId: A.org.id,
          description: 'x',
          actor: as()
        })
    ],
    [
      'updateMitigation',
      () =>
        risksSvc.updateMitigation({
          mitigationId: B.mitigation.id,
          organisationId: A.org.id,
          status: 'abandoned',
          actor: as()
        })
    ],
    [
      'acceptRisk',
      () =>
        risksSvc.acceptRisk({
          riskId: B.risk.id,
          organisationId: A.org.id,
          rationale: 'x',
          expiresAt: new Date(Date.now() + DAY),
          actor: A.approver.actor
        })
    ],
    [
      'revokeAcceptance',
      () =>
        risksSvc.revokeAcceptance({
          acceptanceId: B.acceptance.id,
          organisationId: A.org.id,
          reason: 'x',
          actor: as()
        })
    ],
    [
      'closeRisk',
      () =>
        risksSvc.closeRisk({
          riskId: B.risk.id,
          organisationId: A.org.id,
          reason: 'x',
          actor: as()
        })
    ],
    [
      'updateActivity',
      () =>
        ropa.updateActivity({
          activityId: B.activity.id,
          organisationId: A.org.id,
          changes: { name: 'taken' },
          actor: as()
        })
    ],
    [
      'setFurtherProcessing',
      () =>
        ropa.setFurtherProcessing({
          activityId: B.activity.id,
          organisationId: A.org.id,
          record: { furtherProcessing: false },
          actor: as()
        })
    ],
    [
      'retireActivity',
      () =>
        ropa.retireActivity({
          activityId: B.activity.id,
          organisationId: A.org.id,
          reason: 'recorded_in_error',
          note: '',
          actor: as()
        })
    ],
    [
      'restoreActivity',
      () =>
        ropa.restoreActivity({
          activityId: B.activity.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'setAutomatedDecisions',
      () =>
        adm.setAutomatedDecisions({
          organisationId: A.org.id,
          side: 'processing_activity',
          id: B.activity.id,
          record: { automatedDecisions: false },
          actor: as()
        })
    ],
    [
      'copyAutomatedDecisions',
      () =>
        adm.copyAutomatedDecisions({
          organisationId: A.org.id,
          useCaseId: B.useCase.id,
          activityId: B.activity.id,
          to: 'ai_use_case',
          actor: as()
        })
    ],
    [
      'unlinkUseCaseFromActivity',
      () =>
        adm.unlinkUseCaseFromActivity({
          organisationId: A.org.id,
          useCaseId: B.useCase.id,
          activityId: B.activity.id,
          actor: as()
        })
    ],
    [
      'createDraftFrom',
      () =>
        templatesSvc.createDraftFrom({
          organisationId: A.org.id,
          templateId: B.template,
          actor: as()
        })
    ],
    [
      'publishVersion',
      () =>
        templatesSvc.publishVersion({
          organisationId: A.org.id,
          versionId: B.dpiaVersion,
          actor: as()
        })
    ],
    [
      'updateSupplier',
      () =>
        thirdParty.updateSupplier({
          supplierId: B.supplier.id,
          organisationId: A.org.id,
          changes: { name: 'taken' },
          actor: as()
        })
    ],
    [
      'updateDpa',
      () =>
        thirdParty.updateDpa({
          organisationId: A.org.id,
          dpaId: B.dpa.id,
          title: 'taken',
          actor: as()
        })
    ],
    [
      'archiveDpa',
      () =>
        thirdParty.archiveDpa({
          organisationId: A.org.id,
          dpaId: B.dpa.id,
          reason: 'x',
          actor: as()
        })
    ],
    [
      'restoreDpa',
      () =>
        thirdParty.restoreDpa({
          organisationId: A.org.id,
          dpaId: B.dpa.id,
          actor: as()
        })
    ],
    [
      'retireSupplier',
      () =>
        thirdParty.retireSupplier({
          supplierId: B.supplier.id,
          organisationId: A.org.id,
          reason: 'recorded_in_error',
          note: '',
          actor: as()
        })
    ],
    [
      'restoreSupplier',
      () =>
        thirdParty.restoreSupplier({
          supplierId: B.supplier.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'decideApproval',
      () =>
        workflow.decideApproval({
          approvalId: B.approval.id,
          organisationId: A.org.id,
          decision: 'approved',
          rationale: 'x',
          callerRoles: ['owner'],
          actor: as()
        })
    ],
    [
      'openApprovals',
      () =>
        workflow.openApprovals({
          assessmentId: B.assessment.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'submitForApproval',
      () =>
        workflow.submitForApproval({
          assessmentId: B.assessment.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'changeStage',
      () =>
        aiLifecycle.changeStage({
          useCaseId: B.useCase.id,
          organisationId: A.org.id,
          to: 'retired',
          summary: 'x',
          mayWaive: true,
          actor: as()
        })
    ],
    [
      'completeTask',
      () =>
        workflow.completeTask({
          taskId: B.task.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'updateDraft',
      () =>
        templatesSvc.updateDraft({
          organisationId: A.org.id,
          versionId: B.draft.id,
          definition: B.draft.definition,
          actor: as()
        })
    ],
    [
      'abandonDraft',
      () =>
        templatesSvc.abandonDraft({
          organisationId: A.org.id,
          versionId: B.draft.id,
          reason: 'x',
          actor: as()
        })
    ],
    [
      "resetWorkflow (A's own kind only)",
      () =>
        routing.resetWorkflow({
          organisationId: A.org.id,
          templateKind: 'dpia',
          actor: as()
        })
    ],
    [
      'verifyDomain',
      () =>
        domains.verifyDomain({
          organisationId: A.org.id,
          claimId: B.domainClaim.id,
          actor: as(),
          lookup: async () => [[`govern-verification=${B.domainClaim.token}`]]
        })
    ],
    [
      'removeDomain',
      () =>
        domains.removeDomain({
          organisationId: A.org.id,
          claimId: B.domainClaim.id,
          actor: as()
        })
    ],
    [
      "trustTenant (through B's domain)",
      () =>
        entraTenants.trustTenant({
          organisationId: A.org.id,
          domainId: B.domainClaim.id,
          actor: as(),
          lookup: async () => crypto.randomUUID()
        })
    ],
    [
      'removeTenant',
      () =>
        entraTenants.removeTenant({
          organisationId: A.org.id,
          trustId: B.domainClaim.id,
          actor: as()
        })
    ],
    [
      'renameEntity',
      () =>
        entitiesSvc.renameEntity({
          organisationId: A.org.id,
          entityId: B.entity.id,
          name: 'taken',
          actor: as()
        })
    ],
    [
      'acceptForEntity',
      () =>
        agreements.acceptForEntity({
          organisationId: A.org.id,
          entityId: B.entity.id,
          grants: [{ role: 'owner', scope: 'organisation' }],
          // A real user of A's, so only the organisation check can refuse it.
          user: { id: A.owner.user.id, email: A.owner.user.email },
          actor: as(),
          acceptTerms: true,
          acceptDpa: true,
          confirmAuthority: true,
          signatoryName: 'A Owner',
          signatoryPosition: 'Director',
          termsVersion: currentDocument('terms').version,
          dpaVersion: currentDocument('dpa').version
        })
    ],
    [
      'makeDefaultEntity',
      () =>
        entitiesSvc.makeDefaultEntity({
          organisationId: A.org.id,
          entityId: B.entity.id,
          actor: as()
        })
    ],
    [
      'setPublicCommsProvider',
      () =>
        entitiesSvc.setPublicCommsProvider({
          organisationId: A.org.id,
          entityId: B.entity.id,
          provider: true,
          actor: as()
        })
    ],
    [
      'setIeCommsProvider',
      () =>
        entitiesSvc.setIeCommsProvider({
          organisationId: A.org.id,
          entityId: B.entity.id,
          provider: true,
          actor: as()
        })
    ],
    [
      'setIeEprivacy',
      () =>
        entitiesSvc.setIeEprivacy({
          organisationId: A.org.id,
          entityId: B.entity.id,
          applies: true,
          actor: as()
        })
    ],
    [
      'setCompetentAuthority',
      () =>
        entitiesSvc.setCompetentAuthority({
          organisationId: A.org.id,
          entityId: B.entity.id,
          competentAuthority: true,
          actor: as()
        })
    ],
    [
      'setFreedomOfInformation',
      () =>
        entitiesSvc.setFreedomOfInformation({
          organisationId: A.org.id,
          entityId: B.foiEntity.id,
          act: null,
          timeProfile: 'standard',
          actor: as()
        })
    ],
    [
      'foi.recordInformationRequest',
      () =>
        foi.recordInformationRequest({
          organisationId: A.org.id,
          entityId: B.foiEntity.id,
          channel: 'email',
          receivedAt: new Date(),
          description: 'planted',
          requesterName: 'planted',
          actor: as()
        })
    ],
    [
      'foi.updateInformationRequest',
      () =>
        foi.updateInformationRequest({
          organisationId: A.org.id,
          requestId: B.foiRequest.id,
          description: 'taken',
          actor: as()
        })
    ],
    [
      'foi.recordClarification',
      () =>
        foi.recordClarification({
          organisationId: A.org.id,
          requestId: B.foiRequest.id,
          step: 'sought',
          at: new Date(),
          actor: as()
        })
    ],
    [
      'foi.respondToInformationRequest',
      () =>
        foi.respondToInformationRequest({
          outcome: 'released_in_full',
          organisationId: A.org.id,
          requestId: B.foiRequest.id,
          respondedAt: new Date(),
          summary: 'taken',
          actor: as()
        })
    ],
    [
      'foi.setInformationRequestOutcome',
      () =>
        foi.setInformationRequestOutcome({
          organisationId: A.org.id,
          requestId: B.foiAnswered.id,
          outcome: 'not_held',
          actor: as()
        })
    ],
    [
      'foi.recordInformationRequestDecision',
      () =>
        foi.recordInformationRequestDecision({
          organisationId: A.org.id,
          requestId: B.foiRequest.id,
          kind: 'advice',
          rationale: 'taken',
          actor: as()
        })
    ],
    [
      'foiReviews.requestInformationRequestReview',
      () =>
        foiReviews.requestInformationRequestReview({
          organisationId: A.org.id,
          requestId: B.foiAnswered.id,
          requestedAt: new Date(),
          channel: 'email',
          grounds: 'planted',
          actor: as()
        })
    ],
    [
      'foiReviews.decideInformationRequestReview',
      () =>
        foiReviews.decideInformationRequestReview({
          organisationId: A.org.id,
          requestId: B.foiAnswered.id,
          reviewId: B.foiReview.id,
          outcome: 'reversed',
          decidedAt: new Date(),
          summary: 'taken',
          reviewerName: 'taken',
          noticeChecked: true,
          actor: as()
        })
    ],
    [
      'foiReviews.extendInformationRequestReview',
      () =>
        foiReviews.extendInformationRequestReview({
          organisationId: A.org.id,
          requestId: B.foiAnswered.id,
          reviewId: B.foiReview.id,
          reason: 'taken',
          actor: as()
        })
    ],
    [
      'foiReviews.withdrawInformationRequestReview',
      () =>
        foiReviews.withdrawInformationRequestReview({
          organisationId: A.org.id,
          requestId: B.foiAnswered.id,
          reviewId: B.foiReview.id,
          note: 'taken',
          actor: as()
        })
    ],
    [
      'foiReviews.recordRegulatorEvent',
      () =>
        foiReviews.recordRegulatorEvent({
          organisationId: A.org.id,
          requestId: B.foiAnswered.id,
          kind: 'closed',
          note: 'taken',
          occurredAt: new Date(),
          actor: as()
        })
    ],
    [
      'foi.closeInformationRequest',
      () =>
        foi.closeInformationRequest({
          organisationId: A.org.id,
          requestId: B.foiRequest.id,
          rationale: 'taken',
          actor: as()
        })
    ],
    [
      'foi.convertToSubjectAccessRequest',
      () =>
        foi.convertToSubjectAccessRequest({
          organisationId: A.org.id,
          requestId: B.foiRequest.id,
          actor: as()
        })
    ],
    [
      'setPublicAuthority',
      () =>
        entitiesSvc.setPublicAuthority({
          organisationId: A.org.id,
          entityId: B.entity.id,
          publicAuthority: true,
          actor: as()
        })
    ],
    [
      'setDataProtectionLaw',
      () =>
        entitiesSvc.setDataProtectionLaw({
          organisationId: A.org.id,
          entityId: B.entity.id,
          law: 'eu',
          actor: as()
        })
    ],
    [
      'setOutsideDataProtectionLaw',
      () =>
        entitiesSvc.setOutsideDataProtectionLaw({
          organisationId: A.org.id,
          entityId: B.entity.id,
          actor: as()
        })
    ],
    [
      'setEstablishment',
      () =>
        entitiesSvc.setEstablishment({
          organisationId: A.org.id,
          entityId: B.entity.id,
          establishment: {},
          actor: as()
        })
    ],
    [
      'updateSharingAgreement',
      () =>
        sharingSvc.updateSharingAgreement({
          id: B.sharing.id,
          organisationId: A.org.id,
          changes: {
            title: 'taken',
            purpose: null,
            direction: 'both',
            gatewayKind: null,
            gateway: null,
            dataShared: null,
            lawfulBases: [],
            schedule1Condition: null,
            art10Condition: null,
            ownerId: null,
            signedAt: null,
            reviewDueAt: null,
            activityIds: []
          },
          actor: as()
        })
    ],
    [
      'addSharingParty',
      () =>
        sharingSvc.addSharingParty({
          agreementId: B.sharing.id,
          organisationId: A.org.id,
          supplierId: B.partner.id,
          actor: as()
        })
    ],
    [
      'updateSharingParty',
      () =>
        sharingSvc.updateSharingParty({
          partyId: B.sharingParty.id,
          organisationId: A.org.id,
          basis: {
            lawfulBases: ['public_task'],
            schedule1Condition: null,
            art10Condition: null
          },
          note: 'taken',
          actor: as()
        })
    ],
    [
      'removeSharingParty',
      () =>
        sharingSvc.removeSharingParty({
          partyId: B.sharingParty.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'recordSharingReview',
      () =>
        sharingSvc.recordSharingReview({
          id: B.sharing.id,
          organisationId: A.org.id,
          nextReviewDueAt: new Date(Date.now() + 365 * DAY),
          actor: as()
        })
    ],
    [
      'updateAsset',
      () =>
        assetsSvc.updateAsset({
          id: B.asset.id,
          organisationId: A.org.id,
          details: {
            name: 'taken',
            description: null,
            assetType: 'system',
            ownerId: null,
            hosting: null,
            hostedBy: null,
            region: null,
            countries: [],
            classification: null,
            retention: null,
            nextReviewAt: null
          },
          actor: as()
        })
    ],
    [
      'setSupplierTier',
      () =>
        tierSvc.setSupplierTier({
          organisationId: A.org.id,
          supplierId: B.partner.id,
          tier: 'low',
          reason: 'taken',
          actor: as()
        })
    ],
    [
      'updateContract',
      () =>
        contractsSvc.updateContract({
          id: B.contract.id,
          organisationId: A.org.id,
          details: {
            title: 'taken',
            ownerId: null,
            startsAt: null,
            endsAt: null,
            noticeDays: null,
            autoRenews: false
          },
          terms: { value: '1', currency: 'GBP' },
          viewer: aViewer(),
          actor: as()
        })
    ],
    [
      'setContractViewers',
      () =>
        contractsSvc.setContractViewers({
          id: B.contract.id,
          organisationId: A.org.id,
          userIds: [A.owner.user.id],
          viewer: aViewer(),
          actor: as()
        })
    ],
    [
      'endContract',
      () =>
        contractsSvc.endContract({
          id: B.contract.id,
          organisationId: A.org.id,
          reason: 'taken',
          actor: as()
        })
    ],
    [
      "updateAssetType (B's type)",
      () =>
        assetTypesSvc.updateAssetType({
          organisationId: A.org.id,
          key: B.assetType.key,
          type: { label: 'taken', definition: 'taken', hasExpiry: false },
          actor: as()
        })
    ],
    [
      "setAssetTypeRetired (B's type)",
      () =>
        assetTypesSvc.setAssetTypeRetired({
          organisationId: A.org.id,
          key: B.assetType.key,
          retired: true,
          actor: as()
        })
    ],
    [
      "deleteAssetType (B's type)",
      () =>
        assetTypesSvc.deleteAssetType({
          organisationId: A.org.id,
          key: B.assetType.key,
          actor: as()
        })
    ],
    [
      'recordAssetReview',
      () =>
        assetsSvc.recordAssetReview({
          id: B.asset.id,
          organisationId: A.org.id,
          nextReviewAt: new Date(Date.now() + 365 * DAY),
          actor: as()
        })
    ],
    [
      'retireAsset',
      () =>
        assetsSvc.retireAsset({
          id: B.asset.id,
          organisationId: A.org.id,
          reason: 'taken',
          actor: as()
        })
    ],
    [
      "linkAsset (B's asset)",
      () =>
        assetsSvc.linkAsset({
          assetId: B.asset.id,
          organisationId: A.org.id,
          kind: 'supplier',
          targetId: B.supplier.id,
          actor: as()
        })
    ],
    [
      "unlinkAsset (B's asset)",
      () =>
        assetsSvc.unlinkAsset({
          assetId: B.asset.id,
          organisationId: A.org.id,
          kind: 'activity',
          targetId: B.activity.id,
          actor: as()
        })
    ],
    [
      'endSharingAgreement',
      () =>
        sharingSvc.endSharingAgreement({
          id: B.sharing.id,
          organisationId: A.org.id,
          reason: 'taken',
          actor: as()
        })
    ],
    [
      'startObligationsCheck',
      () =>
        obligationsSvc.startObligationsCheck({
          organisationId: A.org.id,
          entityId: B.entity.id,
          ownerId: A.owner.user.id,
          mayInstall: true,
          actor: as()
        })
    ],
    [
      'acknowledgePolicy',
      () =>
        policiesSvc.acknowledgePolicy({
          policyId: B.policy.id,
          versionId: B.policyVersion.id,
          organisationId: A.org.id,
          userId: A.owner.user.id,
          actor: as()
        })
    ],
    [
      'updatePolicy',
      () =>
        policiesSvc.updatePolicy({
          id: B.policy.id,
          organisationId: A.org.id,
          title: 'taken',
          actor: as()
        })
    ],
    [
      'draftVersion',
      () =>
        policiesSvc.draftVersion({
          policyId: B.policy.id,
          organisationId: A.org.id,
          label: 'taken',
          actor: as()
        })
    ],
    [
      'updateDraft',
      () =>
        policiesSvc.updateDraft({
          versionId: B.policyVersion.id,
          organisationId: A.org.id,
          label: 'taken',
          actor: as()
        })
    ],
    [
      'submitVersion',
      () =>
        policiesSvc.submitVersion({
          versionId: B.policyVersion.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'decideVersion',
      () =>
        policiesSvc.decideVersion({
          versionId: B.policyVersion.id,
          organisationId: A.org.id,
          decision: 'approved',
          approvalReference: 'taken',
          actor: as()
        })
    ],
    [
      "recordPolicyReview (B's policy)",
      () =>
        policiesSvc.recordPolicyReview({
          policyId: B.policy.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'withdrawPolicy',
      () =>
        policiesSvc.withdrawPolicy({
          policyId: B.policy.id,
          organisationId: A.org.id,
          reason: 'taken',
          actor: as()
        })
    ],
    [
      "linkPolicy (B's policy)",
      () =>
        policiesSvc.linkPolicy({
          policyId: B.policy.id,
          organisationId: A.org.id,
          kind: 'activity',
          targetId: B.activity.id,
          actor: as()
        })
    ],
    [
      'unlinkPolicy',
      () =>
        policiesSvc.unlinkPolicy({
          policyId: B.policy.id,
          organisationId: A.org.id,
          kind: 'activity',
          targetId: B.activity.id,
          actor: as()
        })
    ],
    [
      'updatePolicyDocument',
      () =>
        policyDocs.updatePolicyDocument({
          id: B.policyDoc.id,
          organisationId: A.org.id,
          changes: {
            title: 'taken',
            version: null,
            conditions: [],
            ownerId: null,
            entityId: null
          },
          actor: as()
        })
    ],
    [
      'recordPolicyReview',
      () =>
        policyDocs.recordPolicyReview({
          id: B.policyDoc.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'withdrawPolicyDocument',
      () =>
        policyDocs.withdrawPolicyDocument({
          id: B.policyDoc.id,
          organisationId: A.org.id,
          actor: as()
        })
    ],
    [
      'deletePolicyDocument',
      () =>
        policyDocs.deletePolicyDocument({
          id: B.policyDoc.id,
          organisationId: A.org.id,
          actor: as(),
          now: new Date(Date.now() + 400 * DAY)
        })
    ],
    [
      "setDpo (B's entity)",
      () =>
        entitiesSvc.setDpo({
          organisationId: A.org.id,
          entityId: B.entity.id,
          dpo: { name: 'Taken', contact: 'x@example.com' },
          actor: as()
        })
    ],
    [
      "handOver (from B's person)",
      () =>
        handover.handOver({
          organisationId: A.org.id,
          fromUserId: B.owner.user.id,
          toUserId: A.owner.user.id,
          actor: as()
        })
    ]
  ];

  it("leaves B's reading queue alone: workReadingQueue", async () => {
    await dsarQueue.workReadingQueue(A.org.id, { budgetMs: 5_000 });
    const [job] = await db
      .select()
      .from(dsrReadJobs)
      .where(eq(dsrReadJobs.id, B.dsarJob.id));
    assert.equal(job.status, 'queued');
    assert.equal(job.attempts, 0);
  });

  for (const [name, write] of writes) {
    it(`is refused and changes nothing: ${name}`, async () => {
      const before = await bSnapshot();
      const audit = await bAuditCount();
      await write().catch(() => undefined);
      assert.equal(
        await bAuditCount(),
        audit,
        `${name} wrote to B's audit trail`
      );
      assert.deepEqual(
        changed(before, await bSnapshot()),
        [],
        `${name} changed B's records`
      );
    });
  }
});

describe("linking one's own records to another organisation's", () => {
  const links: Array<[string, () => Promise<unknown>]> = [
    [
      "an assessment on B's template",
      () =>
        assessmentsSvc.createAssessment({
          organisationId: A.org.id,
          entityId: A.entity.id,
          templateVersionId: B.dpiaVersion,
          title: 'x',
          actor: as()
        })
    ],
    [
      "an assessment of B's AI system",
      () =>
        assessmentsSvc.createAssessment({
          organisationId: A.org.id,
          entityId: A.entity.id,
          templateVersionId: mine.dpiaVersion,
          title: 'x',
          subjectType: 'ai_use_case',
          subjectId: B.useCase.id,
          actor: as()
        })
    ],
    [
      "an assessment in B's entity",
      () =>
        assessmentsSvc.createAssessment({
          organisationId: A.org.id,
          entityId: B.entity.id,
          templateVersionId: mine.dpiaVersion,
          title: 'x',
          actor: as()
        })
    ],
    [
      "a risk in B's entity",
      () =>
        risksSvc.createRisk({
          organisationId: A.org.id,
          entityId: B.entity.id,
          title: 'x',
          description: 'x',
          likelihood: 1,
          impact: 1,
          actor: as()
        })
    ],
    [
      "a risk owned by B's person",
      () =>
        risksSvc.createRisk({
          organisationId: A.org.id,
          entityId: A.entity.id,
          title: 'x',
          description: 'x',
          likelihood: 1,
          impact: 1,
          ownerId: B.owner.user.id,
          actor: as()
        })
    ],
    [
      "a mitigation owned by B's person",
      () =>
        risksSvc.addMitigation({
          riskId: mine.risk.id,
          organisationId: A.org.id,
          description: 'x',
          ownerId: B.owner.user.id,
          actor: as()
        })
    ],
    [
      "an AI system in B's entity",
      () =>
        aiRegister.createUseCase({
          organisationId: A.org.id,
          entityId: B.entity.id,
          name: 'x',
          purpose: 'x',
          systemType: 'predictive',
          provenance: 'built_in_house',
          actor: as()
        })
    ],
    [
      "an AI system supplied by B's supplier",
      () =>
        aiRegister.createUseCase({
          organisationId: A.org.id,
          entityId: A.entity.id,
          name: 'x',
          purpose: 'x',
          systemType: 'predictive',
          provenance: 'third_party_api',
          supplierId: B.supplier.id,
          actor: as()
        })
    ],
    [
      "an AI system owned by B's person",
      () =>
        aiRegister.updateUseCase({
          useCaseId: mine.useCase.id,
          organisationId: A.org.id,
          changes: { ownerId: B.owner.user.id },
          actor: as()
        })
    ],
    [
      "a breach linked to B's assessment",
      () =>
        breachesSvc.linkAssessment({
          breachId: mine.breach.id,
          organisationId: A.org.id,
          assessmentId: B.assessment.id,
          actor: as()
        })
    ],
    [
      "a data subject request in B's entity",
      () =>
        dsr.recordRequest({
          organisationId: A.org.id,
          entityId: B.entity.id,
          rights: ['access'],
          channel: 'email',
          receivedAt: new Date(),
          description: 'x',
          requesterName: 'x',
          actor: as()
        })
    ],
    [
      "a request form for B's entity",
      () =>
        dsrIntake.issueIntakeLink({
          organisationId: A.org.id,
          entityId: B.entity.id,
          label: 'x',
          actor: as()
        })
    ],
    [
      "an objection about B's processing activity",
      () =>
        dsr.recordRequestDecision({
          organisationId: A.org.id,
          requestId: mine.subjectRequest.id,
          kind: 'objection',
          processingBasis: 'legitimate_interests',
          processingActivityId: B.activity.id,
          rationale: 'x',
          actor: as()
        })
    ],
    [
      "a website in B's entity",
      () =>
        inventory.createProperty({
          organisationId: A.org.id,
          entityId: B.entity.id,
          name: 'x',
          url: 'https://x.example.com',
          actor: as()
        })
    ],
    [
      "a website owned by B's person",
      () =>
        inventory.updateProperty({
          propertyId: mine.webProperty.id,
          organisationId: A.org.id,
          changes: { ownerId: B.owner.user.id },
          actor: as()
        })
    ],
    [
      "a cookie collected by B's supplier",
      () =>
        inventory.addItem({
          propertyId: mine.webProperty.id,
          organisationId: A.org.id,
          name: 'x',
          supplierId: B.supplier.id,
          actor: as()
        })
    ],
    [
      "a marketing activity in B's entity",
      () =>
        marketingSvc.createMarketingActivity({
          organisationId: A.org.id,
          entityId: B.entity.id,
          name: 'x',
          channel: 'email',
          actor: as()
        })
    ],
    [
      "a marketing activity under B's processing activity",
      () =>
        marketingSvc.createMarketingActivity({
          organisationId: A.org.id,
          entityId: A.entity.id,
          name: 'x',
          channel: 'email',
          processingActivityId: B.activity.id,
          actor: as()
        })
    ],
    [
      "further processing of B's processing activity",
      () =>
        ropa.setFurtherProcessing({
          activityId: mine.activity.id,
          organisationId: A.org.id,
          record: {
            furtherProcessing: true,
            originalActivityId: B.activity.id
          },
          actor: as()
        })
    ],
    [
      "a contract with B's partner",
      () =>
        contractsSvc.createContract({
          organisationId: A.org.id,
          entityId: A.entity.id,
          supplierId: B.partner.id,
          details: {
            title: 'x',
            ownerId: null,
            startsAt: null,
            endsAt: null,
            noticeDays: null,
            autoRenews: false
          },
          terms: { value: null, currency: null },
          viewerIds: [],
          actor: as()
        })
    ],
    [
      "a contract signed by B's entity",
      () =>
        contractsSvc.createContract({
          organisationId: A.org.id,
          entityId: B.entity.id,
          supplierId: B.partner.id,
          details: {
            title: 'x',
            ownerId: null,
            startsAt: null,
            endsAt: null,
            noticeDays: null,
            autoRenews: false
          },
          terms: { value: null, currency: null },
          viewerIds: [],
          actor: as()
        })
    ],
    [
      "my contract shown to B's person",
      () =>
        contractsSvc.createContract({
          organisationId: A.org.id,
          entityId: A.entity.id,
          supplierId: mine.supplier.id,
          details: {
            title: 'x',
            ownerId: null,
            startsAt: null,
            endsAt: null,
            noticeDays: null,
            autoRenews: false
          },
          terms: { value: null, currency: null },
          viewerIds: [B.owner.user.id],
          actor: as()
        })
    ],
    [
      "an asset in B's entity",
      () =>
        assetsSvc.createAsset({
          organisationId: A.org.id,
          entityId: B.entity.id,
          details: {
            name: 'x',
            description: null,
            assetType: 'system',
            ownerId: null,
            hosting: null,
            hostedBy: null,
            region: null,
            countries: [],
            classification: null,
            retention: null,
            nextReviewAt: null
          },
          actor: as()
        })
    ],
    ...(['activity', 'supplier', 'risk', 'contract'] as const).map(
      (kind) =>
        [
          `my asset linked to B's ${kind}`,
          () =>
            assetsSvc.linkAsset({
              assetId: mine.asset.id,
              organisationId: A.org.id,
              kind,
              targetId: {
                activity: B.activity.id,
                supplier: B.partner.id,
                risk: B.risk.id,
                contract: B.contract.id
              }[kind],
              actor: as()
            })
        ] as [string, () => Promise<unknown>]
    ),
    [
      "an asset of B's own type",
      () =>
        assetsSvc.createAsset({
          organisationId: A.org.id,
          entityId: A.entity.id,
          details: {
            name: 'x',
            description: null,
            assetType: B.assetType.key,
            ownerId: null,
            hosting: null,
            hostedBy: null,
            region: null,
            countries: [],
            classification: null,
            retention: null,
            nextReviewAt: null
          },
          actor: as()
        })
    ],
    [
      "a sharing agreement for B's entity",
      () =>
        sharingSvc.createSharingAgreement({
          organisationId: A.org.id,
          entityId: B.entity.id,
          title: 'x',
          actor: as()
        })
    ],
    [
      "B's controller as a party to my agreement",
      () =>
        sharingSvc.addSharingParty({
          agreementId: mine.sharing.id,
          organisationId: A.org.id,
          supplierId: B.partner.id,
          actor: as()
        })
    ],
    [
      "my agreement covering B's activity",
      () =>
        sharingSvc.updateSharingAgreement({
          id: mine.sharing.id,
          organisationId: A.org.id,
          changes: {
            ...{
              title: 'taken',
              purpose: null,
              direction: 'both',
              gatewayKind: null,
              gateway: null,
              dataShared: null,
              lawfulBases: [],
              schedule1Condition: null,
              art10Condition: null,
              ownerId: null,
              signedAt: null,
              reviewDueAt: null,
              activityIds: []
            },
            activityIds: [B.activity.id]
          },
          actor: as()
        })
    ],
    [
      "my agreement owned by B's person",
      () =>
        sharingSvc.updateSharingAgreement({
          id: mine.sharing.id,
          organisationId: A.org.id,
          changes: {
            ...{
              title: 'taken',
              purpose: null,
              direction: 'both',
              gatewayKind: null,
              gateway: null,
              dataShared: null,
              lawfulBases: [],
              schedule1Condition: null,
              art10Condition: null,
              ownerId: null,
              signedAt: null,
              reviewDueAt: null,
              activityIds: []
            },
            ownerId: B.owner.user.id
          },
          actor: as()
        })
    ],
    [
      "a document on B's sharing agreement",
      () =>
        documentsSvc.attachDocument({
          organisationId: A.org.id,
          entityId: null,
          subjectType: 'sharing_agreement',
          subjectId: B.sharing.id,
          filename: 'x.pdf',
          contentType: 'application/pdf',
          content: PDF,
          actor: as()
        })
    ],
    [
      "a policy for B's entity",
      () =>
        policiesSvc.createPolicy({
          organisationId: A.org.id,
          entityId: B.entity.id,
          title: 'x',
          actor: as()
        })
    ],
    [
      "a policy owned by B's person",
      () =>
        policiesSvc.createPolicy({
          organisationId: A.org.id,
          entityId: null,
          title: 'x',
          ownerId: B.owner.user.id,
          actor: as()
        })
    ],
    [
      "A's policy governing B's activity",
      () =>
        policiesSvc.linkPolicy({
          policyId: mine.policy.id,
          organisationId: A.org.id,
          kind: 'activity',
          targetId: B.activity.id,
          actor: as()
        })
    ],
    [
      "A's policy governing B's AI system",
      () =>
        policiesSvc.linkPolicy({
          policyId: mine.policy.id,
          organisationId: A.org.id,
          kind: 'ai_system',
          targetId: B.useCase.id,
          actor: as()
        })
    ],
    [
      "a policy version naming B's file",
      () =>
        policiesSvc.updateDraft({
          versionId: mine.policyVersion,
          organisationId: A.org.id,
          label: 'x',
          documentId: B.document.id,
          actor: as()
        })
    ],
    [
      "a policy document for B's entity",
      () =>
        policyDocs.createPolicyDocument({
          organisationId: A.org.id,
          entityId: B.entity.id,
          title: 'x',
          conditions: [],
          actor: as()
        })
    ],
    [
      "a policy document owned by B's person",
      () =>
        policyDocs.createPolicyDocument({
          organisationId: A.org.id,
          entityId: null,
          title: 'x',
          conditions: [],
          ownerId: B.owner.user.id,
          actor: as()
        })
    ],
    [
      "a policy document moved to B's entity",
      () =>
        policyDocs.updatePolicyDocument({
          id: mine.policyDoc.id,
          organisationId: A.org.id,
          changes: {
            title: 'x',
            version: null,
            conditions: [],
            ownerId: null,
            entityId: B.entity.id
          },
          actor: as()
        })
    ],
    [
      "a document on B's policy document",
      () =>
        documentsSvc.attachDocument({
          organisationId: A.org.id,
          entityId: null,
          subjectType: 'policy_document',
          subjectId: B.policyDoc.id,
          filename: 'x.pdf',
          contentType: 'application/pdf',
          content: PDF,
          actor: as()
        })
    ],
    [
      "a DPO who is B's person",
      () =>
        entitiesSvc.setDpo({
          organisationId: A.org.id,
          dpo: {
            name: "B's person",
            contact: 'x@example.com',
            userId: B.owner.user.id
          },
          actor: as()
        })
    ],
    [
      "an AI system linked to B's processing activity",
      () =>
        adm.linkUseCaseToActivity({
          organisationId: A.org.id,
          useCaseId: mine.useCase.id,
          activityId: B.activity.id,
          actor: as()
        })
    ],
    [
      "a marketing activity linked to B's processing activity",
      () =>
        marketingSvc.updateMarketingActivity({
          activityId: mine.marketingActivity.id,
          organisationId: A.org.id,
          changes: { processingActivityId: B.activity.id },
          actor: as()
        })
    ],
    [
      "a marketing activity owned by B's person",
      () =>
        marketingSvc.updateMarketingActivity({
          activityId: mine.marketingActivity.id,
          organisationId: A.org.id,
          changes: { ownerId: B.owner.user.id },
          actor: as()
        })
    ],
    [
      "a complaint in B's entity",
      () =>
        complaintsSvc.recordComplaint({
          organisationId: A.org.id,
          entityId: B.entity.id,
          channel: 'email',
          receivedAt: new Date(),
          subject: 'other',
          description: 'x',
          complainantName: 'x',
          actor: as()
        })
    ],
    [
      "a complaint about B's request",
      () =>
        complaintsSvc.recordComplaint({
          organisationId: A.org.id,
          entityId: A.entity.id,
          channel: 'email',
          receivedAt: new Date(),
          subject: 'other',
          description: 'x',
          complainantName: 'x',
          requestId: B.subjectRequest.id,
          actor: as()
        })
    ],
    [
      "a complaint linked to B's request",
      () =>
        complaintsSvc.updateComplaint({
          complaintId: mine.complaint.id,
          organisationId: A.org.id,
          changes: { requestId: B.subjectRequest.id },
          actor: as()
        })
    ],
    [
      "a complaint handled by B's person",
      () =>
        complaintsSvc.updateComplaint({
          complaintId: mine.complaint.id,
          organisationId: A.org.id,
          changes: { ownerId: B.owner.user.id },
          actor: as()
        })
    ],
    [
      "a data subject request handled by B's person",
      () =>
        dsr.updateRequest({
          requestId: mine.subjectRequest.id,
          organisationId: A.org.id,
          changes: { ownerId: B.owner.user.id },
          actor: as()
        })
    ],
    [
      "a breach in B's entity",
      () =>
        breachesSvc.recordBreach({
          organisationId: A.org.id,
          entityId: B.entity.id,
          title: 'x',
          description: 'x',
          discoveredAt: new Date(),
          actor: as()
        })
    ],
    [
      "an incident about B's AI system",
      () =>
        aiIncidents.reportIncident({
          organisationId: A.org.id,
          useCaseId: B.useCase.id,
          kind: 'challenge',
          source: 'public',
          summary: 'x',
          harm: 'potential',
          confidential: false,
          reportedByLabel: 'x',
          actor: as()
        })
    ],
    [
      "an incident assigned to B's person",
      () =>
        aiIncidents.triageIncident({
          incidentId: mine.incident.id,
          organisationId: A.org.id,
          severity: 'low',
          harm: 'potential',
          assignedToUserId: B.owner.user.id,
          note: 'x',
          actor: as()
        })
    ],
    [
      "an incident linked to B's risk",
      () =>
        aiIncidents.triageIncident({
          incidentId: mine.incident.id,
          organisationId: A.org.id,
          severity: 'low',
          harm: 'potential',
          assignedToUserId: null,
          linkedRiskId: B.risk.id,
          note: 'x',
          actor: as()
        })
    ],
    [
      "assurance tied to B's change",
      () =>
        aiAssurance.recordAssurance({
          useCaseId: mine.useCase.id,
          organisationId: A.org.id,
          kind: 'evaluation',
          title: 'x',
          performedAt: new Date(Date.now() - DAY),
          performedBy: 'x',
          independent: false,
          metrics: [],
          result: 'passed',
          changeId: B.change.id,
          actor: as()
        })
    ],
    [
      "a contributor link on B's assessment",
      () =>
        contributorLinks.issueContributorLink({
          organisationId: A.org.id,
          assessmentId: B.assessment.id,
          email: 'x@example.test',
          actor: as()
        })
    ],
    [
      "a document on B's supplier",
      () =>
        documentsSvc.attachDocument({
          organisationId: A.org.id,
          entityId: null,
          subjectType: 'supplier',
          subjectId: B.supplier.id,
          filename: 'x.pdf',
          contentType: 'application/pdf',
          content: PDF,
          actor: as()
        })
    ],
    [
      "a document moved onto B's supplier",
      () =>
        documentsSvc.moveDocument({
          id: mine.document.id,
          organisationId: A.org.id,
          subjectType: 'supplier',
          subjectId: B.supplier.id,
          actor: as()
        })
    ],
    [
      "a comment on B's risk",
      () =>
        collaboration.postComment({
          organisationId: A.org.id,
          entityId: null,
          subjectType: 'risk',
          subjectId: B.risk.id,
          subjectLabel: 'x',
          body: 'x',
          actor: as()
        })
    ],
    [
      "an agreement with B's supplier",
      () =>
        thirdParty.recordDpa({
          organisationId: A.org.id,
          supplierId: B.supplier.id,
          title: 'x',
          actor: as()
        })
    ],
    [
      "learning recorded for B's person",
      () =>
        training.recordTraining({
          organisationId: A.org.id,
          userId: B.owner.user.id,
          courseKey: 'ai_fundamentals',
          completedAt: new Date(Date.now() - DAY),
          actor: as()
        })
    ],
    [
      "an invitation into B's entity",
      () =>
        access.inviteMember({
          organisationId: A.org.id,
          email: `x-${crypto.randomUUID().slice(0, 6)}@example.test`,
          role: 'contributor',
          entityId: B.entity.id,
          actor: as()
        })
    ],
    [
      "work handed to B's person",
      () =>
        handover.handOver({
          organisationId: A.org.id,
          fromUserId: A.owner.user.id,
          toUserId: B.owner.user.id,
          actor: as()
        })
    ],
    [
      "a connection defaulting to B's entity",
      () =>
        connections.createConnection({
          organisationId: A.org.id,
          kind: 'other',
          name: 'x',
          defaultEntityId: B.entity.id,
          actor: as()
        })
    ],
    [
      "an activity in B's entity",
      () =>
        ropa.createActivity({
          organisationId: A.org.id,
          entityId: B.entity.id,
          name: 'x',
          actor: as()
        })
    ],
    [
      "an accepted suggestion about B's conversation",
      () =>
        assistant.acceptSuggestion({
          organisationId: A.org.id,
          conversationId: B.conversation.id,
          subjectType: 'risk',
          subjectId: B.risk.id,
          field: 'description',
          proposed: 'x',
          model: 'x',
          actor: as()
        })
    ],
    [
      "a proposal in B's entity",
      () =>
        aiIntake.submitRequest({
          organisationId: A.org.id,
          entityId: B.entity.id,
          title: 'x',
          problem: 'x',
          whyAi: 'x',
          benefits: 'x',
          environmentalImpact: 'x',
          publicFacing: false,
          significantDecisions: false,
          requestedByLabel: 'x',
          actor: as()
        })
    ]
  ];

  for (const [name, link] of links) {
    it(`is refused: ${name}`, async () => {
      const before = await bSnapshot();
      await assert.rejects(link(), `A could create ${name}`);
      assert.deepEqual(
        changed(before, await bSnapshot()),
        [],
        `creating ${name} changed B's records`
      );
    });
  }
});

describe('lists', () => {
  it("never include another organisation's records", async () => {
    const o = A.org.id;
    const results: Array<[string, unknown]> = await Promise.all(
      [
        ['access.listMembers', access.listMembers(o)] as const,
        [
          'aiIncidents.listIncidents',
          aiIncidents.listIncidents(o, null)
        ] as const,
        ['aiIntake.listRequests', aiIntake.listRequests(o, null)] as const,
        ['aiRegister.listRegister', aiRegister.listRegister(o, null)] as const,
        ['routing.workflowsFor', routing.workflowsFor(o)] as const,
        [
          'assessmentsSvc.listAssessments',
          assessmentsSvc.listAssessments(o, null)
        ] as const,
        [
          'assessmentsSvc.reviewSchedule',
          assessmentsSvc.reviewSchedule(o, null)
        ] as const,
        [
          'breachesSvc.breachRegister',
          breachesSvc.breachRegister(o, null)
        ] as const,
        [
          'breachesSvc.breachesNeedingAttention',
          breachesSvc.breachesNeedingAttention(o)
        ] as const,
        ['dsr.requestRegister', dsr.requestRegister(o, null)] as const,
        [
          'complaintsSvc.complaintRegister',
          complaintsSvc.complaintRegister(o, null)
        ] as const,
        [
          'inventory.propertyRegister',
          inventory.propertyRegister(o, null)
        ] as const,
        [
          'inventory.propertiesDueForRescan',
          inventory.propertiesDueForRescan(
            o,
            new Date(Date.now() + 10 * 365 * 24 * 3600 * 1000)
          )
        ] as const,
        [
          'marketingSvc.marketingRegister',
          marketingSvc.marketingRegister(o, null)
        ] as const,
        [
          'marketingSvc.marketingProcessingActivities',
          marketingSvc.marketingProcessingActivities(o)
        ] as const,
        [
          'marketingSvc.activitiesDueNddScreening',
          marketingSvc.activitiesDueNddScreening(
            o,
            new Date(Date.now() + 10 * 365 * 24 * 3600 * 1000)
          )
        ] as const,
        [
          'marketingSvc.activitiesDueTpsScreening',
          marketingSvc.activitiesDueTpsScreening(
            o,
            new Date(Date.now() + 10 * 365 * 24 * 3600 * 1000)
          )
        ] as const,
        [
          'complaintsSvc.complaintsNeedingAttention',
          complaintsSvc.complaintsNeedingAttention(o)
        ] as const,
        [
          'complaintsSvc.complaintMetrics',
          complaintsSvc.complaintMetrics(o, null)
        ] as const,
        [
          'complaintsSvc.complaintsSummary',
          complaintsSvc.complaintsSummary({ organisationId: o })
        ] as const,
        [
          'complaintsSvc.complaintsAboutRequest',
          complaintsSvc.complaintsAboutRequest(B.subjectRequest.id, o)
        ] as const,
        [
          'dsr.requestsNeedingAttention',
          dsr.requestsNeedingAttention(o)
        ] as const,
        [
          'collaboration.organisationMembers',
          collaboration.organisationMembers(o)
        ] as const,
        [
          'connections.listConnections',
          connections.listConnections(o)
        ] as const,
        ['ingest.openFindings', ingest.openFindings(o, null)] as const,
        ['riskPolicy.appetiteHistory', riskPolicy.appetiteHistory(o)] as const,
        ['risksSvc.listRisks', risksSvc.listRisks(o, null)] as const,
        ['ropa.listActivities', ropa.listActivities(o, null)] as const,
        [
          'templatesSvc.templateLibrary',
          templatesSvc.templateLibrary(o)
        ] as const,
        [
          'templatesSvc.availableTemplates',
          templatesSvc.availableTemplates(o)
        ] as const,
        ['thirdParty.listSuppliers', thirdParty.listSuppliers(o)] as const,
        [
          'thirdParty.dpasNeedingAttention',
          thirdParty.dpasNeedingAttention(o)
        ] as const,
        ['training.coverage', training.coverage(o)] as const,
        [
          'workflow.openTasks',
          workflow.openTasks(o, { entityIds: null, userId: A.owner.user.id })
        ] as const,
        ['workflow.tasksInBreach', workflow.tasksInBreach(o)] as const,
        [
          'thirdParty.aiSupplierAssessments',
          thirdParty.aiSupplierAssessments(o)
        ] as const,
        ['access.organisationDetail', access.organisationDetail(o)] as const,
        [
          'aiAssurance.assuranceByUseCase',
          aiAssurance.assuranceByUseCase(o)
        ] as const,
        [
          'aiIncidents.systemsWithUnresolvedHarm',
          aiIncidents.systemsWithUnresolvedHarm(o)
        ] as const,
        ['aiIntake.awaitingDecision', aiIntake.awaitingDecision(o)] as const,
        [
          'aiLifecycle.lastMaterialChanges',
          aiLifecycle.lastMaterialChanges(o)
        ] as const,
        [
          'aiRegister.registerSummary',
          aiRegister.registerSummary(o, null)
        ] as const,
        ['aiRiskProfile.aiRiskLog', aiRiskProfile.aiRiskLog(o, null)] as const,
        ['appetite.appetiteInForce', appetite.appetiteInForce(o)] as const,
        [
          'routing.shippedWorkflowsMissing',
          routing.shippedWorkflowsMissing(o)
        ] as const,
        [
          'assistant.recentConversations',
          assistant.recentConversations(o)
        ] as const,
        ['assistant.providerSummary', assistant.providerSummary(o)] as const,
        [
          'assistantTerms.providerTermsSummary',
          assistantTerms.providerTermsSummary(o)
        ] as const,
        [
          'assistantTerms.processorChoices',
          assistantTerms.processorChoices(o)
        ] as const,
        [
          'atrs.systemsWithCurrentRecord',
          atrs.systemsWithCurrentRecord(o)
        ] as const,
        ['countries.libraryFor', countries.libraryFor(o)] as const,
        ['countries.libraryHealth', countries.libraryHealth(o)] as const,
        [
          'exportSvc.governanceContext',
          exportSvc.governanceContext({ organisationId: o })
        ] as const,
        ['exportsSvc.exportRisks', exportsSvc.exportRisks(o, null)] as const,
        [
          'exportsSvc.exportAssessments',
          exportsSvc.exportAssessments(o, null)
        ] as const,
        [
          'exportsSvc.exportAiRegister',
          exportsSvc.exportAiRegister(o, null)
        ] as const,
        ['exportsSvc.exportCountries', exportsSvc.exportCountries(o)] as const,
        ['exportsSvc.exportAudit', exportsSvc.exportAudit(o, null)] as const,
        ['exportsSvc.exportRopa', exportsSvc.exportRopa(o, null)] as const,
        [
          'exportsSvc.exportThirdParties',
          exportsSvc.exportThirdParties(o)
        ] as const,
        ['exportsSvc.exportTrends', exportsSvc.exportTrends(o, null)] as const,
        [
          'exportsSvc.exportBreaches',
          exportsSvc.exportBreaches(o, null)
        ] as const,
        [
          'importsSvc.importBatchesFor',
          importsSvc.importBatchesFor(o)
        ] as const,
        [
          'evidenceSvc.evidenceRegister',
          evidenceSvc.evidenceRegister(o, null)
        ] as const,
        [
          'exportsSvc.exportRequests',
          exportsSvc.exportRequests(o, null)
        ] as const,
        [
          'exportsSvc.exportExemptionLog',
          exportsSvc.exportExemptionLog(o, null)
        ] as const,
        [
          'dsarExemptionLog.exemptionLog',
          dsarExemptionLog.exemptionLog(o, null)
        ] as const,
        [
          'dsarAcceptance.suggestionAcceptance',
          dsarAcceptance.suggestionAcceptance(o, null)
        ] as const,
        [
          'exportsSvc.exportInformationRequests',
          exportsSvc.exportInformationRequests(o, null)
        ] as const,
        ['foiReporting.foiReport', foiReporting.foiReport(o, null)] as const,
        [
          'formAppearance.formAppearancesFor',
          formAppearance.formAppearancesFor(o).then((f) => f.organisation)
        ] as const,
        [
          'foiReporting.foiAttention',
          foiReporting.foiAttention(o, null)
        ] as const,
        ['dsr.requestMetrics', dsr.requestMetrics(o, null)] as const,
        [
          'dsr.requestsSummary',
          dsr.requestsSummary({ organisationId: o })
        ] as const,
        [
          'dsrIntake.intakeLinksFor',
          dsrIntake.intakeLinksFor(o, null)
        ] as const,
        [
          'exportsSvc.exportAiRiskLog',
          exportsSvc.exportAiRiskLog(o, null)
        ] as const,
        ['graph.aiChains', graph.aiChains(o, null)] as const,
        [
          'guidance.guidanceFor',
          guidance.guidanceFor({ organisationId: o, chosen: null })
        ] as const,
        ['handover.candidatesFor', handover.candidatesFor(o)] as const,
        [
          'metrics.dashboardMetrics',
          metrics.dashboardMetrics(o, null)
        ] as const,
        [
          'riskPolicy.appetitesDueForReview',
          riskPolicy.appetitesDueForReview(o)
        ] as const,
        [
          'risksSvc.expiredAcceptances',
          risksSvc.expiredAcceptances(o)
        ] as const,
        ['ropa.registerHealth', ropa.registerHealth(o, null)] as const,
        ['ropa.childrenDpiaStates', ropa.childrenDpiaStates(o)] as const,
        ['sweep.pendingNotifications', sweep.pendingNotifications(o)] as const,
        [
          'templatesSvc.shippedTemplatesMissing',
          templatesSvc.shippedTemplatesMissing(o)
        ] as const,
        [
          'templatesSvc.shippedTemplatesOutdated',
          templatesSvc.shippedTemplatesOutdated(o)
        ] as const,
        ['thirdParty.registerHealth', thirdParty.registerHealth(o)] as const,
        ['training.trainedOwners', training.trainedOwners(o)] as const,
        ['trends.trendFor', trends.trendFor(o, null)] as const,
        ['dsr.objectionCounts', dsr.objectionCounts(o)] as const,
        ['webhooks.pendingDeliveries', webhooks.pendingDeliveries(o)] as const,
        ['workflow.tasksDueSoon', workflow.tasksDueSoon(o, 24 * 365)] as const,
        ['domains.domainsFor', domains.domainsFor(o)] as const,
        ['entraTenants.tenantsFor', entraTenants.tenantsFor(o)] as const,
        ['entitiesSvc.entitiesOf', entitiesSvc.entitiesOf(o)] as const,
        ['entitiesSvc.dpoPosition', entitiesSvc.dpoPosition(o)] as const,
        [
          'entitiesSvc.anyEntityUnderUkLaw',
          entitiesSvc.anyEntityUnderUkLaw(o)
        ] as const,
        [
          'entitiesSvc.anyEntityUnderFoi',
          entitiesSvc.anyEntityUnderFoi(o)
        ] as const,
        [
          'entitiesSvc.anyEntityUnderDataProtectionLaw',
          entitiesSvc.anyEntityUnderDataProtectionLaw(o)
        ] as const,
        [
          'entitiesSvc.anyEntityUnderEprivacy',
          entitiesSvc.anyEntityUnderEprivacy(o)
        ] as const,
        [
          'foi.informationRequestRegister',
          foi.informationRequestRegister(o, null)
        ] as const,
        [
          'foi.informationRequestsNeedingAttention',
          foi.informationRequestsNeedingAttention(o)
        ] as const,
        [
          'policyDocs.policyDocumentRegister',
          policyDocs.policyDocumentRegister(o, null)
        ] as const,
        ['policyDocs.policyCoverage', policyDocs.policyCoverage(o)] as const,
        [
          'policiesSvc.policyRegister',
          policiesSvc.policyRegister(o, null)
        ] as const,
        [
          'policiesSvc.policyBriefings',
          policiesSvc.policyBriefings(o)
        ] as const,
        ['policiesSvc.aiUsePolicies', policiesSvc.aiUsePolicies(o)] as const,
        [
          'policiesSvc.aiUsePolicyGaps',
          policiesSvc.aiUsePolicyGaps(o)
        ] as const,
        [
          'policiesSvc.peopleWithoutAiUsePolicy',
          policiesSvc.peopleWithoutAiUsePolicy(o)
        ] as const,
        [
          'policiesSvc.policiesToConfirm',
          policiesSvc.policiesToConfirm(o, A.owner.user.id)
        ] as const,
        [
          "policiesSvc.isTextToFollow B's file",
          policiesSvc.isTextToFollow(o, B.document.id, A.owner.user.id)
        ] as const,
        [
          'obligationsSvc.obligationsCheck',
          obligationsSvc.obligationsCheck(o)
        ] as const,
        [
          'obligationsSvc.obligationsEntity',
          obligationsSvc.obligationsEntity(o)
        ] as const,
        [
          'policiesSvc.policiesDueForReview',
          policiesSvc.policiesDueForReview(o, new Date(Date.now() + 3650 * DAY))
        ] as const,
        [
          'policiesSvc.policyLinkOptions',
          policiesSvc.policyLinkOptions(o, null)
        ] as const,
        [
          "policiesSvc.policiesGoverning B's activity",
          policiesSvc.policiesGoverning(o, 'activity', B.activity.id)
        ] as const,
        [
          'sharingSvc.sharingRegister',
          sharingSvc.sharingRegister(o, null)
        ] as const,
        ['sharingSvc.sharingCoverage', sharingSvc.sharingCoverage(o)] as const,
        [
          'assetsSvc.assetsNeedingRenewal',
          assetsSvc.assetsNeedingRenewal(o, new Date(Date.now() + 3650 * DAY))
        ] as const,
        [
          'renewalsSvc.upcomingRenewals',
          renewalsSvc.upcomingRenewals(
            o,
            null,
            new Date(Date.now() + 3650 * DAY)
          )
        ] as const,
        [
          'assetTypesSvc.ownAssetTypes',
          assetTypesSvc.ownAssetTypes(o)
        ] as const,
        [
          'assetsSvc.assetRegister',
          assetsSvc.assetRegister(o, null, { links: true })
        ] as const,
        [
          'assetsSvc.assetsDueForReview',
          assetsSvc.assetsDueForReview(o, new Date(Date.now() + 3650 * DAY))
        ] as const,
        ['exportsSvc.exportAssets', exportsSvc.exportAssets(o, null)] as const,
        [
          'contractsSvc.contractRegister',
          contractsSvc.contractRegister(o, null, aViewer())
        ] as const,
        [
          'contractsSvc.contractsNeedingNotice',
          contractsSvc.contractsNeedingNotice(
            o,
            new Date(Date.now() + 3650 * DAY)
          )
        ] as const,
        [
          'exportsSvc.exportContracts',
          exportsSvc.exportContracts(o, null, aViewer())
        ] as const,
        [
          'reviewSvc.suppliersDueForReview',
          reviewSvc.suppliersDueForReview(o, new Date(Date.now() + 3650 * DAY))
        ] as const,
        [
          'reviewSvc.supplierReviewSchedule',
          reviewSvc.supplierReviewSchedule(o)
        ] as const
      ].map(async ([n, r]) => [n, await r] as [string, unknown])
    );
    const text = (v: unknown) =>
      JSON.stringify(v, (_k, x) =>
        x instanceof Map ? [...x] : x instanceof Set ? [...x] : x
      ) ?? '';
    const bIds = [
      B.org.id,
      B.entity.id,
      B.owner.user.id,
      B.approver.user.id,
      B.risk.id,
      B.supplier.id,
      B.dpa.id,
      B.activity.id,
      B.breach.id,
      B.subjectRequest.id,
      B.foiRequest.id,
      B.foiAnswered.id,
      B.foiReview.id,
      B.foiEntity.id,
      B.complaint.id,
      B.webProperty.id,
      B.storageItem.id,
      B.useCase.id,
      B.incident.id,
      B.request.id,
      B.assessment.id,
      B.policyDoc.id,
      B.partner.id,
      B.sharing.id,
      B.sharingParty.id,
      B.asset.id,
      B.contract.id,
      B.assetType.id,
      B.assetType.label,
      B.datedAsset.id,
      '424242',
      B.template,
      B.dpiaVersion,
      B.workflow.id,
      B.scanner.id,
      B.finding.id,
      B.appetite.id,
      B.domainClaim.id,
      B.domainClaim.domain,
      B.intakeLink.id,
      B.intakeLink.slug
    ];
    const leaks = results.flatMap(([name, r]) =>
      bIds.filter((id) => text(r).includes(id)).map((id) => `${name}: ${id}`)
    );
    assert.deepEqual(leaks, [], "lists showed A something of B's");
  });
});

describe('trials', () => {
  /** A trial organisation, made directly: its entity, its one member, its trial. */
  async function trialOrg(label: string, endsInMs = 3_600_000) {
    const [org] = await db
      .insert(organisations)
      .values({
        name: `Trial ${label}`,
        slug: `trial-iso-${crypto.randomUUID().slice(0, 8)}`
      })
      .returning();
    const [entity] = await db
      .insert(entities)
      .values({ organisationId: org.id, name: `${label} Ltd`, isDefault: true })
      .returning();
    const email = `trial-${label}-${crypto.randomUUID().slice(0, 8)}@example.test`;
    const [user] = await db.insert(users).values({ email }).returning();
    const [membership] = await db
      .insert(memberships)
      .values({ organisationId: org.id, userId: user.id })
      .returning();
    await db.insert(roleAssignments).values({
      membershipId: membership.id,
      role: 'owner',
      scope: 'organisation'
    });
    const [trial] = await db
      .insert(trials)
      .values({
        organisationId: org.id,
        userId: user.id,
        canonicalEmail: email,
        endsAt: new Date(Date.now() + endsInMs),
        fictionalDataAcceptedAt: new Date()
      })
      .returning();
    return { org, entity, user, trial };
  }

  it("shows one trial's record and requests to nobody else", async () => {
    const a = await trialOrg('a');
    const b = await trialOrg('b');
    await trialsSvc.requestTrialChange({
      userId: b.user.id,
      email: b.user.email,
      kind: 'convert',
      organisationName: 'B Ltd',
      message: "B's own words"
    });
    const [seenTrials, seenRequests] = await withOrganisation(
      a.org.id,
      async () => [
        await db.select().from(trials),
        await db.select().from(trialRequests)
      ]
    );
    assert.deepEqual(
      (seenTrials as Array<{ organisationId: string }>).map(
        (t) => t.organisationId
      ),
      [a.org.id]
    );
    assert.equal(seenRequests.length, 0);
  });

  it('never treats one organisation as a trial because another is', async () => {
    const a = await trialOrg('a');
    const [full] = await db
      .insert(organisations)
      .values({
        name: 'Full',
        slug: `full-iso-${crypto.randomUUID().slice(0, 8)}`
      })
      .returning();
    assert.equal(await trialGuard.isTrial(a.org.id), true);
    assert.equal(await trialGuard.isTrial(full.id), false);
    await trialGuard.refuseDuringTrial(full.id, 'file.upload');
  });

  it("reads only the person's own trial, and asks only about it", async () => {
    const a = await trialOrg('a', 60_000);
    const b = await trialOrg('b', 60_000);
    const mine = await trialsSvc.trialOfUser(a.user.id);
    assert.equal(mine?.trial.organisationId, a.org.id);
    const asked = await trialsSvc.requestTrialChange({
      userId: a.user.id,
      email: a.user.email,
      kind: 'extend',
      organisationName: 'A Ltd',
      message: 'More time'
    });
    assert.equal(asked.organisationId, a.org.id);
    assert.equal((await trialsSvc.trialOfUser(b.user.id))?.pending, null);
  });

  it('changes only the trial a request belongs to', async () => {
    const a = await trialOrg('a', 60_000);
    const b = await trialOrg('b', 60_000);
    const asked = await trialsSvc.requestTrialChange({
      userId: a.user.id,
      email: a.user.email,
      kind: 'convert',
      organisationName: 'A Ltd',
      message: 'Convert us'
    });
    await trialsSvc.decideTrialRequest({
      requestId: asked.id,
      decidedByEmail: 'ops@waivern.test',
      decision: 'convert'
    });
    assert.equal(await trialGuard.isTrial(a.org.id), false);
    assert.equal(await trialGuard.isTrial(b.org.id), true);
  });

  it("will not attach an example file to another organisation's record", async () => {
    const a = await trialOrg('a');
    const b = await trialOrg('b');
    const [theirs] = await db
      .insert(suppliers)
      .values({
        organisationId: b.org.id,
        name: "B's supplier",
        canonicalKey: `b-${crypto.randomUUID()}`
      })
      .returning();
    await assert.rejects(
      documentsSvc.attachSampleDocument({
        organisationId: a.org.id,
        entityId: null,
        subjectType: 'supplier',
        subjectId: theirs.id,
        sampleId: 'sample-dpa',
        actor: SYSTEM
      })
    );
  });

  it("will not delete another organisation's entity on the platform's authority", async () => {
    const a = await trialOrg('a');
    const b = await trialOrg('b');
    await assert.rejects(
      entityErasure.eraseEntityForPlatform({
        organisationId: a.org.id,
        entityId: b.entity.id,
        requestedBy: a.user.id,
        requestedByEmail: a.user.email,
        actor: SYSTEM
      }),
      entityErasure.ErasureRefused
    );
    const [still] = await db
      .select()
      .from(entities)
      .where(eq(entities.id, b.entity.id));
    assert.ok(still);
  });
});

/**
 * Every exported service function, and how it is isolated. A new one fails
 * this until somebody adds it to a group above or says here why it needs none.
 */
const NOT_TENANT_SCOPED: Record<string, string> = {
  // Trials: sign-up belongs to no organisation, as organisation requests do.
  'organisation-requests.setUpOrganisation':
    'creates a new organisation, inside its own scope; covered through approveRequest and trials',
  'trials.requestTrialLink':
    'sign-up: belongs to no organisation until the link is used',
  'trials.trialLinkState':
    'sign-up: reads a link, which belongs to no organisation',
  'trials.redeemTrialLink':
    "sign-up: starts a new organisation of its own, or finds the address's own trial",
  'trials.trialQueue':
    "the platform administrators' queue, across every trial, read as the owner",
  'trial-demo.addSimulatedColleagues':
    "runs in the new trial's own transaction, inside its organisation, at sign-up",
  'trial-demo.seedTrialDemo':
    "fills the new trial through the ordinary services, each inside the trial's organisation",
  'trials.purgeEndedTrials':
    'a platform job: each trial is deleted inside its own organisation',
  // Subject access disclosure: helpers that work in the caller's transaction.
  'dsar-records.openRequest':
    "takes the caller's transaction and reads the request by the organisation it is given; exercised through every dsar write above",
  'dsar-records.lockedRecord':
    "takes the caller's transaction and reads the record by the organisation it is given; exercised through every dsar write above",
  'dsar-records.clearAttestation':
    "updates the record it is handed, which the caller read with lockedRecord inside the organisation's transaction",
  'data-subject-requests.recordResponse':
    "takes the caller's transaction and locks the request by the organisation it is given; exercised through respondToRequest and releaseDisclosure above",
  'dsar-read.readingAvailable':
    "reads only the organisation's own provider, through providerFor",
  'dsar-read.refuseDecided':
    "takes the caller's transaction and a suggestion the caller read by its organisation; exercised through rejectSuggestion and addRedaction above",
  'dsar-read-queue.startReadingQueue':
    'starts workReadingQueue for the organisation given, which is checked here; a process-wide guard, no reads of its own',
  'dsar-propagate.inconsistenciesIn':
    "reads by a request id the caller already scoped, with the caller's executor inside withOrganisation; exercised through propagationFor and submitDisclosure",
  'dsar-read.suggestionsFor':
    "reads by record ids the caller already scoped, with the caller's executor inside withOrganisation; exercised through recordSuggestions",
  'dsar-records.redactionStates':
    "reads by record ids the caller already scoped, with the caller's executor inside withOrganisation; exercised through loadRecord and recordsFor",
  // The checks themselves, exercised by every linking test above.
  'tenancy-guards.assertEntityIn': 'is the check',
  'tenancy-guards.assertMemberOf': 'is the check',
  'tenancy-guards.assertRecordIn': 'is the check',
  'tenancy-guards.recordEntityId':
    'reads one record by the organisation it is given, as assertRecordIn does',
  'tenancy-guards.recordOwnerId':
    'reads one record by the organisation it is given, as recordEntityId does',
  // Platform jobs and shared reference data.
  'countries.seedSharedLibrary':
    'maintains the shared library, which belongs to no organisation',
  'countries.countriesDueForReview':
    "the shared library's review dates, which belong to no organisation",
  'sweep.sweepAll':
    'platform job that sweeps each organisation in turn through sweepOrganisation',
  'sweep.sweepOrganisation':
    'acts only on the organisation it is given; run by the platform job',
  'webhooks.deliverPending':
    'platform job; each delivery carries its organisation',
  'member-email.deliverNotifications':
    "platform job run by the sweep for the organisation it is given; reads and marks only that organisation's notifications",
  'agreement-notices.notifyAgreementChanges':
    'platform job run by the sweep for the organisation it is given; reads its agreements and owners and audits only there',
  'email-log.openEmailRecord':
    'writes inside withOrganisation for the organisation sendEmail names; isolation is tested in tests/email-log.test.ts',
  'email-log.settleEmailRecord':
    'updates inside withOrganisation, filtered by organisation (tests/email-log.test.ts)',
  'email-log.emailLog':
    "reads inside withOrganisation; another organisation's emails are refused in tests/email-log.test.ts",
  'email-log.emailMessageFor':
    "reads inside withOrganisation; another organisation's email is not found in tests/email-log.test.ts",
  'email-log.forgetOldEmails':
    'deletes inside withOrganisation, filtered by organisation (tests/email-log.test.ts)',
  'entity-email.authorisedEntityIds':
    'reads one organisation inside withOrganisation; the organisation cannot write it (tests/entity-email.test.ts)',
  'entity-email.entityEmailFor':
    "reads one organisation's entities inside withOrganisation, for the signed-in person's own grants",
  'entity-email.emailAccounts':
    "the platform administrators' list of every organisation's entities, read as the owner",
  'entity-email.setEntityEmailAuthorisation':
    "a platform administrator's decision, written as the owner because the tenant role may not; the organisation comes from the entity, never the request",
  'member-email.setEmailNotifications':
    "a person's own choice, held on their user row, which belongs to no organisation",
  'member-email.emailNotificationsFor':
    'a person reading their own choice from their user row',
  'member-email.setAlertChoices':
    "a person's own choices about each kind of alert, held against their account, which belongs to no organisation",
  'member-email.alertChoicesFor':
    'a person reading their own choices about each kind of alert',
  'advice-prompts.advicePromptsHiddenFor':
    'a person reading their own choice from their user row, which belongs to no organisation',
  'tour.tourStateFor':
    'a person reading their own answer to the guided tour from their user row, which belongs to no organisation',
  'contributor-links.redeemContributorLink':
    'the token is the authority, and carries its organisation',
  // The Integration API: the signed connection carries the organisation.
  'ingest.ingestProcessingActivities':
    'the authenticated connection carries the organisation',
  'ingest.ingestVendors':
    'the authenticated connection carries the organisation',
  'ingest.ingestAiUseCases':
    'the authenticated connection carries the organisation',
  'ingest.ingestDpas': 'the authenticated connection carries the organisation',
  'ingest.ingestEvidence':
    'the authenticated connection carries the organisation',
  'ingest.ingestScan': 'the authenticated connection carries the organisation',
  'ai-profile.aiProfileExport':
    'the authenticated connection carries the organisation',
  // The signed-in person's own settings.
  'guidance.setOwnGuidance': "acts on the signed-in person's own membership",
  'persona.setOwnPersona': "acts on the signed-in person's own membership",
  // Helpers that take a transaction and an organisation from a caller that has already checked.
  'webhooks.queueEvent':
    "called inside a caller's transaction, with that caller's organisation",
  'workflow.raiseTask':
    "called inside a caller's transaction, with that caller's organisation",
  'workflow.retireDeadlineTasks':
    "called inside a caller's transaction, with that caller's organisation and the case it has loaded",
  'supplier-review.recordSupplierReview':
    "called inside an approval's transaction, with the assessment it has loaded and that caller's organisation",
  'supplier-review.nextReviewOnTier':
    "called inside setSupplierTier's transaction with the supplier it has loaded and locked",
  'member-grants.activeMemberGrants':
    "called inside a caller's transaction, with that caller's organisation",
  'member-grants.canOpenRecordsIn':
    "called inside a caller's transaction, with that caller's organisation",
  'renewals.retireRenewalReminders':
    "called inside a caller's transaction, with that caller's organisation and a contract it has loaded",
  'workflow.queueNotification':
    "called inside a caller's transaction, with that caller's organisation",
  'data-subject-requests.summaryDefaultJurisdiction':
    "called inside a summary's withOrganisation, and filters the entity by that organisation",
  'entities.eprivacyScopeFor':
    "called inside a caller's withOrganisation after assertEntityIn has checked the entity is the caller's",
  'regulator.regulatorOfEntity':
    "called inside a caller's transaction, with that caller's organisation, and filters the entity by it",
  // Read by id alone, and only after the caller loaded the record within its organisation.
  'ai-framework-switch.previewAiFrameworkSwitch':
    "reads the caller's own organisation",
  'ai-framework-switch.switchAiFramework':
    "acts on the caller's own organisation",
  'ai-profile.featureEvidence': "reads the caller's own organisation",
  'ai-profile.nistProfile': "reads the caller's own organisation",
  'ai-profile.nistProfileTally': "reads the caller's own organisation",
  'ai-profile.setProfileItem':
    "writes the caller's own organisation's profile; the subcategory is NIST's, not a record",
  'ai-profile.exportNistProfile': "reads the caller's own organisation",
  'ai-framework.aiFrameworkOf': "reads the caller's own organisation",
  'ai-framework.competenceLevelOf': "reads the caller's own organisation",
  'ai-competence.escalationStatus': "reads the caller's own organisation",
  'ai-competence.previewCompetenceLevel': "reads the caller's own organisation",
  'ai-competence.setCompetenceLevel': "acts on the caller's own organisation",
  'ai-competence.confirmCompetenceLevel':
    "records a decision for the caller's own organisation",
  'ai-competence.setEscalationDeclarations':
    "acts on the caller's own organisation",
  'ai-profile.setTargetsForLevel':
    "writes the caller's own organisation's profile; the subcategories are NIST's, not records",
  'programme-scope.programmeScope':
    "composes reads of the caller's own organisation, each tested on its own",
  'template-relevance.hiddenTemplates':
    "reads the caller's own organisation's library, every query filtered by it",
  'ai-framework.aiFrameworkPackOf': "reads the caller's own organisation",
  'ai-framework.nistEditionOf': "reads the caller's own organisation",
  'ai-profile.standingsOf':
    "called inside a caller's withOrganisation, and filters by that organisation",
  'risk-policy.insertProposal':
    "called inside a caller's transaction, with that caller's organisation",
  'nist-edition.previewNistEdition': "reads the caller's own organisation",
  'nist-edition.setNistEdition': "acts on the caller's own organisation",
  'ai-lifecycle.icoConsultationOutstanding':
    'called from gateContext after it loads the system within the organisation',
  'assessments.assessmentHistory':
    'called by the assessment page after loadAssessment within the organisation',
  'contributor-links.linksForAssessment':
    'called by the assessment page after loadAssessment within the organisation',
  'workflow.approvalsFor':
    'called by the assessment page after loadAssessment within the organisation',
  'breaches.severitySuggestion':
    'given a breach already loaded within the organisation',
  'documents.checkFile':
    "checks a file's bytes; writes only a refusal to the caller's own organisation's audit trail",
  'dsar-record-files.planRecords':
    "checks, scans and reads an upload's bytes for addRecord, which has opened the request within the organisation; writes only a refusal to the caller's own audit trail",
  'documents.insertDocument':
    "runs in the caller's transaction, once the caller has established the record is the organisation's",
  'documents.recordDownload':
    'given a document already read within the organisation',
  'risks.insertRisk':
    "called inside a caller's transaction, with that caller's organisation; checks the entity, owner and assessment belong to it",
  'risks.tellOwnerIfNowOutside':
    "called inside a caller's transaction, with that caller's organisation and a risk it has already read within it",
  'risks.insertMitigation':
    "called inside a caller's transaction, with that caller's organisation; finds the risk only within it",
  'risks.liveAcceptance': 'not called by the application',
  'templates.activeVersion': 'not called by the application',
  'templates.assertSinglePublishedVersion': 'not called by the application',
  'countries.reviewHistory': 'not called by the application',
  // Need a configured AI provider: refused for any organisation without one before any record is read.
  'assistant.converse':
    "refused without the organisation's own configured provider",
  'extraction.runExtraction':
    "refused without the organisation's own configured provider",
  'extraction.followLink':
    "refused without the organisation's own configured provider",
  'extraction.declineLink': 'loads the link by id within the organisation',
  'import-suggestions.suggestColumns':
    "refused without the organisation's own configured provider; reads the batch within the organisation",
  'assistant.surfaceAvailable':
    'says only whether the organisation given has a model and the surface switched on',
  'imports.readImportTable': 'reads the bytes it is given; touches no records',
  'extraction.decideFinding':
    "refused without the organisation's own configured provider",
  'assistant.providerFor': "reads only the organisation's own provider",
  'assistant.testProvider': "reads only the organisation's own provider",
  // Act on the organisation itself, never on another's records.
  'access.renameOrganisation': "renames the caller's own organisation",
  'access.operatorAccess':
    "the platform administrators' list of every organisation, with their own roles in each, read as the owner (tests/operator-access.test.ts)",
  'access.grantOperatorRole':
    'a platform administrator giving themselves a role: the organisation is checked to exist, and the grant is written inside its own scope (tests/operator-access.test.ts)',
  'access.revokeOperatorRole':
    "a platform administrator removing a role of their own, refused for anybody else's, inside the organisation's scope (tests/operator-access.test.ts)",
  'access.inviteMember':
    "covered by the entity link test; creates a membership in the caller's organisation",
  'assistant.saveProvider': "configures the caller's own organisation",
  'assistant-terms.confirmProviderTerms':
    "confirms terms for the caller's own provider; a supplier or agreement of another organisation is refused (assistant-terms.test.ts)",
  'assistant-terms.termsStand':
    "called inside the caller's own transaction with the connection it has just read",
  'assistant.removeProvider': "configures the caller's own organisation",
  'assistant.forgetExpiredConversations':
    "deletes only the caller's own organisation's conversations",
  'countries.reviewCountry': "writes the caller's own organisation's override",
  'countries.lookup': "reads the shared library and the caller's own overrides",
  'countries.needingSafeguards':
    "reads the shared library and the caller's own overrides",
  'exports.recordExport': "records an export in the caller's own audit trail",
  'exports.renderDataset':
    "renders the exports above for the caller's own organisation, each under withOrganisation",
  'organisation-export.openOrganisationExport':
    "reads the caller's own organisation under row-level security; organisation-export.test.ts checks nothing of another leaves",
  'risk-policy.setRiskScale': "configures the caller's own organisation",
  'data-subject-requests.setDefaultJurisdiction':
    "configures the caller's own organisation",
  'data-subject-requests.defaultJurisdiction':
    "reads the caller's own organisation",
  'complaints.setComplaintTargets': "configures the caller's own organisation",
  'complaints.complaintTargets': "reads the caller's own organisation",
  'consent-analyser.analyserSettings': "reads the caller's own organisation",
  'storage-inventory.cookieLifespanSetting':
    "reads the caller's own organisation",
  'storage-inventory.setCookieLifespanThreshold':
    "changes the caller's own organisation's setting",
  'consent-analyser.setAnalyserSettings':
    "configures the caller's own organisation",
  'consent-analyser.finishRunningScans':
    'acts only on the organisation it is given; run by the sweep',
  'dsr-intake.openIntakeLink':
    'the published address is the authority, and carries its organisation',
  'dsr-intake.submitIntake':
    'the published address is the authority, and carries its organisation',
  'dsr-intake.submitComplaintIntake':
    'the published address is the authority, and carries its organisation',
  'ingest.nextReference':
    "a reference number, taken inside the caller's transaction for the organisation it names; reads no records",
  'imports.importSourceName':
    'scoped by the organisation given and its row-level security; returns only a platform name',
  'form-appearance.formLogo':
    'the published address is the authority; returns only the logo the form shows publicly',
  'form-appearance.appearanceForLink':
    'read for a public form, after its address was resolved; returns only how the form looks',
  'frame-origins.frameOriginsForSlug':
    'the published address is the authority; returns only the websites that may frame it, which the browser is told anyway',
  'dsr-intake.admit':
    'the published address is the authority, and carries its organisation',
  'dsr-intake.withinLimits':
    "counts attempts against the form it is given, inside that form's organisation",
  'foi-intake.submitInformationRequestIntake':
    'the published address is the authority, and carries its organisation',
  'dsr-intake.pruneIntakeAttempts':
    'acts only on the organisation it is given; run by the sweep',
  'data-subject-requests.setObjectionReviewThreshold':
    "configures the caller's own organisation",
  'data-subject-requests.objectionReviewThreshold':
    "reads the caller's own organisation",
  'risk-policy.riskCount': "counts the caller's own risks",
  'risks.riskScaleOf': "reads the caller's own organisation",
  'templates.createTemplate':
    "creates a template in the caller's own organisation",
  'templates.updateShippedTemplates':
    "updates the caller's own system templates",
  'templates.competenceLevelsInUse':
    "reads inside the caller's own organisation scope, with the connection it is given",
  'domains.claimDomain': "claims a domain for the caller's own organisation",
  'entities.addEntity': "adds an entity to the caller's own organisation",
  // Agreements: a person's own acceptance is the platform's; an entity's runs
  // inside its organisation's scope.
  'agreements.hasAcceptedTerms':
    "the caller's own acceptance; belongs to no organisation",
  'agreements.acceptTerms':
    "the caller's own acceptance; belongs to no organisation",
  'agreements.agreementStatus': "reads the caller's own organisation",
  'agreements.agreementsOf': "reads the caller's own organisation",
  'agreements.recordEntityAgreement':
    "runs inside a transaction already scoped to the caller's own organisation",
  // Requests for new organisations: the platform's, before any organisation exists.
  'organisation-requests.requestOrganisation':
    "belongs to no organisation; the requester's own",
  'organisation-requests.requestsBy':
    "the requester's own requests, which belong to no organisation",
  'organisation-requests.requestQueue':
    'platform operators only; requests belong to no organisation',
  'organisation-requests.approveRequest':
    'platform operators only; creates the organisation, then sets it up inside its own scope',
  'organisation-requests.createOrganisation':
    'platform operators only; creates the organisation, then sets it up inside its own scope',
  'organisation-requests.declineRequest':
    'platform operators only; requests belong to no organisation',
  'domains.joinByVerifiedDomain':
    'sign-in, before anyone acts for an organisation: joins only the one that verified the domain',
  'entra-tenants.joinByTrustedTenant':
    'sign-in, before anyone acts for an organisation: joins only the one that trusts the tenant',
  'entra-tenants.tenantVouchesFor':
    'sign-in, before anyone acts for an organisation: answers yes or no, naming no organisation',
  'entra-sign-in.resolveEntraSignIn':
    "sign-in, before anyone acts for an organisation: records refusals inside each of the person's own organisations",
  'entra-sign-in.userForEntraSubject':
    'sign-in: finds a person, who belongs to no one organisation',
  'entra-sign-in.releaseEntraBinding':
    "the deployment operator's, from the command line; records the release inside each of the person's own organisations",
  // Feedback on the product: Waivern's, belonging to no organisation and naming nobody.
  'feedback.submitFeedback':
    'belongs to no organisation; holds no user or organisation id',
  'feedback.feedbackInbox':
    'platform operators only; feedback belongs to no organisation',
  'feedback.markFeedbackHandled':
    'platform operators only; feedback belongs to no organisation',
  'feedback.deleteFeedback':
    'platform operators only; feedback belongs to no organisation',
  'entity-erasure.erasureForToken':
    "looked up by the token's hash, as a contributor link is; the link is then acted on only in its own organisation, by the person it was sent to",
  'entity-erasure.openEntityErasure':
    "looked up by the token's hash; shows nothing of the entity until the caller's check has found the person signed in to the link's own organisation as its requester"
};

describe('deleting a legal entity', () => {
  const sent = async () => ({ sent: true as const, messageId: 'test' });

  it("cannot be asked for another organisation's entity", async () => {
    const before = await bSnapshot();
    await assert.rejects(
      entityErasure.requestEntityErasure({
        organisationId: A.org.id,
        entityId: B.foiEntity.id,
        userId: A.owner.user.id,
        actor: as(),
        origin: 'http://localhost',
        send: sent
      }),
      /No such legal entity/
    );
    assert.deepEqual(changed(before, await bSnapshot()), []);
  });

  it("sees nothing of another organisation's entity", async () => {
    assert.match(
      (await entityErasure.erasureBlockers(A.org.id, B.foiEntity.id)).join(),
      /No such legal entity/
    );
    const preview = await entityErasure.previewErasure(
      A.org.id,
      B.foiEntity.id
    );
    assert.equal(preview.records, 0);
  });

  it('cannot be confirmed from another organisation', async () => {
    let link = '';
    await entityErasure.requestEntityErasure({
      organisationId: B.org.id,
      entityId: B.foiEntity.id,
      userId: B.owner.user.id,
      actor: B.owner.actor,
      origin: 'http://localhost',
      send: async (email) => {
        link = /delete-entity\/confirm#(\S+)/.exec(email.text)?.[1] ?? '';
        return { sent: true, messageId: 'test' };
      }
    });
    assert.equal((await entityErasure.erasureForToken(link)).state, 'open');
    const before = await bSnapshot();
    await assert.rejects(
      entityErasure.confirmEntityErasure({
        token: link,
        userId: A.owner.user.id,
        typed: 'delete everything',
        actor: as(),
        send: sent
      }),
      /sent to somebody else/
    );
    assert.deepEqual(changed(before, await bSnapshot()), []);
    assert.deepEqual((await entityErasure.deletedEntities(A.org.id)).length, 0);
  });

  it("never reports another organisation's deletion as done", async () => {
    const [theirs] = await db
      .insert(entityErasures)
      .values({
        organisationId: B.org.id,
        entityId: B.foiEntity.id,
        entityName: 'Theirs',
        tokenHash: `isolation-${crypto.randomUUID()}`,
        expiresAt: new Date(),
        requestedBy: A.owner.user.id,
        requestedByEmail: 'a@example.test',
        status: 'completed',
        completedAt: new Date()
      })
      .returning();
    assert.equal(
      await entityErasure.deletionBy(A.org.id, theirs.id, A.owner.user.id),
      null
    );
  });
});

describe('the classification scheme', () => {
  it("is each organisation's own, and counts only its own assets", async () => {
    assert.equal(await assetsSvc.classifiedAssetCount(A.org.id), 0);
    assert.equal(await assetsSvc.classifiedAssetCount(B.org.id), 1);
    const before = await bSnapshot();
    await assetsSvc.setClassificationScheme({
      organisationId: A.org.id,
      scheme: 'uk_government',
      actor: as()
    });
    assert.equal(
      await assetsSvc.classificationSchemeOf(A.org.id),
      'uk_government'
    );
    assert.equal(await assetsSvc.classificationSchemeOf(B.org.id), 'neutral');
    assert.deepEqual(changed(before, await bSnapshot()), []);
    await assetsSvc.setClassificationScheme({
      organisationId: A.org.id,
      scheme: 'neutral',
      actor: as()
    });
  });
});

describe('the supplier review cycle', () => {
  it("is each organisation's own, and re-dates only its own suppliers", async () => {
    const reviewed = new Date('2026-01-15T00:00:00Z');
    await db
      .update(suppliers)
      .set({ tier: 'medium', lastReviewedAt: reviewed, nextReviewAt: reviewed })
      .where(eq(suppliers.id, B.partner.id));
    const before = await bSnapshot();
    await reviewSvc.setSupplierReviewCycle({
      organisationId: A.org.id,
      months: { critical: 6, high: 6, medium: 6, low: 6 },
      actor: as()
    });
    assert.equal((await reviewSvc.supplierReviewCycle(A.org.id)).medium, 6);
    assert.equal((await reviewSvc.supplierReviewCycle(B.org.id)).medium, 24);
    assert.deepEqual(changed(before, await bSnapshot()), []);
    const [theirs] = await db
      .select({ next: suppliers.nextReviewAt })
      .from(suppliers)
      .where(eq(suppliers.id, B.partner.id));
    assert.equal(theirs.next?.getTime(), reviewed.getTime());
  });
});

describe('offers of paid advice', () => {
  it("cannot be hidden for another organisation's member", async () => {
    await assert.rejects(
      advicePromptsSvc.hideAdvicePrompts({
        organisationId: A.org.id,
        userId: B.owner.user.id,
        actorLabel: A.owner.user.email
      }),
      /No such person/
    );
    assert.equal(
      await advicePromptsSvc.advicePromptsHiddenFor(B.owner.user.id),
      false
    );
  });
});

describe('the guided tour', () => {
  it("cannot record an answer for another organisation's member", async () => {
    await assert.rejects(
      tourSvc.recordTourOutcome({
        organisationId: A.org.id,
        userId: B.owner.user.id,
        actorLabel: A.owner.user.email,
        outcome: 'dismissed'
      }),
      /No such person/
    );
    assert.equal((await tourSvc.tourStateFor(B.owner.user.id)).outcome, null);
  });
});

describe('Cyber Essentials scopes', () => {
  it("are each organisation's own, and cannot cover or place another's records", async () => {
    const before = await bSnapshot();
    await cyberSvc.setCyberEssentials({
      organisationId: A.org.id,
      enabled: true,
      actor: as()
    });
    assert.equal(await cyberSvc.cyberEssentialsEnabled(A.org.id), true);
    assert.equal(await cyberSvc.cyberEssentialsEnabled(B.org.id), false);
    const blank = {
      name: 'Head office',
      kind: 'whole_organisation',
      boundary: null,
      segregation: null,
      exclusions: null,
      entityIds: [],
      ownerId: null,
      nextReviewAt: null
    };
    await assert.rejects(
      cyberSvc.createScope({
        organisationId: A.org.id,
        entityId: A.entity.id,
        scope: { ...blank, entityIds: [B.entity.id] },
        writable: null,
        actor: as()
      })
    );
    await assert.rejects(
      cyberSvc.createScope({
        organisationId: A.org.id,
        entityId: B.entity.id,
        scope: blank,
        writable: null,
        actor: as()
      })
    );
    const scope = await cyberSvc.createScope({
      organisationId: A.org.id,
      entityId: A.entity.id,
      scope: blank,
      writable: null,
      actor: as()
    });
    await assert.rejects(
      cyberSvc.placeAsset({
        scopeId: scope.id,
        organisationId: A.org.id,
        assetId: B.asset.id,
        inScope: true,
        reason: null,
        note: null,
        actor: as()
      }),
      /No such asset/
    );
    await assert.rejects(
      cyberSvc.updateScope({
        id: scope.id,
        organisationId: B.org.id,
        scope: blank,
        writable: null,
        actor: as()
      })
    );
    await cyberSvc.unplaceAsset({
      scopeId: scope.id,
      organisationId: A.org.id,
      assetId: B.asset.id,
      actor: as()
    });
    assert.equal(await cyberSvc.loadScope(B.org.id, scope.id), null);
    assert.equal(await cyberSvc.scopeEntityOf(B.org.id, scope.id), null);
    assert.equal((await cyberSvc.scopeRegister(B.org.id, null)).length, 0);
    assert.deepEqual(await cyberSvc.scopeReadiness(B.org.id, scope.id), {
      submitted: null,
      outcomes: [],
      open: null,
      treated: []
    });
    await assert.rejects(
      cyberSvc.raiseReadinessRisk({
        organisationId: B.org.id,
        scopeId: scope.id,
        code: 'UAC.MFA_CLOUD',
        title: 'From the other organisation',
        description: 'Should not be raised',
        likelihood: 3,
        impact: 3,
        mitigation: { description: 'Nothing' },
        actor: as()
      })
    );
    await assert.rejects(memberGrantsSvc.readersOf(B.org.id, scope.entityId));
    assert.deepEqual(changed(before, await bSnapshot()), []);
    await cyberSvc.setCyberEssentials({
      organisationId: A.org.id,
      enabled: false,
      actor: as()
    });
  });
});

describe('coverage', () => {
  it('accounts for every exported service function', () => {
    const here = readFileSync(
      join(process.cwd(), 'tests/tenant-isolation.test.ts'),
      'utf8'
    );
    const dir = join(process.cwd(), 'src/services');
    const missing: string[] = [];
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      const service = file.replace(/\.ts$/, '');
      for (const m of readFileSync(join(dir, file), 'utf8').matchAll(
        /^export async function (\w+)/gm
      )) {
        const fn = m[1];
        const key = `${service}.${fn}`;
        if (key in NOT_TENANT_SCOPED) continue;
        if (here.includes(`.${fn}(`)) continue;
        missing.push(key);
      }
    }
    assert.deepEqual(
      missing,
      [],
      'service functions with no isolation decision'
    );
  });
});
