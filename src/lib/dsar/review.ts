/**
 * What the approver of a disclosure looks at (issue #117 decision 4).
 *
 * Pure. Shown in full: changed decisions, third parties disclosed against a
 * suggestion to redact (a mention taken up from a suggestion and disclosed, or
 * a suggestion about somebody else rejected), special category data about
 * somebody else, Schedule 3 redactions, whole records left out, and records
 * checked by eye. Then a sample of the rest, drawn from the seed recorded at
 * submission, leaving out the decisions the approver made themselves, whose
 * share is shown instead.
 *
 * The rest are decisions too: each redaction decided, each other suggestion
 * rejected, and each record released, since releasing a record is the
 * decision that nothing else in it needed leaving out.
 */
import { drawSample } from './sample';

export type FullReason =
  | 'changed'
  | 'against_suggestion'
  | 'special'
  | 'schedule3'
  | 'withheld'
  | 'checked_by_eye';

export const FULL_REASON_LABEL: Record<FullReason | 'sample', string> = {
  changed: 'Changed after it was first decided',
  against_suggestion: 'Somebody else disclosed against a suggestion to redact',
  special: 'Special category or criminal offence data about somebody else',
  schedule3: 'Health, social work, education or child abuse data (Schedule 3)',
  withheld: 'A whole record left out',
  checked_by_eye: 'Checked by eye, not by the leak check',
  sample: 'Drawn at random'
};

export type ReviewRedaction = {
  id: string;
  recordId: string;
  state: 'pending' | 'redact' | 'disclose';
  origin: 'manual' | 'pattern' | 'model' | 'propagated';
  category:
    'third_party' | 'third_party_special' | 'not_requester' | 'exemption';
  thirdPartyId: string | null;
  /** Decided again after it was first decided: redacted then disclosed, or its span or reason changed. */
  changed: boolean;
  /** Who made the latest decision. */
  decidedBy: string | null;
  /** Whether the reason cited is a Schedule 3 paragraph. */
  schedule3: boolean;
};

/** A suggestion somebody rejected: its passage is disclosed as it stands. */
export type ReviewSuggestion = {
  id: string;
  recordId: string;
  category:
    'third_party' | 'third_party_special' | 'not_requester' | 'exemption';
  rejectedBy: string | null;
};

export type ReviewRecord = {
  id: string;
  disposition: string;
  disposedBy: string | null;
  checkedByEye: boolean;
};

export type ReviewItem = {
  kind: 'redaction' | 'record' | 'suggestion';
  id: string;
  recordId: string;
  why: FullReason | 'sample';
};

const LEFT_OUT = new Set(['withhold', 'not_requester', 'manual_unstructured']);

export function reviewItems(input: {
  records: readonly ReviewRecord[];
  redactions: readonly ReviewRedaction[];
  rejected?: readonly ReviewSuggestion[];
  seed: string;
  approverUserId: string;
  /**
   * Sample the approver's own decisions too: where the handler signs off
   * alone, every decision is theirs.
   */
  includeOwn?: boolean;
}): {
  full: ReviewItem[];
  sample: ReviewItem[];
  /** Decisions in the disclosure, and how many the approver made. */
  decisions: number;
  theirs: number;
  /** What the sample was drawn from. */
  pool: number;
} {
  const full: ReviewItem[] = [];
  const rest: Array<ReviewItem & { decidedBy: string | null }> = [];
  const released = new Set(
    input.records.filter((r) => r.disposition === 'release').map((r) => r.id)
  );

  for (const r of input.records) {
    const why: FullReason | null = LEFT_OUT.has(r.disposition)
      ? 'withheld'
      : r.checkedByEye
        ? 'checked_by_eye'
        : null;
    const item = { kind: 'record' as const, id: r.id, recordId: r.id };
    if (why) full.push({ ...item, why });
    else if (r.disposition === 'release')
      rest.push({ ...item, why: 'sample', decidedBy: r.disposedBy });
  }
  for (const d of input.redactions) {
    // Redactions in a record left out whole are not in the disclosure.
    if (d.state === 'pending' || !released.has(d.recordId)) continue;
    const why: FullReason | null = d.changed
      ? 'changed'
      : d.thirdPartyId && d.origin !== 'manual' && d.state === 'disclose'
        ? 'against_suggestion'
        : d.category === 'third_party_special'
          ? 'special'
          : d.schedule3 && d.state === 'redact'
            ? 'schedule3'
            : null;
    const item = { kind: 'redaction' as const, id: d.id, recordId: d.recordId };
    if (why) full.push({ ...item, why });
    else rest.push({ ...item, why: 'sample', decidedBy: d.decidedBy });
  }

  const rejected = (input.rejected ?? []).filter((r) =>
    released.has(r.recordId)
  );
  for (const r of rejected) {
    const item = {
      kind: 'suggestion' as const,
      id: r.id,
      recordId: r.recordId
    };
    if (r.category === 'third_party' || r.category === 'third_party_special')
      full.push({ ...item, why: 'against_suggestion' });
    else rest.push({ ...item, why: 'sample', decidedBy: r.rejectedBy });
  }

  const deciders = [
    ...input.records
      .filter((r) => r.disposition !== 'undecided')
      .map((r) => r.disposedBy),
    ...input.redactions
      .filter((d) => d.state !== 'pending' && released.has(d.recordId))
      .map((d) => d.decidedBy),
    ...rejected.map((r) => r.rejectedBy)
  ];
  const pool = input.includeOwn
    ? rest
    : rest.filter((i) => i.decidedBy !== input.approverUserId);
  return {
    full,
    sample: drawSample(input.seed, pool).map(({ kind, id, recordId, why }) => ({
      kind,
      id,
      recordId,
      why
    })),
    decisions: deciders.length,
    theirs: deciders.filter((u) => u === input.approverUserId).length,
    pool: pool.length
  };
}
