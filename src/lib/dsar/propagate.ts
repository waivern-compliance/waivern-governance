import type { Span } from './spans';

/**
 * Finding text decided in one record wherever it appears again in the
 * request (issue #117, section 4.1): email threads quote earlier messages,
 * and the same person is named in record after record.
 *
 * Text is compared after normalising what an email client changes when it
 * quotes: the `>` markers at the start of quoted lines, line wrapping and
 * other runs of white space, and letter case. Positions found are mapped back
 * to the original text, so a proposal lands on the words as they stand.
 */

/** The text normalised, and for each of its characters, where it came from. */
export type Normalised = { text: string; from: number[] };

const SPACE = /\s/;
/** Quote markers at the start of a line: `> `, `>> `, `> > `. */
const QUOTE_MARKERS = /^[ \t]*(?:>[ \t]?)+/;

export function normalise(text: string): Normalised {
  const out: string[] = [];
  const from: number[] = [];
  let lineStart = true;
  let i = 0;
  while (i < text.length) {
    if (lineStart) {
      lineStart = false;
      const marker = QUOTE_MARKERS.exec(text.slice(i, i + 200));
      if (marker && marker[0].includes('>')) {
        i += marker[0].length;
        continue;
      }
    }
    const ch = text[i];
    if (ch === '\n') lineStart = true;
    if (SPACE.test(ch)) {
      // One space for any run, and none at the start.
      if (out.length > 0 && out[out.length - 1] !== ' ') {
        out.push(' ');
        from.push(i);
      }
      i += 1;
      continue;
    }
    const lower = ch.toLowerCase();
    // Folding that changes length would break the map; keep those as they are.
    out.push(lower.length === 1 ? lower : ch);
    from.push(i);
    i += 1;
  }
  if (out[out.length - 1] === ' ') {
    out.pop();
    from.pop();
  }
  return { text: out.join(''), from };
}

/** Too short to say it is the same thing: initials, "Mr", a number. */
export const SHORTEST = 3;

const WORD = /[\p{L}\p{N}]/u;

/**
 * Every place `needle` appears in `haystack`, as spans of the original text,
 * whole words only: "Ann" is not found inside "Annual".
 */
export function occurrences(
  haystack: Normalised,
  original: string,
  needle: string
): Span[] {
  const wanted = normalise(needle).text;
  if (wanted.replace(/\s/g, '').length < SHORTEST) return [];
  const found: Span[] = [];
  let at = haystack.text.indexOf(wanted);
  while (at !== -1) {
    const end = at + wanted.length;
    const before = at > 0 ? haystack.text[at - 1] : '';
    const after = end < haystack.text.length ? haystack.text[end] : '';
    const wordStart = WORD.test(wanted[0]);
    const wordEnd = WORD.test(wanted[wanted.length - 1]);
    if (!(wordStart && WORD.test(before)) && !(wordEnd && WORD.test(after))) {
      const start = haystack.from[at];
      const last = haystack.from[end - 1];
      found.push({ start, end: last + 1 });
    }
    at = haystack.text.indexOf(wanted, at + 1);
  }
  return found.filter((s) => s.end <= original.length);
}

/** Whether two spans share any text. */
export function overlaps(a: Span, b: Span): boolean {
  return a.start < b.end && b.start < a.end;
}

/** A record as the matching sees it. */
export type MatchRecord = {
  id: string;
  text: string | null;
  disposition: string;
};

/** A redaction or a mention, where it stands now. */
export type MatchSource = {
  redactionId: string;
  recordId: string;
  span: Span;
  state: 'pending' | 'redact' | 'disclose';
  thirdPartyId: string | null;
};

/** Somewhere decided text appears again with nothing decided about it. */
export type Proposal = Span & {
  recordId: string;
  sourceRedactionId: string;
  thirdPartyId: string | null;
  /** Redacted where it was decided: leaving it here would be inconsistent. */
  redacted: boolean;
};

/**
 * Records whose text may be given to the requester, so whose consistency
 * matters. Nothing of a withheld record is disclosed.
 */
const SEARCHED = new Set(['undecided', 'release']);

/**
 * Where text redacted, or marked as a mention of a person, appears again in
 * the request's records with nothing decided about it: no redaction, mention
 * or suggestion over any of it. Mentions come first, so a person's name is
 * proposed as theirs rather than as a bare redaction.
 */
export function proposals(input: {
  records: readonly MatchRecord[];
  sources: readonly MatchSource[];
  /** Everything already marked or suggested, by record. */
  covered: ReadonlyMap<string, readonly Span[]>;
}): Proposal[] {
  const texts = new Map(input.records.map((r) => [r.id, r.text]));
  const targets = input.records
    .filter((r) => r.text !== null && SEARCHED.has(r.disposition))
    .map((r) => ({ id: r.id, text: r.text!, normalised: normalise(r.text!) }));
  const taken = new Map(
    targets.map((t) => [t.id, [...(input.covered.get(t.id) ?? [])]])
  );

  const ordered = [
    ...input.sources.filter((s) => s.thirdPartyId),
    ...input.sources.filter((s) => !s.thirdPartyId && s.state === 'redact')
  ];
  const needleOf = (s: MatchSource) =>
    texts.get(s.recordId)?.slice(s.span.start, s.span.end) ?? null;
  // Words redacted anywhere are redacted words, whichever source finds them.
  const redactedWords = new Set(
    ordered
      .filter((s) => s.state === 'redact')
      .flatMap((s) => {
        const needle = needleOf(s);
        return needle === null ? [] : [normalise(needle).text];
      })
  );
  const out: Proposal[] = [];
  const searched = new Set<string>();
  for (const source of ordered) {
    const needle = needleOf(source);
    if (needle === null) continue;
    // The same words decided twice are searched for once, for the first.
    const key = normalise(needle).text;
    if (searched.has(key)) continue;
    searched.add(key);
    for (const target of targets) {
      for (const span of occurrences(target.normalised, target.text, needle)) {
        const mine = taken.get(target.id)!;
        if (mine.some((c) => overlaps(c, span))) continue;
        mine.push(span);
        out.push({
          ...span,
          recordId: target.id,
          sourceRedactionId: source.redactionId,
          thirdPartyId: source.thirdPartyId,
          redacted: redactedWords.has(key)
        });
      }
    }
  }
  return out;
}
