/**
 * Does a disclosure still hold what was redacted?
 *
 * Every output is read back with the platform's own reader, exactly as a
 * requester's software would read its text, and every redacted passage is
 * searched for in normalised forms: case, spacing, typographic quotes and
 * dashes, and a word hyphenated across a line break. Any hit fails the check
 * and names the record. An output the reader cannot read fails too, unless a
 * person compared it with the original by eye and said so.
 *
 * Results are counts, never text: the check's own record must not hold what
 * it was looking for.
 */
import { textFrom } from '@/lib/documents/text';

import { fromWinAnsiRead } from './pdf-writer';

/** Shorter than this, a passage is a word that occurs anywhere, and searching for it proves nothing. */
const MIN_SPACED = 2;
/** Long enough that the run of its letters and digits will not occur by chance. */
const MIN_COMPACT = 8;

export function spaced(text: string): string {
  return (
    text
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[­​-‍﻿]/g, '')
      .replace(/[‘’‚′]/g, "'")
      .replace(/[“”„″]/g, '"')
      .replace(/[‐-―−]/g, '-')
      // A word broken at the end of a line: "Pri-\nya" is "Priya".
      .replace(/-\s*\n\s*/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

export function compact(text: string): string {
  return spaced(text).replace(/[^\p{L}\p{N}]/gu, '');
}

const isWordChar = (ch: string | undefined) =>
  ch !== undefined && /[\p{L}\p{N}]/u.test(ch);

/** Whether `needle` occurs in `hay` as a whole word or phrase, not inside a longer word. */
function occurs(hay: string, needle: string): boolean {
  let from = 0;
  for (;;) {
    const at = hay.indexOf(needle, from);
    if (at === -1) return false;
    const before = hay[at - 1];
    const after = hay[at + needle.length];
    const startsWord = isWordChar(needle[0]);
    const endsWord = isWordChar(needle[needle.length - 1]);
    if (
      (!startsWord || !isWordChar(before)) &&
      (!endsWord || !isWordChar(after))
    )
      return true;
    from = at + 1;
  }
}

/** How many of the redacted passages still appear in this text. */
export function leaks(output: string, removed: readonly string[]): number {
  const outSpaced = spaced(output);
  const outCompact = compact(output);
  let hits = 0;
  for (const passage of new Set(removed)) {
    const s = spaced(passage);
    const c = compact(passage);
    if (c.length < MIN_SPACED) continue;
    if (
      occurs(outSpaced, s) ||
      (c.length >= MIN_COMPACT && outCompact.includes(c))
    )
      hits += 1;
  }
  return hits;
}

export type LeakResult =
  | { status: 'passed'; searched: number }
  | { status: 'failed'; searched: number; hits: number }
  | { status: 'unreadable'; searched: number; reason: string };

/** Read an output back and search it for what was removed. */
export function checkOutput(
  contentType: string,
  bytes: Buffer,
  removed: readonly string[]
): LeakResult {
  const searched = new Set(removed).size;
  const read = textFrom(contentType, bytes, { whole: true });
  if (!read.ok) return { status: 'unreadable', searched, reason: read.reason };
  const text =
    contentType === 'application/pdf' ? fromWinAnsiRead(read.text) : read.text;
  const hits = leaks(text, removed);
  return hits
    ? { status: 'failed', searched, hits }
    : { status: 'passed', searched };
}
