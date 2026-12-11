/**
 * A record's text in pieces a model can read (issue #117, section 4.2).
 *
 * Pure. Split at paragraph breaks, each piece under a size budget, with the
 * end of one piece repeated at the start of the next so a name split across
 * a boundary is still read whole somewhere. Each piece is sent as a fresh
 * call with no history. A paragraph longer than the budget is split at a
 * sentence or a space near the limit.
 */

export type Chunk = { start: number; text: string };

/** Characters per chunk: a few thousand words, well inside any current model's context. */
export const CHUNK_CHARS = 12_000;
const OVERLAP_CHARS = 400;

function cutPoint(text: string, from: number, limit: number): number {
  if (text.length - from <= limit) return text.length;
  const window = text.slice(from, from + limit);
  for (const sep of ['\n\n', '\n', '. ', ' ']) {
    const at = window.lastIndexOf(sep);
    if (at > limit / 2) return from + at + sep.length;
  }
  return from + limit;
}

export function chunks(
  text: string,
  limit = CHUNK_CHARS,
  overlap = Math.min(OVERLAP_CHARS, Math.floor(limit / 4))
): Chunk[] {
  if (text.length === 0) return [];
  const out: Chunk[] = [];
  let start = 0;
  for (;;) {
    const end = cutPoint(text, start, limit);
    out.push({ start, text: text.slice(start, end) });
    if (end >= text.length) return out;
    // Step back by the overlap, to a space so a word is not cut in two.
    let next = Math.max(end - overlap, start + 1);
    const space = text.lastIndexOf(' ', next);
    if (space > start) next = space + 1;
    start = next;
  }
}
