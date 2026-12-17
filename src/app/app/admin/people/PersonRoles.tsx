'use client';

import { useActionState, useEffect, useRef, useState } from 'react';

import { ROLE_BLURB, ROLE_LABEL, type AppRole } from '@/lib/rbac';

import { inviteAction, revokeRoleAction, type AdminResult } from '../actions';

/**
 * What the person looking may give: which roles, and where. A lead gives
 * their own team's roles only, and a grant confined to some entities gives
 * on those alone.
 */
export type Giving = {
  roles: readonly AppRole[];
  entities: ReadonlyArray<{ id: string; name: string }>;
  wholeOrganisation: boolean;
};

type Held = {
  id: string;
  role: AppRole;
  entityName: string | null;
};

/**
 * One person's roles, each removable, and a form that adds another.
 *
 * Removing asks first: a role is gone with one click otherwise, and somebody
 * who removes their own owner role cannot put it back. The last active
 * owner's role is refused by the service, so it is not offered at all, and
 * nor is a role the person looking may not give. Adding goes through the same
 * invitation as the form above, so a role given here and one given there
 * cannot differ.
 */
export function PersonRoles({
  email,
  name,
  isYou,
  isActive,
  mayReinstate,
  roles,
  giving,
  removable,
  givesRoles,
  lastOwnerRole,
  mayAlsoLead
}: {
  email: string;
  name: string;
  isYou: boolean;
  isActive: boolean;
  /** Whether the person looking may reinstate somebody suspended. */
  mayReinstate: boolean;
  roles: readonly Held[];
  giving: Giving;
  /** This person's roles that the person looking may remove. */
  removable: readonly string[];
  /** This person's roles that let them give roles. */
  givesRoles: readonly string[];
  /** Their owner role, when it is the organisation's last active one. */
  lastOwnerRole: string | null;
  /** An owner who is not also a lead, shown that they may be one. */
  mayAlsoLead: boolean;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-ink-soft">Roles:</span>
        {roles.map((r) => (
          <HeldRole
            key={r.id}
            held={r}
            name={name}
            removable={removable.includes(r.id)}
            losesGiving={
              isYou && givesRoles.includes(r.id) && givesRoles.length === 1
            }
            lastOwner={r.id === lastOwnerRole}
          />
        ))}
        {roles.length === 0 ? (
          <span className="font-mono text-[11px] text-amber-900">
            none - they can sign in and see nothing
          </span>
        ) : null}
      </div>
      {isActive ? (
        <AddRole
          email={email}
          name={name}
          giving={giving}
          held={roles.map((r) => r.role)}
        />
      ) : (
        // Giving a suspended person a role would reinstate them too, as an
        // invitation does; that is Reinstate's job, said as such.
        <p className="text-xs text-ink-soft">
          {mayReinstate
            ? 'Suspended. Reinstate them below before adding a role.'
            : 'Suspended. Somebody who manages people, such as an owner, has to reinstate them before they can be given a role.'}
        </p>
      )}
      {isActive && mayAlsoLead ? (
        // An owner may approve anything already, but the lead's own work -
        // the AI owner's step, the reviews routed to a lead - goes to whoever
        // holds the lead role. In a small organisation that is often the owner.
        <p className="text-xs text-ink-soft">
          An owner can also be the privacy or AI governance lead: add Privacy
          administrator or AI governance lead above, so the lead&apos;s work
          comes to them and they are named as the lead.
        </p>
      ) : null}
    </div>
  );
}

