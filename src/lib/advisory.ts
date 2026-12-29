import { waivernHosted } from './hosting';
import { httpsUrl } from './https-url';

/**
 * Advisory time sold in advance, on Waivern's hosted service only.
 *
 * Stripe payment links take the money and work out VAT, and send the buyer on
 * to book. Nothing about a purchase reaches this application, so the prices
 * here only describe what the payment links charge: change both together. The
 * hours, expiry and refund rule are also in the expert time terms
 * (`legal/documents.ts`).
 */

export const BLOCK_HOURS = 6;
/** What a block costs, in hours. The rest is the saving for buying ahead. */
export const BLOCK_HOURS_CHARGED = 5;
/** How long bought time can be used for. */
export const EXPIRY_MONTHS = 12;

/**
 * Set by hand rather than converted, so a price does not move between
 * reading the page and paying. Before VAT.
 */
export const ADVISORY_PRICES = [
  { currency: 'USD', symbol: '$', hour: 100 },
  { currency: 'GBP', symbol: '£', hour: 80 },
  { currency: 'EUR', symbol: '€', hour: 95 }
] as const;

/** The terms buyers accept, in their current version. */
export const ADVISORY_TERMS_PATH = '/legal/expert-time';

/** The section of `/services` that sells it. */
export const ADVISORY_SECTION_ID = 'book-time';

/** Where every offer of it inside the application leads. */
export const ADVISORY_HREF = `/services#${ADVISORY_SECTION_ID}`;

/**
 * What is said beside each kind of work. Fixed wording that says it is paid,
 * and claims nothing about the work or the deadline it is under.
 */
export const ADVICE_PROMPTS = {
  impactAssessment:
    'Want a second pair of eyes on this? Work through it with a Waivern expert, as a paid session.',
  accessRequest:
    'Not sure what to withhold? Talk it through with a Waivern expert, as a paid session.'
} as const;

/** Data protection and transfer assessments: what the experts on sale advise on. */
const IMPACT_ASSESSMENT_KINDS: readonly string[] = ['dpia', 'tra', 'tia'];

export function isImpactAssessment(templateKind: string): boolean {
  return IMPACT_ASSESSMENT_KINDS.includes(templateKind);
}

export type AdvisoryOffer = {
  blockUrl: string;
  hourUrl: string;
};

/**
 * What is on sale, or null for nothing. Both addresses are needed: without the
 * single hour there is no price the block is a saving on.
 */
export function advisoryOffer(
  env: Record<string, string | undefined> = process.env
): AdvisoryOffer | null {
  if (!waivernHosted(env)) return null;
  const blockUrl = httpsUrl(env.ADVISORY_BLOCK_URL);
  const hourUrl = httpsUrl(env.ADVISORY_HOUR_URL);
  if (!blockUrl || !hourUrl) return null;
  return { blockUrl, hourUrl };
}
