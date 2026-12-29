import type { DataProtectionLaw } from '@/lib/dpa2018/applies';
import { appliesEu, appliesUk } from '@/lib/gdpr/regimes';

import type { Condition, Question, TemplateDefinition } from '../schema';

/**
 * The legal and obligations check of control S2: which laws, contracts and
 * insurance terms already govern the organisation's use of AI.
 *
 * It follows the obligations checklist of `docs/simplified-ai-rmf-for-smes.md`
 * (Appendix D), which is written for US firms, and asks the same topics of the
 * UK and the EU. What a topic is governed by depends on where the people are,
 * so each country has its own question and its references appear only once that
 * country is ticked: nobody is pointed at law that does not reach them.
 *
 * It records a judgement and does not make one. Every topic can be answered
 * "not sure", and the check is finished by somebody approving it.
 */

/** The question that decides which countries' laws the rest asks about. */
export const OBLIGATIONS_WHERE = 'people_where';

const COUNTRIES = {
  uk: 'the UK',
  eu: 'the EU',
  us: 'the US'
} as const;
type Country = keyof typeof COUNTRIES;

const inCountry = (country: Country | 'elsewhere'): Condition => ({
  op: 'includes',
  question: OBLIGATIONS_WHERE,
  value: country
});

const ANSWERS = [
  { value: 'not_relevant', label: 'This does not apply to us' },
  { value: 'in_hand', label: 'It applies, and we do what it asks' },
  { value: 'action', label: 'It applies, and something needs doing' },
  { value: 'unsure', label: 'Not sure' }
];

/** Every topic asked, so the closing question knows what is outstanding. */
const topicKeys: string[] = [];

function topic(
  key: string,
  label: string,
  help: string,
  extra: Partial<Question> = {}
): Question {
  topicKeys.push(key);
  return {
    key,
    label,
    help,
    type: 'single_select',
    required: true,
    options: ANSWERS,
    legalRefs: [],
    evidence: 'optional',
    ...extra
  };
}

/** One topic asked of each country the organisation's people are in. */
function perCountry(
  key: string,
  label: (where: string) => string,
  laws: Record<Country, { help: string; refs: string[] }>,
  also?: Condition
): Question[] {
  return (Object.keys(COUNTRIES) as Country[]).map((country) =>
    topic(`${key}_${country}`, label(COUNTRIES[country]), laws[country].help, {
      legalRefs: laws[country].refs,
      showWhen: also
        ? { op: 'and', all: [inCountry(country), also] }
        : inCountry(country)
    })
  );
}

const DECISION_AREAS = [
  { value: 'employment', label: 'Employment: hiring, pay, promotion, firing' },
  { value: 'credit', label: 'Credit or lending' },
  { value: 'housing', label: 'Housing' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'education', label: 'Education' },
  { value: 'health', label: 'Health care' },
  { value: 'legal', label: 'Legal services' }
];

