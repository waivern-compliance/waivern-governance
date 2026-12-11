/**
 * An email as the platform reads it, whatever file it came in: the header
 * fields that name people, the body, and what was attached.
 *
 * Only what a reviewer needs to read is kept. Routing headers, signatures and
 * formatting are not, because the record's text is what gets redacted and
 * the original file is kept unaltered beside it.
 */

export type EmailHeaders = {
  from: string | null;
  to: string | null;
  cc: string | null;
  bcc: string | null;
  date: string | null;
  subject: string | null;
};

export type EmailBody = { html: boolean; text: string };

export type EmailAttachment =
  /** A file with its own bytes, read again as a record of its own. */
  | { kind: 'file'; filename: string; contentType: string; content: Buffer }
  /** A message held inside an Outlook message, which has no bytes of its own. */
  | { kind: 'message'; filename: string; message: Email }
  /** Something attached that cannot be taken out, such as a link to a file elsewhere. */
  | { kind: 'unreadable'; filename: string; reason: string };

export type Email = {
  headers: EmailHeaders;
  body: EmailBody[];
  /** What could not be read, said rather than skipped. */
  notes: string[];
  attachments: EmailAttachment[];
};

export class EmailUnreadable extends Error {}

/** How deep messages and multiparts may nest before the rest is left unread. */
export const MAX_NESTING = 8;
