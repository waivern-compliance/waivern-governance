import { EmailUnreadable, type Email } from './message';
import { parseEmail } from './mime';
import { readMsg } from './msg';

/** The email formats a subject access record may come in. */
export const EML = 'message/rfc822';
export const MSG = 'application/vnd.ms-outlook';
export const MBOX = 'application/mbox';

/** One message from a file of a single message. Throws `EmailUnreadable`. */
export function readEmailFile(contentType: string, bytes: Buffer): Email {
  if (contentType === EML) return parseEmail(bytes);
  if (contentType === MSG) return readMsg(bytes);
  throw new EmailUnreadable(`${contentType} is not a single email.`);
}
