/**
 * Manual unstructured data held by an FOI public authority: Data Protection
 * Act 2018 s.24(5)-(6).
 *
 * Pure. Checked against s.24 on legislation.gov.uk on 11 December 2026 (up to
 * date to 11 December 2026). Paper that is not in a filing system is personal
 * data only because the authority is an FOI public authority (UK GDPR Article
 * 2(1A)), and Article 15(1)-(3) need not be complied with for it where:
 * - (a) the request does not describe the data; or
 * - (b) the authority estimates that complying, so far as it relates to that
 *   data, would cost more than the appropriate maximum.
 * Under (b) the duty to confirm whether such data is processed remains,
 * unless confirming alone would cost more than the maximum (s.24(6)). Under
 * (a) it does not: s.24(6) names (b) only.
 *
 * The estimate is made under the regulations under FOIA s.12(5) (s.24(7)):
 * S.I. 2004/3244, staff time at £25 an hour. No regulations prescribing a
 * different maximum under s.24(8) were found on 11 December 2026, so the
 * figure used is that instrument's: £600 for a Schedule 1 Part I body, £450
 * for any other (as `costLimit` in `lib/foi/statutory.ts` holds for FOIA).
 * The FOI(S)A rate does not apply here: s.24 points at the FOIA regulations
 * whichever Act the authority answers requests under. The handler records
 * the hours, the rate and the total, so the arithmetic can be checked.
 *
 * It reaches only manual unstructured data. The rest of the request is
 * answered as usual.
 */
import { costLimit } from '@/lib/foi/statutory';

export const MANUAL_UNSTRUCTURED_CONDITIONS = {
  no_description:
    'The request does not describe the manual unstructured data (s.24(5)(a))',
  cost: 'Complying would cost more than the appropriate maximum (s.24(5)(b))'
} as const;
export type ManualUnstructuredCondition =
  keyof typeof MANUAL_UNSTRUCTURED_CONDITIONS;

export type ManualUnstructured = {
  condition: ManualUnstructuredCondition;
  /** For the cost condition: the estimate. */
  hours?: number;
  hourlyRate?: number;
  total?: number;
  appropriateMaximum?: number;
  centralGovernment?: boolean;
  /**
   * Whether the person has been, or will be, told whether such data about
   * them is processed. Under the cost condition s.24(6) keeps that duty, so
   * not confirming needs the cost of confirming alone to exceed the maximum,
   * said in words; under (a) it is not required.
   */
  confirmsHeld: boolean;
  confirmationCostReason?: string | null;
};

export const S24_PROVISION = 'DPA 2018 s.24(5)';

export class ManualUnstructuredRefused extends Error {}

/** The appropriate maximum and rate for an authority (S.I. 2004/3244 regs 3-4). */
export function appropriateMaximum(centralGovernment: boolean): {
  pounds: number;
  hourlyRate: number;
} {
  const limit = costLimit('foia', { centralGovernment })!;
  return { pounds: limit.pounds, hourlyRate: limit.hourlyRate };
}

/**
 * Check a s.24 decision and keep what it needs. Refuses, in words for the
 * person deciding, what s.24 does not allow.
 */
export function cleanManualUnstructured(
  input: Partial<Record<keyof ManualUnstructured, unknown>>,
  context: { foiAuthority: boolean; ukGdpr: boolean }
): ManualUnstructured {
  if (!context.foiAuthority)
    throw new ManualUnstructuredRefused(
      'Section 24 is for FOI public authorities only. Manual unstructured data is not personal data for anyone else, so there is nothing to withhold under it.'
    );
  if (!context.ukGdpr)
    throw new ManualUnstructuredRefused(
      'Section 24 is UK law about the UK GDPR. It is not available for a request under EU law or Part 3.'
    );
  const condition = input.condition;
  if (condition !== 'no_description' && condition !== 'cost')
    throw new ManualUnstructuredRefused(
      'Say which condition in s.24(5) applies: the request does not describe the data, or the cost would exceed the appropriate maximum.'
    );
  const confirmsHeld = input.confirmsHeld === true;
  const reason =
    typeof input.confirmationCostReason === 'string'
      ? input.confirmationCostReason.trim()
      : '';

  // s.24(6) keeps the duty to confirm for the cost condition only: under
  // (5)(a) Article 15(1)-(3) fall away whole, confirmation included.
  if (condition === 'no_description') return { condition, confirmsHeld };

  const hours = Number(input.hours);
  if (!Number.isFinite(hours) || hours <= 0)
    throw new ManualUnstructuredRefused(
      'Give the estimate in hours: determining whether the data is held, locating, retrieving and extracting it (S.I. 2004/3244 reg 4(3)).'
    );
  const centralGovernment = input.centralGovernment === true;
  const max = appropriateMaximum(centralGovernment);
  const rate = Number(input.hourlyRate ?? max.hourlyRate);
  if (!Number.isFinite(rate) || rate <= 0 || rate > max.hourlyRate)
    throw new ManualUnstructuredRefused(
      `Staff time is counted at £${max.hourlyRate} an hour (S.I. 2004/3244 reg 4(4)), not more.`
    );
  const total = Math.round(hours * rate * 100) / 100;
  if (total <= max.pounds)
    throw new ManualUnstructuredRefused(
      `${hours} hours at £${rate} is £${total}, within the appropriate maximum of £${max.pounds}, so the data must be provided.`
    );
  if (!confirmsHeld && !reason)
    throw new ManualUnstructuredRefused(
      'The duty to confirm whether such data is held remains (s.24(6)) unless confirming alone would exceed the maximum. Confirm it, or say why confirming alone would cost more.'
    );
  return {
    condition,
    hours,
    hourlyRate: rate,
    total,
    appropriateMaximum: max.pounds,
    centralGovernment,
    confirmsHeld,
    confirmationCostReason: confirmsHeld ? null : reason
  };
}
