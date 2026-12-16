import { AI_FRAMEWORKS, type AiFrameworkId } from '@/lib/ai-frameworks';

import type { Question, TemplateDefinition } from '../schema';
import { DSIT_AI_RISK } from './dsit-ai-risk';
import { NIST_AI_RISK } from './nist-ai-risk';

/**
 * The AI assessments of the two lighter competence levels
 * (`lib/ai-frameworks/levels`), one of each per framework, and the supplier
 * questions each level asks.
 *
 * Starter's triage is the five questions of the source design's Appendix B,
 * scored so its rule falls out of the bands: a decision about a person, or
 * output reaching people unreviewed, is Tier 3; personal or confidential data,
 * or reliance where an error costs money or reputation, is Tier 2; anything
 * else Tier 1. Basic's assessment is the structured risk and impact
 * assessment of control B3, with the oversight, monitoring, transparency,
 * appeal and contingency the other Basic controls ask for.
 *
 * Questions the register, the workflow and the risk register read keep their
 * keys and options from the framework's full template, taken from it here, so
 * a system keeps what is known about it when its organisation changes level.
 */

const FULL: Record<AiFrameworkId, TemplateDefinition> = {
  uk_dsit: DSIT_AI_RISK,
  nist_ai_rmf: NIST_AI_RISK
};

/** What each framework cites where the source design cites a control. */
const CITES: Record<AiFrameworkId, Record<string, string[]>> = {
  uk_dsit: {
    inventory: ['dsit.airmt'],
    triage: ['dsit.airmt'],
    people: ['ukgdpr.art22a', 'uk.equality2010'],
    data: ['ukgdpr.art5', 'ico.ai'],
    oversight: ['gds.aiplaybook'],
    benefit: ['gds.aiplaybook'],
    decision: ['dsit.airmt', 'gds.aiplaybook'],
    risk: ['dsit.airmt'],
    supplier: ['gds.aiplaybook', 'ppn.0224'],
    transparency: ['gds.aiplaybook', 'ukgdpr.art22c'],
    monitoring: ['dsit.airmt'],
    appeal: ['ukgdpr.art22c', 'gds.aiplaybook']
  },
  nist_ai_rmf: {
    inventory: ['nist.airmf.govern.1.6'],
    triage: ['nist.airmf.map.1.1', 'nist.airmf.map.5.1'],
    people: ['ukgdpr.art22a', 'uk.equality2010', 'nist.airmf.map.5.1'],
    data: ['ukgdpr.art5', 'ico.ai'],
    oversight: ['nist.airmf.map.3.5', 'nist.airmf.govern.3.2'],
    benefit: ['nist.airmf.map.3.1', 'nist.airmf.map.3.2'],
    decision: [
      'nist.airmf.manage.1.1',
      'nist.airmf.manage.1.3',
      'nist.airmf.manage.1.4'
    ],
    risk: ['nist.airmf.govern.4.2', 'nist.airmf.map.5.1'],
    supplier: [
      'nist.airmf.govern.6.1',
      'nist.airmf.govern.6.2',
      'nist.airmf.map.4.1'
    ],
    transparency: ['nist.airmf.measure.2.8', 'ukgdpr.art22c'],
    monitoring: ['nist.airmf.measure.1.1', 'nist.airmf.measure.2.4'],
    appeal: ['nist.airmf.govern.5.1', 'nist.airmf.measure.3.3', 'ukgdpr.art22c']
  }
};

/**
 * A question from the framework's full template, without the conditions that
 * read questions this template does not ask.
 */
function shared(
  framework: AiFrameworkId,
  key: string,
  overrides: Partial<Question> = {}
): Question {
  const q = FULL[framework].schema.sections
    .flatMap((s) => s.questions)
    .find((x) => x.key === key);
  if (!q) throw new Error(`The ${framework} AI template has no ${key}`);
  const { showWhen: _s, requireWhen: _r, ...rest } = q;
  return { ...rest, ...overrides };
}

const yesNo = (yes: number) => [
  { value: 'yes', label: 'Yes', weight: yes },
  { value: 'no', label: 'No', weight: 0 }
];

