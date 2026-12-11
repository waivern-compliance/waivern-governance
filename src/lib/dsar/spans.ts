/**
 * Spans of a record's text, and what each redaction comes to.
 *
 * Pure. Positions count UTF-16 code units in the record's extracted text,
 * which is what a browser selection reports and what `String.slice` takes.
 */

export type Span = { start: number; end: number };

export type RedactionState = 'pending' | 'redact' | 'disclose';

type Decision = {
  outcome: 'redact' | 'disclose' | 'changed';
  start: number | null;
  end: number | null;
  reason: string | null;
  decidedAt: Date;
};

type ThirdParty = {
  decision: 'undecided' | 'disclose' | 'redact';
  decidedAt: Date | null;
};

/**
 * What a redaction comes to now: its latest decision, unless it has none, or
 * it is a mention of a person whose decision has changed since the mention
 * was confirmed, which then needs confirming again.
 */
export function stateOf(
  redaction: Span & { thirdPartyId: string | null },
  decisions: readonly Decision[],
  thirdParty: ThirdParty | null
): { state: RedactionState; span: Span; reason: string | null } {
  const sorted = [...decisions].sort(
    (a, b) => a.decidedAt.getTime() - b.decidedAt.getTime()
  );
  const latest = sorted[sorted.length - 1];
  // A decision that keeps or changes only the reason carries no span: the
  // span is the last one any decision set.
  const spanned = sorted.findLast((d) => d.start !== null && d.end !== null);
  const own = { start: redaction.start, end: redaction.end };
  if (!latest) return { state: 'pending', span: own, reason: null };
  if (redaction.thirdPartyId) {
    if (
      !thirdParty ||
      thirdParty.decision === 'undecided' ||
      !thirdParty.decidedAt ||
      latest.decidedAt < thirdParty.decidedAt
    )
      return { state: 'pending', span: own, reason: null };
  }
  const span = spanned ? { start: spanned.start!, end: spanned.end! } : own;
  return {
    state: latest.outcome === 'disclose' ? 'disclose' : 'redact',
    span,
    reason: latest.outcome === 'disclose' ? null : latest.reason
  };
}

/** Whether a span lies inside text of this length and covers something. */
export function validSpan(span: Span, length: number): boolean {
  return (
    Number.isInteger(span.start) &&
    Number.isInteger(span.end) &&
    span.start >= 0 &&
    span.end > span.start &&
    span.end <= length
  );
}

/**
 * Trim whitespace from either end of a selection, so a redaction covers what
 * was meant and the marker does not swallow the line break after it.
 */
export function trimSpan(text: string, span: Span): Span {
  let { start, end } = span;
  while (start < end && /\s/.test(text[start])) start += 1;
  while (end > start && /\s/.test(text[end - 1])) end -= 1;
  return { start, end };
}

/**
 * The text cut at every span boundary, each piece with the ids of the spans
 * covering it: what the workbench renders, one element per piece, so a
 * selection can be turned back into positions.
 */
export function segments<T extends Span & { id: string }>(
  length: number,
  spans: readonly T[]
): Array<{ start: number; end: number; ids: string[] }> {
  const cuts = new Set<number>([0, length]);
  for (const s of spans) {
    cuts.add(Math.max(0, Math.min(length, s.start)));
    cuts.add(Math.max(0, Math.min(length, s.end)));
  }
  const points = [...cuts].sort((a, b) => a - b);
  const out: Array<{ start: number; end: number; ids: string[] }> = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const start = points[i];
    const end = points[i + 1];
    if (end <= start) continue;
    out.push({
      start,
      end,
      ids: spans.filter((s) => s.start < end && s.end > start).map((s) => s.id)
    });
  }
  return out;
}
