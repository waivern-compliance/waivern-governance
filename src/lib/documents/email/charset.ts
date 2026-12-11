/**
 * Turning the bytes of an email into text: charsets, quoted-printable,
 * base64 and the encoded words of RFC 2047 that carry non-ASCII names in
 * header fields.
 *
 * Decoding is lenient on purpose. A record is somebody's data however badly
 * their mail client wrote it, so a malformed sequence is decoded as best it
 * can be rather than refused, and the result is the same every time it is
 * read: redaction positions depend on it.
 */

/** Windows code pages, as Outlook names a message's charset. */
const CODEPAGES: Record<number, string> = {
  437: 'ibm437',
  850: 'ibm850',
  866: 'ibm866',
  874: 'windows-874',
  932: 'shift_jis',
  936: 'gbk',
  949: 'euc-kr',
  950: 'big5',
  1200: 'utf-16le',
  1201: 'utf-16be',
  1250: 'windows-1250',
  1251: 'windows-1251',
  1252: 'windows-1252',
  1253: 'windows-1253',
  1254: 'windows-1254',
  1255: 'windows-1255',
  1256: 'windows-1256',
  1257: 'windows-1257',
  1258: 'windows-1258',
  10000: 'macintosh',
  20127: 'us-ascii',
  20866: 'koi8-r',
  21866: 'koi8-u',
  28591: 'iso-8859-1',
  28592: 'iso-8859-2',
  28593: 'iso-8859-3',
  28594: 'iso-8859-4',
  28595: 'iso-8859-5',
  28596: 'iso-8859-6',
  28597: 'iso-8859-7',
  28598: 'iso-8859-8',
  28599: 'iso-8859-9',
  28603: 'iso-8859-13',
  28605: 'iso-8859-15',
  50220: 'iso-2022-jp',
  50221: 'iso-2022-jp',
  50222: 'iso-2022-jp',
  51932: 'euc-jp',
  51949: 'euc-kr',
  54936: 'gb18030',
  65001: 'utf-8'
};

export function charsetOfCodepage(codepage: number | null): string | null {
  return codepage === null ? null : (CODEPAGES[codepage] ?? null);
}

/**
 * UTF-8 where the bytes are UTF-8, and Windows-1252 where they are not: what
 * an undeclared or unknown charset most often turns out to be.
 */
function lenient(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export function decodeBytes(bytes: Uint8Array, charset?: string | null) {
  const label = (charset ?? '').trim().replace(/^"|"$/g, '').toLowerCase();
  if (!label || label === 'us-ascii' || label === 'ascii' || label === 'utf-8')
    return lenient(bytes);
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return lenient(bytes);
  }
}

export function decodeBase64(text: string): Buffer {
  return Buffer.from(text.replace(/[^A-Za-z0-9+/]/g, ''), 'base64');
}

/**
 * Quoted-printable (RFC 2045 6.7) to bytes. `q` is the variant used in
 * encoded words, where an underscore stands for a space.
 */
export function decodeQuotedPrintable(text: string, q = false): Buffer {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 0x3d /* = */) {
      const hex = text.slice(i + 1, i + 3);
      if (/^[0-9A-Fa-f]{2}$/.test(hex)) {
        out.push(parseInt(hex, 16));
        i += 2;
        continue;
      }
      // A soft line break, with or without the trailing space some writers leave.
      const soft = /^[ \t]*\r?\n/.exec(text.slice(i + 1));
      if (soft) {
        i += soft[0].length;
        continue;
      }
      out.push(c);
      continue;
    }
    out.push(q && c === 0x5f /* _ */ ? 0x20 : c & 0xff);
  }
  return Buffer.from(out);
}

const ENCODED_WORD = /=\?([^?\s]+)\?([BbQq])\?([^?\s]*)\?=/g;

/**
 * Header text with its RFC 2047 encoded words decoded. Adjacent encoded
 * words in the same charset are joined before decoding, since a writer may
 * split one multi-byte character across two of them.
 */