/** The decision an approver records at Starter (control S7). */
function decision(
  framework: AiFrameworkId
): TemplateDefinition['schema']['sections'][number] {
  const cite = CITES[framework];
  return {
    key: 'decision',
    title: 'Decision',
    description:
      'A recorded yes, no or yes with conditions before the system is used. Tier 1: the AI owner. Tier 2: the AI owner, with written conditions. Tier 3: the AI owner and the chief executive or owner-manager, once the Basic controls are in place for it or a practitioner has reviewed it.',
    organisationOnly: true,
    questions: [
      {
        key: 'go_decision',
        label: 'Should it be used?',
        type: 'single_select',
        required: true,
        help: "The assessor's recommendation. The decision is the approver's, recorded when they approve this triage.",
        legalRefs: cite.decision,
        evidence: 'none',
        options: [
          { value: 'proceed', label: 'Yes' },
          {
            value: 'proceed_with_conditions',
            label: 'Yes, with conditions'
          },
          { value: 'do_not_proceed', label: 'No' }
        ]
      },
      {
        key: 'conditions',
        label: 'What conditions apply?',
        type: 'long_text',
        required: false,
        help: 'Such as data that must not be entered, or a review step before output is used.',
        showWhen: {
          op: 'equals',
          question: 'go_decision',
          value: 'proceed_with_conditions'
        },
        requireWhen: {
          op: 'equals',
          question: 'go_decision',
          value: 'proceed_with_conditions'
        },
        legalRefs: cite.decision,
        evidence: 'none'
      },
      {
        key: 'accepted_risk',
        label: 'What risk is being accepted in using it?',
        type: 'long_text',
        required: false,
        help: 'One or two sentences on what could still go wrong once the conditions are met.',
        showWhen: {
          op: 'notEquals',
          question: 'go_decision',
          value: 'do_not_proceed'
        },
        legalRefs: cite.decision,
        evidence: 'none'
      }
    ]
  };
}

/**
 * Starter's triage (controls S5 and S7). Weighted so that a decision about a
 * person, or output that reaches people unreviewed, alone reaches Tier 3; data
 * or reliance alone reaches Tier 2; and two Tier 2 answers together never
 * reach Tier 3.
 */
export function aiTriage(framework: AiFrameworkId): TemplateDefinition {
  const cite = CITES[framework];
  return {
    schema: {
      sections: [
        {
          key: 'system',
          title: 'The system',
          description:
            'Enough to know what it is. The register holds the rest: owner, supplier, data and who is affected.',
          questions: [
            shared(framework, 'use_case_name', { legalRefs: cite.inventory }),
            shared(framework, 'purpose', {
              label: 'What is it for, and how is it used?',
              help: undefined,
              legalRefs: cite.inventory
            })
          ]
        },
        {
          key: 'triage',
          title: 'Triage',
          description:
            'Five questions. The first four set the tier; the fifth supports the decision.',
          questions: [
            {
              key: 'consequential_area',
              label:
                "Could its output affect a decision about a person's job, money, housing, health, education, insurance or legal position?",
              type: 'single_select',
              required: true,
              help: 'Yes makes it Tier 3. Decisions about work bring the Equality Act 2010, and decisions taken solely by automated means bring UK GDPR Articles 22A to 22D.',
              legalRefs: cite.people,
              evidence: 'none',
              options: yesNo(100)
            },
            {
              key: 'triage_data',
              label: 'Does it receive personal, confidential or customer data?',
              type: 'single_select',
              required: true,
              help: 'Yes makes it at least Tier 2.',
              legalRefs: cite.data,
              evidence: 'none',
              options: yesNo(10)
            },
            {
              key: 'unreviewed_output',
              label:
                'Does its output reach customers, or take actions, without a person reviewing it first?',
              type: 'single_select',
              required: true,
              help: 'Output that reaches people unreviewed makes it Tier 3.',
              legalRefs: cite.oversight,
              evidence: 'none',
              options: [
                {
                  value: 'no',
                  label: 'No, a person reviews it first',
                  weight: 0
                },
                {
                  value: 'yes_internal',
                  label: 'Yes, but it does not affect people',
                  weight: 0
                },
                {
                  value: 'yes_affects_people',
                  label: 'Yes, and it affects people',
                  weight: 100
                }
              ]
            },
            {
              key: 'reliance',
              label:
                'Would an error cause financial loss, legal exposure or reputational harm beyond a minor correction?',
              type: 'single_select',
              required: true,
              help: 'Yes makes it at least Tier 2.',
              legalRefs: cite.triage,
              evidence: 'none',
              options: yesNo(10)
            },
            {
              key: 'benefit',
              label:
                'What is the expected benefit, and could it be achieved without AI?',
              type: 'long_text',
              required: true,
              legalRefs: cite.benefit,
              evidence: 'none'
            }
          ]
        },
        decision(framework)
      ]
    },
    scoring: {
      method: 'weighted_sum',
      questions: [
        'consequential_area',
        'triage_data',
        'unreviewed_output',
        'reliance'
      ],
      bands: [
        { min: 0, max: 9, label: 'Tier 1', tier: 'low' },
        { min: 10, max: 99, label: 'Tier 2', tier: 'medium' },
        { min: 100, max: 1000, label: 'Tier 3', tier: 'high' }
      ]
    },
    reviewIntervalMonths: 12
  };
}

