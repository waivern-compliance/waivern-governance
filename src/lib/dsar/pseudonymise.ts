import type { PatternFinding } from './patterns';
import type { Span } from './spans';

/**
 * What leaves the platform when a record is read by a model (issue #117,
 * section 7).
 *
 * Pure. The requester is the one person the model never needs to identify,
 * so their name is replaced with ⟦REQUESTER⟧. Identifiers found by shape are
 * replaced with stable tokens (⟦EMAIL 1⟧), the same token wherever the same
 * identifier appears, so the model can still say whose they look like
 * without being sent them. The mapping stays on the server, and every
 * position the model returns is mapped back to the original text.
 */

export const REQUESTER_TOKEN = '⟦REQUESTER⟧';

type Replacement = Span & { token: string; kind: string };

export type Pseudonymised = {
  text: string;
  /** Counts by kind of what was replaced, for the run's record. Never the values. */
  counts: Record<string, number>;
  replacements: Replacement[];
};

const TITLES = ['mr', 'mrs', 'ms', 'miss', 'mx', 'dr', 'prof'];

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The forms of the requester's name worth replacing: the name as recorded,
 * "Surname, Forename", and a title with the surname. A forename alone is not
 * replaced: another person with the same forename would vanish from what the
 * model reads, and a missed third party is the worst failure there is.
 */
export function nameVariants(name: string): string[] {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return [];
  const variants = new Set([parts.join(' ')]);
  if (parts.length >= 2) {
    const surname = parts[parts.length - 1];
    const forenames = parts.slice(0, -1).join(' ');
    variants.add(`${surname}, ${forenames}`);
    variants.add(`${parts[0]} ${surname}`);
    if (surname.length > 1)
      for (const t of TITLES) {
        variants.add(`${t} ${surname}`);
        variants.add(`${t}. ${surname}`);
      }
  }
  // Longest first, so "Jane Anne Smith" is taken before "Jane Smith".
  return [...variants].sort((a, b) => b.length - a.length);
}

const TOKEN_KIND: Record<string, string> = {
  'email address': 'EMAIL',
  'national insurance number': 'NI NUMBER',
  'payment card number': 'CARD',
  'UK telephone number': 'PHONE',
  'UK postcode': 'POSTCODE',
  'IP address': 'IP'
};

function overlaps(a: Span, b: Span): boolean {
  return a.start < b.end && b.start < a.end;
}

export function pseudonymise(
  text: string,
  requesterName: string,
  identifiers: readonly PatternFinding[],
  /** The requester's own identifiers, which become the requester's token too. */
  ownIdentifiers: readonly PatternFinding[] = []
): Pseudonymised {
  const chosen: Replacement[] = [];
  const take = (r: Replacement) => {
    if (!chosen.some((c) => overlaps(c, r))) chosen.push(r);
  };

  for (const variant of nameVariants(requesterName)) {
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}])${escape(variant).replace(/ /g, '\\s+')}(?![\\p{L}\\p{N}])`,
      'giu'
    );
    for (const m of text.matchAll(pattern))
      take({
        start: m.index,
        end: m.index + m[0].length,
        token: REQUESTER_TOKEN,
        kind: 'requester name'
      });
  }
  for (const own of ownIdentifiers)
    take({ ...own, token: REQUESTER_TOKEN, kind: 'requester identifier' });

  const numbering = new Map<string, string>();
  const perKind = new Map<string, number>();
  for (const f of identifiers) {
    const kind = TOKEN_KIND[f.kind] ?? 'IDENTIFIER';
    const key = `${kind}:${f.quoted.toLowerCase().replace(/\s+/g, '')}`;
    let token = numbering.get(key);
    if (!token) {
      const n = (perKind.get(kind) ?? 0) + 1;
      perKind.set(kind, n);
      token = `⟦${kind} ${n}⟧`;
      numbering.set(key, token);
    }
    take({ start: f.start, end: f.end, token, kind: f.kind });
  }

  chosen.sort((a, b) => a.start - b.start);
  let out = '';
  let at = 0;
  const counts: Record<string, number> = {};
  for (const r of chosen) {
    out += text.slice(at, r.start) + r.token;
    at = r.end;
    counts[r.kind] = (counts[r.kind] ?? 0) + 1;
  }
  out += text.slice(at);
  return { text: out, counts, replacements: chosen };
}

/**
 * Map a span in the pseudonymised text back to the original.
 *
 * A boundary inside a token moves outward to the whole of what the token
 * replaced: a quote that covers part of ⟦EMAIL 1⟧ covers the email address.
 */
export function toOriginal(p: Pseudonymised, span: Span): Span {
  const map = (pos: number, edge: 'start' | 'end'): number => {
    let shift = 0;
    for (const r of p.replacements) {
      const tokenStart = r.start + shift;
      const tokenEnd = tokenStart + r.token.length;
      if (pos <= tokenStart) return pos - shift;
      if (pos < tokenEnd) return edge === 'start' ? r.start : r.end;
      if (pos === tokenEnd) return r.end;
      shift += r.token.length - (r.end - r.start);
    }
    return pos - shift;
  };
  return { start: map(span.start, 'start'), end: map(span.end, 'end') };
}

/** Whether a quote is nothing but the requester's token: the requester is not a third party. */
export function onlyRequester(quote: string): boolean {
  return quote.replaceAll(REQUESTER_TOKEN, '').trim() === '';
}
