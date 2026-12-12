import { IDENTIFIER_RULES } from '@/lib/assistant/redact';

import type { Span } from './spans';

/**
 * Identifiers found by shape, without a model (issue #117, section 4.2).
 *
 * Pure. The same patterns the assistant strips from a chat question, found
 * here as spans in the record's text so they can be proposed like any other
 * suggestion, labelled "pattern match". They run whether or not a model is
 * set up. The requester's own identifiers are left out: their email address
 * is their data, not someone else's.
 */

export type PatternFinding = Span & { kind: string; quoted: string };

/** Lower case, spaces and punctuation stripped, so "07700 900 123" matches "07700900123". */
export function identifierKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9@.]/g, '');
}

function overlaps(a: Span, b: Span): boolean {
  return a.start < b.end && b.start < a.end;
}

export function findIdentifiers(
  text: string,
  /** The requester's own identifiers, as recorded on the request. */
  own: readonly string[] = []
): PatternFinding[] {
  const ownKeys = new Set(own.map(identifierKey).filter(Boolean));
  const found: PatternFinding[] = [];
  // In the order `redact()` applies them: a national insurance number is
  // found before the number rules could take it apart, and an earlier rule's
  // span is never claimed by a later one.
  for (const rule of IDENTIFIER_RULES) {
    const pattern = new RegExp(rule.pattern.source, rule.pattern.flags);
    for (const m of text.matchAll(pattern)) {
      const span = { start: m.index, end: m.index + m[0].length };
      if (found.some((f) => overlaps(f, span))) continue;
      if (ownKeys.has(identifierKey(m[0]))) continue;
      found.push({ ...span, kind: rule.kind, quoted: m[0] });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}
