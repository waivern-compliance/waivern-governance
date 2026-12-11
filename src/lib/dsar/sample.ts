/**
 * The approver's sample of a disclosure's decisions.
 *
 * Pure. A tenth of the decisions not already shown in full, at least ten and
 * at most fifty (issue #117 decision 4), drawn from a seed recorded when the
 * disclosure is submitted. The approver is not known then, and decisions they
 * made themselves are left out of what they check, so the draw is made from
 * the seed and the pool that remains for them: the same seed and the same
 * approver always give the same sample, which anyone can redraw from the
 * audit trail.
 */
import { createHash } from 'node:crypto';

export const SAMPLE_SHARE = 0.1;
export const SAMPLE_MIN = 10;
export const SAMPLE_MAX = 50;

export function sampleSize(pool: number): number {
  if (pool <= 0) return 0;
  return Math.min(
    pool,
    Math.max(SAMPLE_MIN, Math.min(SAMPLE_MAX, Math.ceil(pool * SAMPLE_SHARE)))
  );
}

/** A number in [0, bound) from the seed and a counter. */
function draw(seed: string, counter: number, bound: number): number {
  const digest = createHash('sha256').update(`${seed}:${counter}`).digest();
  return digest.readUInt32BE(0) % bound;
}

/** The sample: the pool in a fixed order, shuffled from the seed, cut to size. */
export function drawSample<T extends { id: string }>(
  seed: string,
  pool: readonly T[]
): T[] {
  const items = [...pool].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  );
  const n = sampleSize(items.length);
  for (let i = 0; i < n; i += 1) {
    const j = i + draw(seed, i, items.length - i);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items.slice(0, n);
}
