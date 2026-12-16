'use client';

import { useRefusableAction } from '@/lib/use-refusable-action';

import { setTargetsForLevelAction, type ProfileResult } from './actions';

/** Sets the level's suggested targets where none is set; never overwrites one. */
export function TargetsForLevel({ level }: { level: string }) {
  const run = useRefusableAction<ProfileResult>(
    (prev: ProfileResult) => setTargetsForLevelAction(prev),
    { resetOnSuccess: false }
  );
  return (
    <form
      {...run.formProps}
      className="flex flex-wrap items-center gap-3"
    >
      <button
        type="submit"
        disabled={run.pending}
        className="rounded border border-line bg-surface px-3 py-1.5 text-sm hover:border-brand disabled:opacity-50"
      >
        {run.pending ? 'Setting…' : `Set targets for ${level}`}
      </button>
      {run.result ? (
        <span
          role="status"
          className="text-sm text-ink-soft"
        >
          {run.result.message}
        </span>
      ) : null}
    </form>
  );
}
