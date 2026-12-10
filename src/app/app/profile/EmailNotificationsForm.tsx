'use client';

import {
  ALERT_GROUP_LABEL,
  ALERTS,
  type AlertChoices,
  type AlertGroup,
  type AlertKind
} from '@/lib/email/alerts';
import { useRefusableAction } from '@/lib/use-refusable-action';

import { setEmailNotificationsAction, type ProfileResult } from './actions';

const GROUPS = Object.keys(ALERT_GROUP_LABEL) as AlertGroup[];
const KINDS = Object.keys(ALERTS) as AlertKind[];

/**
 * The opt-in, and which kinds of alert it covers. Off unless the person turns
 * it on. Always theirs to set, even where nothing can be sent yet: the choice
 * is kept, and honoured once the deployment, or Waivern for their legal
 * entity, switches email on.
 */
export function EmailNotificationsForm({
  on,
  choices
}: {
  on: boolean;
  choices: AlertChoices;
}) {
  const save = useRefusableAction<ProfileResult>(setEmailNotificationsAction, {
    resetOnSuccess: false
  });
  return (
    <form
      {...save.formProps}
      className="space-y-4"
    >
      <label className="flex items-start gap-3 text-sm font-medium">
        <input
          type="checkbox"
          name="emailNotifications"
          defaultChecked={on}
          aria-describedby="email-notifications-help"
          className="mt-0.5 accent-brand"
        />
        <span>Email me alerts and actions</span>
      </label>

      <div className="space-y-3 border-l border-line pl-4">
        <p className="text-xs text-ink-soft">
          Which alerts, while email is on. Alerts about a statutory deadline (a
          breach report, a request from a data subject, a complaint, a freedom
          of information request) are always sent, whatever you choose for work
          in general.
        </p>
        {GROUPS.map((group) => (
          <fieldset
            key={group}
            className="space-y-1"
          >
            <legend className="text-xs font-semibold text-ink-soft">
              {ALERT_GROUP_LABEL[group]}
            </legend>
            {KINDS.filter((k) => ALERTS[k].group === group).map((kind) => {
              const alert = ALERTS[kind];
              const locked = 'locked' in alert;
              return (
                <label
                  key={kind}
                  className="flex items-start gap-3 text-sm"
                >
                  <input
                    type="checkbox"
                    name="alert"
                    value={kind}
                    defaultChecked={
                      locked || (choices[kind] ?? alert.byDefault)
                    }
                    disabled={locked}
                    className="mt-0.5 accent-brand"
                  />
                  <span>
                    {alert.label}
                    {locked ? (
                      <span className="text-ink-soft">
                        {' '}
                        - always sent to owners while email is on
                      </span>
                    ) : null}
                  </span>
                </label>
              );
            })}
          </fieldset>
        ))}
      </div>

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
