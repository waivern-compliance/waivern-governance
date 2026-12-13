import Link from 'next/link';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';

import { RequestClock } from '@/components/dsr/RequestClock';
import { HelpLink } from '@/components/help/HelpLink';
import { AppearancePanel } from '@/components/intake/AppearancePanel';
import { EmbedPanel } from '@/components/intake/EmbedPanel';
import { IntakeFormList } from '@/components/intake/IntakeFormList';
import { NotPermitted } from '@/components/NotPermitted';
import { OutsideProgrammeNote } from '@/components/OutsideProgrammeNote';
import { TrialNotice } from '@/components/trial/TrialNotice';
import { db, scoped } from '@/db/client';
import { entities } from '@/db/schema';
import { JURISDICTION_SHORT, RIGHTS, type Right } from '@/lib/dsr/statutory';
import { can, mayConfigureRequests } from '@/lib/rbac';
import { requestOrigin } from '@/lib/request-origin';
import { getActiveSession, visibleEntityIds } from '@/lib/session';
import {
  objectionReviewThreshold,
  requestMetrics,
  requestRegister
} from '@/services/data-subject-requests';
import { markerShowsReason } from '@/services/dsar-disclosure';
import { intakeLinksFor } from '@/services/dsr-intake';
import { formAppearancesFor } from '@/services/form-appearance';

import { setMarkerAction } from './[id]/disclosure/actions';
import { ActionForm } from './ActionForm';
import {
  issueIntakeLinkAction,
  recordRequestAction,
  revokeIntakeLinkAction,
  setIntakeAppearanceAction,
  setIntakeComplaintsAction,
  setIntakeFrameOriginsAction,
  setObjectionThresholdAction,
  setOrganisationFormAppearanceAction
} from './actions';
import {
  CHANNEL_LABEL,
  ChannelSelect,
  inputClass,
  Label,
  RightsField
} from './fields';
import { SignOffField } from './SignOffField';

