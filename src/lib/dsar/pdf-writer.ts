/**
 * A small PDF writer for disclosures: text, set out afresh, in a standard font.
 *
 * Pure, and deliberately minimal. A disclosure is generated from the text that
 * was read and redacted, never from the original file, so nothing the
 * original carried (hidden text, comments, metadata, images, an earlier
 * revision) can come through. That only holds if this writer adds nothing of
 * its own: no fonts embedded, no compression, no dates, no producer details
 * beyond its name, so the same text always gives the same bytes and the
 * manifest's hash means something.
 *
 * Courier is one of the fourteen fonts every PDF reader has, and its fixed
 * width makes line breaking exact without a table of glyph widths. Text is
 * encoded in WinAnsiEncoding; a record with characters outside it is written
 * as plain UTF-8 text instead (`encodable`), so nothing is silently dropped or
 * replaced in what the requester receives.
 *
 * Bytes above 0x7F are written as octal escapes, so each content stream stays
 * ASCII and the platform's own reader can read the file back for the leak
 * check (`lib/documents/text.ts`).
 */

/** The characters WinAnsiEncoding places at 0x80 to 0x9F, where Latin-1 has none. */
const WIN_ANSI_HIGH: ReadonlyArray<[number, number]> = [
  [0x80, 0x20ac],
  [0x82, 0x201a],
  [0x83, 0x0192],
  [0x84, 0x201e],
  [0x85, 0x2026],
  [0x86, 0x2020],
  [0x87, 0x2021],
  [0x88, 0x02c6],
  [0x89, 0x2030],
  [0x8a, 0x0160],
  [0x8b, 0x2039],
  [0x8c, 0x0152],
  [0x8e, 0x017d],
  [0x91, 0x2018],
  [0x92, 0x2019],
  [0x93, 0x201c],
  [0x94, 0x201d],
  [0x95, 0x2022],
  [0x96, 0x2013],
  [0x97, 0x2014],
  [0x98, 0x02dc],
  [0x99, 0x2122],
  [0x9a, 0x0161],
  [0x9b, 0x203a],
  [0x9c, 0x0153],
  [0x9e, 0x017e],
  [0x9f, 0x0178]
];

const TO_WIN_ANSI = new Map<number, number>(
  WIN_ANSI_HIGH.map(([byte, code]) => [code, byte])
);
const FROM_WIN_ANSI = new Map<number, number>(WIN_ANSI_HIGH);

function winAnsiByte(code: number): number | null {
  if (code >= 0x20 && code <= 0x7e) return code;
  if (code >= 0xa0 && code <= 0xff) return code;
  return TO_WIN_ANSI.get(code) ?? null;
}

/** Whether every character of this text can be written in the PDF's font encoding. */
export function encodable(text: string): boolean {
  for (const ch of text) {
    if (ch === '\n' || ch === '\r' || ch === '\t') continue;
    if (winAnsiByte(ch.codePointAt(0)!) === null) return false;
  }
  return true;
}

/**
 * Text read back from a PDF this writer made, with WinAnsi's own characters
 * restored. A reader that takes the bytes as Latin-1 sees 0x80 to 0x9F as
 * control characters; the leak check must see the quotation marks and dashes
 * they stand for.
 */
export function fromWinAnsiRead(text: string): string {
  return text.replace(/[\u0080-\u009f]/g, (ch) => {
    const code = FROM_WIN_ANSI.get(ch.charCodeAt(0));
    return code ? String.fromCharCode(code) : '';
  });
}

export type Block = { text: string; bold?: boolean };

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 56;
const SIZE = 10;
const LEADING = 12;
/** Courier's glyphs are 600 units wide in a 1000-unit em. */
const COLUMNS = Math.floor((PAGE_WIDTH - 2 * MARGIN) / (SIZE * 0.6));
/** Two lines are kept for the footer. */
const ROWS = Math.floor((PAGE_HEIGHT - 2 * MARGIN) / LEADING) - 2;

/** Lines of at most `width` characters, broken at spaces where possible. */
export function wrap(text: string, width = COLUMNS): string[] {
  const out: string[] = [];
  for (const raw of text
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '    ')
    .split('\n')) {
    let line = raw.replace(/\s+$/, '');
    if (!line) {
      out.push('');
      continue;
    }
    while ([...line].length > width) {
      const chars = [...line];
      const head = chars.slice(0, width + 1).join('');
      const space = head.lastIndexOf(' ');
      if (space > 0) {
        out.push(head.slice(0, space).replace(/\s+$/, ''));
        line = line.slice(space + 1).replace(/^\s+/, '');
      } else {
        out.push(chars.slice(0, width).join(''));
        line = chars.slice(width).join('');
      }
    }
    out.push(line);
  }
  return out;
}

/** A PDF literal string: the encoded bytes, with the delimiters and every byte above 0x7E escaped. */
function literal(text: string): string {
  let out = '(';
  for (const ch of text) {
    const byte = winAnsiByte(ch.codePointAt(0)!);
    if (byte === null)
      throw new Error('Text outside WinAnsiEncoding: check `encodable` first.');
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c)
      out += `\\${String.fromCharCode(byte)}`;
    else if (byte > 0x7e) out += `\\${byte.toString(8).padStart(3, '0')}`;
    else out += String.fromCharCode(byte);
  }
  return `${out})`;
}

type Line = { text: string; bold: boolean };

function pageContent(lines: Line[], footer: string): string {
  const ops: string[] = [];
  let y = PAGE_HEIGHT - MARGIN - SIZE;
  for (const line of lines) {
    if (line.text) {
      ops.push(
        `BT /${line.bold ? 'F2' : 'F1'} ${SIZE} Tf ${MARGIN} ${y.toFixed(2)} Td ${literal(line.text)} Tj ET`
      );
    }
    y -= LEADING;
  }
  ops.push(
    `BT /F1 8 Tf ${MARGIN} ${(MARGIN - 8).toFixed(2)} Td ${literal(footer)} Tj ET`
  );
  return `${ops.join('\n')}\n`;
}

/**
 * A text PDF of these blocks, on A4 pages, with the title and page number in
 * each page's footer. The caller checks `encodable` first.
 */
export function writePdf(input: { title: string; blocks: Block[] }): Buffer {
  const lines: Line[] = input.blocks.flatMap((b) =>
    wrap(b.text).map((text) => ({ text, bold: Boolean(b.bold) }))
  );
  const pages: Line[][] = [];
  for (let at = 0; at < Math.max(lines.length, 1); at += ROWS)
    pages.push(lines.slice(at, at + ROWS));

  const objects: string[] = [];
  const add = (body: string) => {
    objects.push(body);
    return objects.length;
  };
  const catalog = add('');
  const pagesRef = add('');
  const regular = add(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>'
  );
  const bold = add(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>'
  );
  const kids: number[] = [];
  pages.forEach((page, i) => {
    const footer = `${input.title} - page ${i + 1} of ${pages.length}`;
    const stream = pageContent(page, footer);
    const content = add(
      `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}endstream`
    );
    kids.push(
      add(
        `<< /Type /Page /Parent ${pagesRef} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
          `/Resources << /Font << /F1 ${regular} 0 R /F2 ${bold} 0 R >> >> /Contents ${content} 0 R >>`
      )
    );
  });
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesRef} 0 R >>`;
  objects[pagesRef - 1] =
    `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  const info = add('<< /Producer (Waivern Governance Tool) >>');

  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets)
    out += `${String(offset).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
