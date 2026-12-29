import Link from 'next/link';

import { FeedbackButton } from '@/components/FeedbackButton';
import { HomeLink } from '@/components/HomeLink';
import { TrialBanner } from '@/components/trial/TrialBanner';
import { Wordmark } from '@/components/Wordmark';
import { ADVISORY_HREF, advisoryOffer } from '@/lib/advisory';
import { isPlatformAdmin } from '@/lib/platform';
import { can } from '@/lib/rbac';
import { getActiveSession } from '@/lib/session';

import { switchOrganisationAction } from './actions';

/**
 * The masthead every signed-in page carries.
 *
 * Here rather than in each page, so the brand cannot be present on fourteen
 * screens and missing on the fifteenth. It states three things and stops:
 * whose product this is, which organisation you are looking at, and a way
 * back — a house marked Home, top left, as well as the wordmark. Navigation stays on the home page, where it is chosen by capability.
 */
export default async function AppLayout({
  children
}: {
  children: React.ReactNode;
}) {
  const active = await getActiveSession();
  // Shown to whoever can actually change something. Administration belongs
  // where it is always reachable, not below a task list.
  const mayAdminister =
    active !== null &&
    (can(active.membership.grants, 'role.grant') ||
      can(active.membership.grants, 'org.manage'));

  return (
    <>
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-3">
          <div className="flex items-center gap-4">
            <HomeLink />
            <Link
              href="/app"
              title="Home"
              className="rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              <Wordmark />
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {active && active.organisations.length > 1 ? (
              // Waivern staff and anyone else in several organisations choose
              // which one they are working in. A plain form, so it works before
              // the page has finished loading.
              <form
                action={switchOrganisationAction}
                className="flex items-center gap-1.5"
              >
                <label
                  htmlFor="organisation-switcher"
                  className="sr-only"
                >
                  Organisation
                </label>
                <select
                  id="organisation-switcher"
                  name="organisationId"
                  defaultValue={active.membership.organisationId}
                  className="rounded border border-white/25 bg-navy px-2.5 py-1 font-mono text-xs text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {active.organisations.map((o) => (
                    <option
                      key={o.organisationId}
                      value={o.organisationId}
                    >
                      {o.organisationName}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="rounded border border-white/25 px-2.5 py-1 text-xs text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  Switch
                </button>
              </form>
            ) : active ? (
              <span className="font-mono text-[11px] text-white/70">
                {active.membership.organisationName}
              </span>
            ) : null}
            {/* Always present, always in the same place. Help that moves, or
                that only appears when something has gone wrong, is help
                nobody learns to reach for. */}
            {mayAdminister ? (
              <Link
                href="/app/admin"
                data-tour="settings"
                className="rounded border border-white/25 px-2.5 py-1 text-xs text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Settings
              </Link>
            ) : null}
            {active && isPlatformAdmin(active.email) ? (
              <Link
                href="/platform"
                className="rounded border border-white/25 px-2.5 py-1 text-xs text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Platform
              </Link>
            ) : null}
            {active ? (
              <Link
                href="/app/profile"
                className="rounded border border-white/25 px-2.5 py-1 text-xs text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Profile
              </Link>
            ) : null}
            {/* For the people who run the programme, who are the ones who can
                decide to buy it, and only where it is on sale. */}
            {mayAdminister && advisoryOffer() ? (
              <Link
                href={ADVISORY_HREF}
                className="rounded border border-white/25 px-2.5 py-1 text-xs text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Expert advice
              </Link>
            ) : null}
            <Link
              href="/app/help"
              data-tour="help"
              className="rounded border border-white/25 px-2.5 py-1 text-xs text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Help
            </Link>
          </div>
        </div>
      </header>
      {active?.membership.trial ? (
        <TrialBanner endsAt={active.membership.trial.endsAt.toISOString()} />
      ) : null}
      {children}
      {active?.email ? <FeedbackButton email={active.email} /> : null}
    </>
  );
}
