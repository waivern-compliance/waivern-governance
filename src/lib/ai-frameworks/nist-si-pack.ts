import type { GeneralCategory } from '@/lib/risk/general-categories';

import { NIST_AI_RMF } from './nist-pack';
import { SI_RMF } from './nist-si-rmf';
import type { AiFrameworkPack } from './types';

/**
 * What the SI RMF 2.0 draft adds to the NIST set: its eighth characteristic,
 * "Accurate, with Systematic Error Managed" (section 3.8). It brings its own
 * treatments, because the Playbook was written for AI RMF 1.0.
 *
 * "Fair, with harmful bias managed" stays beside it, although the draft narrows
 * fairness and calls systematic error bias: harm to people from unequal
 * outcomes is still a risk under UK law, and is not a question of accuracy.
 *
 * The appetite guidance is Waivern's, as it is for the other characteristics.
 */
export const ACCURACY_CATEGORY: GeneralCategory = {
  value: 'accurate_error_managed',
  label: 'Accurate, with systematic error managed',
  summary:
    'Outputs are close to the true values, and errors that lean one way are found and managed. Unequal or unfair outcomes for people are filed under Fair, with harmful bias managed.',
  appetiteGuidance: {
    averse:
      'Only systems whose accuracy is measured in the conditions they will meet, with no known systematic error.',
    minimal:
      'Small, measured errors, where a person checks every output that matters.',
    cautious:
      'Known systematic error accepted where it is measured, disclosed to those relying on the output, and monitored.',
    open: 'Unmeasured accuracy accepted for low-impact uses, with errors recorded and reviewed.'
  },
  treatments: [
    {
      key: 'si_rmf_draft.accurate.realistic_tests',
      theme: 'Section 3.8',
      categories: ['accurate_error_managed'],
      treatment: 'limitation',
      text: 'Before deployment, measure accuracy on clearly defined, realistic test data that represents the conditions the system will meet.'
    },
    {
      key: 'si_rmf_draft.accurate.systematic_error',
      theme: 'MEASURE 2.11',
      categories: ['accurate_error_managed'],
      treatment: 'limitation',
      text: 'Test outputs for systematic error as well as average accuracy: results that are consistently too high or too low, overall or in particular conditions.'
    },
    {
      key: 'si_rmf_draft.accurate.training_data',
      theme: 'Section 3.8',
      categories: ['accurate_error_managed'],
      treatment: 'limitation',
      text: 'Compare the training data with the conditions and people the system will serve, and correct over- or under-representation that affects its results.'
    },
    {
      key: 'si_rmf_draft.accurate.track_in_use',
      theme: 'MEASURE 3.1',
      categories: ['accurate_error_managed'],
      treatment: 'limitation',
      text: 'Track accuracy in live use, and assess the system again when its performance changes or it is used in a new context.'
    },
    {
      key: 'si_rmf_draft.accurate.overrides',
      theme: 'MEASURE 3.3',
      categories: ['accurate_error_managed'],
      treatment: 'limitation',
      text: "Record when people override the system's outputs and why, and use the pattern to find errors it makes repeatedly."
    },
    {
      key: 'si_rmf_draft.accurate.withdraw',
      theme: 'MANAGE 2.4',
      categories: ['accurate_error_managed'],
      treatment: 'avoidance',
      text: 'Set how much error is tolerable, and replace or switch off a system that exceeds it.'
    }
  ],
  treatmentSource: {
    name: 'the SI RMF 2.0 draft',
    detail: `Condensed by Waivern from NIST's ${SI_RMF.status}, which may change; each names the section or subcategory it comes from.`,
    tag: 'from SI RMF 2.0 draft'
  }
};

/** Beside the characteristics, before the two categories that are not NIST's. */
const at = NIST_AI_RMF.categories.findIndex((c) => c.value === 'financial');

/** The NIST set for an organisation that has opted in to the draft: all of it, and the draft's addition. */
export const NIST_SI_RMF_DRAFT: AiFrameworkPack = {
  ...NIST_AI_RMF,
  categories: [
    ...NIST_AI_RMF.categories.slice(0, at),
    ACCURACY_CATEGORY,
    ...NIST_AI_RMF.categories.slice(at)
  ],
  appetiteGuidance: {
    ...NIST_AI_RMF.appetiteGuidance,
    [ACCURACY_CATEGORY.value]: ACCURACY_CATEGORY.appetiteGuidance
  },
  categoriesName:
    "NIST's characteristics of trustworthy AI, including accuracy from the SI RMF 2.0 draft, with financial and legal risk"
};
