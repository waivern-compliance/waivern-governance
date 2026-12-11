import {
  decodeBase64,
  decodeBytes,
  decodeEncodedWords,
  decodeQuotedPrintable,
  headerParameters
} from './charset';
import {
  MAX_NESTING,
  type Email,
  type EmailAttachment,
  type EmailBody,
  type EmailHeaders
} from './message';

/**
 * An internet message (RFC 5322, with MIME: RFC 2045-2049) read in-house,
 * as the platform reads PDFs: no dependency, and only what a reviewer needs.
 *
 * The message is handled as a Latin-1 string so that each character is one
 * byte; bytes become text only once their charset is known.
 */

type Part = {
  headers: Map<string, string[]>;
  body: string;
};

/** Parts past this many are not read, so a crafted message cannot run away with the server. */
const MAX_PARTS = 500;

export function parseEmail(bytes: Buffer): Email {
  const notes: string[] = [];
  const part = splitPart(bytes.toString('latin1'));
  const state = { parts: 0, notes };
  const body: EmailBody[] = [];
  const attachments: EmailAttachment[] = [];
  walk(part, 0, state, body, attachments, 'text/plain');
  return {
    headers: headersOf(part.headers),
    body,
    notes: [...new Set(notes)],
    attachments
  };
}

/** The header fields of a message, decoded, as a person reads them. */
export function headersOf(headers: Map<string, string[]>): EmailHeaders {
  const one = (name: string) => {
    const values = headers.get(name);
    return values?.length ? headerText(values[0]) || null : null;
  };
  const all = (name: string) => {
    const values = (headers.get(name) ?? []).map(headerText).filter(Boolean);
    return values.length ? values.join(', ') : null;
  };
  return {
    from: all('from'),
    to: all('to'),
    cc: all('cc'),
    bcc: all('bcc'),
    date: one('date'),
    subject: one('subject')
  };
}

