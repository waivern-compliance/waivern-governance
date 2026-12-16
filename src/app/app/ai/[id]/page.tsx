import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { and, asc, eq, isNull, or } from 'drizzle-orm';

import { AutomatedDecisions } from '@/components/AutomatedDecisions';
import { Discussion } from '@/components/Discussion';
import { EditForm } from '@/components/EditForm';
import { GapChips } from '@/components/GapChips';
import { ConfirmImported } from '@/components/imports/ConfirmImported';
import { ImportedFrom } from '@/components/imports/ImportedFrom';
import { NotPermitted } from '@/components/NotPermitted';
import { GoverningPolicies } from '@/components/policies/GoverningPolicies';
import { StartAssessment } from '@/components/StartAssessment';
import { db, scoped } from '@/db/client';
import {
  aiUseCaseRequests,
  entities,
  processingActivities,
  suppliers
} from '@/db/schema';
import {
  AFFECTED_GROUP_LABEL,
  AFFECTED_GROUPS,
  COMPETENCE_LEVELS,
  LEVEL_LABEL,
  levelRank
} from '@/lib/ai-frameworks/levels/levels';
import {
  ASSURANCE_KIND_LABEL,
  DOCUMENTATION,
  meetsThreshold,
  RESULT_LABEL,
  type AssuranceKind,
  type AssuranceResult
} from '@/lib/ai/assurance';
import {
  GATE_WORDS,
  STAGE_ORDER,
  unmetConditions,
  type Stage
} from '@/lib/ai/lifecycle';
import { can } from '@/lib/rbac';
import { savedKey } from '@/lib/saved-key';
import { getActiveSession } from '@/lib/session';
import { AI_ASSESSMENT_NAMES } from '@/lib/templates/library';
import { assuranceFor } from '@/services/ai-assurance';
import { aiFrameworkOf } from '@/services/ai-framework';
import {
  STATUS_LABEL as INCIDENT_STATUS,
  listIncidents,
  type IncidentStatus
} from '@/services/ai-incidents';
import { gateContext, historyFor } from '@/services/ai-lifecycle';
import {
  DEPLOYMENT_PATTERN_LABEL,
  lawsOfUseCase,
  loadUseCase,
  PROVENANCE_LABEL,
  STAGE_LABEL,
  SYSTEM_TYPE_LABEL,
  TRANSPARENCY_SCOPE_LABEL,
  type DeploymentPattern,
  type LifecycleStage,
  type Provenance,
  type SystemType
} from '@/services/ai-register';
import { recordsFor } from '@/services/atrs';
import {
  linkedActivitiesOf,
  regimeOfUseCase
} from '@/services/automated-decisions';
import { candidatesFor } from '@/services/handover';
import { importSourceName } from '@/services/imports';

import { updateUseCaseAction } from '../actions';
import { AssuranceForm } from './assurance';
import { startRecordAction } from './atrs/actions';
import { setSystemLevelAction } from './level-actions';
import { ChangeForm, StageForm } from './lifecycle';

const CONSEQUENCE_WORDS: Record<string, string> = {
  informational: 'Informational only - no decision follows',
  influences: 'Influences a decision a person takes',
  recommends: 'Recommends a decision that is usually followed',
  decides: 'Decides, with no meaningful human review'
};

const OVERSIGHT_WORDS: Record<string, string> = {
  in_the_loop: 'A person reviews every output',
  on_the_loop: 'A person monitors and can intervene',
  post_hoc: 'Reviewed after the fact',
  none: 'None'
};

