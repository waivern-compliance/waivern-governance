'use client';

import { useRefusableAction } from '@/lib/use-refusable-action';

import type { AdminResult } from '../actions';
import {
  confirmCompetenceLevelAction,
  setCompetenceLevelAction
} from './actions';

/**
 * Success leaves the page, which then says what changed; only a refusal comes
 * back here. `keep` confirms the level the organisation is already at, refused
 * if it has moved since the page was loaded.
 */
export function ConfirmLevel({
  to,
  label,
  keep = false
}: {
  to: string;
  label: string;
  keep?: boolean;
}) {
  const confirm = useRefusableAction<AdminResult>(
    (keep ? confirmCompetenceLevelAction : setCompetenceLevelAction).bind(
      null,
      to
    )
  );
  return (
    <div className="space-y-2">
      <form {...confirm.formProps}>
        <button
          type="submit"
          disabled={confirm.pending}
          className="rounded border border-brand bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          {confirm.pending
            ? 'Saving…'
            : keep
              ? `Keep ${label}`
              : `Move to ${label}`}
        </button>
      </form>
      {confirm.result ? (
        <p
          role="alert"
          className="text-sm text-red-800"
        >
          {confirm.result.message}
        </p>
      ) : null}
    </div>
  );
}
