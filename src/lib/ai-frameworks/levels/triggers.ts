import {
  levelRank,
  type AffectedGroup,
  type CompetenceLevel,
  type TriageTier
} from './levels';

/**
 * What tells an organisation, or one system, that its level is no longer
 * enough.
 *
 * Any one trigger is enough. A trigger met by one system calls for that
 * system to be raised, not the whole organisation, unless it is about the
 * organisation itself. Triggers prompt and never act: moving up is a decision
 * somebody takes, because it brings work that needs people to do it.
 *
 * The source design is written for the US; the UK equivalents stand in for
 * its US state rules, and nothing here turns on US law.
 */

export const DECLARATIONS = [
  'evidence_requested',
  'size_or_function',
  'sells_ai',
  'sector_regulated'
] as const;
export type Declaration = (typeof DECLARATIONS)[number];

/** The triggers about the organisation that Govern cannot see in its own records. */
export type EscalationDeclarations = Partial<Record<Declaration, boolean>>;

export const DECLARATION_LABEL: Record<Declaration, string> = {
  evidence_requested:
    'A customer, investor, insurer or partner has asked for evidence of how we govern AI',
  size_or_function:
    'We have more than about 100 people, or a formal risk or compliance function',
  sells_ai: 'We sell AI products, or products with AI features, to customers',
  sector_regulated:
    'We are in a regulated sector whose regulator expects AI to be governed, such as financial services or health and care'
};

export function isDeclaration(value: unknown): value is Declaration {
  return (
    typeof value === 'string' &&
    (DECLARATIONS as readonly string[]).includes(value)
  );
}

/** What is known about one system, as far as the triggers ask. */
export type SystemFacts = {
  id: string;
  /** Its entity: who may see that it meets a trigger. */
  entityId: string;
  reference: string;
  name: string;
  /** Its effective level: the organisation's, or higher where it was raised. */
  level: CompetenceLevel;
  tier: TriageTier | null;
  /** Its output could affect a decision about someone's job, money, housing, health, education, insurance or legal position. */
  consequential: boolean | null;
  affectedGroups: readonly AffectedGroup[];
  /** Its entity is under EU law, so the EU AI Act may reach it. */
  euLaw: boolean;
  provenance: string;
  systemType: string;
  humanOversight: string | null;
  consequence: string | null;
  biasAuditRequired: boolean | null;
  retired: boolean;
};

export type OrganisationFacts = {
  level: CompetenceLevel;
  declarations: EscalationDeclarations;
  /** An AI incident reported actual harm to someone. */
  harmfulIncident: boolean;
};

export type TriggerId =
  | 'tier3_system'
  | 'three_tier2'
  | 'employment_use'
  | 'evidence_requested'
  | 'harmful_incident'
  | 'size_or_function'
  | 'eu_ai_act'
  | 'builds_models'
  | 'consequential_decisions'
  | 'sells_ai'
  | 'autonomous_actions'
  | 'bias_audit_required'
  | 'sector_regulated';

type Base = {
  id: TriggerId;
  /** The level it calls for. */
  to: Exclude<CompetenceLevel, 'starter'>;
  title: string;
  /** What it brings, said to the person deciding. */
  detail: string;
};

export type Trigger =
  | (Base & {
      scope: 'system';
      test: (s: SystemFacts) => boolean;
    })
  | (Base & {
      scope: 'organisation';
      /** Met by the organisation's own records or declarations. */
      test: (o: OrganisationFacts, systems: readonly SystemFacts[]) => boolean;
      declared?: Declaration;
    });

const live = (systems: readonly SystemFacts[]) =>
  systems.filter((s) => !s.retired);