const sections: TemplateDefinition['schema']['sections'] = [
  {
    key: 'where',
    title: 'Where your people are',
    description:
      'The laws that apply follow the people your AI affects, not only where you are based. Your answer decides which questions follow.',
    questions: [
      {
        key: OBLIGATIONS_WHERE,
        label: 'Where are your customers, staff and job applicants?',
        type: 'multi_select',
        required: true,
        help: 'Tick every one that applies, including where only a few people are.',
        legalRefs: [],
        evidence: 'none',
        options: [
          { value: 'uk', label: 'United Kingdom' },
          { value: 'eu', label: 'European Union' },
          { value: 'us', label: 'United States' },
          { value: 'elsewhere', label: 'Somewhere else' }
        ]
      },
      {
        key: 'us_states',
        label: 'Which US states are they in?',
        type: 'long_text',
        required: true,
        help: 'Name the cities too where you hire: some, such as New York City, have rules of their own. Much of the US law on AI is state law.',
        showWhen: inCountry('us'),
        legalRefs: [],
        evidence: 'none'
      },
      topic(
        'elsewhere',
        'Have you checked the laws that apply in the other places?',
        'This check names no laws outside the UK, the EU and the US. Ask an adviser in each place about the topics below.',
        { showWhen: inCountry('elsewhere') }
      )
    ]
  },
  {
    key: 'privacy',
    title: 'Privacy',
    description:
      'Personal data put into an AI tool, or produced by one, is still personal data.',
    questions: perCountry(
      'privacy',
      (where) => `Do you use AI with personal data about people in ${where}?`,
      {
        uk: {
          help: 'You need a lawful basis, to tell people, and to keep the data to what is needed. Check what the supplier does with it.',
          refs: ['ukgdpr.art5', 'ico.ai']
        },
        eu: {
          help: 'You need a lawful basis, to tell people, and to keep the data to what is needed. Check what the supplier does with it.',
          refs: ['eugdpr.art5', 'eugdpr.art6']
        },
        us: {
          help: 'There is no single federal privacy law. Look up each state you named: many have a consumer privacy law, with different thresholds, and California also has rules on automated decisions.',
          refs: ['us.states.privacy', 'us.ca.admt']
        }
      }
    )
  },
  {
    key: 'hiring',
    title: 'Hiring and HR',
    description:
      'Screening applications, scoring interviews, setting shifts and monitoring staff all count, including where the feature came with software you already use.',
    questions: perCountry(
      'hiring',
      (where) =>
        `Do you use AI in hiring, managing or monitoring staff in ${where}?`,
      {
        uk: {
          help: 'You answer for discrimination even where a supplier built the tool. Decisions taken solely by automated means need extra safeguards.',
          refs: ['uk.equality2010', 'ukgdpr.art22a']
        },
        eu: {
          help: 'The EU AI Act treats AI used to recruit or manage staff as high-risk, with duties on the employer using it from 2 December 2027. Equal treatment law applies now.',
          refs: ['eu.aiact.annex3', 'eu.dir2000-78']
        },
        us: {
          help: 'Federal discrimination law applies to a decision whoever, or whatever, made it. Several states and New York City add their own rules, such as telling applicants or having the tool audited for bias. Check those for the places you named.',
          refs: [
            'us.title7',
            'us.ada',
            'us.nyc.ll144',
            'us.il.hb3773',
            'us.ca.crd-ads',
            'us.co.sb26-189',
            'us.tx.hb149'
          ]
        }
      }
    )
  },
  {
    key: 'decisions',
    title: 'Decisions that seriously affect people',
    description:
      'Any system used in one of these areas is Tier 3 when you triage it.',
    questions: [
      {
        key: 'decision_areas',
        label: 'Is AI used in any decision about these?',
        type: 'multi_select',
        required: true,
        help: 'Count a score, ranking or recommendation that a person then acts on, not only a decision the system takes itself.',
        legalRefs: [],
        evidence: 'none',
        options: [...DECISION_AREAS, { value: 'none', label: 'None of these' }]
      },
      ...perCountry(
        'decisions',
        (where) =>
          `Do those decisions meet the rules that protect people in ${where}?`,
        {
          uk: {
            help: 'For a significant decision taken solely by automated means, people must be told, able to contest it, and able to have a person look at it.',
            refs: ['ukgdpr.art22a', 'uk.equality2010']
          },
          eu: {
            help: 'Decisions taken solely by automated means are restricted. The EU AI Act treats many of these uses as high-risk, with duties from 2 December 2027.',
            refs: ['eugdpr.art22', 'eu.aiact.annex3']
          },
          us: {
            help: "Credit, housing and insurance have federal laws of their own, on discrimination and on telling people why they were refused. Colorado's law covers most of these areas.",
            refs: ['us.ecoa', 'us.fcra', 'us.fha', 'us.co.sb26-189']
          }
        },
        {
          op: 'or',
          any: DECISION_AREAS.map((area) => ({
            op: 'includes' as const,
            question: 'decision_areas',
            value: area.value
          }))
        }
      )
    ]
  },
  {
    key: 'claims',
    title: 'What you say about AI',
    questions: perCountry(
      'claims',
      (where) =>
        `Do you make claims about AI, or use it to deal with customers, in ${where}?`,
      {
        uk: {
          help: 'Claims about what a product does must be true and provable, and customers must not be misled, including about reviews or content AI wrote.',
          refs: ['uk.dmcc.s225', 'uk.asa.cap']
        },
        eu: {
          help: 'Claims must not mislead. The EU AI Act also asks you to tell people when they are dealing with AI, or looking at some kinds of content it made.',
          refs: ['eu.ucpd', 'eu.aiact.art50']
        },
        us: {
          help: 'The Federal Trade Commission acts against claims about AI that are untrue or cannot be backed up, and against using AI to deceive.',
          refs: ['us.ftc.act5']
        }
      }
    )
  },
  {
    key: 'agreements',
    title: 'Contracts and insurance',
    questions: [
      topic(
        'contracts',
        'Do any customer contracts limit how you may use AI?',
        'Look for terms on data use, confidentiality, subcontractors and telling the customer about AI.'
      ),
      topic(
        'insurance',
        'Do your insurance policies affect how you may use AI?',
        'Check cyber and professional liability cover for AI exclusions, and for anything you must tell the insurer.'
      )
    ]
  },
  {
    key: 'output',
    title: 'Who owns what AI produces',
    questions: perCountry(
      'output',
      (where) =>
        `Do you rely on owning, or publish, what AI produces in ${where}?`,
      {
        uk: {
          help: "Ownership is less certain than for a person's work. Check the tool's terms, and whether its output could copy somebody else's.",
          refs: ['uk.cdpa.s9']
        },
        eu: {
          help: "Copyright protects a person's own creative choices, so output with none may belong to nobody. Check the tool's terms, and whether its output could copy somebody else's.",
          refs: []
        },
        us: {
          help: "The Copyright Office will not register material a person did not create. Check the tool's terms, and whether its output could copy somebody else's.",
          refs: ['us.copyright.ai']
        }
      }
    )
  },
  {
    key: 'records',
    title: 'Record-keeping',
    questions: [
      topic(
        'records',
        'Do you keep the records you need of decisions AI helped to make?',
        'What was decided, by whom, with which tool, and how somebody could challenge it. Some of the laws and contracts above say how long to keep them.'
      )
    ]
  },
  {
    key: 'outcome',
    title: 'What happens next',
    description:
      'Whoever approves this check is recorded as having reviewed it.',
    questions: [
      {
        key: 'actions',
        label: 'What needs doing, by whom and by when?',
        type: 'long_text',
        required: false,
        help: 'One line for each topic that needs something doing or that you are not sure about.',
        requireWhen: {
          op: 'or',
          any: topicKeys.flatMap((question) =>
            ['action', 'unsure'].map((value) => ({
              op: 'equals' as const,
              question,
              value
            }))
          )
        },
        legalRefs: [],
        evidence: 'none'
      },
      {
        key: 'adviser',
        label: 'Who advised you, if anyone?',
        type: 'short_text',
        required: false,
        help: 'An hour or two with a lawyer who knows these places is worth it, above all where you answered "Not sure".',
        legalRefs: [],
        evidence: 'optional'
      }
    ]
  }
];

export const AI_OBLIGATIONS: TemplateDefinition = {
  schema: { sections },
  scoring: { method: 'none' },
  reviewIntervalMonths: 12
};

/**
 * The countries a new check starts with ticked: those whose data protection
 * law the entity is recorded as under. An entity under neither starts with
 * nothing ticked, because all that is known is where its law does not reach.
 */
export function countriesUnder(entity: {
  dataProtectionLaw: DataProtectionLaw;
  dataProtectionLawApplies: boolean;
}): string[] {
  if (!entity.dataProtectionLawApplies) return [];
  return [
    ...(appliesUk(entity.dataProtectionLaw) ? ['uk'] : []),
    ...(appliesEu(entity.dataProtectionLaw) ? ['eu'] : [])
  ];
}
