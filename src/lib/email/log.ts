/**
 * The log of emails sent to an organisation's people (`email_message`), which
 * its owners read to see what went out in its name.
 *
 * Every send names where it is recorded, or why it is not (`EmailRecord`), so
 * a new kind of email cannot be added without deciding. Emails that concern no
 * organisation are not recorded here: alerts to Waivern's own operators, which
 * no organisation's people receive, and trial sign-up links, sent before there
 * is an organisation to record them in.
 */

/**
 * How long a sent email is kept: a year, long enough to answer "were we told?"
 * about anything in an annual review, and no longer, since recipients'
 * addresses and what they were sent are personal data. The sweep deletes older
 * ones, and the database refuses to let the organisation delete any sooner
 * (migration 0154, which repeats the number).
 */
export const EMAIL_LOG_RETENTION_DAYS = 365;

export type EmailRecord =
  | {
      organisationId: string;
      /** The legal entity it is about, or null for the whole organisation. */
      entityId: string | null;
      /**
       * Secrets in the body, such as a single-use link's token, which are
       * replaced before the body is stored: a log owners can read must not
       * hold a link that acts for somebody else.
       */
      redact?: readonly string[];
    }
  | { notRecorded: 'platform-admins' | 'sign-up' };

export const REDACTED = '[single-use link removed]';

/** The body as it is stored: every secret replaced. */
export function redactBody(text: string, secrets: readonly string[] = []) {
  return secrets
    .filter((s) => s.length > 0)
    .reduce((body, secret) => body.split(secret).join(REDACTED), text);
}

/** What each kind of email is called, by the tag it is sent with. */
export const EMAIL_KIND_LABEL: Record<string, string> = {
  'task-raised': 'New task',
  'task-sla_breached': 'Overdue work',
  mention: 'Mention',
  'assessment-decided': 'Assessment decision',
  'organisation-exported': 'Organisation exported',
  'entity-deleted': 'Legal entity deleted',
  agreement_change_terms: 'Terms of Service changed',
  agreement_change_dpa: 'Data Processing Agreement changed',
  'entity-erasure-link': 'Legal entity deletion link',
  'entity-erasure-done': 'Legal entity deletion done'
};

export function emailKindLabel(kind: string): string {
  return EMAIL_KIND_LABEL[kind] ?? kind;
}
