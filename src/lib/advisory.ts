import { waivernHosted } from './hosting';
import { httpsUrl } from './https-url';

/**
 * Advisory time sold in advance, on Waivern's hosted service only.
 *
 * Stripe payment links take the money and work out VAT, and send the buyer on
 * to book. Nothing about a purchase reaches this application, so the prices
 * here only describe what the payment links charge: change both together.
 */

export const BLOCK_HOURS = 6;
/** What a block costs, in hours. The rest is the saving for buying ahead. */
export const BLOCK_HOURS_CHARGED = 5;
/** How long bought time can be used for. */
export const EXPIRY_MONTHS = 12;
/** How long an untouched purchase can be refunded in full. */
export const REFUND_DAYS = 14;

/**
 * Set by hand rather than converted, so a price does not move between
 * reading the page and paying. Before VAT.
 */
export const ADVISORY_PRICES = [
  { currency: 'USD', symbol: '$', hour: 100 },
  { currency: 'GBP', symbol: '£', hour: 80 },
  { currency: 'EUR', symbol: '€', hour: 95 }
] as const;

/** The section of `/services` that sells it. */
export const ADVISORY_SECTION_ID = 'book-time';

export type AdvisoryOffer = {
  blockUrl: string;
  hourUrl: string;
  termsUrl: string;
};

/**
 * What is on sale, or null for nothing. All three addresses are needed:
 * without the terms a buyer cannot see what they are agreeing to, and without
 * the single hour there is no price the block is a saving on.
 */
export function advisoryOffer(
  env: Record<string, string | undefined> = process.env
): AdvisoryOffer | null {
  if (!waivernHosted(env)) return null;
  const blockUrl = httpsUrl(env.ADVISORY_BLOCK_URL);
  const hourUrl = httpsUrl(env.ADVISORY_HOUR_URL);
  const termsUrl = httpsUrl(env.ADVISORY_TERMS_URL);
  if (!blockUrl || !hourUrl || !termsUrl) return null;
  return { blockUrl, hourUrl, termsUrl };
}