/**
 * Basic's structured risk and impact assessment (control B3), with the
 * oversight design (B2), supplier contingency (B4), disclosure (B6),
 * monitoring (B7) and appeal route (B8) for the system.
 */
export function aiRiskImpact(framework: AiFrameworkId): TemplateDefinition {
  const cite = CITES[framework];
  const pack = AI_FRAMEWORKS[framework];
  return {
    schema: {
      sections: [
        {
          key: 'context',
          title: 'Purpose and value',
          description:
            'What the system is for, what it is worth, and whether AI is the right way to get it.',
          questions: [
            shared(framework, 'use_case_name', { legalRefs: cite.inventory }),
            shared(framework, 'purpose', { legalRefs: cite.inventory }),
            {
              key: 'business_value',
              label:
                "What business value is it expected to deliver, and how does it serve the organisation's goals?",
              type: 'long_text',
              required: true,
              legalRefs: cite.benefit,
              evidence: 'none'
            },
            {
              key: 'alternatives',
              label:
                'What would the organisation do without AI, and why is AI preferred?',
              type: 'long_text',
              required: true,
              legalRefs: cite.benefit,
              evidence: 'none'
            }
          ]
        },
        {
          key: 'people',
          title: 'Who is affected',
          questions: [
            shared(framework, 'affects_people', { legalRefs: cite.people }),
            shared(framework, 'consequence', {
              showWhen: {
                op: 'equals',
                question: 'affects_people',
                value: true
              },
              requireWhen: {
                op: 'equals',
                question: 'affects_people',
                value: true
              },
              legalRefs: cite.people
            }),
            {
              key: 'consequential_area',
              label:
                "Could its output affect a decision about a person's job, money, housing, health, education, insurance or legal position?",
              type: 'single_select',
              required: true,
              help: 'Decisions about work bring the Equality Act 2010; decisions taken solely by automated means bring UK GDPR Articles 22A to 22D.',
              legalRefs: cite.people,
              evidence: 'none',
              options: [
                { value: 'yes', label: 'Yes', weight: 4 },
                { value: 'no', label: 'No', weight: 0 }
              ]
            },
            shared(framework, 'public_facing', { legalRefs: cite.people }),
            shared(framework, 'bias_considered', { legalRefs: cite.people }),
            {
              key: 'bias_audit_required',
              label:
                'Does any law or contract require a bias or fairness audit of it?',
              type: 'boolean',
              required: true,
              help: 'If so, the system needs the statistical testing of GRC Professional.',
              legalRefs: cite.people,
              evidence: 'none'
            }
          ]
        },
        {
          key: 'risk',
          title: 'Risk',
          description: `Likelihood and severity of harm, with ${pack.categoriesName} as the checklist of what could go wrong.`,
          questions: [
            shared(framework, 'risk_categories', {
              label: 'Where could it cause harm?',
              help: 'Raise each one from this assessment onto the risk register, where it is scored, judged against appetite and treated.',
              legalRefs: cite.risk
            }),
            {
              key: 'likelihood',
              label: 'How likely is the most serious of those harms?',
              type: 'single_select',
              required: true,
              legalRefs: cite.risk,
              evidence: 'none',
              options: [
                { value: 'rare', label: 'Rare', weight: 0 },
                { value: 'unlikely', label: 'Unlikely', weight: 2 },
                { value: 'possible', label: 'Possible', weight: 4 },
                { value: 'likely', label: 'Likely', weight: 6 }
              ]
            },
            {
              key: 'severity',
              label: 'How severe would it be?',
              type: 'single_select',
              required: true,
              legalRefs: cite.risk,
              evidence: 'none',
              options: [
                {
                  value: 'minor',
                  label: 'Minor, and easily put right',
                  weight: 0
                },
                {
                  value: 'moderate',
                  label: 'Moderate, put right with effort',
                  weight: 3
                },
                {
                  value: 'significant',
                  label: 'Significant harm to people or the organisation',
                  weight: 6
                },
                {
                  value: 'severe',
                  label: 'Severe, or hard to reverse',
                  weight: 10
                }
              ]
            },
            {
              key: 'treatments',
              label:
                'For each risk, is it mitigated, transferred, avoided or accepted, and how?',
              type: 'long_text',
              required: true,
              help: 'Treat the highest-scoring first.',
              legalRefs: cite.decision,
              evidence: 'none'
            }
          ]
        },
        {
          key: 'oversight',
          title: 'Human oversight',
          questions: [
            shared(framework, 'human_oversight', { legalRefs: cite.oversight }),
            {
              key: 'oversight_design',
              label:
                'Who reviews its output, at what point, with what authority to override it, and what must they not leave to the AI?',
              type: 'long_text',
              required: true,
              legalRefs: cite.oversight,
              evidence: 'none'
            }
          ]
        },
        {
          key: 'supplier',
          title: 'Supplier and contingency',
          questions: [
            {
              key: 'contingency',
              label:
                'What happens if the supplier fails, changes the model or withdraws the feature?',
              type: 'long_text',
              required: true,
              legalRefs: cite.supplier,
              evidence: 'none'
            }
          ]
        },
        {
          key: 'transparency',
          title: 'Transparency',
          questions: [
            {
              key: 'disclosure',
              label: 'How are the people it affects told that AI is used?',
              type: 'single_select',
              required: true,
              legalRefs: cite.transparency,
              evidence: 'none',
              options: [
                { value: 'at_point_of_use', label: 'At the point of use' },
                { value: 'in_notice', label: 'In a privacy notice or terms' },
                {
                  value: 'not_disclosed',
                  label: 'Not disclosed, and the reason is recorded'
                },
                {
                  value: 'not_applicable',
                  label: 'Not applicable: it affects nobody outside the team'
                }
              ]
            },
            {
              key: 'supplier_disclosure',
              label:
                'What does the supplier disclose about how it works and its limitations?',
              type: 'long_text',
              required: false,
              legalRefs: cite.transparency,
              evidence: 'optional'
            }
          ]
        },
        {
          key: 'monitoring_section',
          title: 'Monitoring',
          questions: [
            shared(framework, 'monitoring', { legalRefs: cite.monitoring }),
            {
              key: 'indicators',
              label:
                'Which two to four indicators show it is working, and at what threshold is it reviewed or suspended?',
              type: 'long_text',
              required: true,
              help: 'Such as errors found in spot-checks, complaints, how often people override it, usage and cost.',
              legalRefs: cite.monitoring,
              evidence: 'none'
            }
          ]
        },
        {
          key: 'appeal',
          title: 'Complaints and appeal',
          questions: [
            shared(framework, 'contestability', { legalRefs: cite.appeal })
          ]
        },
        {
          key: 'decision',
          title: 'Decision',
          description:
            'The review group approves Tier 2 and Tier 3 systems; for Tier 3, with the executive sponsor.',
          organisationOnly: true,
          questions: [
            ...decision(framework).questions,
            shared(framework, 'review_interval')
          ]
        }
      ]
    },
    scoring: {
      method: 'weighted_sum',
      questions: [
        'consequence',
        'consequential_area',
        'human_oversight',
        'likelihood',
        'severity',
        'monitoring',
        'contestability'
      ],
      // The worst case sums to 40. Likelihood and severity alone can reach
      // high; a decision about a person with no oversight and nothing
      // monitored reaches critical whatever the harm is judged to be.
      bands: [
        { min: 0, max: 7, label: 'Tier 1', tier: 'low' },
        { min: 8, max: 15, label: 'Tier 2', tier: 'medium' },
        { min: 16, max: 25, label: 'Tier 3', tier: 'high' },
        {
          min: 26,
          max: 1000,
          label: 'Tier 3, not acceptable without change',
          tier: 'critical'
        }
      ]
    },
    reviewIntervalMonths: 12
  };
}

