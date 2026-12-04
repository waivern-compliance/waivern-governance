import { appUrl } from '@/lib/app-url';
import { waivernHosted } from '@/lib/hosting';
import { PRODUCT_NAME } from '@/lib/product';

import { transportConfig, type Email, type EmailConfig } from './resend';

/**
 * Alert and action emails to an organisation's own people: a task that names
 * them or their role, work of theirs gone overdue, a mention, a decision on an
 * assessment they own.
 *
 * Sent only when all of these hold:
 *
 * 1. the deployment has switched member email on, with `NOTIFICATION_EMAILS`
 *    set to "true" (and a Resend key and sender to send with);
 * 2. where Waivern runs the service (`WAIVERN_HOSTED`), as it does the shared
 *    hosted one, Waivern has authorised the legal entity the notice is about
 *    (`entity_email_authorisation`), from the platform page. A copy run by
 *    anybody else needs no such step: whoever runs it decides for everybody
 *    on it, with `NOTIFICATION_EMAILS`; and
 * 3. the person has turned it on in their profile. It starts off.
 *
 * What an email says is kept short on purpose. It names the work and links to
 * it; it does not carry a task's description or a comment's words, so records
 * stay in the tool rather than being copied into mailboxes and a mail
 * provider's logs.
 */

export type MemberEmailState =
  /** `NOTIFICATION_EMAILS` is not "true". */
  | 'off'
  /** Switched on, but there is no Resend key or sender to send with. */
  | 'not_configured'
  | 'on';

type Env = Record<string, string | undefined>;

/**
 * Whether `NOTIFICATION_EMAILS` says "true". Quotes, spaces and capitals are
 * forgiven: a hosting dashboard's value field keeps `"true"` or `True` exactly
 * as typed, and an operator who has plainly meant yes should not be left
 * wondering why nothing is sent.
 */
export function notificationEmailsOn(env: Env = process.env): boolean {
  return (
    (env.NOTIFICATION_EMAILS ?? '')
      .trim()
      .replace(/^(['"])(.*)\1$/, '$2')
      .trim()
      .toLowerCase() === 'true'
  );
}

/**
 * Why member email is off, for the platform page: the setting missing, or
 * what it holds instead. The value is a switch, not a secret, and seeing it
 * exactly, quotes and spaces included, is what tells an operator what to fix.
 */
export function notificationEmailsProblem(env: Env = process.env): string {
  const raw = env.NOTIFICATION_EMAILS;
  return raw === undefined
    ? 'NOTIFICATION_EMAILS is not set on this service'
    : `NOTIFICATION_EMAILS is ${JSON.stringify(raw)} on this service, not "true"`;
}

export function memberEmailState(env: Env = process.env): MemberEmailState {
  if (!notificationEmailsOn(env)) return 'off';
  return transportConfig(env) ? 'on' : 'not_configured';
}

/** What sending member email needs, or null where it should not be sent. */
export function memberEmailConfig(env: Env = process.env): EmailConfig | null {
  return memberEmailState(env) === 'on' ? transportConfig(env) : null;
}

/**
 * Whether each legal entity needs Waivern's authorisation before its people
 * are emailed: wherever Waivern runs the service, since mail from it goes out
 * from Waivern's account on the organisations' behalf.
 */
export function entityAuthorisationRequired(env: Env = process.env): boolean {
  return waivernHosted(env);
}

/**
 * Whether a notice may be emailed, given the entities authorised for email,
 * or null where no authorisation is needed. A notice about one legal entity
 * needs that entity authorised. One about the whole organisation (an export
 * of all its data, a legal entity deleted) needs any of its entities to be:
 * it goes to the organisation's owners, whom no single entity holds.
 */
export function entityAllowsEmail(
  entityId: string | null,
  authorised: ReadonlySet<string> | null
): boolean {
  if (!authorised) return true;
  return entityId ? authorised.has(entityId) : authorised.size > 0;
}

/**
 * How long a notification stays worth sending. Switching email on later must
 * not empty months of old notices into everybody's inbox at once.
 */
export const STALE_AFTER_HOURS = 48;

/** The kinds of notification that are emailed, and what each is called. */
export const EMAILED_KINDS = {
  'task.raised': 'New work for you',
  'task.sla_breached': 'Overdue work',
  mention: 'Mentions',
  'assessment.decided': 'Decisions on your assessments',
  'organisation.exported': "Exports of all the organisation's data",
  'entity.deleted': 'Legal entities deleted'
} as const;

export type EmailedKind = keyof typeof EMAILED_KINDS;

export function isEmailedKind(kind: string): kind is EmailedKind {
  return kind in EMAILED_KINDS;
}

export type MemberNotice = {
  kind: EmailedKind;
  /** The notification's own subject line, as recorded. */
  subject: string;
  organisationName: string;
  /** The task it is about, where there is one. */
  task?: { title: string; dueAt: Date | null } | null;
  /** Where to open it, relative to the deployment: "/app/tasks", "/app/ropa/…". */
  path: string;
};

const day = (d: Date) => d.toISOString().slice(0, 10);

/** One person's email about one notification. Pure, so the wording can be tested. */
export function memberEmail(
  notice: MemberNotice,
  url = appUrl()
): Omit<Email, 'to'> {
  const where = `in ${notice.organisationName}`;
  const due = notice.task?.dueAt ? ` It is due ${day(notice.task.dueAt)}.` : '';
  const lead = (() => {
    switch (notice.kind) {
      case 'task.raised':
        return `There is new work for you ${where}: ${notice.task?.title ?? notice.subject}.${due}`;
      case 'task.sla_breached':
        return `Work ${where} is overdue: ${notice.task?.title ?? notice.subject}.${due}`;
      case 'mention':
        return `${notice.subject} ${where}.`;
      case 'assessment.decided':
        return `${notice.subject} ${where}.`;
      case 'organisation.exported':
      case 'entity.deleted':
        return `${notice.subject} ${where}. If you did not expect this, ask them about it and check the activity log.`;
    }
  })();
  return {
    subject:
      notice.kind === 'task.raised'
        ? `New task: ${notice.task?.title ?? notice.subject}`
        : notice.subject,
    text: [
      lead,
      '',
      `Open it: ${url}${notice.path}`,
      '',
      '-',
      `Sent by ${PRODUCT_NAME} because you asked for alert and action emails. To stop them, turn them off on your profile: ${url}/app/profile`
    ].join('\n'),
    tag: notice.kind.replace('.', '-')
  };
}