export default async function UseCasePage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');

  const loaded = await loadUseCase(id, active.membership.organisationId);
  if (!loaded) notFound();

  const {
    useCase,
    ownerEmail,
    officerEmail,
    assessed,
    assessments,
    gaps,
    supplier,
    level,
    organisationLevel,
    triggers
  } = loaded;
  if (!can(active.membership.grants, 'record.read', useCase.entityId)) {
    return (
      <NotPermitted
        what={`${useCase.reference} belongs to another part of the organisation, and`}
        organisationName={active.membership.organisationName}
      />
    );
  }
  // Its own laws come from the processing it is used in; until it is linked,
  // from its entity.
  const [entityLaw] = await scoped(active.membership.organisationId, () =>
    db
      .select({
        law: entities.dataProtectionLaw,
        applies: entities.dataProtectionLawApplies
      })
      .from(entities)
      .where(eq(entities.id, useCase.entityId))
  );
  const mayEdit = can(
    active.membership.grants,
    'record.write',
    useCase.entityId
  );
  const mayRaise = can(
    active.membership.grants,
    'workflow.configure',
    useCase.entityId
  );
  const [
    members,
    records,
    history,
    gate,
    assurance,
    incidents,
    supplierOptions,
    [proposal],
    linkedActivities,
    activityOptions
  ] = await Promise.all([
    mayEdit
      ? candidatesFor(active.membership.organisationId)
      : Promise.resolve([]),
    recordsFor(id, active.membership.organisationId),
    historyFor(id, active.membership.organisationId),
    gateContext(id, active.membership.organisationId),
    assuranceFor(id, active.membership.organisationId),
    listIncidents(active.membership.organisationId, null, { useCaseId: id }),
    mayEdit
      ? scoped(active.membership.organisationId, () =>
          db
            .select({ id: suppliers.id, name: suppliers.name })
            .from(suppliers)
            .where(
              and(
                eq(suppliers.organisationId, active.membership.organisationId),
                // A retired one only where it is already the one chosen.
                useCase.supplierId
                  ? or(
                      isNull(suppliers.retiredAt),
                      eq(suppliers.id, useCase.supplierId)
                    )
                  : isNull(suppliers.retiredAt)
              )
            )
            .orderBy(asc(suppliers.name))
        )
      : Promise.resolve([]),
    // The proposal it was accepted from, if it came through intake.
    scoped(active.membership.organisationId, () =>
      db
        .select({
          id: aiUseCaseRequests.id,
          reference: aiUseCaseRequests.reference
        })
        .from(aiUseCaseRequests)
        .where(eq(aiUseCaseRequests.aiUseCaseId, id))
    ),
    linkedActivitiesOf(active.membership.organisationId, useCase),
    mayEdit
      ? scoped(active.membership.organisationId, () =>
          db
            .select({
              id: processingActivities.id,
              entityId: processingActivities.entityId,
              reference: processingActivities.reference,
              name: processingActivities.name
            })
            .from(processingActivities)
            .where(
              and(
                eq(
                  processingActivities.organisationId,
                  active.membership.organisationId
                ),
                isNull(processingActivities.retiredAt)
              )
            )
            .orderBy(asc(processingActivities.reference))
        )
      : Promise.resolve([])
  ]);
  const useCaseLaw = lawsOfUseCase(
    linkedActivities.flatMap((a) => (a.laws ? [a.laws] : [])),
    entityLaw
  );
  const linkCandidates = activityOptions
    .filter((a) => can(active.membership.grants, 'record.read', a.entityId))
    .filter((a) => !linkedActivities.some((l) => l.id === a.id))
    .map((a) => ({ id: a.id, label: `${a.reference} ${a.name}` }));
  // Article 22B(4) turns on the processing's bases, which live on the
  // activities this system is used in.
  const linkedBases = [
    ...new Set(linkedActivities.flatMap((a) => a.lawfulBases ?? []))
  ];
  const mayWaive = can(
    active.membership.grants,
    'approval.decide',
    useCase.entityId
  );
  // What each possible move would still need, worked out here so the form can
  // say so before anyone tries.
  const unmetByStage = Object.fromEntries(
    STAGE_ORDER.map((s) => [
      s,
      gate ? unmetConditions(s, gate.context).map((c) => GATE_WORDS[c]) : []
    ])
  );
  const draftRecord = records.find((r) => r.status === 'draft') ?? null;
  const currentRecord =
    records.find((r) => r.status === 'published' || r.status === 'approved') ??
    null;

  return (
    <main className="mx-auto max-w-3xl space-y-10 px-6 py-12">
      <header className="space-y-3 border-b border-line pb-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <Link
            href="/app/ai"
            className="text-xs text-ink-soft hover:text-brand"
          >
            ← AI register
          </Link>
          <Link
            href={`/app/ai/${id}/risk-profile`}
            className="text-xs text-ink-soft hover:text-brand"
          >
            Risk profile →
          </Link>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-mono text-sm text-ink-soft">
            {useCase.reference}
          </span>
          <h1 className="text-2xl font-semibold tracking-tight">
            {useCase.name}
          </h1>
        </div>
        <p className="max-w-prose text-sm text-ink-soft">{useCase.purpose}</p>
        <p className="font-mono text-xs text-ink-soft">
          {SYSTEM_TYPE_LABEL[useCase.systemType as SystemType]} ·{' '}
          {PROVENANCE_LABEL[useCase.provenance as Provenance]} ·{' '}
          {STAGE_LABEL[useCase.lifecycleStage as LifecycleStage]}
          {useCase.vendor && !supplier ? ` · ${useCase.vendor}` : ''}
        </p>
        {proposal ? (
          <p className="text-xs text-ink-soft">
            Accepted from proposal{' '}
            <Link
              href={`/app/ai/intake/${proposal.id}`}
              className="font-mono text-brand hover:underline"
            >
              {proposal.reference}
            </Link>
          </p>
        ) : null}
        {supplier ? (
          <p className="text-xs text-ink-soft">
            Supplied by{' '}
            <Link
              href={`/app/third-parties/${supplier.id}`}
              className="text-brand hover:underline"
            >
              {supplier.name}
            </Link>
          </p>
        ) : null}
        <p className="text-xs text-ink-soft">
          {useCase.deploymentPattern
            ? DEPLOYMENT_PATTERN_LABEL[
                useCase.deploymentPattern as DeploymentPattern
              ]
            : 'How it is deployed has not been recorded.'}
        </p>
        <GapChips gaps={gaps} />
      </header>

      {useCase.importSourceId ? (
        <ImportedFrom
          sourceName={
            (await importSourceName(
              active.membership.organisationId,
              useCase.importSourceId
            )) ?? 'another platform'
          }
          batchId={useCase.importBatchId}
          confirmed={useCase.importConfirmedAt !== null}
          legacy={useCase.legacy}
          confirm={
            mayEdit ? (
              <ConfirmImported
                type="ai_use_case"
                id={useCase.id}
                revalidate={`/app/ai/${useCase.id}`}
                what="this AI system"
              />
            ) : null
          }
        />
      ) : null}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
          Accountability
        </h2>
        <div className="space-y-2 rounded border border-line bg-surface px-4 py-3 text-sm">
          {ownerEmail ? (
            <p>
              <span className="font-medium">{ownerEmail}</span>
              <span className="text-ink-soft">
                {' '}
                is accountable for this system - its senior responsible owner.
              </span>
            </p>
          ) : (
            <p className="text-ink-soft">
              <span className="font-medium text-ink">Nobody owns this.</span> A
              system on the register with no named person is a system nobody is
              answerable for when it goes wrong.
            </p>
          )}
          <p className="text-ink-soft">
            {officerEmail ? (
              <>
                <span className="font-medium text-ink">{officerEmail}</span>{' '}
                runs its risk management as AI governance officer
              </>
            ) : (
              'No AI governance officer named'
            )}
            {useCase.responsibleTeam
              ? `, for ${useCase.responsibleTeam}.`
              : '.'}
          </p>
          <dl className="grid gap-x-6 gap-y-1.5 border-t border-line pt-2 sm:grid-cols-[10rem_1fr]">
            <Fact
              term="On the register"
              value={day(useCase.createdAt)}
            />
            <Fact
              term="Live since"
              value={
                useCase.liveSince
                  ? day(useCase.liveSince)
                  : // Live before this was recorded: unknown, and said so.
                    ['proposed', 'development'].includes(useCase.lifecycleStage)
                    ? 'not yet live'
                    : null
              }
            />
            <Fact
              term="Next review"
              value={useCase.nextReviewAt ? day(useCase.nextReviewAt) : null}
            />
            <Fact
              term="Who is affected"
              value={
                useCase.affectedGroups
                  .map((g) => AFFECTED_GROUP_LABEL[g])
                  .join(', ') || null
              }
            />
            <Fact
              term="Output reviewed by"
              value={useCase.outputReviewer}
            />
            <Fact
              term="Switched off by"
              value={useCase.switchOffMethod}
            />
            {useCase.retiredAt ? (
              <Fact
                term="Retired"
                value={day(useCase.retiredAt)}
              />
            ) : null}
          </dl>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
          What has been judged
        </h2>
        {assessed ? (
          <div className="space-y-2 rounded border border-line bg-surface px-4 py-3.5 text-sm">
            <p>
              <Link
                href={`/app/assessments`}
                className="font-mono text-xs text-brand hover:underline"
              >
                {assessed.reference}
              </Link>
              {assessed.band ? (
                <span className="ml-2">
                  rated <strong>{assessed.band}</strong>
                </span>
              ) : (
                <span className="ml-2 text-ink-soft">not yet approved</span>
              )}
            </p>
            <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-[10rem_1fr]">
              <Fact
                term="Consequence"
                value={CONSEQUENCE_WORDS[assessed.consequence ?? '']}
              />
              <Fact
                term="Human oversight"
                value={OVERSIGHT_WORDS[assessed.humanOversight ?? '']}
              />
              <Fact
                term="Monitored"
                value={
                  assessed.monitoring?.filter((m) => m !== 'none').join(', ') ||
                  (assessed.monitoring ? 'nothing' : null)
                }
              />
              <Fact
                term="Bias assessment"
                value={assessed.biasConsidered?.replace(/_/g, ' ')}
              />
            </dl>
            <p className="text-xs text-ink-soft">
              These come from the assessment, not from this record - so what you
              see here is what somebody actually signed off, not a copy that has
              since drifted.
            </p>
          </div>
        ) : (
          <p className="rounded border-l-2 border-red-700 bg-red-50 px-4 py-3 text-sm text-red-950">
            <strong>Nothing has been assessed.</strong> This system is on the
            register because somebody knew it existed. What it does to people,
            and who is watching it, has not been established.
          </p>
        )}
        {can(
          active.membership.grants,
          'assessment.create',
          useCase.entityId
        ) ? (
          <StartAssessment
            organisationId={active.membership.organisationId}
            subjectType="ai_use_case"
            subjectId={id}
            prefer={
              AI_ASSESSMENT_NAMES[
                await aiFrameworkOf(active.membership.organisationId)
              ][level]
            }
          />
        ) : null}
      </section>

      {assessments.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
            Assessment history
          </h2>
          <ul className="divide-y divide-line overflow-hidden rounded border border-line bg-surface">
            {assessments.map(({ assessment: a }) => (
              <li key={a.id}>
                <Link
                  href={`/app/assessments/${a.id}`}
                  className="flex items-baseline justify-between px-4 py-2.5 text-sm hover:bg-ground"
                >
                  <span>
                    <span className="font-mono text-xs text-ink-soft">
                      {a.reference}
                    </span>{' '}
                    {a.title}
                  </span>
                  <span className="font-mono text-[11px] text-ink-soft">
                    {a.status.replace(/_/g, ' ')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
          Lifecycle
        </h2>
        {mayEdit ? (
          <StageForm
            useCaseId={id}
            current={useCase.lifecycleStage}
            stages={STAGE_ORDER.map((s) => ({
              value: s,
              label: STAGE_LABEL[s as Stage]
            }))}
            unmetByStage={unmetByStage}
            mayWaive={mayWaive}
          />
        ) : null}
        {mayEdit ? (
          <details className="rounded border border-line bg-surface">
            <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
              Record a change to the model, its data or its use
            </summary>
            <ChangeForm useCaseId={id} />
          </details>
        ) : null}
        <ol className="divide-y divide-line overflow-hidden rounded border border-line bg-surface text-sm">
          {history.map((h) => (
            <li
              key={h.id}
              className="space-y-1 px-4 py-2.5"
            >
              <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span>
                  {h.kind === 'stage' ? (
                    <strong>
                      {h.fromStage
                        ? `${STAGE_LABEL[h.fromStage as Stage]} → `
                        : ''}
                      {STAGE_LABEL[h.toStage as Stage]}
                    </strong>
                  ) : (
                    <strong>
                      {h.kind === 'model'
                        ? 'Model changed'
                        : h.kind === 'data'
                          ? 'Data changed'
                          : 'Use changed'}
                    </strong>
                  )}{' '}
                  - {h.summary}
                </span>
                <span className="font-mono text-[11px] text-ink-soft">
                  {h.recordedByLabel} · {h.createdAt.toISOString().slice(0, 10)}
                </span>
              </p>
              {h.validation ? (
                <p className="text-xs text-ink-soft">
                  Validated: {h.validation}
                </p>
              ) : null}
              {h.rollback ? (
                <p className="text-xs text-ink-soft">Rollback: {h.rollback}</p>
              ) : null}
              {h.gateWaived && h.gateWaived.length > 0 ? (
                <p className="rounded border-l-2 border-amber-700 bg-amber-50 px-2 py-1 text-xs text-amber-950">
                  Went ahead without:{' '}
                  {h.gateWaived
                    .map((c) => GATE_WORDS[c as keyof typeof GATE_WORDS] ?? c)
                    .join('; ')}
                  . Because: {h.waiverReason}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
          Testing and assurance
        </h2>
        {assurance.length > 0 ? (
          <ul className="divide-y divide-line overflow-hidden rounded border border-line bg-surface text-sm">
            {assurance.map((a) => (
              <li
                key={a.id}
                className="space-y-1 px-4 py-2.5"
              >
                <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span>
                    <span className="text-xs text-ink-soft">
                      {ASSURANCE_KIND_LABEL[a.kind as AssuranceKind]}
                    </span>{' '}
                    <strong>{a.title}</strong>
                  </span>
                  <span className="font-mono text-[11px] text-ink-soft">
                    {a.performedBy}
                    {a.independent ? ' · independent' : ''} ·{' '}
                    {a.performedAt.toISOString().slice(0, 10)}
                  </span>
                </p>
                {a.result ? (
                  <p
                    className={`text-xs font-medium ${
                      a.result === 'failed'
                        ? 'text-red-800'
                        : a.result === 'passed_with_issues'
                          ? 'text-amber-800'
                          : 'text-emerald-800'
                    }`}
                  >
                    {RESULT_LABEL[a.result as AssuranceResult]}
                  </p>
                ) : null}
                {a.metrics.length > 0 ? (
                  <p className="font-mono text-[11px] text-ink-soft">
                    {a.metrics
                      .map((m) => {
                        const met = meetsThreshold(m);
                        return `${m.name} ${m.value}${m.unit ?? ''}${
                          m.threshold === null
                            ? ''
                            : ` (${m.direction === 'at_least' ? '≥' : '≤'} ${m.threshold}${met ? ' ✓' : ' ✗'})`
                        }`;
                      })
                      .join(' · ')}
                  </p>
                ) : null}
                {a.findings ? (
                  <p className="text-xs text-ink-soft">{a.findings}</p>
                ) : null}
                {a.evidenceRef ? (
                  <p className="text-xs text-ink-soft">
                    Held at: {a.evidenceRef}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">
            No tests, evaluations or cards recorded. DSIT&rsquo;s toolkit
            expects performance to be measured against defined limits before and
            after release, and bias testing and red-teaming by people outside
            the team.
          </p>
        )}
        {mayEdit ? (
          <details className="rounded border border-line bg-surface">
            <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
              Record a test, evaluation or card
            </summary>
            <AssuranceForm
              useCaseId={id}
              kinds={(Object.keys(ASSURANCE_KIND_LABEL) as AssuranceKind[]).map(
                (k) => ({
                  value: k,
                  label: ASSURANCE_KIND_LABEL[k],
                  documentation: DOCUMENTATION.includes(k)
                })
              )}
              changes={history
                .filter((h) => h.kind !== 'stage')
                .slice(0, 10)
                .map((h) => ({
                  id: h.id,
                  label: `${h.createdAt.toISOString().slice(0, 10)} - ${h.summary}`
                }))}
            />
          </details>
        ) : null}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
            Incidents and concerns
          </h2>
          <Link
            href={`/app/ai/incidents?system=${id}`}
            className="text-xs text-brand hover:underline"
          >
            Report something about this system
          </Link>
        </div>
        {incidents.length > 0 ? (
          <ul className="divide-y divide-line overflow-hidden rounded border border-line bg-surface text-sm">
            {incidents.map(({ incident }) => (
              <li key={incident.id}>
                <Link
                  href={`/app/ai/incidents/${incident.id}`}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-2.5 hover:bg-ground"
                >
                  <span>
                    <span className="font-mono text-xs text-ink-soft">
                      {incident.reference}
                    </span>{' '}
                    {incident.summary}
                  </span>
                  <span className="font-mono text-[11px] text-ink-soft">
                    {INCIDENT_STATUS[incident.status as IncidentStatus]}
                    {incident.harm === 'actual' ? ' · harm' : ''}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">Nothing reported.</p>
        )}
      </section>

      {/* Articles 22 and 22A-22D where some data protection law reaches the
          system. Under neither, only the links, and only where there is
          processing to link: an organisation doing AI governance alone has
          none, and an empty box would ask it about a register it does not keep. */}
      {useCaseLaw !== null || linkCandidates.length > 0 ? (
        <AutomatedDecisions
          side="ai_use_case"
          recordId={id}
          record={useCase}
          bases={linkedBases}
          linked={linkedActivities}
          mayEdit={mayEdit}
          laws={useCaseLaw}
          regime={regimeOfUseCase(
            linkedActivities.map((a) => ({ regime: a.regime ?? 'gdpr' }))
          )}
          linkCandidates={linkCandidates}
        />
      ) : null}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
          Algorithmic transparency
        </h2>
        <div className="space-y-3 rounded border border-line bg-surface px-4 py-3.5 text-sm">
          <p>
            {useCase.transparencyScope
              ? TRANSPARENCY_SCOPE_LABEL[
                  useCase.transparencyScope as keyof typeof TRANSPARENCY_SCOPE_LABEL
                ]
              : 'Whether an Algorithmic Transparency Recording Standard record is needed has not been decided.'}
          </p>
          {currentRecord ? (
            <p>
              <Link
                href={`/app/ai/${id}/atrs/${currentRecord.id}`}
                className="text-brand hover:underline"
              >
                Version {currentRecord.version}
              </Link>{' '}
              {currentRecord.status === 'published' ? (
                <>
                  is published
                  {currentRecord.publicationUrl ? (
                    <>
                      {' '}
                      <a
                        href={currentRecord.publicationUrl}
                        className="underline"
                        target="_blank"
                        rel="noreferrer"
                      >
                        on GOV.UK
                      </a>
                    </>
                  ) : null}
                  .
                </>
              ) : (
                'is approved and waiting to be published.'
              )}
            </p>
          ) : null}
          {draftRecord ? (
            <p>
              <Link
                href={`/app/ai/${id}/atrs/${draftRecord.id}`}
                className="text-brand hover:underline"
              >
                Version {draftRecord.version}
              </Link>{' '}
              is a draft in progress.
            </p>
          ) : null}
          {mayEdit ? (
            <div className="flex flex-wrap items-end gap-3 border-t border-line pt-3">
              <EditForm
                saved={savedKey(useCase.transparencyScope)}
                action={updateUseCaseAction.bind(null, id)}
                className="flex flex-wrap items-end gap-2"
              >
                <Choice
                  name="transparencyScope"
                  label="Does the ATRS apply?"
                  value={useCase.transparencyScope ?? ''}
                  options={{
                    '': 'Not yet decided',
                    ...TRANSPARENCY_SCOPE_LABEL
                  }}
                />
                <button
                  type="submit"
                  className="rounded border border-line bg-surface px-3 py-2 text-sm hover:border-brand"
                >
                  Save
                </button>
              </EditForm>
              {!draftRecord &&
              useCase.transparencyScope &&
              useCase.transparencyScope !== 'not_in_scope' ? (
                <form action={startRecordAction.bind(null, id)}>
                  <button
                    type="submit"
                    className="rounded border border-brand bg-brand px-3 py-2 text-sm font-medium text-white hover:opacity-90"
                  >
                    {currentRecord ? 'Start a new version' : 'Start a record'}
                  </button>
                </form>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      <section
        id="level"
        className="space-y-3"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
          Competence level
        </h2>
        <div className="space-y-3 rounded border border-line bg-surface px-4 py-3 text-sm">
          <p>
            Governed at <strong>{LEVEL_LABEL[level]}</strong>
            {level === organisationLevel
              ? ', as the organisation is.'
              : `, raised above the organisation's ${LEVEL_LABEL[organisationLevel]}.`}
          </p>
          {triggers.length ? (
            <ul className="space-y-2">
              {triggers.map((t) => (
                <li
                  key={t.id}
                  className="rounded border-l-2 border-amber-600 bg-amber-50 px-3 py-2 text-amber-950"
                >
                  <span className="font-medium">{t.title}</span>: calls for{' '}
                  {LEVEL_LABEL[t.to]}. {t.detail}
                </li>
              ))}
            </ul>
          ) : null}
          {mayRaise && organisationLevel !== 'professional' ? (
            <EditForm
              saved={savedKey(useCase)}
              action={setSystemLevelAction.bind(null, id)}
              className="flex flex-wrap items-end gap-3"
            >
              <Choice
                name="level"
                label="Govern this system at"
                value={useCase.competenceLevel ?? ''}
                options={{
                  '': `The organisation's level (${LEVEL_LABEL[organisationLevel]})`,
                  ...Object.fromEntries(
                    COMPETENCE_LEVELS.filter(
                      (l) => levelRank(l) > levelRank(organisationLevel)
                    ).map((l) => [l, LEVEL_LABEL[l]])
                  )
                }}
              />
              <button
                type="submit"
                className="rounded border border-line bg-surface px-4 py-2 text-sm hover:border-brand"
              >
                Save
              </button>
            </EditForm>
          ) : null}
        </div>
      </section>

      {mayEdit ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
            Keep it current
          </h2>
          <EditForm
            saved={savedKey(useCase)}
            action={updateUseCaseAction.bind(null, id)}
            className="grid gap-3 rounded border border-line bg-surface p-4 sm:grid-cols-2"
          >
            <Choice
              name="deploymentPattern"
              label="How it is deployed"
              value={useCase.deploymentPattern ?? ''}
              options={{ '': 'Not yet known', ...DEPLOYMENT_PATTERN_LABEL }}
            />
            <div className="space-y-1">
              <Choice
                name="supplierId"
                label="Supplier"
                value={useCase.supplierId ?? ''}
                options={{
                  '': 'Not a supplier on the register',
                  ...Object.fromEntries(
                    supplierOptions.map((x) => [x.id, x.name])
                  )
                }}
              />
              <Link
                href="/app/third-parties"
                className="block text-xs text-ink-soft hover:text-brand"
              >
                Not listed? Add it to the third-party register →
              </Link>
            </div>
            <Choice
              name="ownerId"
              label="Senior responsible owner"
              value={useCase.ownerId ?? ''}
              options={{ '': 'Nobody yet', ...people(members) }}
            />
            <Choice
              name="governanceOfficerId"
              label="AI governance officer"
              value={useCase.governanceOfficerId ?? ''}
              options={{ '': 'Nobody yet', ...people(members) }}
            />
            <label className="block space-y-1">
              <span className="block text-xs font-medium uppercase tracking-wider text-ink-soft">
                Team responsible
              </span>
              <input
                name="responsibleTeam"
                defaultValue={useCase.responsibleTeam ?? ''}
                className="w-full rounded border border-line bg-ground px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="block text-xs font-medium uppercase tracking-wider text-ink-soft">
                Next review
              </span>
              <input
                type="date"
                name="nextReviewAt"
                defaultValue={
                  useCase.nextReviewAt ? day(useCase.nextReviewAt) : ''
                }
                className="w-full rounded border border-line bg-ground px-3 py-2 text-sm"
              />
            </label>
            <fieldset className="space-y-1 sm:col-span-2">
              <legend className="block text-xs font-medium uppercase tracking-wider text-ink-soft">
                Who is affected
              </legend>
              <input
                type="hidden"
                name="affectedGroupsShown"
                value="1"
              />
              <div className="flex flex-wrap gap-x-5 gap-y-1">
                {AFFECTED_GROUPS.map((g) => (
                  <label
                    key={g}
                    className="flex items-center gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      name="affectedGroups"
                      value={g}
                      defaultChecked={useCase.affectedGroups.includes(g)}
                    />
                    {AFFECTED_GROUP_LABEL[g]}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="block space-y-1">
              <span className="block text-xs font-medium uppercase tracking-wider text-ink-soft">
                Who reviews its output
              </span>
              <input
                name="outputReviewer"
                defaultValue={useCase.outputReviewer ?? ''}
                placeholder="Who checks it, and what they check"
                className="w-full rounded border border-line bg-ground px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="block text-xs font-medium uppercase tracking-wider text-ink-soft">
                How it is switched off
              </span>
              <input
                name="switchOffMethod"
                defaultValue={useCase.switchOffMethod ?? ''}
                placeholder="Who can stop it, and how"
                className="w-full rounded border border-line bg-ground px-3 py-2 text-sm"
              />
            </label>
            <p className="text-xs text-ink-soft sm:col-span-2">
              Approving an assessment of this system sets the next review for
              you, from the assessment&apos;s own cycle.
              {level !== 'professional'
                ? ' At this level a Tier 2 or Tier 3 system needs somebody named to review its output and a way to switch it off.'
                : ''}
            </p>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="rounded border border-line bg-surface px-4 py-2 text-sm hover:border-brand focus-visible:outline-2 focus-visible:outline-brand"
              >
                Update
              </button>
            </div>
          </EditForm>
        </section>
      ) : null}

      <GoverningPolicies
        organisationId={active.membership.organisationId}
        kind="ai_system"
        id={useCase.id}
      />

      <Discussion
        subjectType="ai_use_case"
        subjectId={id}
        entityId={useCase.entityId}
        subjectLabel={useCase.reference}
      />
    </main>
  );
}

function Fact({ term, value }: { term: string; value?: string | null }) {
  return (
    <>
      <dt className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
        {term}
      </dt>
      <dd className={value ? '' : 'text-ink-soft'}>
        {value ?? 'not recorded'}
      </dd>
    </>
  );
}

function Choice({
  name,
  label,
  value,
  options
}: {
  name: string;
  label: string;
  value: string;
  options: Record<string, string>;
}) {
  return (
    <label className="block space-y-1">
      <span className="block text-xs font-medium uppercase tracking-wider text-ink-soft">
        {label}
      </span>
      <select
        name={name}
        defaultValue={value}
        className="w-full rounded border border-line bg-ground px-3 py-2 text-sm"
      >
        {Object.entries(options).map(([v, text]) => (
          <option
            key={v}
            value={v}
          >
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

function people(
  members: Array<{ id: string; email: string }>
): Record<string, string> {
  return Object.fromEntries(members.map((m) => [m.id, m.email]));
}

function day(d: Date): string {
  return d.toISOString().slice(0, 10);
}
