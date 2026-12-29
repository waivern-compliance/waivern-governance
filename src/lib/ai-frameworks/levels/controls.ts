import type { CompetenceLevel } from './levels';

/**
 * The twenty controls of the Starter and Basic GRC competence levels: what
 * each is for and what record shows it ran.
 *
 * Written for a UK organisation that buys and uses AI rather than building
 * it. The controls are the same whichever framework is followed; what each
 * cites differs. Under NIST AI RMF the crosswalk (`coverage.ts`) maps them to
 * subcategories. Under DSIT they cite the stage of the AI Risk Management
 * Toolkit or the AI Playbook principle they serve, without a coverage claim,
 * since DSIT publishes no outcomes to be measured against.
 */

export type ControlId =
  | 'S1'
  | 'S2'
  | 'S3'
  | 'S4'
  | 'S5'
  | 'S6'
  | 'S7'
  | 'S8'
  | 'S9'
  | 'S10'
  | 'B1'
  | 'B2'
  | 'B3'
  | 'B4'
  | 'B5'
  | 'B6'
  | 'B7'
  | 'B8'
  | 'B9'
  | 'B10';

export type Control = {
  id: ControlId;
  /** The lowest level that asks for it. */
  level: Exclude<CompetenceLevel, 'professional'>;
  title: string;
  purpose: string;
  evidence: string;
  /** Where in Govern the record is kept. */
  href: string;
  /** What it serves in DSIT's toolkit and the AI Playbook. */
  dsit: string;
};