export default async function RequestsPage() {
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');

  if (!can(active.membership.grants, 'dsr.handle')) {
    return (
      <NotPermitted
        what="The register of data subject requests"
        organisationName={active.membership.organisationName}
      />
    );
  }

  const org = active.membership.organisationId;
  const [
    register,
    orgEntities,
    threshold,
    metrics,
    intakeLinks,
    appearances,
    showsReason
  ] = await Promise.all([
    requestRegister(org, visibleEntityIds(active, 'dsr.handle')),
    scoped(org, () =>
      db.select().from(entities).where(eq(entities.organisationId, org))
    ),
    objectionReviewThreshold(org),
    requestMetrics(org, visibleEntityIds(active, 'dsr.handle')),
    intakeLinksFor(org, visibleEntityIds(active, 'dsr.handle')),
    formAppearancesFor(org),
    markerShowsReason(org)
  ]);
  const origin = await requestOrigin();
  const mayConfigure = mayConfigureRequests(active.membership.grants);
  // A public form reaches people outside the organisation: never in a trial.
  const mayPublish =
    mayConfigure && can(active.membership.grants, 'contact.outside');
  const mayRecordIn = orgEntities.filter((e) =>
    can(active.membership.grants, 'dsr.handle', e.id)
  );
  // Choosing to sign off alone is the approver's decision.
  const maySignOffAlone = mayRecordIn.some((e) =>
    can(active.membership.grants, 'dsr.approve_disclosure', e.id)
  );

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-12">
      <header className="space-y-2 border-b border-line pb-6">
        <Link
          href="/app"
          className="text-xs text-ink-soft hover:text-brand"
        >
          ← {active.membership.organisationName}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          Data subject requests
        </h1>
        <p className="max-w-prose text-sm text-ink-soft">
          Every request from a person exercising their rights - access, erasure,
          objection and the rest - with the month to answer it, and the
          reasoning behind every decision along the way. A request can arrive by
          any route and need not name the law. Record it the day it arrives.
        </p>
      </header>

      <HelpLink topic="data-subject-requests" />
      <Link
        href="/app/requests/exemptions"
        className="inline-block text-sm text-brand hover:underline"
      >
        Exemption log: every provision relied on in a released disclosure
      </Link>
      <Link
        href="/app/requests/suggestions"
        className="ml-4 inline-block text-sm text-brand hover:underline"
      >
        How suggestions are taken up
      </Link>

      <OutsideProgrammeNote
        organisationId={org}
        what="data subject requests"
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Open"
          value={register.open}
          note="not yet answered or closed"
        />
        <Stat
          label="Due within a week"
          value={register.dueSoon}
          note="respond, or extend and say why"
          tone={register.dueSoon > 0 ? 'warn' : 'plain'}
        />
        <Stat
          label="Past the deadline"
          value={register.overdue}
          note="still owed"
          tone={register.overdue > 0 ? 'stop' : 'plain'}
        />
        <Stat
          label="Answered on time"
          value={register.answeredOnTime}
          note={`${register.answeredLate} answered late`}
        />
      </section>

      {mayRecordIn.length > 0 ? (
        <details className="rounded border border-line bg-surface">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
            Record a request
          </summary>
          <ActionForm
            action={recordRequestAction}
            submit="Record it"
            pendingLabel="Recording…"
            className="space-y-3 border-t border-line p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <Label
                  text="Who is asking?"
                  hint="Their name. Only what you need to answer them."
                />
                <input
                  name="requesterName"
                  required
                  className={inputClass}
                />
              </label>
              <label className="block space-y-1">
                <Label
                  text="How to reach them"
                  hint="An email or postal address."
                />
                <input
                  name="requesterContact"
                  className={inputClass}
                />
              </label>
            </div>
            <label className="block space-y-1">
              <Label
                text="What did they ask for?"
                hint="In their terms. Paraphrase, don't paste the whole letter."
              />
              <textarea
                name="description"
                required
                rows={3}
                className={inputClass}
              />
            </label>
            <RightsField />
            <label className="block space-y-1">
              <Label
                text="Who are they to you?"
                hint="Customer, employee, applicant - one per line. Matched against the ROPA to list where to look."
              />
              <textarea
                name="subjectCategories"
                rows={2}
                className={inputClass}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <Label
                  text="When did it arrive?"
                  hint="This starts the month - not when it was noticed."
                />
                <input
                  name="receivedAt"
                  type="datetime-local"
                  required
                  className={inputClass}
                />
              </label>
              <label className="block space-y-1">
                <Label text="How did it arrive?" />
                <ChannelSelect />
              </label>
            </div>
            <label className="block space-y-1">
              <Label
                text="Acting for them"
                hint="A solicitor, parent or other representative, if any."
              />
              <input
                name="representative"
                className={inputClass}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block space-y-1">
                <Label text="Entity" />
                <select
                  name="entityId"
                  required
                  className={inputClass}
                >
                  {mayRecordIn.map((e) => (
                    <option
                      key={e.id}
                      value={e.id}
                    >
                      {e.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <Label
                  text="Your role"
                  hint="A processor passes it to the controller."
                />
                <select
                  name="controllerRole"
                  defaultValue="controller"
                  className={inputClass}
                >
                  <option value="controller">Controller</option>
                  <option value="joint_controller">Joint controller</option>
                  <option value="processor">Processor</option>
                </select>
              </label>
              <label className="block space-y-1">
                <Label
                  text="Law"
                  hint="Sets how the month is counted. Under both, the stricter EU clock runs."
                />
                <select
                  name="jurisdiction"
                  defaultValue=""
                  className={inputClass}
                >
                  <option value="">The entity&apos;s law</option>
                  <option value="uk">UK GDPR</option>
                  <option value="eu">EU GDPR</option>
                  <option value="uk_eu">Both</option>
                </select>
              </label>
            </div>
            {mayRecordIn.some((e) => e.competentAuthority) ? (
              <label className="block space-y-1">
                <Label
                  text="Regime"
                  hint="A request about law enforcement processing by a competent authority is handled under Part 3 of the Data Protection Act 2018: access, rectification, erasure or restriction, with restrictions in place of the Schedule 2 and 3 exemptions."
                />
                <select
                  name="regime"
                  defaultValue=""
                  className={inputClass}
                >
                  <option value="">As the entity&apos;s default</option>
                  <option value="gdpr">UK GDPR</option>
                  <option value="dpa_part3">
                    Law enforcement processing (Part 3)
                  </option>
                </select>
              </label>
            ) : null}
            <label className="flex items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                name="ownMe"
                className="mt-1 accent-brand"
              />
              <span>I am handling this</span>
            </label>
            {maySignOffAlone ? <SignOffField /> : null}
          </ActionForm>
        </details>
      ) : null}

      {metrics.totals.received > 0 ? (
        <details className="rounded border border-line bg-surface">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
            Timeliness, last twelve months
            <span className="ml-2 font-mono text-[11px] font-normal text-ink-soft">
              {metrics.totals.received} received · {metrics.totals.onTime} on
              time · {metrics.totals.late} late
              {metrics.totals.medianDaysToRespond !== null
                ? ` · median ${metrics.totals.medianDaysToRespond} days`
                : ''}
            </span>
          </summary>
          <div className="space-y-5 border-t border-line p-4">
            <p className="max-w-prose text-xs text-ink-soft">
              Requests received since {metrics.from.toISOString().slice(0, 10)}.{' '}
              {metrics.totals.extended} extended, {metrics.totals.refused}{' '}
              refused, {metrics.totals.withdrawn} withdrawn,{' '}
              {metrics.totals.open} still open
              {metrics.totals.overdue > 0
                ? `, ${metrics.totals.overdue} of them overdue`
                : ''}
              . A request invoking several rights counts under each. The
              register and these counts are on{' '}
              <Link
                href="/app/exports"
                className="text-brand underline"
              >
                Exports
              </Link>
              .
            </p>
            <TallyTable
              head="Right"
              rows={metrics.byRight.map((r) => ({
                ...r,
                key: r.right,
                label: `${r.label} (${r.article})`
              }))}
            />
            <TallyTable
              head="Month"
              rows={metrics.byMonth.map((m) => ({
                ...m,
                key: m.period,
                label: m.period
              }))}
            />
          </div>
        </details>
      ) : null}

      <ul className="space-y-3">
        {register.rows.map(({ request, entityName, clock, decisions }) => (
          <li key={request.id}>
            <Link
              href={`/app/requests/${request.id}`}
              className="block space-y-2 rounded border border-line bg-surface p-4 hover:bg-ground focus-visible:outline-2 focus-visible:outline-brand"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="flex items-baseline gap-3">
                  <span className="font-mono text-xs text-ink-soft">
                    {request.reference}
                  </span>
                  <span className="font-medium">
                    {request.rights
                      .map((r) => RIGHTS[r as Right]?.label ?? r)
                      .join(', ')}
                  </span>
                </span>
                <span className="font-mono text-[11px] text-ink-soft">
                  {entityName} · {request.status.replace(/_/g, ' ')} ·{' '}
                  {JURISDICTION_SHORT[request.jurisdiction]}
                </span>
              </div>
              <p className="text-xs text-ink-soft">
                received {request.receivedAt.toISOString().slice(0, 10)} by{' '}
                {CHANNEL_LABEL[request.channel]?.toLowerCase() ??
                  request.channel}
                {decisions.length > 0
                  ? ` · ${decisions.length} decision(s)`
                  : ''}
              </p>
              <RequestClock clock={clock} />
            </Link>
          </li>
        ))}
        {register.rows.length === 0 ? (
          <li className="rounded border border-line bg-surface px-4 py-6 text-sm text-ink-soft">
            Nothing recorded. When somebody asks for their data, asks you to
            delete it or objects to how you use it, record it here the day it
            arrives - the month runs from then, wherever it landed.
          </li>
        ) : null}
      </ul>

      <section className="space-y-3 rounded border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold">Public request form</h2>
        <p className="max-w-prose text-xs text-ink-soft">
          A web form people can use to make a request without an account, one
          per entity, and - unless you switch it off - a complaint under DPA
          2018 s.164A. Publish its address in your privacy notice. Each
          submission lands in this register as received by web form, and raises
          a task for the privacy team. The form shows nothing back except a
          reference and the deadline, takes no identity documents, and limits
          how often one address can submit. It is one route among many: requests
          by email, post or in person still count.
        </p>
        {intakeLinks.length > 0 || mayPublish ? (
          <AppearancePanel
            scope="organisation"
            appearance={appearances.organisation}
            previewSlug={
              intakeLinks.find(
                (l) =>
                  !l.link.revokedAt &&
                  appearances.forLink(l.link.id).source !== 'form'
              )?.link.slug ?? null
            }
            setAppearance={
              mayConfigure ? setOrganisationFormAppearanceAction : null
            }
          />
        ) : null}
        <IntakeFormList
          forms={intakeLinks}
          origin={origin}
          withdraw={
            mayConfigure
              ? (linkId) => revokeIntakeLinkAction.bind(null, linkId)
              : null
          }
          extra={(link, entityName) => (
            <>
              <p className="text-xs text-ink-soft">
                {link.takesComplaints
                  ? 'Takes requests and complaints.'
                  : 'Takes requests only.'}
              </p>
              {mayConfigure ? (
                <ActionForm
                  action={setIntakeComplaintsAction.bind(
                    null,
                    link.id,
                    !link.takesComplaints
                  )}
                  submit={
                    link.takesComplaints
                      ? 'Stop taking complaints'
                      : 'Take complaints too'
                  }
                  className="space-y-2 pt-1"
                >
                  <span className="sr-only">For {link.label}</span>
                </ActionForm>
              ) : null}
              <EmbedPanel
                appOrigin={origin}
                slug={link.slug}
                title={
                  link.takesComplaints
                    ? `Make a request or complaint about your personal data to ${entityName}`
                    : `Make a request about your personal data to ${entityName}`
                }
                frameOrigins={link.frameOrigins}
                setOrigins={
                  mayConfigure
                    ? setIntakeFrameOriginsAction.bind(null, link.id)
                    : null
                }
              />
              <AppearancePanel
                scope="form"
                appearance={appearances.forLink(link.id).appearance}
                source={appearances.forLink(link.id).source}
                previewSlug={link.slug}
                setAppearance={
                  mayConfigure
                    ? setIntakeAppearanceAction.bind(null, link.id)
                    : null
                }
              />
            </>
          )}
        />
        {mayConfigure && !mayPublish ? (
          <TrialNotice
            withheld="contact.outside"
            what="Public forms"
          />
        ) : null}
        {mayPublish && mayRecordIn.length > 0 ? (
          <ActionForm
            action={issueIntakeLinkAction}
            submit="Create a form"
            className="flex flex-wrap items-end gap-3"
          >
            <label className="block space-y-1">
              <Label text="Entity" />
              <select
                name="entityId"
                className="rounded border border-line bg-ground px-3 py-2 text-sm"
              >
                {mayRecordIn.map((e) => (
                  <option
                    key={e.id}
                    value={e.id}
                  >
                    {e.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block flex-1 space-y-1">
              <Label text="Where it will be published" />
              <input
                name="label"
                placeholder="Website privacy notice"
                className={inputClass}
              />
            </label>
          </ActionForm>
        ) : null}
      </section>

      <section className="space-y-2 rounded border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold">
          When objections reopen a legitimate interests assessment
        </h2>
        <p className="max-w-prose text-xs text-ink-soft">
          {threshold === 0
            ? 'Off. Objections are decided one by one and never counted against the processing.'
            : `After ${threshold} objection${threshold === 1 ? '' : 's'} to one processing activity in twelve months, upheld or overridden, its LIA goes back to its owner for review - or, where there is none, a task asks for one.`}{' '}
          A run of objections is evidence that people do not expect the
          processing, which is what the balancing test is meant to weigh.
        </p>
        {mayConfigureRequests(active.membership.grants) ? (
          <ActionForm
            action={setObjectionThresholdAction}
            submit="Save"
            className="flex flex-wrap items-end gap-3"
          >
            <label className="block space-y-1">
              <Label
                text="Objections in twelve months"
                hint="0 turns it off."
              />
              <input
                name="threshold"
                type="number"
                min={0}
                max={100}
                defaultValue={threshold}
                className="w-28 rounded border border-line bg-ground px-3 py-2 text-sm"
              />
            </label>
          </ActionForm>
        ) : null}
      </section>

      <section className="space-y-2 rounded border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold">
          How redactions are marked in a disclosure
        </h2>
        <p className="max-w-prose text-xs text-ink-soft">
          {showsReason
            ? 'Each marker names the provision relied on, as in [redacted - DPA 2018 Sch. 2 para 16].'
            : 'Each marker says only [redacted]; the schedule of records gives the provisions.'}{' '}
          Where telling the requester the reason would undermine its purpose, it
          is left out of both, whatever is chosen here.
        </p>
        {mayConfigure ? (
          <ActionForm
            action={setMarkerAction}
            submit="Save"
            className="flex flex-wrap items-end gap-3"
          >
            <label className="block space-y-1">
              <Label text="Markers" />
              <select
                name="marker"
                defaultValue={showsReason ? 'reason' : 'plain'}
                className="rounded border border-line bg-ground px-3 py-2 text-sm"
              >
                <option value="plain">Only [redacted]</option>
                <option value="reason">Name the provision</option>
              </select>
            </label>
          </ActionForm>
        ) : null}
      </section>
    </main>
  );
}

function TallyTable({
  head,
  rows
}: {
  head: string;
  rows: Array<{
    key: string;
    label: string;
    received: number;
    answered: number;
    onTime: number;
    late: number;
  }>;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="text-ink-soft">
          <tr>
            <th className="py-1 pr-3 font-medium">{head}</th>
            <th className="py-1 pr-3 text-right font-medium">Received</th>
            <th className="py-1 pr-3 text-right font-medium">Answered</th>
            <th className="py-1 pr-3 text-right font-medium">On time</th>
            <th className="py-1 text-right font-medium">Late</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line tabular-nums">
          {rows.map((r) => (
            <tr key={r.key}>
              <td className="py-1 pr-3">{r.label}</td>
              <td className="py-1 pr-3 text-right">{r.received}</td>
              <td className="py-1 pr-3 text-right">{r.answered}</td>
              <td className="py-1 pr-3 text-right">{r.onTime}</td>
              <td
                className={`py-1 text-right ${r.late > 0 ? 'text-red-800' : ''}`}
              >
                {r.late}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Stat({
  label,
  value,
  note,
  tone
}: {
  label: string;
  value: number;
  note: string;
  tone?: 'plain' | 'warn' | 'stop';
}) {
  return (
    <div className="rounded border border-line bg-surface px-4 py-3.5">
      <p className="text-xs font-medium uppercase tracking-wider text-ink-soft">
        {label}
      </p>
      <p
        className={`mt-1 text-3xl font-semibold tabular-nums tracking-tight ${
          tone === 'stop'
            ? 'text-red-800'
            : tone === 'warn'
              ? 'text-amber-800'
              : 'text-ink'
        }`}
      >
        {value}
      </p>
      <p className="mt-0.5 text-xs text-ink-soft">{note}</p>
    </div>
  );
}
