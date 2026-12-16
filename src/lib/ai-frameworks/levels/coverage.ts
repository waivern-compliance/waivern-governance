import { NIST_SUBCATEGORIES, subcategoryId } from '../nist-ai-rmf';
import type { ControlId } from './controls';
import type { CompetenceLevel } from './levels';
import type { TriggerId } from './triggers';

/**
 * What each level claims against the NIST AI RMF's 72 subcategories.
 *
 * Starter touches 27, 14 of them only partly; Basic GRC competence meets 42;
 * GRC Professional all 72. "Partly" means the subcategory's intent is met in a
 * simplified form a reviewer should not take for achievement. The other 30
 * are deferred, not dropped: each names why a buy-and-use organisation
 * leaves it for now and the trigger that brings it into scope.
 *
 * A claim is what the level's controls go towards, not a status. Whether an
 * organisation has met a subcategory stays people's judgement, recorded in
 * its profile.
 */

type InScope = {
  /** Starter's controls towards it, or null where it first comes in at Basic. */
  starter: { controls: readonly ControlId[]; partial: boolean } | null;
  basic: readonly (ControlId | 'cadence' | 'annual_cycle')[];
};

/** The crosswalk: each subcategory the two lighter levels cover, with the controls behind it. */
export const LEVEL_CROSSWALK: Readonly<Record<string, InScope>> = {
  'GOVERN 1.1': {
    starter: { controls: ['S2'], partial: false },
    basic: ['S2', 'annual_cycle']
  },
  'GOVERN 1.2': {
    starter: { controls: ['S3'], partial: false },
    basic: ['B1', 'S3']
  },
  'GOVERN 1.3': {
    starter: { controls: ['S5'], partial: true },
    basic: ['B1']
  },
  'GOVERN 1.4': { starter: null, basic: ['B1', 'B2'] },
  'GOVERN 1.5': {
    starter: { controls: ['S10'], partial: false },
    basic: ['cadence', 'B7']
  },
  'GOVERN 1.6': {
    starter: { controls: ['S4'], partial: false },
    basic: ['S4']
  },
  'GOVERN 1.7': { starter: null, basic: ['B10'] },
  'GOVERN 2.1': {
    starter: { controls: ['S1'], partial: false },
    basic: ['B2']
  },
  'GOVERN 2.2': {
    starter: { controls: ['S3'], partial: true },
    basic: ['B5']
  },
  'GOVERN 2.3': {
    starter: { controls: ['S1', 'S7'], partial: false },
    basic: ['B1', 'cadence']
  },
  'GOVERN 3.2': {
    starter: { controls: ['S8'], partial: true },
    basic: ['B2']
  },
  'GOVERN 4.1': { starter: null, basic: ['B2'] },
  'GOVERN 4.2': {
    starter: { controls: ['S5'], partial: true },
    basic: ['B3']
  },
  'GOVERN 5.1': {
    starter: { controls: ['S9'], partial: true },
    basic: ['B8']
  },
  'GOVERN 5.2': { starter: null, basic: ['B8'] },
  'GOVERN 6.1': {
    starter: { controls: ['S6'], partial: false },
    basic: ['B4']
  },
  'GOVERN 6.2': { starter: null, basic: ['B4'] },
  'MAP 1.1': {
    starter: { controls: ['S4', 'S5'], partial: false },
    basic: ['B3']
  },
  'MAP 1.3': { starter: null, basic: ['B3'] },
  'MAP 1.4': { starter: null, basic: ['B3', 'S4'] },
  'MAP 1.5': { starter: null, basic: ['B1'] },
  'MAP 3.1': {
    starter: { controls: ['S5'], partial: false },
    basic: ['B3']
  },
  'MAP 3.2': {
    starter: { controls: ['S5'], partial: false },
    basic: ['B3']
  },
  'MAP 3.4': { starter: null, basic: ['B5'] },
  'MAP 3.5': {
    starter: { controls: ['S8'], partial: true },
    basic: ['B2']
  },
  'MAP 4.1': {
    starter: { controls: ['S6'], partial: true },
    basic: ['B4']
  },
  'MAP 4.2': { starter: null, basic: ['B4'] },
  'MAP 5.1': {
    starter: { controls: ['S5'], partial: true },
    basic: ['B3']
  },
  'MEASURE 1.1': { starter: null, basic: ['B7'] },
  'MEASURE 2.4': {
    starter: { controls: ['S8'], partial: true },
    basic: ['B7']
  },
  'MEASURE 2.8': { starter: null, basic: ['B6'] },
  'MEASURE 3.3': {
    starter: { controls: ['S9'], partial: true },
    basic: ['B8']
  },
  'MANAGE 1.1': {
    starter: { controls: ['S7'], partial: false },
    basic: ['S7']
  },
  'MANAGE 1.2': { starter: null, basic: ['B3'] },
  'MANAGE 1.3': {
    starter: { controls: ['S7'], partial: true },
    basic: ['B3']
  },
  'MANAGE 1.4': {
    starter: { controls: ['S7'], partial: false },
    basic: ['B3']
  },
  'MANAGE 2.1': { starter: null, basic: ['B3'] },
  'MANAGE 2.4': {
    starter: { controls: ['S9'], partial: false },
    basic: ['B9', 'B7']
  },
  'MANAGE 3.1': {
    starter: { controls: ['S6'], partial: true },
    basic: ['B4']
  },
  'MANAGE 4.1': {
    starter: { controls: ['S9'], partial: true },
    basic: ['B7', 'B8', 'B10']
  },
  'MANAGE 4.2': { starter: null, basic: ['annual_cycle'] },
  'MANAGE 4.3': {
    starter: { controls: ['S9'], partial: true },
    basic: ['B9']
  }
};

