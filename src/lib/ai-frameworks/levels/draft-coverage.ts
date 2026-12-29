import { coverageOf, DEFERRED, type SubcategoryCoverage } from './coverage';
import type { CompetenceLevel } from './levels';

/**
 * Where what a level claims against AI RMF 1.0 does not hold against the
 * SI RMF 2.0 draft. The draft keeps the identifiers, so the scope at each level
 * is the same; some outcomes ask for more than the level's controls give, and
 * are claimed only partly. Everything else reads as `coverage.ts` has it.
 */
const PARTLY: Readonly<
  Record<string, readonly Exclude<CompetenceLevel, 'professional'>[]>
> = {
  // Supplier checks ask about a product; they do not test it.
  'GOVERN 6.1': ['starter', 'basic'],
  // Appetite is set per kind of risk, not for one system.
  'MAP 1.5': ['basic'],
  // Controls are recorded, not kept as a registry by component.
  'MAP 4.2': ['basic'],
  // Nothing at either level tracks overrides.
  'MEASURE 3.3': ['starter', 'basic'],
  // Re-authorising a changed system comes in with Basic's change control.
  'MANAGE 1.1': ['starter'],
  // Residual risk is accepted and recorded; nothing tracks who was told.
  'MANAGE 1.4': ['starter', 'basic']
};

/** Why an outcome waits, where the reason given for 1.0 no longer fits the draft's text. */
const WHY: Readonly<Record<string, string>> = {
  'GOVERN 4.3':
    "Needs monitoring that classifies impacts and reports performance. Basic's incident handling (B9) covers part of it.",
  'MAP 2.2':
    "The system's limits are the developer's to state; Basic's roles (B2) cover who oversees it.",
  'MEASURE 2.11': 'Statistical testing of fairness and accuracy.'
};

export function draftCoverageOf(
  id: string,
  level: CompetenceLevel
): SubcategoryCoverage {
  const base = coverageOf(id, level);
  if (base.coverage === 'deferred' && WHY[id])
    return { ...base, deferred: { ...DEFERRED[id], why: WHY[id] } };
  if (level !== 'professional' && PARTLY[id]?.includes(level))
    return { ...base, coverage: 'partial' };
  return base;
}
