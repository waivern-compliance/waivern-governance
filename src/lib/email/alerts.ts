/**
 * The kinds of alert email, and who decides whether each is sent. Kept apart
 * from sending, with nothing to import, so the profile form can show them.
 */

/**
 * Who chooses what. Most alerts are each person's to switch on or off; a few
 * are always sent to anybody who has email on, because missing one is a
 * failure somebody outside the organisation would hold it to.
 */
export type AlertGroup = 'work' | 'discussion' | 'risk' | 'ai' | 'access';

export const ALERT_GROUP_LABEL: Record<AlertGroup, string> = {
  work: 'Your work',
  discussion: 'Discussion',
  risk: 'Decisions and risk',
  ai: 'AI systems and integrations',
  access: 'Your access and the organisation'
};

type Alert = {
  label: string;
  group: AlertGroup;
  /** Sent unless the person turns it off. A noisy alert starts off instead. */
  byDefault: boolean;
  /** Always sent while the person has email on; not theirs to turn off alone. */
  locked?: true;
};

/** Every kind of notification that is emailed: what it is called, and who decides. */
export const ALERTS = {
  'task.raised': { label: 'New work for you', group: 'work', byDefault: true },
  'task.due_soon': {
    label: 'Work due soon, when a quarter of its time is left',
    group: 'work',
    byDefault: true
  },
  'task.sla_breached': {
    label: 'Overdue work',
    group: 'work',
    byDefault: true
  },
  'work.handed_over': {
    label: 'Work handed to you from somebody else',
    group: 'work',
    byDefault: true
  },
  mention: { label: 'Mentions', group: 'discussion', byDefault: true },
  'comment.on_owned': {
    label: 'Comments on records you own, where you are not mentioned',
    group: 'discussion',
    byDefault: false
  },
  'assessment.decided': {
    label: 'Decisions on your assessments, including those sent back',
    group: 'risk',
    byDefault: true
  },
  'risk.outside_appetite': {
    label: 'Your risks moving outside appetite',
    group: 'risk',
    byDefault: true
  },
  'risk_appetite.proposed': {
    label: 'Risk appetite waiting for your sign-off',
    group: 'risk',
    byDefault: true
  },
  'risk_appetite.decided': {
    label: 'Decisions on risk appetite you proposed',
    group: 'risk',
    byDefault: true
  },
  'ai_system.proposed': {
    label:
      'AI systems proposed through an integration, such as the Waivern Portal',
    group: 'ai',
    byDefault: true
  },
  'webhook.abandoned': {
    label: 'Webhook deliveries given up after every retry',
    group: 'ai',
    byDefault: true
  },
  'access.changed': {
    label: 'A role given to you or taken away',
    group: 'access',
    byDefault: true
  },
  'organisation.exported': {
    label: "Exports of all the organisation's data",
    group: 'access',
    byDefault: true,
    locked: true
  },
  'entity.deleted': {
    label: 'Legal entities deleted',
    group: 'access',
    byDefault: true,
    locked: true
  }
} as const satisfies Record<string, Alert>;

export type AlertKind = keyof typeof ALERTS;

export function isAlertKind(kind: string): kind is AlertKind {
  return kind in ALERTS;
}

/** The kinds a person may switch on or off themselves. */
export const CHOOSABLE_KINDS = (Object.keys(ALERTS) as AlertKind[]).filter(
  (k) => !('locked' in ALERTS[k])
);

/**
 * Tasks whose deadline is set by law rather than by a service level somebody
 * chose: the seventy-two hours to report a breach, the month to answer a data
 * subject, a complaint's acknowledgement, the twenty working days under FOI.
 * Their alerts are sent whatever the person chose for work in general, so
 * nobody can quietly drop the one reminder a regulator would ask about.
 */
export const STATUTORY_TASK_TYPES: ReadonlySet<string> = new Set([
  'breach_deadline',
  'dsr_deadline',
  'complaint_deadline',
  'foi_deadline'
]);

const TASK_ALERTS: ReadonlySet<string> = new Set([
  'task.raised',
  'task.due_soon',
  'task.sla_breached'
]);

/** A person's own choices, by kind: only the kinds they have changed. */
export type AlertChoices = Partial<Record<AlertKind, boolean>>;

/**
 * Whether somebody with email on is sent an alert of this kind, about a task
 * of this type where it is about one.
 */
export function wantsAlert(
  choices: AlertChoices,
  kind: AlertKind,
  taskType?: string | null
): boolean {
  const alert: Alert = ALERTS[kind];
  if (alert.locked) return true;
  if (taskType && TASK_ALERTS.has(kind) && STATUTORY_TASK_TYPES.has(taskType))
    return true;
  return choices[kind] ?? alert.byDefault;
}
