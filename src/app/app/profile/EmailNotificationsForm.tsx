'use client';

import { useRefusableAction } from '@/lib/use-refusable-action';

import { setEmailNotificationsAction, type ProfileResult } from './actions';

/**
 * The opt-in. Off unless the person turns it on. Always theirs to set, even
 * where nothing can be sent yet: the choice is kept, and honoured once the
 * deployment, or Waivern for their legal entity, switches email on.
 */
export function EmailNotificationsForm({ on }: { on: boolean }) {
  const save = useRefusableAction<ProfileResult>(setEmailNotificationsAction, {
    resetOnSuccess: false
  });
  return (
    <form
      {...save.formProps}
      className="space-y-3"
    >
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="emailNotifications"
          defaultChecked={on}
          aria-describedby="email-notifications-help"
          className="mt-0.5 accent-brand"
        />
        <span>Email me alerts and actions</span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={save.pending}
          className="rounded border border-line bg-surface px-3 py-1.5 text-xs hover:border-brand focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50"
        >
          {save.pending ? 'Saving…' : 'Save'}
        </button>
        {save.result ? (
          <p
            role={save.result.ok ? 'status' : 'alert'}
            className={`text-xs ${save.result.ok ? 'text-emerald-800' : 'text-red-800'}`}
          >
            {save.result.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
