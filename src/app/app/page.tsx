import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { signOut } from '@/auth';
import { Guide } from '@/components/guidance/Guide';
import {
  AiHome,
  EngineeringHome,
  PrivacyHome,
  ProductHome,
  QuickLinks
} from '@/components/home/homes';
import { PersonaSwitcher } from '@/components/home/PersonaSwitcher';
import { PoliciesToConfirm } from '@/components/policies/PoliciesToConfirm';
import { Tour } from '@/components/tour/Tour';
import { PERSONA_LABEL } from '@/lib/persona';
import { isPlatformAdmin } from '@/lib/platform';
import { can, mayGiveRole } from '@/lib/rbac';
import { getActiveSession, ORGANISATION_COOKIE } from '@/lib/session';
import { offerTour, tourRequested, tourSteps } from '@/lib/tour/steps';
import { TRIAL_REFUSAL } from '@/lib/trial';
import { listMembers } from '@/services/access';
import { guidanceFor, type Guidance } from '@/services/guidance';
import { programmeScope } from '@/services/programme-scope';
import { tourStateFor } from '@/services/tour';

/**
 * One home, four arrangements.
 *
 * Which one somebody lands on is decided by their persona, which changes what
 * is shown first and in whose words — never what they may reach. Every link
 * here comes from a capability check, and every page behind one checks again.
 */
export default async function Home({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');

  const { persona } = active;

  // Above the persona views rather than inside one: somebody finding their
  // feet needs the order of the work before they need their own slice of it.
  // Worked out once, for the guide and the home below it.
  const [scope, tour, params] = await Promise.all([
    programmeScope(active.membership.organisationId),
    tourStateFor(active.userId),
    searchParams
  ]);
  const guidance = await guidanceFor({
    organisationId: active.membership.organisationId,
    chosen: active.membership.guidance ?? null,
    scope,
    viewer: { userId: active.userId, grants: active.membership.grants }
  });
  // No first name here. The name field holds whatever an administrator typed —
  // often a job title — and "Here is what needs you, Engineering" is worse than
  // no greeting at all. Their name is already in the heading above.
  const greeting =
    persona === 'product' || persona === 'engineering'
      ? 'Here is what needs you.'
      : PERSONA_LABEL[persona];

  return (
    <main className="mx-auto max-w-4xl space-y-10 px-6 py-12">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-ink-soft">
            {active.membership.organisationName}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {active.name ?? active.email}
          </h1>
          <p className="mt-0.5 text-sm text-ink-soft">{greeting}</p>
        </div>
        <form
          action={async () => {
            'use server';
            // The next person to sign in on this browser starts from their own default.
            (await cookies()).delete(ORGANISATION_COOKIE);
            await signOut({ redirectTo: '/sign-in' });
          }}
        >
          <button
            type="submit"
            className="rounded border border-line px-3 py-1.5 text-sm hover:border-brand focus-visible:outline-2 focus-visible:outline-brand"
          >
            Sign out
          </button>
        </form>
      </header>

      {/* Offered once, above the guide it points at first, and started
          straight away from the replay links in Help and the profile page. */}
      <Tour
        steps={tourSteps(scope)}
        offer={offerTour(tour)}
        start={tourRequested(params.tour)}
      />

      <PoliciesToConfirm
        organisationId={active.membership.organisationId}
        userId={active.userId}
      />

      <Guide
        guidance={guidance}
        askInstead={await askInstead(active, guidance)}
      />

      {persona === 'privacy_governance' ? (
        <PrivacyHome
          active={active}
          scope={scope}
        />
      ) : null}
      {persona === 'ai_governance' ? (
        <AiHome
          active={active}
          scope={scope}
        />
      ) : null}
      {persona === 'engineering' ? <EngineeringHome active={active} /> : null}
      {persona === 'product' ? <ProductHome active={active} /> : null}

      {persona === 'engineering' || persona === 'product' ? (
        <QuickLinks
          active={active}
          scope={scope}
        />
      ) : null}

      <PersonaSwitcher current={persona} />
    </main>
  );
}

/**
 * Who to ask, by step id, for the steps whose screen this person may not
 * use. Giving people roles is an owner's, or a lead's for their own team, so
 * a step that needs it, or needs a role given that this person may not give,
 * names the owners, who can give every role, instead of linking to a page
 * that refuses.
 */
async function askInstead(
  active: NonNullable<Awaited<ReturnType<typeof getActiveSession>>>,
  guidance: Guidance
): Promise<Partial<Record<string, string>>> {
  const grants = active.membership.grants;
  const refused =
    guidance.mode === 'off'
      ? []
      : guidance.steps.filter(
          (s) =>
            s.needs === 'role.grant' &&
            (!can(grants, 'role.grant') ||
              (s.gives !== undefined && !mayGiveRole(grants, s.gives, null)))
        );
  if (refused.length === 0) return {};
  const ask = (text: string) =>
    Object.fromEntries(refused.map((s) => [s.id, text]));
  if (active.membership.trial) return ask(TRIAL_REFUSAL['role.grant']);
  const who = (await listMembers(active.membership.organisationId))
    .filter(
      // Waivern's administrators may hold a role here to help, but the
      // organisation's own access is not theirs to decide.
      (m) =>
        m.isActive &&
        !isPlatformAdmin(m.email) &&
        m.roles.some((r) => r.role === 'owner')
    )
    .map((m) => m.name ?? m.email);
  return ask(
    who.length
      ? `Only an owner can give every role; a privacy or AI governance lead gives their own team's. Ask ${listed(who)} to do this, or to give you a role that can.`
      : 'Nobody here can give people roles. Ask Waivern to help.'
  );
}

const listed = (names: string[]) =>
  names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
