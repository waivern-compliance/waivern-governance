import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { asc, eq } from 'drizzle-orm';

import { Clock } from '@/components/breach/Clock';
import { Discussion } from '@/components/Discussion';
import { EditForm } from '@/components/EditForm';
import { ConfirmImported } from '@/components/imports/ConfirmImported';
import { ImportedCaseFile } from '@/components/imports/ImportedCaseFile';
import { ImportedFrom } from '@/components/imports/ImportedFrom';
import { NotPermitted } from '@/components/NotPermitted';
import { db, scoped } from '@/db/client';
import { memberships, users } from '@/db/schema';
import { NOTIFICATION_CONTENT } from '@/lib/breach/statutory';
import { EEA_STATES, SUPERVISORY_AUTHORITIES } from '@/lib/gdpr/authorities';
import { appliesEu, lawsLabel, RECORD_LAWS } from '@/lib/gdpr/regimes';
import { can } from '@/lib/rbac';
import { savedKey } from '@/lib/saved-key';
import { getActiveSession } from '@/lib/session';
import { loadBreach, severitySuggestion } from '@/services/breaches';
import { importSourceName } from '@/services/imports';

import {
  detachAssessmentAction,
  startSeverityAssessmentAction,
  updateBreachAction
} from '../actions';
import { DecisionForm } from '../DecisionForm';
import { Reclassify } from './Reclassify';

const stamp = (d: Date | null) =>
  d ? d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : null;

