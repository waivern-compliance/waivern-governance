import type { nistEdition } from '@/db/schema';

import { coverageOf, type SubcategoryCoverage } from './levels/coverage';
import { draftCoverageOf } from './levels/draft-coverage';
import type { CompetenceLevel } from './levels/levels';
import {
  NIST_AI_RMF_SOURCE,
  NIST_CATEGORIES,
  NIST_FUNCTIONS,
  NIST_SUBCATEGORIES,
  type NistCategory,
  type NistFunction,
  type NistSubcategory
} from './nist-ai-rmf';
import {
  SI_RMF,
  SI_RMF_CATEGORIES,
  SI_RMF_FUNCTIONS,
  SI_RMF_SUBCATEGORIES,
  type SiRmfSubcategory
} from './nist-si-rmf';

export type NistEdition = (typeof nistEdition.enumValues)[number];

/** The edition an organisation works to unless it opts in to the draft. */
export const DEFAULT_NIST_EDITION: NistEdition = 'ai_rmf_1_0';

type Edition = {
  id: NistEdition;
  /** As it is named on screen. */
  label: string;
  publication: string;
  source: string;
  /** What `framework_profile_item.framework` holds for statuses under it. */
  profileFramework: string;
  /** What a status judged against it records as its text. */
  textEdition: string | null;
  /** The name of its profile when downloaded. */
  dataset: string;
  functions: ReadonlyArray<{
    fn: NistFunction;
    label: string;
    summary: string;
  }>;
  categories: ReadonlyArray<NistCategory & { title?: string }>;
  subcategories: ReadonlyArray<
    NistSubcategory & Partial<Omit<SiRmfSubcategory, keyof NistSubcategory>>
  >;
  coverageOf: (id: string, level: CompetenceLevel) => SubcategoryCoverage;
};

/**
 * The editions of NIST's framework: its text, what each competence level
 * claims against it, and where statuses judged against it are kept.
 *
 * Statuses are kept apart, so opting in to the draft and out again leaves the
 * AI RMF 1.0 profile exactly as it was.
 */
export const NIST_EDITIONS: Record<NistEdition, Edition> = {
  ai_rmf_1_0: {
    id: 'ai_rmf_1_0',
    label: 'AI RMF 1.0',
    publication: 'NIST AI 100-1',
    source: NIST_AI_RMF_SOURCE,
    profileFramework: 'nist_ai_rmf',
    textEdition: null,
    dataset: 'nist-ai-rmf-profile',
    functions: NIST_FUNCTIONS,
    categories: NIST_CATEGORIES,
    subcategories: NIST_SUBCATEGORIES,
    coverageOf
  },
  si_rmf_2_0_draft: {
    id: 'si_rmf_2_0_draft',
    label: 'SI RMF 2.0 (draft)',
    publication: `${SI_RMF.publication}, ${SI_RMF.status}`,
    source: SI_RMF.source,
    profileFramework: 'nist_si_rmf_2',
    textEdition: SI_RMF.edition,
    dataset: 'nist-si-rmf-2-draft-profile',
    functions: SI_RMF_FUNCTIONS,
    categories: SI_RMF_CATEGORIES,
    subcategories: SI_RMF_SUBCATEGORIES,
    coverageOf: draftCoverageOf
  }
};

export function isNistEdition(value: unknown): value is NistEdition {
  return typeof value === 'string' && value in NIST_EDITIONS;
}
