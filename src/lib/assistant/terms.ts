import { z } from 'zod';

/**
 * What an administrator confirms about the organisation's model before it may
 * read subject access records (issue #117, decision 3).
 *
 * Those records are other people's personal data, often special category, so
 * the provider handling them is a processor under UK GDPR Art 28 and, if it
 * processes outside the UK, a restricted transfer under Chapter V. The
 * platform cannot verify any of this; it records what a named person
 * confirmed, against which endpoint and model, and when.
 */

/** Who runs the model: a supplier under a processor agreement, or the organisation itself. */
export const PROVIDER_HOSTING = ['supplier', 'own_infrastructure'] as const;
export type ProviderHosting = (typeof PROVIDER_HOSTING)[number];

export const PROCESSING_LOCATIONS = ['uk', 'outside_uk'] as const;
export type ProcessingLocation = (typeof PROCESSING_LOCATIONS)[number];

/** A confirmation is reviewed yearly: terms and data locations change. */
export const TERMS_REVIEW_DAYS = 365;

const trimmed = z.string().trim();

export const providerTermsSchema = z
  .object({
    hosting: z.enum(PROVIDER_HOSTING),
    supplierId: z.uuid().optional(),
    dpaId: z.uuid().optional(),
    // A period, not a yes/no: most providers keep inputs for abuse monitoring
    // unless zero retention has been agreed, and "no" would be untrue.
    retentionPeriod: trimmed
      .min(1, 'Say how long the provider keeps what it is sent.')
      .max(200),
    noTraining: z.literal(true, {
      error:
        'Confirm the provider does not train on what it is sent. If it does, it cannot read subject access records.'
    }),
    processingLocation: z.enum(PROCESSING_LOCATIONS),
    processingPlace: trimmed
      .min(1, 'Say where the provider processes the data.')
      .max(200)
  })
  .superRefine((value, ctx) => {
    if (value.hosting !== 'supplier') return;
    if (!value.supplierId) {
      ctx.addIssue({
        code: 'custom',
        path: ['supplierId'],
        message: 'Choose the supplier in the register that provides the model.'
      });
    }
    if (!value.dpaId) {
      ctx.addIssue({
        code: 'custom',
        path: ['dpaId'],
        message:
          'Choose the processor agreement with that supplier (UK GDPR Art 28(3)).'
      });
    }
  });

export type ProviderTerms = z.infer<typeof providerTermsSchema>;

/**
 * Whether a confirmation still covers the provider as configured.
 *
 * It was given about one endpoint and one model. A different endpoint may be
 * a different company or region, and a different model may come under
 * different terms, so either change clears it.
 */
export function termsCover(
  confirmed: { baseUrl: string; model: string } | null | undefined,
  current: { baseUrl: string; model: string }
): boolean {
  if (!confirmed) return false;
  return (
    confirmed.baseUrl.trim() === current.baseUrl.trim() &&
    confirmed.model.trim() === current.model.trim()
  );
}

/** When the confirmation is due to be looked at again. */
export function termsReviewDue(confirmedAt: Date): Date {
  return new Date(confirmedAt.getTime() + TERMS_REVIEW_DAYS * 86_400_000);
}