/**
 * The supplier questions of a lighter level, from the source design's
 * Appendix E. Keeps `ai_involvement`, `trains_on_our_data` and
 * `recommendation` from the full AI supplier assessment, so the third-party
 * register reads them the same way.
 */
function vendorCheck(level: 'starter' | 'basic'): TemplateDefinition {
  const basic = level === 'basic';
  const q = (
    key: string,
    label: string,
    extra: Partial<Question> = {}
  ): Question => ({
    key,
    label,
    type: 'long_text',
    required: true,
    legalRefs: ['ppn.0224'],
    evidence: 'none',
    ...extra
  });
  return {
    schema: {
      sections: [
        {
          key: 'ai_use',
          title: "The supplier's AI",
          questions: [
            {
              key: 'supplier_name',
              label: 'Which supplier is this?',
              type: 'short_text',
              required: true,
              legalRefs: [],
              evidence: 'none'
            },
            {
              key: 'ai_involvement',
              label: 'How is AI involved in what they supply?',
              type: 'single_select',
              required: true,
              legalRefs: ['ppn.0224'],
              evidence: 'none',
              options: [
                {
                  value: 'in_delivery',
                  label: 'They use AI in delivering the service',
                  weight: 0
                },
                {
                  value: 'ai_product',
                  label: 'The product is, or includes, AI',
                  weight: 0
                },
                { value: 'none', label: 'No AI involved', weight: 0 }
              ]
            }
          ]
        },
        {
          key: 'questions',
          title: 'Questions for the supplier',
          description: basic
            ? 'The core questions, with the evidence and contract terms behind them.'
            : 'The core questions. Ask them for every Tier 2 and Tier 3 system, and again when their terms change.',
          questions: [
            {
              key: 'trains_on_our_data',
              label:
                'Is our data used to train or improve their models, and can we opt out?',
              type: 'single_select',
              required: true,
              help: 'Business and enterprise plans usually exclude your data from training.',
              legalRefs: ['ukgdpr.art5', 'ico.ai'],
              evidence: 'none',
              options: [
                { value: 'no', label: 'No', weight: 0 },
                {
                  value: 'with_agreement',
                  label: 'Only with our agreement',
                  weight: 1
                },
                {
                  value: 'yes_without_agreement',
                  label: 'Yes, without our agreement',
                  weight: 6
                },
                { value: 'unknown', label: 'Not established', weight: 4 }
              ]
            },
            q(
              'retention_location',
              'How long is our data kept, and where is it processed?',
              { legalRefs: ['ukgdpr.art5'] }
            ),
            q(
              'certifications',
              basic
                ? 'Which security certifications do they hold, and has the SOC 2 or ISO 27001 report been reviewed?'
                : 'Which security certifications do they hold, such as ISO 27001 or SOC 2?',
              { evidence: basic ? 'optional' : 'none' }
            ),
            q(
              'subprocessors',
              basic
                ? 'Which subprocessors, including model providers, do they use, and will they tell us of changes?'
                : 'Which subprocessors, including model providers, do they use?'
            ),
            q(
              'limitations',
              'What known limitations or failure modes do they document?'
            ),
            q(
              'incident_notice',
              basic
                ? 'How and when do they notify incidents, and is the time limit in the contract?'
                : 'How and when do they notify incidents?'
            ),
            ...(basic
              ? [
                  q('model_changes', 'How are model changes notified?'),
                  q(
                    'testing_shared',
                    'Has the system been tested for bias, accuracy or safety, and can the results be shared?'
                  ),
                  q(
                    'indemnities',
                    'What indemnities cover intellectual property and data protection claims?'
                  ),
                  q(
                    'end_of_contract',
                    'What happens to our data at the end of the contract?',
                    { legalRefs: ['ukgdpr.art5'] }
                  )
                ]
              : [])
          ]
        },
        {
          key: 'verdict',
          title: 'Verdict',
          organisationOnly: true,
          questions: [
            {
              key: 'recommendation',
              label: 'Should we use them for this?',
              type: 'single_select',
              required: true,
              legalRefs: [],
              evidence: 'none',
              options: [
                { value: 'proceed', label: 'Proceed' },
                {
                  value: 'proceed_with_conditions',
                  label: 'Proceed with conditions'
                },
                { value: 'do_not_proceed', label: 'Do not proceed' }
              ]
            },
            {
              key: 'conditions',
              label: 'What conditions apply?',
              type: 'long_text',
              required: false,
              showWhen: {
                op: 'equals',
                question: 'recommendation',
                value: 'proceed_with_conditions'
              },
              requireWhen: {
                op: 'equals',
                question: 'recommendation',
                value: 'proceed_with_conditions'
              },
              legalRefs: [],
              evidence: 'none'
            }
          ]
        }
      ]
    },
    scoring: {
      method: 'weighted_sum',
      questions: ['trains_on_our_data'],
      bands: [
        { min: 0, max: 1, label: 'Low', tier: 'low' },
        { min: 2, max: 4, label: 'Moderate', tier: 'medium' },
        { min: 5, max: 100, label: 'High', tier: 'high' }
      ]
    },
    reviewIntervalMonths: 12
  };
}

export const AI_VENDOR_CHECK_STARTER = vendorCheck('starter');
export const AI_VENDOR_CHECK_BASIC = vendorCheck('basic');