export default async function BreachPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');

  const loaded = await loadBreach(id, active.membership.organisationId);
  if (!loaded) notFound();

  const {
    breach,
    entityName,
    decisions,
    risk,
    obligations,
    clock,
    outstandingContent,
    publicCommsProvider,
    pecr,
    competentAuthority,
    entityLaw,
    laws,
    authorityClocks
  } = loaded;
  // What a notification decision can concern: the authorities owed one, and,
  // where one is still to be identified, every EU authority to choose from.
  const owed = authorityClocks
    .map((c) => c.target)
    .filter((t): t is typeof t & { code: string } => t.code !== null);
  const choosing = authorityClocks.some((c) => c.target.code === null);
  const authorityOptions = [
    ...owed.map((t) => ({ code: t.code, label: t.name })),
    ...(choosing
      ? SUPERVISORY_AUTHORITIES.filter(
          (a) => a.law === 'eu' && !owed.some((t) => t.code === a.code)
        ).map((a) => ({
          code: a.code,
          label: `${EEA_STATES[a.country]}: ${a.name}${a.scope ? ` (${a.scope})` : ''}`
        }))
      : [])
  ];
  const euLaw = appliesEu(laws) && breach.regime !== 'dpa_part3';
  const nearMiss = breach.classification === 'near_miss';
  if (!can(active.membership.grants, 'record.read', breach.entityId)) {
    return (
      <NotPermitted
        what={`${breach.reference} belongs to another part of the organisation, and`}
        organisationName={active.membership.organisationName}
      />
    );
  }
  const mayEdit = can(
    active.membership.grants,
    'record.write',
    breach.entityId
  );
  const mayAssess = can(
    active.membership.grants,
    'assessment.create',
    breach.entityId
  );
  const suggestion = await severitySuggestion(breach);

  const colleagues = await scoped(active.membership.organisationId, () =>
    db
      .select({ id: users.id, email: users.email })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.organisationId, active.membership.organisationId))
      .orderBy(asc(users.email))
  );

  return (
    <main className="mx-auto max-w-3xl space-y-9 px-6 py-12">
      <header className="space-y-3 border-b border-line pb-6">
        <Link
          href="/app/breaches"
          className="text-xs text-ink-soft hover:text-brand"
        >
          ← Personal data breaches
        </Link>
        <div className="flex flex-wrap items-baseline gap-3">
          <span className="font-mono text-sm text-ink-soft">
            {breach.reference}
          </span>
          <h1 className="text-2xl font-semibold tracking-tight">
            {breach.title}
          </h1>
          {nearMiss ? (
            <span className="rounded border border-line px-2 py-0.5 text-xs font-medium text-ink-soft">
              Near miss
            </span>
          ) : null}
        </div>
        <p className="text-xs text-ink-soft">
          {entityName} · {breach.controllerRole.replace(/_/g, ' ')} ·{' '}
          {breach.status}
          {breach.regime === 'dpa_part3'
            ? ' · law enforcement (Part 3, ss.67–68)'
            : ` · ${lawsLabel(laws)}`}
          {breach.categories.length > 0
            ? ` · ${breach.categories.join(', ')}`
            : ''}
        </p>
        <Clock
          clock={clock}
          regime={breach.regime === 'dpa_part3' ? 'part3' : 'article33'}
        />
        {pecr ? (
          <Clock
            clock={pecr.clock}
            regime="pecr"
          />
        ) : null}
      </header>

      {breach.importSourceId ? (
        <ImportedFrom
          sourceName={
            (await importSourceName(
              active.membership.organisationId,
              breach.importSourceId
            )) ?? 'another platform'
          }
          batchId={breach.importBatchId}
          confirmed={breach.importConfirmedAt !== null}
          legacy={breach.legacy}
          confirm={
            mayEdit ? (
              <ConfirmImported
                type="breach"
                id={breach.id}
                revalidate={`/app/breaches/${breach.id}`}
                what="this breach"
              />
            ) : null
          }
        />
      ) : null}
      {breach.importSourceId ? (
        <ImportedCaseFile
          organisationId={active.membership.organisationId}
          subjectType="breach"
          subjectId={breach.id}
          entityId={breach.entityId}
          revalidate={`/app/breaches/${breach.id}`}
        />
      ) : null}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Severity</h2>
        {suggestion ? (
          <>
            <div className="rounded border border-line bg-surface px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <Link
                  href={`/app/assessments/${breach.assessmentId}`}
                  className="text-sm font-medium hover:text-brand"
                >
                  {suggestion.reference} - severity assessment
                </Link>
                <span className="font-mono text-[11px] text-ink-soft">
                  {suggestion.status}
                  {suggestion.score !== null
                    ? ` · scored ${suggestion.score}`
                    : ''}
                </span>
              </div>
              {suggestion.band ? (
                <p className="mt-1.5 max-w-prose text-sm">{suggestion.band}</p>
              ) : (
                <p className="mt-1.5 text-sm text-ink-soft">
                  Not yet scored - answer it through to the end and a band
                  appears.
                </p>
              )}
              <p className="mt-1.5 max-w-prose text-xs text-ink-soft">
                A suggestion, not a decision. Article 33 and Article 34 are
                still judgements somebody records below, with their reasoning.
              </p>
            </div>
            {mayEdit ? (
              <form action={detachAssessmentAction.bind(null, breach.id)}>
                <button
                  type="submit"
                  className="text-xs text-ink-soft underline hover:text-brand"
                >
                  Detach this assessment
                </button>
              </form>
            ) : null}
          </>
        ) : (
          <div className="space-y-2 rounded border border-line bg-surface px-4 py-3">
            <p className="max-w-prose text-sm text-ink-soft">
              Severity has not been assessed with a template. You can record the
              judgement in the decisions below as free text, which is enough for
              a breach settled quickly - or run the structured assessment, which
              works through the WP250 factors the ICO and the EDPB follow, and
              proposes an answer to both statutory questions.
            </p>
            {mayAssess ? (
              <form
                action={startSeverityAssessmentAction.bind(null, breach.id)}
              >
                <button
                  type="submit"
                  className="rounded border border-line px-3.5 py-1.5 text-sm font-medium hover:bg-ground focus-visible:outline-2 focus-visible:outline-brand"
                >
                  Assess severity with the template
                </button>
              </form>
            ) : null}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">
          What the Regulation requires here
        </h2>
        {nearMiss ? (
          <p className="rounded border border-line bg-surface px-4 py-3 text-sm">
            Recorded as a near miss: personal data was put at risk but not
            compromised, so it is not a personal data breach under Article
            4(12), and neither Article 33 nor Article 34 applies. It is handled
            and kept like a breach so what nearly happened is learned from. If
            personal data was compromised after all, reclassify it below.
          </p>
        ) : obligations.length === 0 ? (
          <p className="rounded border border-emerald-700 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            Assessed as unlikely to result in a risk to rights and freedoms, so
            neither Article 33 nor Article 34 requires notification. It stays on
            the register regardless - Article 33(5) asks for all of them.
          </p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded border border-line bg-surface">
            {obligations.map((o, i) => (
              <li
                key={`${o.kind}-${o.authorityCode ?? i}`}
                className="space-y-1 px-4 py-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="text-sm font-medium">{o.what}</span>
                  <span className="font-mono text-[11px] text-ink-soft">
                    {o.basis}
                  </span>
                </div>
                <p className="text-xs text-ink-soft">{o.deadlineWords}</p>
              </li>
            ))}
          </ul>
        )}
        <p className="max-w-prose text-xs text-ink-soft">
          {nearMiss
            ? null
            : risk === null
              ? 'The risk has not been assessed yet, so the authority obligation is shown as engaged. The seventy-two hours does not pause while somebody decides whether it applies.'
              : `Assessed as ${risk.replace(/_/g, ' ')}.`}
        </p>
      </section>

      {authorityClocks.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">
            Notifications to supervisory authorities ({authorityClocks.length})
          </h2>
          <ul className="divide-y divide-line overflow-hidden rounded border border-line bg-surface">
            {authorityClocks.map(({ target, notified, clock: c }) => (
              <li
                key={target.code ?? `${target.country}-${target.name}`}
                className="space-y-1 px-4 py-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="text-sm font-medium">
                    {target.name.charAt(0).toUpperCase() + target.name.slice(1)}
                  </span>
                  <span className="font-mono text-[11px] text-ink-soft">
                    {target.why}
                  </span>
                </div>
                <p
                  className={`text-xs ${
                    c.state === 'overdue'
                      ? 'text-red-900'
                      : c.state === 'due_soon'
                        ? 'text-amber-900'
                        : 'text-ink-soft'
                  }`}
                >
                  {c.words}
                  {notified
                    ? ` · notified ${stamp(notified.completedAt) ?? ''}${notified.externalRef ? ` · their reference ${notified.externalRef}` : ''}`
                    : ''}
                </p>
              </li>
            ))}
          </ul>
          {authorityClocks.length > 1 ? (
            <p className="max-w-prose text-xs text-ink-soft">
              Each authority is told separately and tracked to its own
              acknowledgement. The risk assessment and the decision about
              telling the people affected are shared: Articles 33 and 34 read
              the same in both laws.
            </p>
          ) : null}
        </section>
      ) : null}

      {publicCommsProvider && !nearMiss ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">
            What PECR regulation 5A requires here
          </h2>
          {pecr ? (
            <>
              <ul className="divide-y divide-line overflow-hidden rounded border border-line bg-surface">
                {pecr.obligations.map((o) => (
                  <li
                    key={o.kind}
                    className="space-y-1 px-4 py-3"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <span className="text-sm font-medium">{o.what}</span>
                      <span className="font-mono text-[11px] text-ink-soft">
                        {o.basis}
                      </span>
                    </div>
                    <p className="text-xs text-ink-soft">{o.deadlineWords}</p>
                  </li>
                ))}
              </ul>
              <p className="max-w-prose text-xs text-ink-soft">
                {entityName} is a public communications provider
                {breach.pecrServiceBreach === null
                  ? ', and whether this breach arose in providing the service is not yet answered, so reg 5A is shown as applying.'
                  : ', and this breach arose in providing the service.'}{' '}
                Unlike Article 33 there is no risk test: the Information
                Commission is told of every such breach. Where reg 5A applies,
                UK GDPR Article 95 means Article 33 does not add a second duty
                to notify; if that is your position, record the Article 33
                decision as not required, citing Article 95.
              </p>
            </>
          ) : (
            <p className="max-w-prose text-sm text-ink-soft">
              {entityName} is a public communications provider, but this breach
              did not arise in providing the service, so reg 5A does not apply
              and Article 33 is the duty.
            </p>
          )}
        </section>
      ) : null}

      {outstandingContent.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">
            Not yet recorded for a notification
          </h2>
          <ul className="space-y-1.5">
            {outstandingContent.map((element) => (
              <li
                key={element}
                className="rounded border border-amber-700 bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                {NOTIFICATION_CONTENT[element]}
              </li>
            ))}
          </ul>
          <p className="max-w-prose text-xs text-ink-soft">
            {breach.regime === 'dpa_part3' ? 'Section 67(5)' : 'Article 33(4)'}{' '}
            allows information to be given in phases where it is not all
            available at once, so an incomplete notification is lawful. Better
            to know which parts are missing before the deadline than after it.
          </p>
        </section>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">
          Decisions ({decisions.length})
        </h2>
        <ul className="divide-y divide-line overflow-hidden rounded border border-line bg-surface">
          {decisions.map((d) => (
            <li
              key={d.id}
              className="space-y-1 px-4 py-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="text-sm font-medium">
                  {d.kind.replace(/_/g, ' ')} - {d.outcome.replace(/_/g, ' ')}
                </span>
                <span className="font-mono text-[11px] text-ink-soft">
                  {d.statutoryBasis ?? 'not required by law'}
                </span>
              </div>
              <p className="max-w-prose text-sm">{d.rationale}</p>
              <p className="font-mono text-[11px] text-ink-soft">
                {d.decidedByEmail ?? d.decidedByLabel} · {stamp(d.decidedAt)}
                {d.recipient ? ` · to ${d.recipient}` : ''}
                {d.externalRef ? ` · ${d.externalRef}` : ''}
                {d.completedAt ? ` · done ${stamp(d.completedAt)}` : ''}
              </p>
              {d.lateReason ? (
                <p className="max-w-prose text-xs text-amber-900">
                  Delay explained: {d.lateReason}
                </p>
              ) : null}
            </li>
          ))}
          {decisions.length === 0 ? (
            <li className="px-4 py-5 text-sm text-ink-soft">
              {nearMiss
                ? 'Nothing recorded yet. A near miss owes no notification; record anything done anyway, such as telling an insurer or another organisation.'
                : `Nothing decided yet. The first judgement is whether ${
                    breach.regime === 'dpa_part3'
                      ? 'section 67 requires the Information Commission to be told.'
                      : 'Article 33 requires the supervisory authority to be told.'
                  }`}
            </li>
          ) : null}
        </ul>
      </section>

      {mayEdit ? (
        <DecisionForm
          breachId={breach.id}
          pecr={publicCommsProvider}
          part3={breach.regime === 'dpa_part3'}
          nearMiss={nearMiss}
          authorities={authorityOptions}
        />
      ) : null}

      <Reclassify
        breach={breach}
        notified={decisions.some(
          (d) =>
            (d.kind === 'supervisory_authority' ||
              d.kind === 'data_subjects' ||
              d.kind === 'pecr_commissioner') &&
            d.outcome === 'done'
        )}
        mayEdit={mayEdit}
      />

      {mayEdit ? (
        <EditForm
          saved={savedKey(breach)}
          action={updateBreachAction.bind(null, breach.id)}
          className="space-y-4 rounded border border-line bg-surface p-5"
        >
          <h2 className="text-sm font-semibold">The record</h2>
          <p className="max-w-prose text-xs text-ink-soft">
            Article 33(5): the facts, the effects, and the remedial action.
            Article 33(3) asks for categories and approximate numbers - an
            estimate recorded beats a blank field.
          </p>

          <Field
            label="What happened"
            name="title"
            defaultValue={breach.title}
          />
          <Area
            label="Description"
            name="description"
            defaultValue={breach.description}
            rows={3}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="When it happened"
              name="occurredAt"
              type="datetime-local"
              defaultValue={breach.occurredAt?.toISOString().slice(0, 16) ?? ''}
            />
            <Field
              label="When it was contained"
              name="containedAt"
              type="datetime-local"
              defaultValue={
                breach.containedAt?.toISOString().slice(0, 16) ?? ''
              }
            />
          </div>

          <Area
            label="Categories of data subject"
            name="subjectCategories"
            hint="Article 33(3)(a)"
            defaultValue={breach.subjectCategories.join('\n')}
          />
          <Area
            label="Categories of personal data"
            name="dataCategories"
            hint="Article 33(3)(a)"
            defaultValue={breach.dataCategories.join('\n')}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="People affected, approximately"
              name="subjectsAffected"
              type="number"
              defaultValue={breach.subjectsAffected?.toString() ?? ''}
            />
            <Field
              label="Records affected, approximately"
              name="recordsAffected"
              type="number"
              defaultValue={breach.recordsAffected?.toString() ?? ''}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Tri
              label="Special category data involved?"
              name="specialCategory"
              value={breach.specialCategory}
            />
            <Tri
              label="Was the data unintelligible?"
              name="dataUnintelligible"
              hint="Encryption or effective pseudonymisation - the Article 34(3)(a) exemption."
              value={breach.dataUnintelligible}
            />
          </div>

          {publicCommsProvider ? (
            <Tri
              label="Did it arise in providing the public communications service?"
              name="pecrServiceBreach"
              hint="If so, PECR reg 5A applies: the Information Commission is told of it whatever the risk."
              value={breach.pecrServiceBreach}
            />
          ) : null}

          <Area
            label="Likely consequences"
            name="likelyConsequences"
            hint="Article 33(3)(c)"
            defaultValue={breach.likelyConsequences ?? ''}
          />
          <Area
            label="Measures taken or proposed"
            name="measuresTaken"
            hint="Article 33(3)(d), including anything to mitigate adverse effects"
            defaultValue={breach.measuresTaken ?? ''}
          />

          {competentAuthority || breach.regime === 'dpa_part3' ? (
            <label className="block space-y-1">
              <Label
                text="Regime"
                hint="A breach of law enforcement processing is notified and communicated under ss.67–68 of the Data Protection Act 2018, not Articles 33–34."
              />
              <select
                name="regime"
                defaultValue={breach.regime}
                className="w-full rounded border border-line bg-ground px-3 py-2 text-sm"
              >
                <option value="gdpr">GDPR (Articles 33–34)</option>
                <option value="dpa_part3">
                  Law enforcement processing (Part 3, ss.67–68)
                </option>
              </select>
            </label>
          ) : null}

          {entityLaw === 'uk_eu' && breach.regime !== 'dpa_part3' ? (
            <label className="block space-y-1">
              <Label
                text="Under which law"
                hint={`${entityName} is subject to both. Each law brings its own authority to notify.`}
              />
              <select
                name="laws"
                defaultValue={breach.laws}
                className="w-full rounded border border-line bg-ground px-3 py-2 text-sm"
              >
                {(Object.keys(RECORD_LAWS) as (keyof typeof RECORD_LAWS)[]).map(
                  (l) => (
                    <option
                      key={l}
                      value={l}
                    >
                      {RECORD_LAWS[l]}
                    </option>
                  )
                )}
              </select>
            </label>
          ) : null}

          {euLaw ? (
            <fieldset className="space-y-1">
              <input
                type="hidden"
                name="affectedStatesAsked"
                value="yes"
              />
              <Label
                text="Member States where affected people live"
                hint="With no EU establishment, each of their authorities is notified (EDPB Guidelines 9/2022). With one, the lead authority is, and this is for the record."
              />
              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-sm sm:grid-cols-4">
                {Object.entries(EEA_STATES)
                  .sort((a, b) => a[1].localeCompare(b[1]))
                  .map(([code, name]) => (
                    <label
                      key={code}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="checkbox"
                        name="affectedStates"
                        value={code}
                        defaultChecked={breach.affectedStates.includes(code)}
                        className="accent-brand"
                      />
                      {name}
                    </label>
                  ))}
              </div>
            </fieldset>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <Label text="Your role" />
              <select
                name="controllerRole"
                defaultValue={breach.controllerRole}
                className="w-full rounded border border-line bg-ground px-3 py-2 text-sm"
              >
                <option value="controller">Controller</option>
                <option value="joint_controller">Joint controller</option>
                <option value="processor">Processor</option>
              </select>
            </label>
            <label className="block space-y-1">
              <Label text="Handled by" />
              <select
                name="ownerId"
                defaultValue={breach.ownerId ?? ''}
                className="w-full rounded border border-line bg-ground px-3 py-2 text-sm"
              >
                <option value="">Nobody yet</option>
                {colleagues.map((c) => (
                  <option
                    key={c.id}
                    value={c.id}
                  >
                    {c.email}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <fieldset className="space-y-1.5">
            <legend className="text-xs font-medium uppercase tracking-wider text-ink-soft">
              What was, or could have been, affected
            </legend>
            {[
              ['confidentiality', 'Confidentiality'],
              ['integrity', 'Integrity'],
              ['availability', 'Availability']
            ].map(([value, label]) => (
              <label
                key={value}
                className="flex items-center gap-2.5 text-sm"
              >
                <input
                  type="checkbox"
                  name="categories"
                  value={value}
                  defaultChecked={breach.categories.includes(value)}
                  className="accent-brand"
                />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>

          <button
            type="submit"
            className="rounded border border-brand bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Save the record
          </button>
        </EditForm>
      ) : null}

      {breach.closedAt ? (
        <section className="space-y-1 rounded border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">
            Closed {stamp(breach.closedAt)}
          </h2>
          <p className="max-w-prose text-sm text-ink-soft">
            {breach.closureRationale}
          </p>
        </section>
      ) : null}

      <Discussion
        subjectType="breach"
        subjectId={id}
        entityId={breach.entityId}
        subjectLabel={breach.reference}
      />
    </main>
  );
}

function Label({ text, hint }: { text: string; hint?: string }) {
  return (
    <span className="block text-xs font-medium uppercase tracking-wider text-ink-soft">
      {text}
      {hint ? (
        <span className="block font-normal normal-case tracking-normal">
          {hint}
        </span>
      ) : null}
    </span>
  );
}

function Field({
  label,
  name,
  hint,
  type = 'text',
  defaultValue
}: {
  label: string;
  name: string;
  hint?: string;
  type?: string;
  defaultValue?: string;
}) {
  return (
    <label className="block space-y-1">
      <Label
        text={label}
        hint={hint}
      />
      <input
        name={name}
        type={type}
        defaultValue={defaultValue}
        className="w-full rounded border border-line bg-ground px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-brand"
      />
    </label>
  );
}

function Area({
  label,
  name,
  hint,
  defaultValue,
  rows = 2
}: {
  label: string;
  name: string;
  hint?: string;
  defaultValue?: string;
  rows?: number;
}) {
  return (
    <label className="block space-y-1">
      <Label
        text={label}
        hint={hint}
      />
      <textarea
        name={name}
        rows={rows}
        defaultValue={defaultValue}
        className="w-full rounded border border-line bg-ground px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-brand"
      />
    </label>
  );
}

/** Three states, because "not yet known" is a real answer at hour one. */
function Tri({
  label,
  name,
  hint,
  value
}: {
  label: string;
  name: string;
  hint?: string;
  value: boolean | null;
}) {
  return (
    <label className="block space-y-1">
      <Label
        text={label}
        hint={hint}
      />
      <select
        name={name}
        defaultValue={value === null ? '' : value ? 'yes' : 'no'}
        className="w-full rounded border border-line bg-ground px-3 py-2 text-sm"
      >
        <option value="">Not yet known</option>
        <option value="yes">Yes</option>
        <option value="no">No</option>
      </select>
    </label>
  );
}
