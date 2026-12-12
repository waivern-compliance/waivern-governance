import type { Span } from './spans';

/**
 * Tie what a model quoted to the text it was sent (issue #117, section 4.2).
 *
 * Pure. A quote must be found at the position the model gave, or as the one
 * occurrence near it, or as the one occurrence in the chunk. Anything else -
 * a quote not in the text, or one that appears several times with no way to
 * tell which was meant - is dropped and counted, never guessed at: a
 * redaction in the wrong place discloses what it was meant to hide.
 */

const NEAR = 200;

function occurrences(text: string, quote: string): number[] {
  const found: number[] = [];
  let at = text.indexOf(quote);
  while (at !== -1) {
    found.push(at);
    at = text.indexOf(quote, at + 1);
  }
  return found;
}

export function anchor(
  text: string,
  quote: string,
  stated?: number | null
): Span | null {
  if (!quote.trim()) return null;
  if (
    typeof stated === 'number' &&
    stated >= 0 &&
    text.slice(stated, stated + quote.length) === quote
  )
    return { start: stated, end: stated + quote.length };
  const all = occurrences(text, quote);
  if (all.length === 1) return { start: all[0], end: all[0] + quote.length };
  if (typeof stated === 'number') {
    const near = all.filter((a) => Math.abs(a - stated) <= NEAR);
    if (near.length === 1)
      return { start: near[0], end: near[0] + quote.length };
  }
  return null;
}
