'use client';

import { useRefusableAction } from '@/lib/use-refusable-action';

import { setEntityEmailAction, type DecisionResult } from './actions';

/** One legal entity's email authorisation, and the button that changes it. */
export function EntityEmail({
  entityId,
  entityName,
  authorised
}: {
  entityId: string;
  entityName: string;
  authorised: boolean;
}) {
  const change = useRefusableAction<DecisionResult>(
    setEntityEmailAction.bind(null, entityId, !authorised),
    { resetOnSuccess: false }
  );
  return (
    <div className="space-y-1">
      <form {...change.formProps}>
        <button
          type="submit"
          disabled={change.pending}
          aria-label={`${authorised ? 'Switch email off' : 'Switch email on'} for ${entityName}`}
          className={`rounded border px-3 py-1 text-xs focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50 ${
            authorised
              ? 'border-line bg-surface hover:border-red-700'
              : 'border-brand bg-brand text-white hover:opacity-90'
          }`}
        >
          {change.pending
            ? 'Saving…'
            : authorised
              ? 'Switch email off'
              : 'Switch email on'}
        </button>
      </form>
      {change.result ? (
        <p
          role={change.result.ok ? 'status' : 'alert'}
          className={`text-xs ${change.result.ok ? 'text-emerald-800' : 'text-red-800'}`}
        >
          {change.result.message}
        </p>
      ) : null}
    </div>
  );
}
