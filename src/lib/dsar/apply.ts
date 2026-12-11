/**
 * Redactions applied to a record's text, for the disclosure.
 *
 * Pure. Each decided redaction is replaced by a visible marker; the length of
 * what was removed is not kept, because the length of a short name can itself
 * identify the person. Overlapping redactions are merged, so nothing between
 * them survives and no marker sits inside another.
 *
 * The marker shows the reason inline ("[redacted - DPA 2018 Sch. 2 para 19]")
 * or only "[redacted]", as the organisation chose. Where telling the requester
 * the reason would undermine its purpose, it is left out whatever the choice.
 */

export type Cut = {
  start: number;
  end: number;
  /** What the marker may say, or null where the reason is not given. */
  label: string | null;
};

export const MARKER = '[redacted]';

export function marker(label: string | null): string {
  return label ? `[redacted - ${label}]` : MARKER;
}

/** Overlapping or touching cuts as one, with a label only where they all agree. */
export function merged(cuts: readonly Cut[]): Cut[] {
  const sorted = [...cuts]
    .filter((c) => c.end > c.start)
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Cut[] = [];
  for (const cut of sorted) {
    const last = out[out.length - 1];
    if (last && cut.start <= last.end) {
      last.end = Math.max(last.end, cut.end);
      if (last.label !== cut.label) last.label = null;
    } else out.push({ ...cut });
  }
  return out;
}

/**
 * The text with every cut replaced by its marker, and what was removed, for
 * the leak check to search the output for.
 */
export function applyCuts(
  text: string,
  cuts: readonly Cut[]
): { text: string; removed: string[] } {
  const parts: string[] = [];
  let at = 0;
  for (const cut of merged(cuts)) {
    parts.push(text.slice(at, cut.start), marker(cut.label));
    at = cut.end;
  }
  parts.push(text.slice(at));
  return {
    text: parts.join(''),
    removed: cuts
      .filter((c) => c.end > c.start)
      .map((c) => text.slice(c.start, c.end))
  };
}
