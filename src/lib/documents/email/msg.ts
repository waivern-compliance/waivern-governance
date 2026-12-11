import { CfbError, isCfb, readCfb, type CfbStorage } from './cfb';
import { charsetOfCodepage, decodeBytes } from './charset';
import {
  EmailUnreadable,
  MAX_NESTING,
  type Email,
  type EmailAttachment,
  type EmailBody
} from './message';
import { headersOf, parseHeaders } from './mime';

/**
 * An Outlook message ([MS-OXMSG]): MAPI properties kept as streams inside a
 * compound file. Only the properties that make up what a person reads are
 * looked at: the header fields, the body, the recipients and the
 * attachments. Everything else in the file is left alone.
 *
 * Variable-length properties are streams named `__substg1.0_` with the
 * property id and type in hex; fixed-length ones sit in the 16-byte entries
 * of `__properties_version1.0`.
 */

const PROPERTIES = '__PROPERTIES_VERSION1.0';
const PT_STRING8 = '001E';
const PT_UNICODE = '001F';
const PT_BINARY = '0102';
const PT_OBJECT = '000D';

const TAG = {
  subject: 0x0037,
  sentRepresentingName: 0x0042,
  sentRepresentingAddress: 0x0065,
  transportHeaders: 0x007d,
  senderName: 0x0c1a,
  senderAddress: 0x0c1f,
  senderSmtp: 0x5d01,
  displayBcc: 0x0e02,
  displayCc: 0x0e03,
  displayTo: 0x0e04,
  clientSubmitTime: 0x0039,
  deliveryTime: 0x0e06,
  body: 0x1000,
  rtf: 0x1009,
  html: 0x1013,
  internetCodepage: 0x3fde,
  messageCodepage: 0x3ffd,
  recipientType: 0x0c15,
  displayName: 0x3001,
  emailAddress: 0x3003,
  smtpAddress: 0x39fe,
  attachData: 0x3701,
  attachFilename: 0x3704,
  attachMethod: 0x3705,
  attachLongFilename: 0x3707,
  attachMimeTag: 0x370e
} as const;

/** An Outlook message: a compound file with a property stream at its root. */
export function isMsg(bytes: Buffer): boolean {
  if (!isCfb(bytes)) return false;
  try {
    return readCfb(bytes).streams.has(PROPERTIES);
  } catch {
    return false;
  }
}

export function readMsg(bytes: Buffer): Email {
  let root: CfbStorage;
  try {
    root = readCfb(bytes);
  } catch (error) {
    if (error instanceof CfbError)
      throw new EmailUnreadable(
        `This Outlook message is damaged and cannot be read. ${error.message}`
      );
    throw error;
  }
  if (!root.streams.has(PROPERTIES))
    throw new EmailUnreadable('This file is not an Outlook message.');
  try {
    return message(root, 32, 0);
  } catch (error) {
    if (error instanceof CfbError)
      throw new EmailUnreadable(
        `This Outlook message is damaged and cannot be read. ${error.message}`
      );
    throw error;
  }
}

const hex = (n: number, width: number) =>
  n.toString(16).toUpperCase().padStart(width, '0');

/** One storage's properties: a message, a recipient or an attachment. */
function propertiesOf(storage: CfbStorage, headerSize: number) {
  const fixed = new Map<number, Buffer>();
  const stream = storage.streams.get(PROPERTIES)?.() ?? Buffer.alloc(0);
  for (let at = headerSize; at + 16 <= stream.length; at += 16) {
    fixed.set(stream.readUInt16LE(at + 2), stream.subarray(at + 8, at + 16));
  }
  const long = (id: number) => {
    const value = fixed.get(id);
    return value ? value.readInt32LE(0) : null;
  };
  const codepage = charsetOfCodepage(
    long(TAG.internetCodepage) ?? long(TAG.messageCodepage)
  );
  const substream = (id: number, type: string) =>
    storage.streams.get(`__SUBSTG1.0_${hex(id, 4)}${type}`)?.() ?? null;
  const string = (id: number): string | null => {
    const unicode = substream(id, PT_UNICODE);
    if (unicode)
      return unicode.toString('utf16le').replace(/\0+$/, '').trim() || null;
    const eight = substream(id, PT_STRING8);
    if (eight)
      return decodeBytes(eight, codepage).replace(/\0+$/, '').trim() || null;
    return null;
  };
  const time = (id: number) => {
    const value = fixed.get(id);
    if (!value) return null;
    const ticks = value.readUInt32LE(4) * 2 ** 32 + value.readUInt32LE(0);
    const ms = ticks / 10_000 - 11_644_473_600_000;
    const date = new Date(ms);
    return ticks > 0 && !Number.isNaN(date.getTime()) ? date : null;
  };
  return {
    string,
    long,
    time,
    binary: (id: number) => substream(id, PT_BINARY),
    codepage
  };
}