function HeldRole({
  held,
  name,
  removable,
  losesGiving,
  lastOwner
}: {
  held: Held;
  name: string;
  removable: boolean;
  losesGiving: boolean;
  lastOwner: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  // Opening and closing the question swaps one button for another; without
  // this, focus falls to the page and a keyboard user starts again from the top.
  const toggled = useRef(false);
  const open = useRef<HTMLButtonElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!toggled.current) return;
    (confirming ? keep : open).current?.focus();
  }, [confirming]);
  const ask = (value: boolean) => () => {
    toggled.current = true;
    setConfirming(value);
  };
  const label = `${ROLE_LABEL[held.role]}${held.entityName ? ` · ${held.entityName}` : ''}`;
  if (!removable)
    return (
      <span className="rounded border border-line bg-ground px-2 py-0.5 font-mono text-[11px]">
        {label}
      </span>
    );
  if (!confirming)
    return (
      <span className="inline-flex items-center rounded border border-line bg-ground font-mono text-[11px]">
        <span className="px-2 py-0.5">{label}</span>
        <button
          ref={open}
          type="button"
          onClick={ask(true)}
          aria-label={`Remove ${label} from ${name}`}
          className="border-l border-line px-1.5 py-0.5 text-ink-soft hover:text-red-900 focus-visible:outline-2 focus-visible:outline-brand"
        >
          ×
        </button>
      </span>
    );
  if (lastOwner)
    return (
      <span className="inline-flex flex-wrap items-center gap-2 rounded border border-amber-700 bg-amber-50 px-2 py-1 text-xs text-amber-900">
        <span>
          {name} is the last active owner, so this cannot be removed. Make
          somebody else an owner first.
        </span>
        <button
          ref={keep}
          type="button"
          onClick={ask(false)}
          className="rounded border border-line bg-surface px-2 py-0.5 text-ink hover:bg-ground focus-visible:outline-2 focus-visible:outline-brand"
        >
          Close
        </button>
      </span>
    );
  return (
    <form
      action={revokeRoleAction.bind(null, held.id)}
      className="inline-flex flex-wrap items-center gap-2 rounded border border-red-700 bg-red-50 px-2 py-1 text-xs text-red-900"
    >
      <span>
        Remove {label} from {name}?
        {losesGiving
          ? ' You will no longer be able to give roles here, or give it back to yourself.'
          : ''}
      </span>
      <button
        type="submit"
        className="rounded border border-red-700 bg-surface px-2 py-0.5 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-brand"
      >
        Remove
      </button>
      <button
        ref={keep}
        type="button"
        onClick={ask(false)}
        className="rounded border border-line bg-surface px-2 py-0.5 text-ink hover:bg-ground focus-visible:outline-2 focus-visible:outline-brand"
      >
        Keep
      </button>
    </form>
  );
}

function AddRole({
  email,
  name,
  giving,
  held
}: {
  email: string;
  name: string;
  giving: Giving;
  held: readonly AppRole[];
}) {
  const [result, action, pending] = useActionState<AdminResult, FormData>(
    inviteAction,
    null
  );
  // The role last asked for: saying it was added stops being true once it is
  // removed again, so the message goes with it.
  const [asked, setAsked] = useState<AppRole | null>(null);
  const shown =
    result && (!result.ok || (asked !== null && held.includes(asked)))
      ? result
      : null;
  return (
    <form
      action={(formData) => {
        setAsked(formData.get('role') as AppRole);
        action(formData);
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <input
        type="hidden"
        name="email"
        value={email}
      />
      <label className="flex items-center gap-1.5 text-xs text-ink-soft">
        Add a role
        <select
          name="role"
          required
          defaultValue=""
          aria-label={`Role to add for ${name}`}
          className="rounded border border-line bg-ground px-2 py-1 text-xs text-ink"
        >
          <option
            value=""
            disabled
          >
            Choose a role
          </option>
          {giving.roles.map((r) => (
            <option
              key={r}
              value={r}
              title={ROLE_BLURB[r]}
            >
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
      </label>
      {/* Asked only when there is a choice to make; somebody whose own role
          reaches some entities alone always says which. */}
      {!giving.wholeOrganisation || giving.entities.length > 1 ? (
        <select
          name="entityId"
          defaultValue={giving.wholeOrganisation ? '' : giving.entities[0]?.id}
          aria-label={`Where the role applies for ${name}`}
          className="rounded border border-line bg-ground px-2 py-1 text-xs"
        >
          {giving.wholeOrganisation ? (
            <option value="">Whole organisation</option>
          ) : null}
          {giving.entities.map((e) => (
            <option
              key={e.id}
              value={e.id}
            >
              {e.name} only
            </option>
          ))}
        </select>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-line px-2 py-1 text-xs hover:border-brand disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-brand"
      >
        {pending ? 'Adding…' : 'Add'}
      </button>
      {shown ? (
        <span
          role={shown.ok ? 'status' : 'alert'}
          className={`text-xs ${shown.ok ? 'text-emerald-800' : 'text-red-800'}`}
        >
          {shown.message}
        </span>
      ) : null}
    </form>
  );
}