export function decodeEncodedWords(value: string): string {
  const pieces: Array<{ text: string } | { charset: string; bytes: Buffer }> =
    [];
  let last = 0;
  for (const match of value.matchAll(ENCODED_WORD)) {
    const between = value.slice(last, match.index);
    const charset = match[1].split('*')[0].toLowerCase();
    const bytes =
      match[2].toUpperCase() === 'B'
        ? decodeBase64(match[3])
        : decodeQuotedPrintable(match[3], true);
    const previous = pieces[pieces.length - 1];
    // Whitespace between two encoded words is not part of the text.
    if (previous && 'bytes' in previous && /^\s*$/.test(between)) {
      if (previous.charset === charset) {
        previous.bytes = Buffer.concat([previous.bytes, bytes]);
      } else pieces.push({ charset, bytes });
    } else {
      if (between) pieces.push({ text: between });
      pieces.push({ charset, bytes });
    }
    last = match.index + match[0].length;
  }
  if (last < value.length) pieces.push({ text: value.slice(last) });
  return pieces
    .map((p) => ('bytes' in p ? decodeBytes(p.bytes, p.charset) : p.text))
    .join('');
}

/**
 * The parameters of a structured header such as Content-Type, with RFC 2231
 * continuations (`name*0=`, `name*1=`) and charsets (`name*=utf-8''...`)
 * put back together, and RFC 2047 words in plain values decoded since mail
 * clients use them there too.
 */
export function headerParameters(value: string): {
  value: string;
  params: Map<string, string>;
} {
  const [head, ...rest] = splitOutsideQuotes(value, ';');
  const parts = new Map<
    string,
    Array<{ index: number; text: string; encoded: boolean }>
  >();
  for (const raw of rest) {
    const eq = raw.indexOf('=');
    if (eq < 0) continue;
    const key = raw.slice(0, eq).trim().toLowerCase();
    let text = raw.slice(eq + 1).trim();
    if (text.startsWith('"'))
      text = text
        .slice(1, text.endsWith('"') ? -1 : undefined)
        .replace(/\\(.)/g, '$1');
    const m = /^([^*]+)(?:\*(\d+))?(\*)?$/.exec(key);
    if (!m) continue;
    const list = parts.get(m[1]) ?? [];
    list.push({ index: Number(m[2] ?? 0), text, encoded: Boolean(m[3]) });
    parts.set(m[1], list);
  }
  const params = new Map<string, string>();
  for (const [name, list] of parts) {
    list.sort((a, b) => a.index - b.index);
    let charset: string | null = null;
    const bytes: Buffer[] = [];
    for (const [i, part] of list.entries()) {
      let text = part.text;
      if (part.encoded) {
        if (i === 0) {
          const m = /^([^']*)'[^']*'(.*)$/.exec(text);
          if (m) {
            charset = m[1] || null;
            text = m[2];
          }
        }
        bytes.push(
          Buffer.from(
            text.replace(/%([0-9A-Fa-f]{2})/g, (_, h: string) =>
              String.fromCharCode(parseInt(h, 16))
            ),
            'latin1'
          )
        );
      } else bytes.push(Buffer.from(text, 'latin1'));
    }
    // Header text is one character per byte, so an unencoded value with
    // 8-bit bytes (raw UTF-8, as many clients write a filename) is decoded
    // here, as the header fields are.
    params.set(
      name,
      decodeEncodedWords(decodeBytes(Buffer.concat(bytes), charset))
    );
  }
  return { value: head.trim().toLowerCase(), params };
}

function splitOutsideQuotes(value: string, separator: string): string[] {
  const out: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (c === '\\' && quoted) {
      current += c + (value[i + 1] ?? '');
      i++;
      continue;
    }
    if (c === '"') quoted = !quoted;
    if (c === separator && !quoted) {
      out.push(current);
      current = '';
    } else current += c;
  }
  out.push(current);
  return out;
}
