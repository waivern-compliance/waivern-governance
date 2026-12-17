import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { auth } from '@/auth';
import { HomeLink } from '@/components/HomeLink';
import { Wordmark } from '@/components/Wordmark';
import {
  memberEmailState,
  notificationEmailsProblem
} from '@/lib/email/member';
import { missingEmailSettings } from '@/lib/email/resend';
import { isPlatformAdmin, platformAdmins } from '@/lib/platform';
import { hasEnded, MAX_EXTENSION_DAYS, timeLeft } from '@/lib/trial';
import { operatorAccess } from '@/services/access';
import { emailAccounts } from '@/services/entity-email';
import { DIRECT, requestQueue } from '@/services/organisation-requests';
import { trialQueue } from '@/services/trials';

import { CreateOrganisation } from './CreateOrganisation';
import { Decision } from './Decision';
import { EntityEmail } from './EntityEmail';
import { OwnAccess } from './OwnAccess';
import { TestEmail } from './TestEmail';
import { TrialDecision } from './TrialDecision';

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : '');

/** How long a trial has left, or when it ended. */
const endedOrLeft = (endsAt: Date) =>
  hasEnded(endsAt) ? `ended ${day(endsAt)}` : `${timeLeft(endsAt)} left`;

/**
 * Waivern's operators: requests for new organisations.
 *
 * Outside any organisation, because a request belongs to none. Shown only to
 * the people named in PLATFORM_ADMINS; everyone else gets a 404.
 */
