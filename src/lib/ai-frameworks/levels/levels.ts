import type { aiCompetenceLevel } from '@/db/schema';
import type { RiskTier } from '@/lib/risk/scale';

/**
 * How much AI governance an organisation is set up to run, beside the
 * framework it follows.
 *
 * The framework says what good looks like; the level says how much of it an
 * organisation with this much capability is asked for now. Starter is ten
 * controls a named AI owner can run in a few hours a month; Basic GRC
 * competence adds ten more for someone with risk or compliance skills; GRC
 * Professional is the whole framework. What a lower level leaves out is
 * deferred, never dropped: each deferred outcome names what brings it back.
 *
 * A level lightens governance practice, not the law. What UK law asks about
 * an AI system - automated decisions, equality, transparency records - is
 * asked at every level.
 */

export type CompetenceLevel = (typeof aiCompetenceLevel.enumValues)[number];

export const COMPETENCE_LEVELS: readonly CompetenceLevel[] = [
  'starter',
  'basic',
  'professional'
];

export const DEFAULT_COMPETENCE_LEVEL: CompetenceLevel = 'professional';

export const LEVEL_LABEL: Record<CompetenceLevel, string> = {
  starter: 'Starter',
  basic: 'Basic GRC competence',
  professional: 'GRC Professional'
};

export const LEVEL_DETAIL: Record<
  CompetenceLevel,
  { summary: string; who: string; time: string; assessed: string }
> = {
  starter: {
    summary:
      'For an organisation using AI tools with no risk or compliance function, or governing AI for the first time. Ten controls: an accountable owner, a legal check, a use policy, a register, a five-question triage, vendor checks, recorded approvals, human review, incidents and a quarterly review.',
    who: 'A named AI owner and deputy, such as the operations or IT lead',
    time: 'About 2 to 4 hours a month',
    assessed: 'Five-question triage into Tier 1, 2 or 3'
  },
  basic: {
    summary:
      'For an organisation with someone doing risk, compliance, security or privacy, even part-time. Starter plus ten controls: risk appetite, a review group, scored risk and impact assessments, supplier due diligence, training by role, transparency, monitoring, appeals, incident handling, and change and retirement.',
    who: 'An AI governance lead with GRC skills, and a review group of 3 to 5',
    time: 'About 1 to 2 days a month',
    assessed:
      'Scored risk and impact assessment for Tier 2 and Tier 3 systems, with a treatment for each risk'
  },
  professional: {
    summary:
      'The whole framework, for an organisation that builds or fine-tunes AI, sells it, or lets it make consequential decisions at scale. Every assessment question, testing and assurance, and every outcome in the profile.',
    who: 'A dedicated AI governance function with technical evaluation skills',
    time: 'Continuous',
    assessed:
      'Full risk identification against the framework, with testing, evaluation and independent assurance'
  }
};

export function isCompetenceLevel(value: unknown): value is CompetenceLevel {
  return (
    typeof value === 'string' &&
    (COMPETENCE_LEVELS as readonly string[]).includes(value)
  );
}

export function levelRank(level: CompetenceLevel): number {
  return COMPETENCE_LEVELS.indexOf(level);
}

/** The higher of two levels. */
export function higherLevel(
  a: CompetenceLevel,
  b: CompetenceLevel
): CompetenceLevel {
  return levelRank(a) >= levelRank(b) ? a : b;
}

/**
 * The level a system is governed at: its organisation's, or higher where the
 * system alone was raised. A system raised to a level its organisation has
 * since reached or passed is simply at the organisation's level.
 */
export function effectiveLevel(
  organisation: CompetenceLevel,
  system: CompetenceLevel | null | undefined
): CompetenceLevel {
  return system ? higherLevel(organisation, system) : organisation;
}

/** Whether `level` asks for at least what `atLeast` does. */
export function atLeast(
  level: CompetenceLevel,
  floor: CompetenceLevel
): boolean {
  return levelRank(level) >= levelRank(floor);
}

/** Who a system's output reaches or is about (the register's "who is affected"). */
export const AFFECTED_GROUPS = [
  'staff',
  'customers',
  'applicants',
  'public'
] as const;
export type AffectedGroup = (typeof AFFECTED_GROUPS)[number];

export const AFFECTED_GROUP_LABEL: Record<AffectedGroup, string> = {
  staff: 'Staff',
  customers: 'Customers',
  applicants: 'Job applicants',
  public: 'The public'
};

export function isAffectedGroup(value: unknown): value is AffectedGroup {
  return (
    typeof value === 'string' &&
    (AFFECTED_GROUPS as readonly string[]).includes(value)
  );
}

/**
 * A system's triage tier at Starter and Basic, read from its assessment's band
 * so the register, the workflow and the risk scale need no second mapping.
 * Tier 1 is low, Tier 2 medium, Tier 3 high; a band of critical, which only a
 * fuller assessment produces, is Tier 3 too.
 */
export type TriageTier = 1 | 2 | 3;

export function triageTierOf(
  band: RiskTier | string | null | undefined
): TriageTier | null {
  switch (band) {
    case 'low':
      return 1;
    case 'medium':
      return 2;
    case 'high':
    case 'critical':
      return 3;
    default:
      return null;
  }
}

export const TRIAGE_TIER_LABEL: Record<TriageTier, string> = {
  1: 'Tier 1 (low)',
  2: 'Tier 2 (medium)',
  3: 'Tier 3 (high)'
};
