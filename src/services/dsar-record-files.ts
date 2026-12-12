import { createHash } from 'node:crypto';

import { isPst } from '@/lib/documents/content-check';
import { splitMbox } from '@/lib/documents/email/mbox';
import {
  EmailUnreadable,
  MAX_NESTING,
  type Email,
  type EmailAttachment
} from '@/lib/documents/email/message';
import { EML, MBOX, MSG, readEmailFile } from '@/lib/documents/email/read';
import { RECORD_TYPE_BY_EXTENSION, RECORD_TYPES } from '@/lib/documents/limits';
import {
  emailText,
  textFrom,
  textOfEmail,
  type TextResult
} from '@/lib/documents/text';

import {
  checkFile,
  refusalOf,
  UploadRefused,
  type CheckedFile
} from './documents';
import type { Actor } from './templates';

/**
 * What one upload of records for a subject access request comes to, before
 * anything is stored: a file, or the messages of a mailbox, each with its
 * attachments as records of their own, every one checked, scanned and read.
 *
 * Everything is scanned first, so an infected attachment refuses the whole
 * upload and nothing of it is kept (fail closed, as `checkFile`). An
 * attachment of a type the platform does not keep, or whose contents are not
 * what it claims, is still a record, listed as unreadable with the reason and
 * found in its email; it is not stored on its own.
 */

export type PlannedRecord = {
  filename: string;
  contentType: string;
  bytes: number;
  sha256: string;
  /** The checked file to store, or null where it is not kept on its own. */
  file: CheckedFile | null;
  read: TextResult;
  children: PlannedRecord[];
};

export class RecordFileRefused extends UploadRefused {}

/** More than this from one upload is an export to break up, not a record. */
export const MAX_RECORDS_PER_UPLOAD = 300;

const PST_GUIDANCE =
  'This is an Outlook data file (.pst or .ost), a whole mailbox, which is not read. ' +
  'Export the messages your search found from Outlook as .msg files (drag them to a folder), ' +
  'or from another client as .eml or MBOX, and add those.';

const sha256 = (b: Buffer) => createHash('sha256').update(b).digest('hex');

/** The type of a file: as declared where that is one taken, or from its name. */
export function recordTypeOf(filename: string, declared: string) {
  const given = declared.split(';')[0].trim().toLowerCase();
  if (RECORD_TYPES.has(given)) return given;
  const extension = filename.toLowerCase().split('.').pop() ?? '';
  return RECORD_TYPE_BY_EXTENSION[extension] ?? given;
}

const isPstFile = (filename: string, content: Buffer) =>
  isPst(content) || /\.(pst|ost)$/i.test(filename);

type Context = {
  organisationId: string;
  entityId: string;
  requestId: string;
  actor: Actor;
  count: number;
};

/**
 * Check, scan and read one uploaded file. A mailbox comes back as its
 * messages; anything else as one record with its attachments beneath it.
 */
export async function planRecords(input: {
  organisationId: string;
  entityId: string;
  requestId: string;
  filename: string;
  contentType: string;
  content: Buffer;
  actor: Actor;
}): Promise<{ mailbox: boolean; records: PlannedRecord[] }> {
  if (isPstFile(input.filename, input.content))
    throw new RecordFileRefused(PST_GUIDANCE);
  const ctx: Context = { ...input, count: 1 };
  const file = await check(
    ctx,
    input.filename,
    recordTypeOf(input.filename, input.contentType),
    input.content
  );
  if (file.contentType !== MBOX)
    return { mailbox: false, records: [await planFile(ctx, file, 0)] };

  const messages = splitMbox(file.content);
  if (messages.length === 0)
    throw new RecordFileRefused('No messages were found in this mailbox.');
  const base = file.filename.replace(/\.[^.]*$/, '');
  const width = String(messages.length).length;
  const records: PlannedRecord[] = [];
  for (const [i, message] of messages.entries()) {
    const name = `${base} ${String(i + 1).padStart(width, '0')}.eml`;
    if (i > 0) count(ctx);
    // The mailbox itself is not kept, so a message that cannot be stored on
    // its own would be lost: refuse the mailbox rather than drop it.
    const refusal = refusalOf(EML, message, RECORD_TYPES);
    if (refusal)
      throw new RecordFileRefused(
        `Message ${i + 1} in this mailbox could not be taken out as an email, so nothing from it has been added. ${refusal} Export that message on its own and add it, or the mailbox again without it.`
      );
    records.push(await planFile(ctx, await check(ctx, name, EML, message), 0));
  }
  return { mailbox: true, records };
}

function count(ctx: Context) {
  ctx.count += 1;
  if (ctx.count > MAX_RECORDS_PER_UPLOAD)
    throw new RecordFileRefused(
      `This would add more than ${MAX_RECORDS_PER_UPLOAD} records at once, counting attachments. Add it in smaller parts.`
    );
}