export const TRIGGERS: readonly Trigger[] = [
  {
    id: 'tier3_system',
    to: 'basic',
    scope: 'system',
    title: 'A Tier 3 system is in use or planned',
    detail:
      'At Starter a Tier 3 system is not deployed until it has the Basic controls or a practitioner has reviewed it. Raise the system now; the organisation should follow within six months.',
    test: (s) => s.tier === 3
  },
  {
    id: 'three_tier2',
    to: 'basic',
    scope: 'organisation',
    title: 'Three or more Tier 2 systems are in use',
    detail:
      'Enough medium-risk use that decisions need a stated appetite and a review group, rather than one person.',
    test: (_o, systems) => live(systems).filter((s) => s.tier === 2).length >= 3
  },
  {
    id: 'employment_use',
    to: 'basic',
    scope: 'system',
    title: 'AI is used in hiring, promotion, performance or dismissal',
    detail:
      'Decisions about work bring the Equality Act 2010 and UK GDPR Article 22A to 22D safeguards. The system needs a scored assessment, an oversight design and an appeal route.',
    test: (s) =>
      s.affectedGroups.includes('applicants') ||
      (s.affectedGroups.includes('staff') && s.consequential === true)
  },
  {
    id: 'evidence_requested',
    to: 'basic',
    scope: 'organisation',
    declared: 'evidence_requested',
    title: 'Someone has asked for evidence of AI governance',
    detail:
      'A customer, investor, insurer or partner will want assessments, supplier files and a profile, which Basic produces.',
    test: (o) => o.declarations.evidence_requested === true
  },
  {
    id: 'harmful_incident',
    to: 'basic',
    scope: 'organisation',
    title: 'An AI incident harmed a customer or employee',
    detail:
      'Harm has happened once; Basic adds incident handling, monitoring and an appeal route so it is caught sooner.',
    test: (o) => o.harmfulIncident
  },
  {
    id: 'size_or_function',
    to: 'basic',
    scope: 'organisation',
    declared: 'size_or_function',
    title: 'More than about 100 people, or a risk or compliance function',
    detail:
      'The organisation has outgrown one AI owner deciding alone, and has the skills Basic assumes.',
    test: (o) => o.declarations.size_or_function === true
  },
  {
    id: 'eu_ai_act',
    to: 'basic',
    scope: 'system',
    title: 'The EU AI Act may treat the use as high-risk',
    detail:
      "The system's entity is under EU law and its output could affect a decision about someone's work, money, education or access to services. Annex III high-risk uses carry deployer obligations a triage cannot meet.",
    test: (s) => s.euLaw && s.consequential === true
  },
  {
    id: 'builds_models',
    to: 'professional',
    scope: 'system',
    title: 'The organisation builds, trains or fine-tunes the model',
    detail:
      "Building brings the testing, evaluation and model documentation that buyers rely on suppliers for. A tool built here on a supplier's model does not count: record it as deployed through a provider's API, a public AI app or AI features in software you bought, and the trigger clears.",
    test: (s) =>
      s.provenance === 'built_in_house' || s.provenance === 'fine_tuned'
  },
  {
    id: 'consequential_decisions',
    to: 'professional',
    scope: 'system',
    title: 'AI makes or drives consequential decisions about people',
    detail:
      'Where AI decides, or recommends what is usually followed, about work, credit, insurance, housing or health, fairness and validity need testing, not only review.',
    test: (s) =>
      s.consequential === true &&
      (s.consequence === 'decides' || s.consequence === 'recommends')
  },
  {
    id: 'sells_ai',
    to: 'professional',
    scope: 'organisation',
    declared: 'sells_ai',
    title: 'AI products or features are sold to customers',
    detail:
      'A provider answers for the system to everyone who uses it, which needs the whole framework.',
    test: (o) => o.declarations.sells_ai === true
  },
  {
    id: 'autonomous_actions',
    to: 'professional',
    scope: 'system',
    title: 'An AI agent acts without human review',
    detail:
      'Sending, paying or changing records without a person in the loop needs the testing and monitoring of the full framework.',
    test: (s) => s.systemType === 'agentic' && s.humanOversight === 'none'
  },
  {
    id: 'bias_audit_required',
    to: 'professional',
    scope: 'system',
    title: 'Law or a contract requires a bias or fairness audit',
    detail:
      'An audit needs statistical bias testing, which only the full framework covers.',
    test: (s) => s.biasAuditRequired === true
  },
  {
    id: 'sector_regulated',
    to: 'professional',
    scope: 'organisation',
    declared: 'sector_regulated',
    title: 'The organisation is in a regulated sector',
    detail:
      'Sector regulators, such as the FCA, PRA or MHRA, expect model risk management beyond what Basic provides.',
    test: (o) => o.declarations.sector_regulated === true
  }
];

export type MetTrigger = {
  trigger: Trigger;
  /** For a system trigger, the systems that meet it and are below its level. */
  systems: ReadonlyArray<
    Pick<SystemFacts, 'id' | 'entityId' | 'reference' | 'name'>
  >;
};

/**
 * The triggers met now: those about the organisation that call for more than
 * its level, and those met by a system governed below the level they call
 * for. A system raised to Basic no longer counts towards a Basic trigger.
 */
export function metTriggers(
  organisation: OrganisationFacts,
  systems: readonly SystemFacts[]
): MetTrigger[] {
  const out: MetTrigger[] = [];
  for (const t of TRIGGERS) {
    if (t.scope === 'organisation') {
      if (levelRank(organisation.level) >= levelRank(t.to)) continue;
      if (t.test(organisation, systems)) out.push({ trigger: t, systems: [] });
      continue;
    }
    const hit = live(systems).filter(
      (s) => levelRank(s.level) < levelRank(t.to) && t.test(s)
    );
    if (hit.length)
      out.push({
        trigger: t,
        systems: hit.map((s) => ({
          id: s.id,
          entityId: s.entityId,
          reference: s.reference,
          name: s.name
        }))
      });
  }
  return out;
}

/** The system triggers one system meets now, for its page and the register. */
export function systemTriggers(s: SystemFacts) {
  if (s.retired) return [];
  return TRIGGERS.filter(
    (t): t is Extract<Trigger, { scope: 'system' }> =>
      t.scope === 'system' && levelRank(s.level) < levelRank(t.to) && t.test(s)
  );
}

export function trigger(id: TriggerId): Trigger {
  const t = TRIGGERS.find((x) => x.id === id);
  if (!t) throw new Error(`No trigger ${id}`);
  return t;
}