/** Child storages with a prefix, in the order Outlook numbered them. */
function numbered(storage: CfbStorage, prefix: string) {
  return [...storage.storages.entries()]
    .filter(([name]) => name.startsWith(prefix))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, s]) => s);
}

function message(
  storage: CfbStorage,
  headerSize: number,
  depth: number
): Email {
  const p = propertiesOf(storage, headerSize);
  const notes: string[] = [];
  const transport = p.string(TAG.transportHeaders);
  const internet = transport ? headersOf(parseHeaders(transport)) : null;

  const recipients: Record<'to' | 'cc' | 'bcc', string[]> = {
    to: [],
    cc: [],
    bcc: []
  };
  for (const r of numbered(storage, '__RECIP_VERSION1.0_')) {
    const rp = propertiesOf(r, 8);
    const name = rp.string(TAG.displayName);
    const address = rp.string(TAG.smtpAddress) ?? rp.string(TAG.emailAddress);
    const kind =
      // The low bits; the high ones flag a resend.
      ({ 2: 'cc', 3: 'bcc' } as const)[
        (rp.long(TAG.recipientType) ?? 1) & 0x0f
      ] ?? 'to';
    const shown = person(name, address);
    if (shown) recipients[kind].push(shown);
  }
  const listed = (kind: 'to' | 'cc' | 'bcc', display: number) =>
    recipients[kind].length
      ? recipients[kind].join(', ')
      : (p.string(display) ?? internet?.[kind] ?? null);

  const sentAt = p.time(TAG.clientSubmitTime) ?? p.time(TAG.deliveryTime);
  const headers = {
    from:
      person(
        p.string(TAG.senderName) ?? p.string(TAG.sentRepresentingName),
        p.string(TAG.senderSmtp) ??
          p.string(TAG.senderAddress) ??
          p.string(TAG.sentRepresentingAddress)
      ) ??
      internet?.from ??
      null,
    to: listed('to', TAG.displayTo),
    cc: listed('cc', TAG.displayCc),
    bcc: listed('bcc', TAG.displayBcc),
    date: internet?.date ?? sentAt?.toUTCString() ?? null,
    subject: p.string(TAG.subject)
  };

  const body: EmailBody[] = [];
  const plain = p.string(TAG.body);
  const html = p.binary(TAG.html);
  if (plain) body.push({ html: false, text: plain });
  else if (html) body.push({ html: true, text: decodeBytes(html, p.codepage) });
  else if (p.binary(TAG.rtf))
    notes.push(
      'Its body is held only as rich text, which is not read. Its header fields and attachments are.'
    );

  const attachments: EmailAttachment[] = numbered(
    storage,
    '__ATTACH_VERSION1.0_'
  ).map((a, i) => attachment(a, i, depth));
  return { headers, body, notes, attachments };
}

/** "Name <address>", or whichever of the two there is. */
function person(name: string | null, address: string | null) {
  // An Exchange address (/O=...) says nothing a reader can use.
  const usable = address && !address.startsWith('/') ? address : null;
  if (name && usable && name !== usable) return `${name} <${usable}>`;
  return name ?? usable;
}

function attachment(
  storage: CfbStorage,
  index: number,
  depth: number
): EmailAttachment {
  const p = propertiesOf(storage, 8);
  const filename =
    p.string(TAG.attachLongFilename) ??
    p.string(TAG.attachFilename) ??
    p.string(TAG.displayName) ??
    `attachment ${index + 1}`;
  const method = p.long(TAG.attachMethod) ?? 1;
  if (method === 5) {
    const inner = storage.storages.get(
      `__SUBSTG1.0_${hex(TAG.attachData, 4)}${PT_OBJECT}`
    );
    if (!inner)
      return {
        kind: 'unreadable',
        filename,
        reason: 'The attached message is missing from the file.'
      };
    if (depth + 1 >= MAX_NESTING)
      return {
        kind: 'unreadable',
        filename,
        reason: 'Messages are attached inside each other too deeply to read.'
      };
    return {
      kind: 'message',
      filename,
      message: message(inner, 24, depth + 1)
    };
  }
  if (method === 6)
    return {
      kind: 'unreadable',
      filename,
      reason:
        'It is an embedded object, such as a drawing, which cannot be taken out of the message.'
    };
  if (method !== 1)
    return {
      kind: 'unreadable',
      filename,
      reason:
        'It is a link to a file held elsewhere, not the file itself. Find that file and add it.'
    };
  const content = p.binary(TAG.attachData);
  if (!content)
    return {
      kind: 'unreadable',
      filename,
      reason: 'The attached file is missing from the message.'
    };
  return {
    kind: 'file',
    filename,
    contentType: (
      p.string(TAG.attachMimeTag) ?? 'application/octet-stream'
    ).toLowerCase(),
    content
  };
}
