import Link from 'next/link';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';

import { HelpLink } from '@/components/help/HelpLink';
import { InlineSelectForm } from '@/components/InlineSelectForm';
import { NotPermitted } from '@/components/NotPermitted';
import { db, scoped } from '@/db/client';
import { entities } from '@/db/schema';
import { PERSONA_LABEL, PERSONAS } from '@/lib/persona';
import {
  can,
  capabilitiesFor,
  givableRoles,
  givingEntityIds,
  mayGiveRole,
  ROLE_BLURB
} from '@/lib/rbac';
import { getActiveSession } from '@/lib/session';
import { listMembers } from '@/services/access';
import { candidatesFor, holdingsOf } from '@/services/handover';

import { setActiveAction, setPersonaAction } from '../actions';
import { Handover } from './Handover';
import { InviteForm } from './InviteForm';
import { PersonRoles, type Giving } from './PersonRoles';

// Shared with the approval-workflow screen, where the same descriptions decide
// which role a gate is handed to. Two copies would eventually disagree about
// what a role means, in the two places it matters most.
const ROLE_NOTE = ROLE_BLURB;

const PERSONA_OPTIONS = [
  { value: '', label: 'Not set' },
  ...PERSONAS.map((p) => ({ value: p, label: PERSONA_LABEL[p] }))
];

