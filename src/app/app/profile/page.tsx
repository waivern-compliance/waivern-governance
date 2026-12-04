import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import {
  EMAILED_KINDS,
  entityAuthorisationRequired,
  memberEmailState,
  STALE_AFTER_HOURS
} from '@/lib/email/member';
import { getActiveSession } from '@/lib/session';
import { TOUR_START_HREF } from '@/lib/tour/steps';
import { entityEmailFor } from '@/services/entity-email';
import { emailNotificationsFor } from '@/services/member-email';

import { EmailNotificationsForm } from './EmailNotificationsForm';

export const metadata: Metadata = { title: 'Your profile' };

const linkClass = 'text-brand underline underline-offset-2 hover:opacity-80';

/** The signed-in person's own settings: who they are here, and what they are emailed. */
export default async function ProfilePage() {
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');

  const state = memberEmailState();
  const [choice, reached] = await Promise.all([
    emailNotificationsFor(active.userId),
    entityAuthorisationRequired()
      ? entityEmailFor(
          active.membership.organisationId,
          active.membership.grants
        )
      : null
  ]);
  // Where Waivern runs the service, each legal entity needs its say-so too.
  const notAuthorised = reached?.filter((e) => !e.authorised) ?? [];
  const noneAuthorised =
    reached !== null &&
    reached.length > 0 &&
    notAuthorised.length === reached.length;

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-6 py-12">
      <header className="space-y-1 border-b border-line pb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Your profile</h1>
        <p className="text-sm text-ink-soft">
          Settings that are yours alone, whichever organisation you are working
          in.
        </p>
      </header>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
          You
        </h2>
        <dl className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
          <dt className="text-ink-soft">Name</dt>
          <dd>{active.name ?? '-'}</dd>
          <dt className="text-ink-soft">Email</dt>
          <dd className="break-all font-mono">{active.email}</dd>
        </dl>
        <p className="text-xs text-ink-soft">
          These come from the account you sign in with, and change there.
        </p>
      </section>

      <section
        className="space-y-3"
        aria-labelledby="email-notifications-heading"
      >
        <h2
          id="email-notifications-heading"
          className="text-sm font-semibold uppercase tracking-wider text-ink-soft"
        >
          Alert and action emails
        </h2>
        <p
          id="email-notifications-help"
          className="max-w-prose text-sm"
        >
          An email when something here needs you. Off unless you turn it on.
          Each one names the work and links to it; it does not carry the
          record&rsquo;s contents.
        </p>
        <ul className="list-disc space-y-0.5 pl-5 text-sm text-ink-soft">
          {Object.values(EMAILED_KINDS).map((label) => (
            <li key={label}>{label}</li>
          ))}
        </ul>

        <EmailNotificationsForm on={choice.on} />

        {state !== 'on' ? (
          <p className="max-w-prose text-sm text-ink-soft">
            Email has not been switched on for this instance yet, so nothing is
            sent. Your choice is kept, and emails start when it is. Notices
            older than {STALE_AFTER_HOURS} hours are not sent then.
          </p>
        ) : noneAuthorised ? (
          <div className="max-w-prose rounded border border-line bg-surface p-4 text-sm">
            <strong className="block">
              Not switched on for {active.membership.organisationName}.
            </strong>
            Waivern switches alert and action emails on for each legal entity on
            its hosted service. Until it does for yours, nothing is emailed,
            whatever you choose here; your choice is kept for when it does. Ask
            your administrator about it. Until then, your{' '}
            <Link
              href="/app/tasks"
              className={linkClass}
            >
              Tasks
            </Link>{' '}
            page shows everything waiting on you.
          </div>
        ) : (
          <>
            {notAuthorised.length > 0 ? (
              <div className="max-w-prose rounded border border-line bg-surface p-4 text-sm">
                <strong className="block">
                  Not switched on for every legal entity.
                </strong>
                Waivern has not switched email on for{' '}
                {notAuthorised.map((e) => e.name).join(', ')}, so work for{' '}
                {notAuthorised.length === 1 ? 'it' : 'them'} is not emailed,
                whatever you choose here. Ask your administrator about it.
              </div>
            ) : null}
            {choice.on ? (
              <p className="max-w-prose text-sm text-ink-soft">
                Emails go to{' '}
                <span className="break-all font-mono">{active.email}</span>,
                usually within the hour.
              </p>
            ) : null}
          </>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-soft">
          Guided tour
        </h2>
        <p className="max-w-prose text-sm">
          Two minutes on how the tool is meant to be used: set it up, assess,
          then keep up with what comes round.{' '}
          <Link
            href={TOUR_START_HREF}
            className={linkClass}
          >
            Take the tour
          </Link>
        </p>
      </section>
    </main>
  );
}