/**
 * The subcategories left to GRC Professional, why a buy-and-use organisation
 * leaves them, and the triggers that bring them into scope.
 */
export const DEFERRED: Readonly<
  Record<string, { why: string; triggers: readonly TriggerId[] }>
> = {
  'GOVERN 3.1': {
    why: "Needs a team size small organisations rarely have; Basic's review group stands in for it.",
    triggers: ['sector_regulated', 'sells_ai']
  },
  'GOVERN 4.3': {
    why: 'Mostly about sharing across an industry and testing practices for developers.',
    triggers: ['builds_models', 'sells_ai']
  },
  'MAP 1.2': {
    why: 'About who develops a system and how the team is made up.',
    triggers: ['builds_models']
  },
  'MAP 1.6': {
    why: 'A design-stage activity for those who build.',
    triggers: ['builds_models']
  },
  'MAP 2.1': { why: 'Model design.', triggers: ['builds_models'] },
  'MAP 2.2': {
    why: "Developer documentation; buyers rely on the supplier's disclosure (B6).",
    triggers: ['builds_models', 'sells_ai']
  },
  'MAP 2.3': { why: 'Model development.', triggers: ['builds_models'] },
  'MAP 3.3': { why: 'Design-stage scoping.', triggers: ['builds_models'] },
  'MAP 5.2': {
    why: 'A structured programme of engagement with stakeholders.',
    triggers: ['consequential_decisions', 'sells_ai']
  },
  'MEASURE 1.2': {
    why: 'Needs a measurement programme.',
    triggers: ['builds_models', 'consequential_decisions']
  },
  'MEASURE 1.3': {
    why: 'A formal assurance function.',
    triggers: ['sector_regulated', 'consequential_decisions']
  },
  'MEASURE 2.1': {
    why: 'Technical testing.',
    triggers: ['builds_models', 'consequential_decisions']
  },
  'MEASURE 2.2': {
    why: 'Research-style evaluation with people.',
    triggers: ['builds_models']
  },
  'MEASURE 2.3': {
    why: 'Technical testing.',
    triggers: ['builds_models', 'consequential_decisions']
  },
  'MEASURE 2.5': {
    why: 'Technical testing.',
    triggers: ['builds_models', 'consequential_decisions']
  },
  'MEASURE 2.6': {
    why: 'Technical testing.',
    triggers: ['builds_models', 'autonomous_actions']
  },
  'MEASURE 2.7': {
    why: 'AI-specific security testing, such as adversarial testing.',
    triggers: ['builds_models', 'autonomous_actions']
  },
  'MEASURE 2.9': {
    why: 'Needs access to the model and specialist skills.',
    triggers: ['builds_models', 'consequential_decisions']
  },
  'MEASURE 2.10': {
    why: 'Model-level privacy testing. Data protection compliance is covered by S2 and B6, and by UK GDPR at every level.',
    triggers: ['builds_models']
  },
  'MEASURE 2.11': {
    why: 'Statistical bias testing.',
    triggers: ['bias_audit_required', 'consequential_decisions']
  },
  'MEASURE 2.12': {
    why: 'Of little weight for most buyers.',
    triggers: ['builds_models']
  },
  'MEASURE 2.13': {
    why: 'Depends on a testing programme.',
    triggers: ['builds_models']
  },
  'MEASURE 3.1': {
    why: 'Formal methods for tracking risk.',
    triggers: ['sector_regulated', 'sells_ai']
  },
  'MEASURE 3.2': {
    why: 'Formal methods for tracking risk.',
    triggers: ['sector_regulated', 'sells_ai']
  },
  'MEASURE 4.1': {
    why: 'A measurement programme.',
    triggers: ['builds_models', 'consequential_decisions']
  },
  'MEASURE 4.2': {
    why: 'A measurement programme.',
    triggers: ['builds_models', 'consequential_decisions']
  },
  'MEASURE 4.3': {
    why: "Partly met by Basic's monitoring indicators (B7); the full version needs trend measurement. Claim it only at GRC Professional.",
    triggers: ['builds_models', 'consequential_decisions']
  },
  'MANAGE 2.2': {
    why: 'Managing value across the lifecycle.',
    triggers: ['sells_ai']
  },
  'MANAGE 2.3': {
    why: "Partly met by Basic's incident handling (B9); the full version needs dedicated procedures. Claim it only at GRC Professional.",
    triggers: ['autonomous_actions', 'builds_models']
  },
  'MANAGE 3.2': {
    why: 'Applies when the organisation fine-tunes or builds on pre-trained models.',
    triggers: ['builds_models']
  }
};