/** A raw header value: 8-bit bytes as UTF-8 where they are, then encoded words. */
function headerText(raw: string): string {
  return decodeEncodedWords(decodeBytes(Buffer.from(raw, 'latin1')))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Header fields of a block of text, unfolded. Field names are lower-cased. */
export function parseHeaders(block: string): Map<string, string[]> {
  const headers = new Map<string, string[]>();
  const unfolded = block.replace(/\r?\n(?=[ \t])/g, '');
  for (const line of unfolded.split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const name = line.slice(0, colon).trim().toLowerCase();
    if (!/^[!-9;-~]+$/.test(name)) continue;
    const list = headers.get(name) ?? [];
    list.push(line.slice(colon + 1).trim());
    headers.set(name, list);
  }
  return headers;
}

function splitPart(text: string): Part {
  // A part with no header fields starts with its blank line.
  const blank = /\r?\n\r?\n/.exec(text);
  const startsBlank = /^\r?\n/.exec(text);
  if (startsBlank)
    return { headers: new Map(), body: text.slice(startsBlank[0].length) };
  if (!blank) return { headers: parseHeaders(text), body: '' };
  return {
    headers: parseHeaders(text.slice(0, blank.index)),
    body: text.slice(blank.index + blank[0].length)
  };
}

function contentTypeOf(part: Part, fallback: string) {
  const raw = part.headers.get('content-type')?.[0];
  const parsed = headerParameters(raw ?? fallback);
  // A type that is not type/subtype is treated as RFC 2045 says: plain text.
  return /^[\w.+-]+\/[\w.+-]+$/.test(parsed.value)
    ? parsed
    : headerParameters('text/plain');
}

/** The part's body as bytes, its transfer encoding undone. */
function decodedBody(part: Part): Buffer {
  const encoding = (part.headers.get('content-transfer-encoding')?.[0] ?? '')
    .trim()
    .toLowerCase();
  if (encoding === 'base64') return decodeBase64(part.body);
  if (encoding === 'quoted-printable') return decodeQuotedPrintable(part.body);
  return Buffer.from(part.body, 'latin1');
}

/** The parts of a multipart body, between its boundary lines. */
function multipartParts(body: string, boundary: string): string[] {
  const escaped = boundary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const delimiter = new RegExp(
    `(?:^|\\r?\\n)--${escaped}(--)?[ \\t]*(?=\\r?\\n|$)`,
    'g'
  );
  const parts: string[] = [];
  let start: number | null = null;
  for (const match of body.matchAll(delimiter)) {
    if (start !== null) parts.push(body.slice(start, match.index));
    if (match[1]) return parts;
    start = match.index + match[0].length;
    // The line break that ends the boundary line.
    const eol = /^\r?\n/.exec(body.slice(start));
    if (eol) start += eol[0].length;
  }
  // No closing boundary: what follows the last one is still a part.
  if (start !== null) parts.push(body.slice(start));
  return parts;
}

function filenameOf(part: Part, params: Map<string, string>) {
  const disposition = headerParameters(
    part.headers.get('content-disposition')?.[0] ?? ''
  );
  const name = disposition.params.get('filename') ?? params.get('name') ?? null;
  return {
    name: name?.split(/[\\/]/).pop()?.trim() || null,
    attachment: disposition.value === 'attachment'
  };
}

const EXTENSION: Record<string, string> = {
  'message/rfc822': 'eml',
  'text/plain': 'txt',
  'text/html': 'html',
  'text/calendar': 'ics',
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg'
};

function walk(
  part: Part,
  depth: number,
  state: { parts: number; notes: string[] },
  body: EmailBody[],
  attachments: EmailAttachment[],
  defaultType: string
): void {
  state.parts += 1;
  if (state.parts > MAX_PARTS) {
    state.notes.push(
      `Only the first ${MAX_PARTS} parts of this message were read.`
    );
    return;
  }
  const type = contentTypeOf(part, defaultType);
  const [major] = type.value.split('/');

  if (major === 'multipart') {
    const boundary = type.params.get('boundary');
    if (!boundary || depth >= MAX_NESTING) {
      state.notes.push('Part of this message is malformed and was not read.');
      return;
    }
    const children = multipartParts(part.body, boundary).map(splitPart);
    const childDefault =
      type.value === 'multipart/digest' ? 'message/rfc822' : 'text/plain';
    if (type.value === 'multipart/alternative') {
      // The same text more than once: read the plain version where there is
      // one, since it is what the sender's client wrote as text. Anything
      // else in the other versions, such as inline images, is still kept.
      // Some clients send an empty plain version beside a full HTML one, so
      // an empty one does not count.
      const plain = children.findIndex((c) => {
        const type = contentTypeOf(c, childDefault);
        return (
          type.value === 'text/plain' &&
          decodeBytes(decodedBody(c), type.params.get('charset')).trim() !== ''
        );
      });
      const chosen = plain >= 0 ? plain : children.length - 1;
      children.forEach((child, i) =>
        walk(
          child,
          depth + 1,
          state,
          i === chosen ? body : [],
          attachments,
          childDefault
        )
      );
      return;
    }
    for (const child of children)
      walk(child, depth + 1, state, body, attachments, childDefault);
    return;
  }

  const { name, attachment } = filenameOf(part, type.params);
  const isText = type.value === 'text/plain' || type.value === 'text/html';
  if (isText && !attachment && !name) {
    const text = decodeBytes(decodedBody(part), type.params.get('charset'));
    if (text.trim()) body.push({ html: type.value === 'text/html', text });
    return;
  }

  const content = decodedBody(part);
  const subject =
    type.value === 'message/rfc822'
      ? headersOf(splitPart(content.toString('latin1')).headers).subject
      : null;
  const extension = EXTENSION[type.value] ?? 'bin';
  attachments.push({
    kind: 'file',
    filename:
      name ??
      (subject
        ? `${subject.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 100)}.${extension}`
        : `attachment ${attachments.length + 1}.${extension}`),
    contentType: type.value,
    content
  });
}