export const CONTROLS: readonly Control[] = [
  {
    id: 'S1',
    level: 'starter',
    title: 'Accountable AI owner',
    purpose:
      'One person answers for AI use, with a deputy, and leadership has formally backed them.',
    evidence:
      'A signed mandate naming the owner and deputy, with the date: AI use needs approval and the AI owner decides.',
    href: '/app/admin/people',
    dsit: 'Toolkit: roles and responsibilities. AI Playbook principle 4: meaningful human control.'
  },
  {
    id: 'S2',
    level: 'starter',
    title: 'Legal and obligations check',
    purpose:
      'Know which laws and contracts already govern AI use: data protection, equality, consumer protection, employment, contracts and insurance.',
    evidence:
      'A completed obligations checklist, with the date and who reviewed it.',
    href: '/app/assessments',
    dsit: 'AI Playbook principle 3: use AI lawfully, ethically and responsibly.'
  },
  {
    id: 'S3',
    level: 'starter',
    title: 'AI use policy and staff briefing',
    purpose:
      'Staff know what is allowed before they use AI: approved tools, data they must not enter, human review, disclosure, and how to ask for a new tool.',
    evidence:
      'The policy with its version and date, and a record of who was briefed.',
    href: '/app/policies',
    dsit: 'AI Playbook principles 1 and 9: know what AI is and its limits; have the skills.'
  },
  {
    id: 'S4',
    level: 'starter',
    title: 'AI register',
    purpose:
      'A complete list of the AI in use, including AI features inside software already bought, found by asking staff and reviewing subscriptions and expenses.',
    evidence:
      'The register, each entry with its owner, data and who is affected.',
    href: '/app/ai',
    dsit: 'Toolkit: risk identification starts from an inventory.'
  },
  {
    id: 'S5',
    level: 'starter',
    title: 'Risk triage',
    purpose:
      'Sort each system into Tier 1, 2 or 3 with five questions, so effort goes where harm is possible. A Tier 3 system is not deployed until the Basic controls are in place for it or a practitioner has reviewed it.',
    evidence: 'Triage answers and the tier, on an approved triage.',
    href: '/app/ai',
    dsit: 'Toolkit: risk identification and initial assessment.'
  },
  {
    id: 'S6',
    level: 'starter',
    title: 'Vendor check',
    purpose:
      'For Tier 2 and Tier 3 systems, know what the supplier does with your data and what it promises.',
    evidence: "The supplier's answers to the core questions, with the date.",
    href: '/app/third-parties',
    dsit: 'AI Playbook principle 10: work with commercial colleagues. PPN 02/24.'
  },
  {
    id: 'S7',
    level: 'starter',
    title: 'Approval decision',
    purpose:
      'A recorded yes, no or yes with conditions before a system is used, with any accepted residual risk in a sentence or two.',
    evidence:
      'The approved triage: decision, conditions, accepted risk, approver and date.',
    href: '/app/ai',
    dsit: 'Toolkit: risk acceptance. AI Playbook principle 7: assurance and approval.'
  },
  {
    id: 'S8',
    level: 'starter',
    title: 'Human review of outputs',
    purpose:
      'A named person checks what a Tier 2 or Tier 3 system produces before it leaves the organisation or affects someone, and spot-checks a sample each quarter.',
    evidence: 'The output reviewer on the register, and spot-check notes.',
    href: '/app/ai',
    dsit: 'AI Playbook principle 4: meaningful human control at the right stages.'
  },
  {
    id: 'S9',
    level: 'starter',
    title: 'Incidents and switch-off',
    purpose:
      'One channel for reporting AI problems, a log of what happened, and for each system who can stop it and how.',
    evidence: 'The AI incident log, and a switch-off method on each system.',
    href: '/app/ai/incidents',
    dsit: 'Toolkit: risk monitoring and incident response.'
  },
  {
    id: 'S10',
    level: 'starter',
    title: 'Periodic review',
    purpose:
      'A quarterly hour on the register, spot-checks, incidents, supplier changes and the escalation check, and an annual reset.',
    evidence: 'Dated review notes and decisions.',
    href: '/app/reviews',
    dsit: 'Toolkit: review and update.'
  },
  {
    id: 'B1',
    level: 'basic',
    title: 'Risk appetite and tiering policy',
    purpose:
      'Decisions follow a stated tolerance: harms the organisation will not accept, those it accepts with controls, and the minimum controls for each tier.',
    evidence: 'Approved appetite statements and a tiering policy.',
    href: '/app/risks/appetite',
    dsit: 'Toolkit: risk appetite, set per category and signed off by the board.'
  },
  {
    id: 'B2',
    level: 'basic',
    title: 'Governance group and defined roles',
    purpose:
      'A review group of three to five approves Tier 2 and Tier 3 systems, with a RACI and a documented human oversight design for each.',
    evidence:
      'Group terms of reference, the RACI, and an oversight design per system.',
    href: '/app/admin/workflows',
    dsit: 'Toolkit: governance structures. AI Playbook principle 4.'
  },
  {
    id: 'B3',
    level: 'basic',
    title: 'Structured risk and impact assessment',
    purpose:
      'A scored assessment for Tier 2 and Tier 3 systems: purpose and value, who is affected, likelihood and severity of harm, alternatives to AI, and a treatment for each risk.',
    evidence: 'A completed and approved assessment per system.',
    href: '/app/ai',
    dsit: 'Toolkit: risk assessment and treatment.'
  },
  {
    id: 'B4',
    level: 'basic',
    title: 'Supplier due diligence and contingency',
    purpose:
      'Supplier risk managed like any other: certifications reviewed, contract terms agreed, and a plan for the supplier failing or changing the model.',
    evidence: 'A due diligence file and contingency plan per system.',
    href: '/app/third-parties',
    dsit: 'AI Playbook principle 10. PPN 02/24 and the Procurement Act 2023.'
  },
  {
    id: 'B5',
    level: 'basic',
    title: 'Training by role',
    purpose:
      'System owners and reviewers know the limits of their system, how to spot errors and when to escalate; the governance lead has structured AI risk training.',
    evidence: 'Training records by role.',
    href: '/app/training',
    dsit: 'AI Playbook principle 9: the skills and expertise to use AI.'
  },
  {
    id: 'B6',
    level: 'basic',
    title: 'Transparency and notices',
    purpose:
      'People affected know AI is used: decisions on where it is disclosed, and privacy notices updated where AI uses personal data.',
    evidence: 'A disclosure decision per system, and updated notices.',
    href: '/app/ai',
    dsit: 'AI Playbook principle 5: be open and collaborative. ATRS where it applies.'
  },
  {
    id: 'B7',
    level: 'basic',
    title: 'Monitoring plan per system',
    purpose:
      'Two to four simple indicators for each Tier 2 and Tier 3 system, with thresholds that trigger review or suspension, reported monthly.',
    evidence: 'A monitoring plan per system, and indicator records.',
    href: '/app/ai',
    dsit: 'Toolkit: risk monitoring.'
  },
  {
    id: 'B8',
    level: 'basic',
    title: 'Feedback, complaints and appeal',
    purpose:
      'People affected can raise problems and, where a decision affects them, ask for a person to review it.',
    evidence:
      'A complaints log with outcomes, and the appeal route per system.',
    href: '/app/ai/incidents',
    dsit: 'Toolkit: contestability and redress. UK GDPR Article 22C safeguards.'
  },
  {
    id: 'B9',
    level: 'basic',
    title: 'Incident management and communication',
    purpose:
      'AI incidents go through the normal incident process, with severities, who must be told, and a review after each significant one.',
    evidence: 'An incident plan covering AI, and incident records and reviews.',
    href: '/app/ai/incidents',
    dsit: 'Toolkit: incident response.'
  },
  {
    id: 'B10',
    level: 'basic',
    title: 'Change and retirement',
    purpose:
      'A material change - new use, new data, new users, a supplier model upgrade - means reassessment; retirement removes access and confirms deletion.',
    evidence: 'Change records and retirement records.',
    href: '/app/ai',
    dsit: 'Toolkit: reassessment points across the lifecycle.'
  }
];

const BY_ID = new Map(CONTROLS.map((c) => [c.id, c]));

export function control(id: ControlId): Control {
  const c = BY_ID.get(id);
  if (!c) throw new Error(`No control ${id}`);
  return c;
}

/** The controls a level asks for: none of its own at Professional, which is the whole framework. */
export function controlsAt(level: CompetenceLevel): readonly Control[] {
  if (level === 'professional') return [];
  return CONTROLS.filter((c) => level === 'basic' || c.level === 'starter');
}