function check(
  ctx: Context,
  filename: string,
  contentType: string,
  content: Buffer
) {
  return checkFile({
    organisationId: ctx.organisationId,
    entityId: ctx.entityId,
    filename,
    contentType,
    content,
    actor: ctx.actor,
    auditAs: { subjectType: 'data_subject_request', subjectId: ctx.requestId },
    accepted: RECORD_TYPES
  });
}

/** A record that is listed with the reason but not stored on its own. */
function notKept(
  filename: string,
  contentType: string,
  content: Buffer,
  reason: string
): PlannedRecord {
  return {
    filename: filename.split(/[\\/]/).pop()!.slice(0, 200),
    contentType,
    bytes: content.byteLength,
    sha256: sha256(content),
    file: null,
    read: { ok: false, reason },
    children: []
  };
}

/** Bytes found inside another file: kept and read where they may be, listed where not. */
async function planBytes(
  ctx: Context,
  filename: string,
  contentType: string,
  content: Buffer,
  depth: number
) {
  if (isPstFile(filename, content))
    return notKept(filename, contentType, content, PST_GUIDANCE);
  const refusal = refusalOf(contentType, content, RECORD_TYPES);
  if (refusal)
    return notKept(
      filename,
      contentType,
      content,
      `Not kept on its own: ${refusal} It is in the original email.`
    );
  return planFile(ctx, await check(ctx, filename, contentType, content), depth);
}

async function planFile(
  ctx: Context,
  file: CheckedFile,
  depth: number
): Promise<PlannedRecord> {
  const own = {
    filename: file.filename,
    contentType: file.contentType,
    bytes: file.content.byteLength,
    sha256: file.sha256,
    file
  };
  if (file.contentType !== EML && file.contentType !== MSG)
    return {
      ...own,
      read: textFrom(file.contentType, file.content),
      children: []
    };
  let email: Email;
  try {
    email = readEmailFile(file.contentType, file.content);
  } catch (error) {
    if (!(error instanceof EmailUnreadable)) throw error;
    return { ...own, read: { ok: false, reason: error.message }, children: [] };
  }
  return { ...own, ...(await planEmail(ctx, email, depth)) };
}

/** An email's text and its attachments, each planned as a record of its own. */
async function planEmail(ctx: Context, email: Email, depth: number) {
  const children: PlannedRecord[] = [];
  const notes = [...email.notes];
  for (const attachment of email.attachments) {
    if (attachment.kind === 'unreadable') {
      notes.push(
        `${attachment.filename} could not be taken out of it: ${attachment.reason}`
      );
      continue;
    }
    count(ctx);
    children.push(await planAttachment(ctx, attachment, depth + 1));
  }
  return { read: textOfEmail({ ...email, notes }), children };
}

async function planAttachment(
  ctx: Context,
  attachment: Exclude<EmailAttachment, { kind: 'unreadable' }>,
  depth: number
): Promise<PlannedRecord> {
  try {
    if (attachment.kind === 'file') {
      const type = recordTypeOf(attachment.filename, attachment.contentType);
      if (depth > MAX_NESTING)
        return notKept(
          attachment.filename,
          type,
          attachment.content,
          'It is attached too deeply inside other messages to read.'
        );
      return await planBytes(
        ctx,
        attachment.filename,
        type,
        attachment.content,
        depth
      );
    }
    // A message inside an Outlook message has no file of its own, so its
    // text is kept as one, and the outer message stays the original.
    const text = Buffer.from(
      emailText(attachment.message).replace(/\0/g, ''),
      'utf8'
    );
    const filename = `${attachment.filename.replace(/\.msg$/i, '')}.txt`;
    const file = await check(ctx, filename, 'text/plain', text);
    const planned = await planEmail(ctx, attachment.message, depth);
    return {
      filename: file.filename,
      contentType: file.contentType,
      bytes: file.content.byteLength,
      sha256: file.sha256,
      file,
      read: planned.read.ok
        ? {
            ...planned.read,
            note: [
              'Read from a message attached inside an Outlook message, which is the original.',
              planned.read.note
            ]
              .filter(Boolean)
              .join(' ')
          }
        : planned.read,
      children: planned.children
    };
  } catch (error) {
    // A refused attachment (a virus, or a scanner that cannot be reached)
    // refuses the email it came in: nothing of it is kept.
    if (error instanceof UploadRefused && !(error instanceof RecordFileRefused))
      throw new RecordFileRefused(
        `${attachment.filename}, attached to it, was refused, so nothing from this file has been added. ${error.message}`
      );
    throw error;
  }
}