export default async function Platform() {
  const session = await auth();
  if (!session?.user?.email) redirect('/sign-in');
  if (!isPlatformAdmin(session.user.email)) notFound();

  const [{ pending, decided }, trialsWaiting, accounts, ownAccess] =
    await Promise.all([
      requestQueue(),
      trialQueue(),
      emailAccounts(),
      operatorAccess(session.user.email)
    ]);
  const missing = missingEmailSettings();
  const memberEmail = memberEmailState();

  return (
    <>
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-6 px-6 py-3">
          <div className="flex items-center gap-4">
            <HomeLink />
            <Link
              href="/app"
              title="Home"
              className="rounded focus-visible:outline-2 focus-visible:outline-white"
            >
              <Wordmark />
            </Link>
          </div>
          <span className="font-mono text-[11px] text-white/70">
            Waivern platform
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-8 px-6 py-12">
        <header className="space-y-1 border-b border-line pb-6">
          <p className="text-xs">
            <Link
              href="/platform/feedback"
              className="text-ink-soft hover:text-brand"
            >
              Feedback from users →
            </Link>
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            Requests for new organisations
          </h1>
          <p className="max-w-prose text-sm text-ink-soft">
            Approving sets the organisation up straight away: its first legal
            entity, the person who asked as its owner, and the shipped
            templates, workflows and service levels.
          </p>
          <p className="max-w-prose text-sm text-ink-soft">
            Only new organisations come here. Further legal entities within an
            existing one are its owners&rsquo; to add, from its Organisation
            settings.
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
            Create an organisation
          </h2>
          <p className="max-w-prose text-sm text-ink-soft">
            For a new client, or one of Waivern&rsquo;s own, without waiting for
            a request. It is set up as approving one does.
          </p>
          <CreateOrganisation operatorEmail={session.user.email} />
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
            Waiting ({pending.length})
          </h2>
          {pending.length === 0 ? (
            <p className="text-sm text-ink-soft">Nothing waiting.</p>
          ) : (
            <ul className="divide-y divide-line rounded border border-line bg-surface">
              {pending.map((r) => (
                <li
                  key={r.id}
                  className="space-y-2 px-4 py-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium">{r.organisationName}</span>
                    <span className="font-mono text-[11px] text-ink-soft">
                      {day(r.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-ink-soft">
                    {r.requestedByEmail}
                    {r.entityName !== r.organisationName
                      ? ` · legal entity: ${r.entityName}`
                      : ''}
                  </p>
                  {r.note ? (
                    <p className="whitespace-pre-line text-sm">{r.note}</p>
                  ) : null}
                  <Decision
                    requestId={r.id}
                    organisationName={r.organisationName}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
            Trials asking for more ({trialsWaiting.pending.length})
          </h2>
          <p className="max-w-prose text-sm text-ink-soft">
            A trial can ask in its last day, or after it has ended. Converting
            lifts every trial restriction and the end date; extending adds days
            from now or from its end, whichever is later. Nothing else changes a
            trial.
          </p>
          {trialsWaiting.pending.length === 0 ? (
            <p className="text-sm text-ink-soft">Nothing waiting.</p>
          ) : (
            <ul className="divide-y divide-line rounded border border-line bg-surface">
              {trialsWaiting.pending.map(({ request, email, endsAt }) => (
                <li
                  key={request.id}
                  className="space-y-2 px-4 py-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium">
                      {request.organisationName}
                    </span>
                    <span className="font-mono text-[11px] text-ink-soft">
                      {day(request.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-ink-soft">
                    {email} · asks for{' '}
                    {request.kind === 'convert'
                      ? 'a full account'
                      : 'more time'}{' '}
                    · {endedOrLeft(endsAt)}
                  </p>
                  <p className="whitespace-pre-line text-sm">
                    {request.message}
                  </p>
                  <TrialDecision
                    requestId={request.id}
                    maxDays={MAX_EXTENSION_DAYS}
                  />
                </li>
              ))}
            </ul>
          )}
          {trialsWaiting.running.length > 0 ? (
            <details className="text-sm">
              <summary className="cursor-pointer text-ink-soft">
                Trials running or in their grace period (
                {trialsWaiting.running.length})
              </summary>
              <ul className="mt-2 space-y-1 font-mono text-[11px]">
                {trialsWaiting.running.map((t) => (
                  <li key={t.id}>
                    {t.email}
                    {t.organisationName ? ` (${t.organisationName})` : ''} ·
                    started {day(t.startedAt)} · {endedOrLeft(t.endsAt)}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>

        {decided.length > 0 ? (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
              Set up or decided lately
            </h2>
            <ul className="divide-y divide-line rounded border border-line bg-surface">
              {decided.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-sm"
                >
                  <span>
                    {r.organisationName}{' '}
                    <span className="text-ink-soft">
                      · {r.requestedByEmail}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-ink-soft">
                    {r.decisionNote === DIRECT ? 'created' : r.status} by{' '}
                    {r.decidedByEmail} {day(r.decidedAt)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section
          className="space-y-3"
          aria-labelledby="entity-email-heading"
        >
          <h2
            id="entity-email-heading"
            className="text-sm font-semibold uppercase tracking-wider text-ink-soft"
          >
            Alert and action emails to organisations&rsquo; people
          </h2>
          <p className="max-w-prose text-sm text-ink-soft">
            Off for every legal entity until switched on here. Once it is on,
            each person still chooses on their own profile whether to get them.
            Switching it off stops them at the next send; nothing already queued
            for that entity goes.
          </p>
          {memberEmail !== 'on' ? (
            <p className="max-w-prose text-sm text-red-800">
              {memberEmail === 'off'
                ? `${notificationEmailsProblem()}, so nothing is sent, even for legal entities switched on below. Set it on the application service and deploy again.`
                : 'NOTIFICATION_EMAILS is on, but there is no Resend key or sender, so nothing is sent.'}
            </p>
          ) : null}
          {accounts.length === 0 ? (
            <p className="text-sm text-ink-soft">No organisations yet.</p>
          ) : (
            <ul className="divide-y divide-line rounded border border-line bg-surface">
              {accounts.map((account) => {
                const on = account.entities.filter((e) => e.authorisedAt);
                return (
                  <li
                    key={account.id}
                    className="px-4 py-3"
                  >
                    <details>
                      <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2 text-sm">
                        <span className="font-medium">{account.name}</span>
                        <span className="font-mono text-[11px] text-ink-soft">
                          on for {on.length} of {account.entities.length}
                        </span>
                      </summary>
                      <ul className="mt-3 space-y-3">
                        {account.entities.map((e) => (
                          <li
                            key={e.id}
                            className="flex flex-wrap items-start justify-between gap-3 text-sm"
                          >
                            <span>
                              {e.name}
                              <span className="block text-xs text-ink-soft">
                                {e.authorisedAt
                                  ? `On since ${day(e.authorisedAt)}, by ${e.authorisedByEmail}`
                                  : 'Off'}
                              </span>
                            </span>
                            <EntityEmail
                              entityId={e.id}
                              entityName={e.name}
                              authorised={Boolean(e.authorisedAt)}
                            />
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          className="space-y-3"
          aria-labelledby="own-access-heading"
        >
          <h2
            id="own-access-heading"
            className="text-sm font-semibold uppercase tracking-wider text-ink-soft"
          >
            Your own access
          </h2>
          <p className="max-w-prose text-sm text-ink-soft">
            To test or troubleshoot an organisation, give yourself a role in it,
            then switch to it from the organisation menu. Your access only: its
            people are its owners&rsquo; to manage. Each grant and removal is in
            that organisation&rsquo;s audit log under your name, and its owners
            see you on People and access. Remove the role when you are done. A
            trial cannot be joined: it is for one person until it is converted.
          </p>
          {ownAccess.length === 0 ? (
            <p className="text-sm text-ink-soft">No organisations yet.</p>
          ) : (
            <ul className="divide-y divide-line rounded border border-line bg-surface">
              {ownAccess.map((o) => (
                <li
                  key={o.organisationId}
                  className="px-4 py-3"
                >
                  <details>
                    <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium">{o.organisationName}</span>
                      <span className="font-mono text-[11px] text-ink-soft">
                        {o.suspended
                          ? 'suspended by its owners'
                          : o.roles.length
                            ? `${o.roles.length} role${o.roles.length === 1 ? '' : 's'} held`
                            : 'no role'}
                      </span>
                    </summary>
                    {o.suspended ? (
                      <p className="mt-3 text-sm text-ink-soft">
                        Its owners suspended your access. Only they can
                        reinstate it, from People and access.
                      </p>
                    ) : (
                      <OwnAccess
                        organisationId={o.organisationId}
                        organisationName={o.organisationName}
                        roles={o.roles}
                      />
                    )}
                  </details>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3 border-t border-line pt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
            Email alerts
          </h2>
          <p className="max-w-prose text-sm text-ink-soft">
            New organisation requests and feedback are emailed to the{' '}
            {platformAdmins().length} address
            {platformAdmins().length === 1 ? '' : 'es'} in PLATFORM_ADMINS.{' '}
            {missing.length === 0
              ? 'Email is set up; send a test to check it arrives.'
              : `Email is not set up here, so nothing is sent. Missing: ${missing.join(', ')}.`}
          </p>
          <TestEmail />
        </section>
      </main>
    </>
  );
}
