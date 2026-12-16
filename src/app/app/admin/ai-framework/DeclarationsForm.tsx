'use client';

import { useRefusableAction } from '@/lib/use-refusable-action';

import type { AdminResult } from '../actions';
import { setEscalationDeclarationsAction } from './actions';

/** What the organisation says about itself that Govern cannot see in its records. */
export function DeclarationsForm({
  options
}: {
  options: ReadonlyArray<{ value: string; label: string; checked: boolean }>;
}) {
  const save = useRefusableAction<AdminResult>(
    setEscalationDeclarationsAction,
    { resetOnSuccess: false }
  );
  return (
    <form
      {...save.formProps}
      className="space-y-3"
    >
      <fieldset className="space-y-2">
        <legend className="sr-only">
          What is true of the organisation today
        </legend>
        {options.map((o) => (
          <label
            key={o.value}
            className="flex gap-3 text-sm"
          >
            <input
              type="checkbox"
              name="declared"
              value={o.value}
              defaultChecked={o.checked}
              className="mt-1"
            />
            <span>{o.label}</span>
          </label>
        ))}
      </fieldset>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={save.pending}
          className="rounded border border-line bg-surface px-4 py-2 text-sm hover:border-brand disabled:opacity-50"
        >
          {save.pending ? 'Saving…' : 'Save answers'}
        </button>
        {save.result ? (
          <p
            role="status"
            className="text-sm text-ink-soft"
          >
            {save.result.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