export default async function PeoplePage() {
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');

  const grants = active.membership.grants;
  if (!can(grants, 'role.grant')) {
    return (
      <NotPermitted
        what="Managing who may use this"
        organisationName={active.membership.organisationName}
      />
    );
  }

  const org = active.membership.organisationId;
  const [members, orgEntities] = await Promise.all([
    listMembers(org),
    scoped(org, () =>
      db.select().from(entities).where(eq(entities.organisationId, org))
    )
  ]);

  // A lead gives their own team's roles, and only where their own grant
  // reaches; suspending, handing over and the home page are for whoever
  // manages people.
  const managesPeople = can(grants, 'member.manage');
  const givingIds = givingEntityIds(grants);
  const giving: Giving = {
    roles: givableRoles(grants),
    entities: orgEntities.filter(
      (e) => givingIds === null || givingIds.includes(e.id)
    ),
    wholeOrganisation: givingIds === null
  };

  // What each person is holding. Approvals are decided by role and move with
  // it, so they are not here — but a task assigned to somebody, and a record
  // they own, do not move when their access is withdrawn. They just stop
  // happening, and a suspended owner still satisfies "this has an owner".
  // Read only for whoever can hand work over: a lead sees no hand-over.
  const holdings = new Map(
    managesPeople
      ? await Promise.all(
          members.map(
            async (m) => [m.userId, await holdingsOf(org, m.userId)] as const
          )
        )
      : []
  );
  const candidates = managesPeople ? await candidatesFor(org) : [];

  const owners = members.filter(
    (m) => m.isActive && m.roles.some((r) => r.role === 'owner')
  ).length;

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
          People and access
        </h1>
        <p className="max-w-prose text-sm text-ink-soft">
          Who may sign in, and as what. Every change here is written to the
          audit log - granting the power to approve is as much a governance
          event as an approval.
        </p>
      </header>

      <HelpLink topic="managing-people" />

      <InviteForm
        roles={giving.roles}
        roleNotes={ROLE_NOTE}
        entities={giving.entities}
        wholeOrganisation={giving.wholeOrganisation}
        showPersona={managesPeople}
      />

      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold">{members.length} people</h2>
          <span className="font-mono text-[11px] text-ink-soft">
            {owners} active owner{owners === 1 ? '' : 's'}
          </span>
        </div>

        <ul className="divide-y divide-line overflow-hidden rounded border border-line bg-surface">
          {members.map((m) => (
            <li
              key={m.membershipId}
              className="space-y-2.5 px-4 py-3.5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="flex flex-wrap items-baseline gap-2">
                  <span className="font-medium">{m.name ?? m.email}</span>
                  {m.name ? (
                    <span className="font-mono text-[11px] text-ink-soft">
                      {m.email}
                    </span>
                  ) : null}
                  {m.userId === active.userId ? (
                    <span className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-ink-soft">
                      you
                    </span>
                  ) : null}
                </span>
                <span className="font-mono text-[11px] text-ink-soft">
                  {m.isActive ? 'active' : 'suspended'}
                  {m.lastSeenAt
                    ? ` · last seen ${m.lastSeenAt.toISOString().slice(0, 10)}`
                    : ' · never signed in'}
                </span>
              </div>

              {managesPeople &&
              !m.isActive &&
              (holdings.get(m.userId)?.total ?? 0) > 0 ? (
                <p className="rounded border border-amber-700 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Suspended, but still holds open work. Withdrawing access does
                  not move it, and a record owned by a suspended person still
                  counts as owned - so nothing reports this as a gap. Hand it
                  over below.
                </p>
              ) : null}

              {managesPeople ? (
                <Handover
                  userId={m.userId}
                  email={m.email}
                  holding={holdings.get(m.userId)!}
                  candidates={candidates.filter((c) => c.id !== m.userId)}
                />
              ) : null}

              <PersonRoles
                email={m.email}
                name={m.name ?? m.email}
                isYou={m.userId === active.userId}
                isActive={m.isActive}
                mayReinstate={managesPeople}
                roles={m.roles}
                giving={giving}
                removable={m.roles
                  .filter((r) => mayGiveRole(grants, r.role, r.entityId))
                  .map((r) => r.id)}
                givesRoles={m.roles
                  .filter((r) => capabilitiesFor(r.role).includes('role.grant'))
                  .map((r) => r.id)}
                mayAlsoLead={
                  m.roles.some((r) => r.role === 'owner') &&
                  !m.roles.some(
                    (r) =>
                      r.role === 'privacy_admin' ||
                      r.role === 'ai_governance_lead'
                  ) &&
                  // Only to somebody who may give either lead role: an owner.
                  giving.roles.includes('privacy_admin') &&
                  giving.roles.includes('ai_governance_lead')
                }
                lastOwnerRole={
                  owners === 1 && m.isActive
                    ? (m.roles.find((r) => r.role === 'owner')?.id ?? null)
                    : null
                }
              />

              {managesPeople ? (
                <div className="flex flex-wrap items-center gap-3">
                  <InlineSelectForm
                    action={setPersonaAction.bind(null, m.membershipId)}
                    name="persona"
                    label="Home page arranged for"
                    value={m.persona ?? ''}
                    options={PERSONA_OPTIONS}
                    submitLabel="Set"
                    look="compact"
                  />

                  {/* An owner is suspended or reinstated by somebody who
                      may make an owner, which a privacy administrator may not. */}
                  {m.roles.some((r) => r.role === 'owner') &&
                  !giving.roles.includes('owner') ? null : (
                    <form
                      action={setActiveAction.bind(
                        null,
                        m.membershipId,
                        !m.isActive
                      )}
                    >
                      <button
                        type="submit"
                        className="rounded border border-line px-2 py-1 text-xs hover:bg-ground focus-visible:outline-2 focus-visible:outline-brand"
                      >
                        {m.isActive ? 'Suspend' : 'Reinstate'}
                      </button>
                    </form>
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>

        <p className="max-w-prose text-xs text-ink-soft">
          The last active owner cannot be suspended or have that role removed -
          an organisation that locks itself out needs a database console to get
          back in. Removing a role asks first. Owners give any role; a privacy
          administrator gives the privacy roles and an AI governance lead the AI
          roles. An owner may also hold a lead role, to be the privacy or AI
          lead. Home page arranged for changes what somebody is shown first,
          never what they may do: that is their roles.
        </p>
      </section>
    </main>
  );
}