/**
 * Where one subcategory stands at a level:
 * - `full` and `partial`: the level's controls go towards it.
 * - `later`: Basic covers it, and the organisation is at Starter.
 * - `deferred`: left to GRC Professional.
 */
export type Coverage = 'full' | 'partial' | 'later' | 'deferred';

export const COVERAGE_LABEL: Record<Coverage, string> = {
  full: 'In scope',
  partial: 'Partly, at this level',
  later: 'Comes in at Basic GRC competence',
  deferred: 'Deferred to GRC Professional'
};

export type SubcategoryCoverage = {
  id: string;
  coverage: Coverage;
  controls: readonly string[];
  /** For a deferred one: why, and what brings it in. */
  deferred: (typeof DEFERRED)[string] | null;
};

export function coverageOf(
  id: string,
  level: CompetenceLevel
): SubcategoryCoverage {
  const deferred = DEFERRED[id] ?? null;
  if (level === 'professional')
    return { id, coverage: 'full', controls: [], deferred: null };
  const row = LEVEL_CROSSWALK[id];
  if (!row) return { id, coverage: 'deferred', controls: [], deferred };
  if (level === 'basic')
    return { id, coverage: 'full', controls: row.basic, deferred: null };
  if (!row.starter)
    return { id, coverage: 'later', controls: row.basic, deferred: null };
  return {
    id,
    coverage: row.starter.partial ? 'partial' : 'full',
    controls: row.starter.controls,
    deferred: null
  };
}

/** Every subcategory at a level, in the framework's order. */
export function coverageAt(level: CompetenceLevel): SubcategoryCoverage[] {
  return NIST_SUBCATEGORIES.map((s) => coverageOf(subcategoryId(s), level));
}

/** Whether a level claims anything towards a subcategory, fully or partly. */
export function inScope(c: Coverage): boolean {
  return c === 'full' || c === 'partial';
}

/**
 * The target a level suggests for a subcategory: achieved where it is fully
 * in scope, partly where it is partly, and none where it is not yet.
 */
export function suggestedTarget(c: Coverage): 'achieved' | 'partial' | null {
  if (c === 'full') return 'achieved';
  if (c === 'partial') return 'partial';
  return null;
}
