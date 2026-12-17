'use client';

import { ROLE_BLURB, ROLE_LABEL, ROLES, type AppRole } from '@/lib/rbac';
import { useRefusableAction } from '@/lib/use-refusable-action';

import {
  grantOwnRoleAction,
  revokeOwnRoleAction,
  type DecisionResult
} from './actions';

function Result({ result }: { result: DecisionResult }) {
  return result ? (
    <p
      role={result.ok ? 'status' : 'alert'}
      className={`text-xs ${result.ok ? 'text-emerald-800' : 'text-red-800'}`}
    >
      {result.message}
    </p>
  ) : null;
}

/** The roles you hold in one organisation, and the form that adds one. */
export function OwnAccess({
  organisationId,
  organisationName,
  roles
}: {
  organisationId: string;
  organisationName: string;
  roles: ReadonlyArray<{
    id: string;
    role: AppRole;
    entityName: string | null;
  }>;
}) {
  const grant = useRefusableAction<DecisionResult>(
    grantOwnRoleAction.bind(null, organisationId),
    { resetOnSuccess: false }
  );
  return (
    <div className="mt-3 space-y-3">
      {roles.length ? (
        <ul className="space-y-2">
          {roles.map((r) => (
            <OwnRole
              key={r.id}
              organisationId={organisationId}
              organisationName={organisationName}
              {...r}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-soft">You hold no role here.</p>
      )}
      <form
        {...grant.formProps}
        className="flex flex-wrap items-end gap-2"
      >
        <label className="space-y-1 text-xs">
          <span className="block text-ink-soft">Give yourself</span>
          <select
            name="role"
            defaultValue="owner"
            className="rounded border border-line bg-surface px-2 py-1 text-sm"
          >
            {ROLES.map((role) => (
              <option
                key={role}
                value={role}
                title={ROLE_BLURB[role]}
              >
                {ROLE_LABEL[role]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={grant.pending}
          aria-label={`Give yourself this role in ${organisationName}`}
          className="rounded border border-brand bg-brand px-3 py-1 text-xs text-white hover:opacity-90 focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50"
        >
          {grant.pending ? 'Saving…' : 'Add role'}
        </button>
      </form>
      <Result result={grant.result} />
    </div>
  );
}

function OwnRole({
  organisationId,
  organisationName,
  id,
  role,
  entityName
}: {
  organisationId: string;
  organisationName: string;
  id: string;
  role: AppRole;
  entityName: string | null;
}) {
  const revoke = useRefusableAction<DecisionResult>(
    revokeOwnRoleAction.bind(null, organisationId, id),
    { resetOnSuccess: false }
  );
  return (
    <li className="space-y-1">
      <form
        {...revoke.formProps}
        className="flex flex-wrap items-center justify-between gap-2 text-sm"
      >
        <span>
          {ROLE_LABEL[role]}
          <span className="text-ink-soft">
            {entityName ? ` · ${entityName} only` : ' · whole organisation'}
          </span>
        </span>
        <button
          type="submit"
          disabled={revoke.pending}
          aria-label={`Remove ${ROLE_LABEL[role]} in ${organisationName}`}
          className="rounded border border-line bg-surface px-3 py-1 text-xs hover:border-red-700 focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50"
        >
          {revoke.pending ? 'Removing…' : 'Remove'}
        </button>
      </form>
      <Result result={revoke.result} />
    </li>
  );
}
