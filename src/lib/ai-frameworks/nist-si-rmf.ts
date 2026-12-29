import type {
  NistCategory,
  NistFunction,
  NistSubcategory
} from './nist-ai-rmf';

/**
 * NIST's draft successor to AI RMF 1.0: SI RMF 2.0 (NIST SP 2400-101 ipd, the
 * Initial Public Draft of 9 December 2026). An organisation following NIST may
 * opt in to it; AI RMF 1.0 stays NIST's current version, in `nist-ai-rmf.ts`.
 *
 * The draft keeps every identifier of 1.0 and changes what many of them ask.
 * Titles and wording are NIST's own, verbatim, slips included ("polices" in
 * GOVERN 1.2; MANAGE 1.4 has no title). NIST publications are works of the US
 * Government and not subject to copyright.
 *
 * `change`, `asks` and `dropped` are Waivern's reading, not NIST's: NIST
 * publishes no list of what changed. They decide whether a status recorded
 * against 1.0 still stands, so a wrong one matters.
 *
 * A later draft is a new edition with its own id. Never edit this wording to
 * match one: statuses name the edition they were judged against.
 */
export const SI_RMF = {
  /** Kept with each status judged against this text. */
  edition: 'ipd-2026-12',
  publication: 'NIST SP 2400-101 ipd',
  status: 'Initial Public Draft, 9 December 2026',
  source: 'https://doi.org/10.6028/NIST.SP.2400-101.ipd'
} as const;

/**
 * How an outcome's meaning compares with 1.0: `same` (terms only) and
 * `reworded` ask for the same thing; the rest do not.
 */
export type SiRmfChange =
  'same' | 'reworded' | 'narrowed' | 'broadened' | 'shifted';

export const SI_RMF_CHANGE_LABEL: Record<SiRmfChange, string> = {
  same: 'Unchanged',
  reworded: 'Reworded, same meaning',
  narrowed: 'Asks for less',
  broadened: 'Asks for more',
  shifted: 'Asks for something different'
};

export type SiRmfCategory = NistCategory & { title: string };
export type SiRmfSubcategory = NistSubcategory & {
  /** Null for MANAGE 1.4, which the draft leaves untitled. */
  title: string | null;
  change: SiRmfChange;
  /** What is new or different, where the meaning changed. */
  asks: string | null;
  /** What 1.0 asked for that the draft no longer does. */
  dropped: string | null;
};

export const SI_RMF_FUNCTIONS: ReadonlyArray<{
  fn: NistFunction;
  label: string;
  summary: string;
}> = [
  {
    fn: 'GOVERN',
    label: 'Govern',
    summary:
      'Goals, risk tolerances, policies, roles and documentation that establish oversight of how AI is used.'
  },
  {
    fn: 'MAP',
    label: 'Map',
    summary:
      'What a system is for, its constraints and its impacts are understood, through risk assessments that cover its whole lifecycle.'
  },
  {
    fn: 'MEASURE',
    label: 'Measure',
    summary:
      'How a system behaves is measured against expectations and risk tolerance, by testing, validation and monitoring.'
  },
  {
    fn: 'MANAGE',
    label: 'Manage',
    summary:
      'Problems are prioritised, resourced, acted on and communicated, informed by what was measured.'
  }
];

export const SI_RMF_CATEGORIES: readonly SiRmfCategory[] = [
  {
    fn: 'GOVERN',
    category: 1,
    title: 'Establishing SI policies and processes',
    text: 'Organizational policies and procedures related to the mapping, measuring, and managing of SI risks are established or updated, transparent, and implemented.'
  },
  {
    fn: 'GOVERN',
    category: 2,
    title: 'Defining roles and responsibilities',
    text: 'Accountability structures ensure personnel are empowered, responsible, and trained to map, measure, and manage SI risks.'
  },
  {
    fn: 'GOVERN',
    category: 3,
    title: 'Building an SI risk management workforce',
    text: 'Cross-functional expertise, accessibility requirements, and broad SI actor input are integrated in the mapping, measuring, and managing of SI risks.'
  },
  {
    fn: 'GOVERN',
    category: 4,
    title: 'Promoting a risk-aware culture',
    text: 'Policies, procedures, and methods are established, updated, and sustained as part of organizational SI risk management practices.'
  },
  {
    fn: 'GOVERN',
    category: 5,
    title: 'Establishing stakeholder engagement processes',
    text: 'Processes are in place for engagement with relevant SI actors throughout the SI lifecycle.'
  },
  {
    fn: 'GOVERN',
    category: 6,
    title: 'Establishing third-party risk management for the SI system',
    text: 'Policies and procedures are in place to address SI risks related to third-party products (algorithms and data) and other supply chain vulnerabilities.'
  },
  {
    fn: 'MAP',
    category: 1,
    title: 'Understanding the operating context',
    text: 'The SI system’s deployment context is understood or re-evaluated, defined, and documented.'
  },
  {
    fn: 'MAP',
    category: 2,
    title: 'Understanding the SI system',
    text: 'Categorization of the SI system’s tasks, technical methodologies, and oversight requirements is performed and documented.'
  },
  {
    fn: 'MAP',
    category: 3,
    title: 'Understanding costs, benefits, and readiness',
    text: 'SI capabilities, targeted usage, and goals, are benchmarked against expected benefits and potential costs (monetary and non-monetary).'
  },
  {
    fn: 'MAP',
    category: 4,
    title: 'Understanding SI system components',
    text: 'Component-level impacts of the SI system, including third-party software and data are incorporated into SI system view.'
  },
  {
    fn: 'MAP',
    category: 5,
    title: 'Understanding SI system impacts',
    text: 'SI risk assessments to evaluate the likelihood and severity of potential impacts are conducted and recorded.'
  },
  {
    fn: 'MEASURE',
    category: 1,
    title: 'Methods and metrics',
    text: 'Appropriate methods and metrics for measuring SI-related risks are identified, documented, prioritized, and applied to the SI system.'
  },
  {
    fn: 'MEASURE',
    category: 2,
    title: 'Evaluating SI systems',
    text: 'SI systems are evaluated for trustworthiness characteristics based on organizational risk tolerance (see Section 1.2).'
  },
  {
    fn: 'MEASURE',
    category: 3,
    title: 'Tracking risks',
    text: 'Risk tracking mechanisms are established.'
  },
  {
    fn: 'MEASURE',
    category: 4,
    title: 'Gathering feedback on SI measurement',
    text: 'Measurement efficacy is assessed, validated and documented against real-world performance in accordance with organizational risk tolerance.'
  },
  {
    fn: 'MANAGE',
    category: 1,
    title: 'Prioritizing and responding to SI risk',
    text: 'The SI risks identified in the MAP function and analyzed in the MEASURE function are prioritized, treated, and managed to ensure the SI system meets its objectives.'
  },
  {
    fn: 'MANAGE',
    category: 2,
    title: 'Maximizing benefits',
    text: 'Methods to maximize SI benefits and constrain negative impacts in accordance with organizational risk tolerance are planned, prepared, implemented and documented.'
  },
  {
    fn: 'MANAGE',
    category: 3,
    title: 'Managing third-party risk',
    text: 'SI benefits and risks from third-party entities are managed.'
  },
  {
    fn: 'MANAGE',
    category: 4,
    title: 'Ongoing risk management',
    text: 'Risk response, recovery, and communication plans are documented, regularly monitored, and executed upon the realization of SI risks.'
  }
];

export const SI_RMF_SUBCATEGORIES: readonly SiRmfSubcategory[] = [
  {
    fn: 'GOVERN',
    category: 1,
    n: 1,
    title: 'Legal and regulatory',
    text: 'Applicable legal and regulatory requirements are understood, documented, and considered as part of organizational SI risk management.',
    change: 'narrowed',
    asks: 'Applicable requirements are "considered" as part of risk management',
    dropped: 'Requirements being "managed"'
  },
  {
    fn: 'GOVERN',
    category: 1,
    n: 2,
    title: 'Defining trustworthy SI policies',
    text: 'Organizational polices are developed using the SI trustworthiness characteristics (see Section 3).',
    change: 'narrowed',
    asks: 'Policies are developed using the characteristics, of which there are now eight',
    dropped: 'Integration into processes, procedures and practices'
  },
  {
    fn: 'GOVERN',
    category: 1,
    n: 3,
    title: 'Establishing risk management processes',
    text: 'Specific processes are established to determine the scale of risk management activities needed based on organizational risk tolerance (see Section 1.2).',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'GOVERN',
    category: 1,
    n: 4,
    title: 'Establishing transparency and documentation processes',
    text: 'Documentation processes and controls are implemented to ensure SI risk management is sufficiently transparent in accordance with organizational risk priorities (see Section 1.3).',
    change: 'narrowed',
    asks: 'About documentation processes and controls',
    dropped:
      'The risk management process and its outcomes being set through transparent policy'
  },
  {
    fn: 'GOVERN',
    category: 1,
    n: 5,
    title: 'Establishing monitoring and review processes',
    text: 'Roles are defined and processes are in place for the continuous monitoring and periodic review of SI risk outcomes. (see Section 1.4).',
    change: 'narrowed',
    asks: 'Monitoring is of risk outcomes',
    dropped: 'Reviewing the process itself, and setting how often'
  },
  {
    fn: 'GOVERN',
    category: 1,
    n: 6,
    title: 'Building the SI inventory',
    text: 'An inventory of SI systems is maintained, and resources are allocated according to organizational risk priorities (see Section 1.3).',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'GOVERN',
    category: 1,
    n: 7,
    title: 'Establishing decommissioning processes',
    text: 'Processes and procedures are in place to retire or take SI systems offline without exceeding organizational risk tolerance (see Section 1.2).',
    change: 'shifted',
    asks: 'The test for retirement is staying within risk tolerance',
    dropped: 'Doing it "safely", and not reducing trustworthiness'
  },
  {
    fn: 'GOVERN',
    category: 2,
    n: 1,
    title: 'Establishing roles and responsibilities',
    text: 'Defined roles, responsibilities, and communication channels for SI risk management are established or updated and disseminated across the organization (see Section 3.4).',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'GOVERN',
    category: 2,
    n: 2,
    title: 'Training for SI risk management',
    text: 'Procedures are in place for personnel and external partners to receive organization-defined SI risk training that aligns their duties with organizational SI risk management priorities (see Section 1.3).',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'GOVERN',
    category: 2,
    n: 3,
    title: 'Accountability of executive leadership',
    text: 'Procedures enable executive leadership to provide oversight and accountability for high-level decisions regarding SI system risks.',
    change: 'narrowed',
    asks: 'Procedures enable oversight of high-level decisions',
    dropped: 'Executives taking responsibility for risk decisions generally'
  },
  {
    fn: 'GOVERN',
    category: 3,
    n: 1,
    title: 'Leveraging organizational perspectives',
    text: 'Risk-related decision making is informed by a team possessing an end-to-end SI lifecycle view, applicable skills, and technical expertise (see Section 2 and Table 1).',
    change: 'shifted',
    asks: 'A team with an end-to-end lifecycle view, skills and technical expertise',
    dropped:
      'A diverse team: demographics, disciplines, experience, backgrounds'
  },
  {
    fn: 'GOVERN',
    category: 3,
    n: 2,
    title: 'Defining human-SI configuration',
    text: 'Policies define and differentiate roles and responsibilities for human-SI configurations and the oversight of SI systems.',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'GOVERN',
    category: 4,
    n: 1,
    title: 'Establishing a risk-aware culture',
    text: 'Critical thinking and a risk-aware mindset are fostered by policies and procedures throughout the SI lifecycle (see Section 1.4).',
    change: 'shifted',
    asks: 'A "risk-aware" mindset',
    dropped: 'A "safety-first" mindset, and minimising negative impacts'
  },
  {
    fn: 'GOVERN',
    category: 4,
    n: 2,
    title: 'Documenting impact',
    text: 'Methods are in place to track the risks and potential impacts of SI technology (see Section 3.4) to inform SI risk assessments (see MAP 5).',
    change: 'shifted',
    asks: 'Methods to track impacts, feeding the MAP 5 risk assessment',
    dropped: 'Teams communicating impacts more broadly'
  },
  {
    fn: 'GOVERN',
    category: 4,
    n: 3,
    title:
      'Establishing SI incident response and information-sharing processes',
    text: 'Monitoring systems, methods, and communication protocols are established to identify and classify impacts, and report SI system performance to relevant parties (see Section 3.1).',
    change: 'shifted',
    asks: 'Monitoring systems and protocols to identify and classify impacts, and report performance to relevant parties',
    dropped: 'Enabling AI testing'
  },
  {
    fn: 'GOVERN',
    category: 5,
    n: 1,
    title: 'Creating stakeholder engagement processes',
    text: 'Organizational policies and practices are in place to solicit feedback from relevant stakeholders regarding an SI system’s potential impacts in accordance with organizational risk tolerance (see Section 1.2).',
    change: 'narrowed',
    asks: 'Feedback from "relevant stakeholders", scaled to risk tolerance',
    dropped:
      'Feedback specifically from people outside the team, on individual and societal impacts'
  },
  {
    fn: 'GOVERN',
    category: 5,
    n: 2,
    title: 'Ensuring stakeholder engagement',
    text: 'Procedures enable the adjudication, prioritization, and incorporation of relevant stakeholder feedback into the design and/or implementation of an SI system.',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'GOVERN',
    category: 6,
    n: 1,
    title: 'Establishing third-party risk management processes',
    text: 'Protocols are established to bridge transparency gaps in third-party components, perform TEVV on external products, and safeguard proprietary data.',
    change: 'shifted',
    asks: 'Closing transparency gaps in third-party components, testing external products, safeguarding proprietary data',
    dropped:
      'Infringement of third-party rights (intellectual property moves to MAP 4.1; "other rights" has gone)'
  },
  {
    fn: 'GOVERN',
    category: 6,
    n: 2,
    title: 'Establishing contingency plans for critical third parties',
    text: 'Specific response processes are in place to mitigate failures or security incidents originating from third-party data or SI systems as required.',
    change: 'broadened',
    asks: 'Covers security incidents, and is not limited to high-risk systems (the title says "critical third parties")',
    dropped: null
  },
  {
    fn: 'MAP',
    category: 1,
    n: 1,
    title: 'Defining operating context',
    text: "The system's purpose, operating and legal context, and user expectations are established. Typical considerations include: range of user expectations; impacts and risks across the SI lifecycle; assumptions and limitations; and available performance and risk measures (e.g., TEVV, system metrics).",
    change: 'narrowed',
    asks: 'Shorter list: expectations, impacts and risks, limitations, available measures',
    dropped:
      'Beneficial uses, norms, and impacts on individuals, communities, society and the planet'
  },
  {
    fn: 'MAP',
    category: 1,
    n: 2,
    title: 'Incorporating operating context expertise',
    text: 'Those involved in SI work have the necessary expertise (e.g., technical and domain knowledge) and bring an array of competencies for establishing context.',
    change: 'narrowed',
    asks: 'Necessary expertise and an array of competencies',
    dropped:
      'Demographic diversity, recorded participation, interdisciplinary collaboration'
  },
  {
    fn: 'MAP',
    category: 1,
    n: 3,
    title: 'Defining mission and goals',
    text: 'The organization’s mission and goals for SI systems are established (e.g., purpose, scope, and intended outcomes).',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MAP',
    category: 1,
    n: 4,
    title: 'Defining SI business value',
    text: 'The business value or utility of the SI system within the context of SI system use is defined (or re-evaluated for existing systems).',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MAP',
    category: 1,
    n: 5,
    title: 'Documenting risk tolerances',
    text: 'Formal determination of specific organizational risk tolerances (see Section 1.2) as they relate to the SI system are made.',
    change: 'shifted',
    asks: 'Tolerance is determined as it relates to the system',
    dropped: 'Organisation-wide tolerance as the whole of the outcome'
  },
  {
    fn: 'MAP',
    category: 1,
    n: 6,
    title: 'Defining and communicating user requirements',
    text: 'System requirements are defined that incorporate (as applicable) human behavior, organizational dynamics, and end user protections in the context of SI risks (e.g., “the system shall respect the privacy of its users”).',
    change: 'shifted',
    asks: 'Requirements cover human behaviour, organisational dynamics and end user protections',
    dropped:
      'Design decisions taking socio-technical implications into account; requirements elicited from AI actors'
  },
  {
    fn: 'MAP',
    category: 2,
    n: 1,
    title: 'Defining SI system task and methodology',
    text: 'A technical description is completed for the SI system’s intended tasks, the methods/algorithms used to achieve them, and any known constraints.',
    change: 'broadened',
    asks: 'A technical description, with known constraints',
    dropped: null
  },
  {
    fn: 'MAP',
    category: 2,
    n: 2,
    title: 'Defining SI system utility and oversight needs',
    text: 'The SI system’s knowledge boundaries (limits) and the specific protocols for human-in-the-loop oversight and decision-making are specified.',
    change: 'broadened',
    asks: 'Specific protocols for human-in-the-loop oversight and decisions',
    dropped: "Documentation sufficient to support AI actors' decisions"
  },
  {
    fn: 'MAP',
    category: 2,
    n: 3,
    title: 'Applying scientific methodologies',
    text: 'Scientific integrity and TEVV considerations are identified, including those related to experimental design, data collection and selection (e.g., availability, representativeness, suitability), system trustworthiness, and measurement integrity (e.g., construct validity).',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MAP',
    category: 3,
    n: 1,
    title: 'Understanding benefits',
    text: 'The potential benefits of an SI system’s functionality and performance gains are identified to support organizational cost-benefit analysis.',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MAP',
    category: 3,
    n: 2,
    title: 'Understanding costs',
    text: 'The potential costs (e.g., financial, reputational, social) resulting from an SI system’s loss of functionality or trustworthiness are examined and recorded.',
    change: 'narrowed',
    asks: 'Costs named as financial, reputational and social, from loss of function or trustworthiness',
    dropped: 'Costs of expected AI errors, and the link to risk tolerance'
  },
  {
    fn: 'MAP',
    category: 3,
    n: 3,
    title: 'Documenting application scope of the SI system',
    text: 'A targeted application scope is specified based on the system’s capability, established context, and SI system categorization.',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MAP',
    category: 3,
    n: 4,
    title: 'Defining operator proficiency',
    text: 'Relevant technical standards and certifications are identified to support operator and practitioner proficiency in SI system performance and trustworthiness.',
    change: 'narrowed',
    asks: 'Standards and certifications are identified',
    dropped: "Defining and assessing operators' proficiency"
  },
  {
    fn: 'MAP',
    category: 3,
    n: 5,
    title: 'Establishing human oversight processes',
    text: 'Processes for human oversight tailored to the application scope of the SI system are established in alignment with organizational priorities from the GOVERN function.',
    change: 'broadened',
    asks: "Oversight is tailored to the system's application scope",
    dropped: null
  },
  {
    fn: 'MAP',
    category: 4,
    n: 1,
    title: 'Understanding SI component-level risks',
    text: 'An organizational approach for understanding the risks of SI system components (e.g., models, data, benchmarks, tools) is followed, including third-party dependencies and intellectual property infringement risks.',
    change: 'shifted',
    asks: 'Models, data, benchmarks and tools each considered as components',
    dropped: 'Legal risks generally, and third parties\' "other rights"'
  },
  {
    fn: 'MAP',
    category: 4,
    n: 2,
    title: 'Establish risk controls for SI system components',
    text: 'A registry is established for internal risk controls that can mitigate risks from both proprietary and third-party SI components and technologies.',
    change: 'broadened',
    asks: 'A registry of internal risk controls for components',
    dropped: null
  },
  {
    fn: 'MAP',
    category: 5,
    n: 1,
    title: 'Identifying risk likelihood and impacts',
    text: 'The nature, probability, and severity of potential impacts are identified and mapped (e.g. through a risk assessment matrix – see NIST SP 800-30), informed by historical data, incident reports, and stakeholder feedback. This mapping supports organizational risk measurement and management (see Section 1.2 and 1.3). (See also GOVERN 4.2).',
    change: 'shifted',
    asks: 'Nature, probability and severity, for example through a risk matrix (NIST SP 800-30)',
    dropped: 'Rating beneficial impacts as well as harmful ones'
  },
  {
    fn: 'MAP',
    category: 5,
    n: 2,
    title: 'Collecting feedback on SI system impacts',
    text: 'Stakeholder engagement is conducted to capture and integrate feedback about positive, negative, and unanticipated impacts of the SI system.',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MEASURE',
    category: 1,
    n: 1,
    title: 'Selecting and prioritizing measurements',
    text: 'Metrics and measurement approaches for risks identified in the MAP function (see Section 4.2) are prioritized and selected for implementation, starting with the most significant SI risks, in accordance with organizational risk tolerance (see Section 1.2) and risk prioritization (see Section 1.3). Any risks or trustworthiness characteristics that cannot be measured are recorded.',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MEASURE',
    category: 1,
    n: 2,
    title: 'Continuously improving measurement',
    text: 'A recurring assessment and update cycle for metrics and measurement approaches is periodically conducted in accordance with organizational risk tolerance (see Section 1.2) incorporating real-world error reports and newly discovered impacts.',
    change: 'narrowed',
    asks: 'A recurring update cycle for metrics, using real-world error reports',
    dropped:
      'Effectiveness of existing controls, and impacts on affected communities'
  },
  {
    fn: 'MEASURE',
    category: 1,
    n: 3,
    title: 'External assessment of measurement approaches',
    text: 'Regular validation of measurement approaches is conducted by internal experts (not involved in the development) and/or independent assessors, including consultation with domain experts and impacted stakeholders.',
    change: 'narrowed',
    asks: 'Independent validation of the measurement approaches',
    dropped:
      'Independent involvement in assessment generally; affected communities'
  },
  {
    fn: 'MEASURE',
    category: 2,
    n: 1,
    title: 'Documenting measurement approaches',
    text: 'Test sets, metrics, and details about the tools used during TEVV are recorded.',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MEASURE',
    category: 2,
    n: 2,
    title: 'SI system evaluations involving human subjects',
    text: 'Evaluations involving human subjects meet applicable requirements (e.g., human subject protection) and utilize representative populations.',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MEASURE',
    category: 2,
    n: 3,
    title: 'Ensuring realistic measurement',
    text: 'SI system performance and/or assurance criteria are measured under conditions that are similar to the deployment settings.',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MEASURE',
    category: 2,
    n: 4,
    title: 'Monitoring deployed SI systems',
    text: 'The functionality and behavior of the SI system and its components (see MAP 4) are monitored when in production (see Section 4.2).',
    change: 'same',
    asks: null,
    dropped: null
  },
  {
    fn: 'MEASURE',
    category: 2,
    n: 5,
    title: 'Measuring validity and reliability',
    text: 'The SI system is shown to be valid and reliable (see Section 3.1). Known limitations of the generalizability beyond the conditions under which the technology was developed are recorded.',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MEASURE',
    category: 2,
    n: 6,
    title: 'Measuring safety',
    text: 'The SI system is evaluated for safety (see Section 3.2), and its residual risk does not exceed the organizational risk tolerance. The SI system can fail safely (within organizational risk tolerance), particularly if made to operate beyond its knowledge limits. Safety metrics reflect system reliability and robustness, real-time monitoring, and response times for SI system failures.',
    change: 'narrowed',
    asks: 'Failing safely is judged against risk tolerance',
    dropped: 'Regular evaluation, and demonstrating safety before deployment'
  },
  {
    fn: 'MEASURE',
    category: 2,
    n: 7,
    title: 'Measuring security and resiliency',
    text: 'The SI system is evaluated for security and resilience (see Section 3.3) to ensure the SI system’s ability to withstand attacks and maintain function under stressful or adversarial conditions meets organizational requirements.',
    change: 'broadened',
    asks: 'Withstanding attack and keeping function under adversarial conditions',
    dropped: null
  },
  {
    fn: 'MEASURE',
    category: 2,
    n: 8,
    title: 'Measuring accountability and transparency',
    text: 'The SI system is evaluated for risks associated with accountability and transparency (see Section 3.4) to ensure organization adherence to required policies and applicable regulations (see GOVERN 1.1).',
    change: 'shifted',
    asks: 'Evaluated for adherence to policy and regulation',
    dropped: 'Examining the risks for their own sake'
  },
  {
    fn: 'MEASURE',
    category: 2,
    n: 9,
    title: 'Measuring interpretability and explainability',
    text: 'The SI system is evaluated for explainability (see Section 3.5) and necessary SI actors can sufficiently understand how the SI system works within its context of use. The SI system is evaluated for interpretability (see Section 3.5) and necessary SI actors can sufficiently understand why the outputs of the SI system are produced within its context of use.',
    change: 'shifted',
    asks: 'Two tests: can the necessary people understand how it works, and why it gave its output',
    dropped: 'The model being validated and documented'
  },
  {
    fn: 'MEASURE',
    category: 2,
    n: 10,
    title: 'Measuring privacy',
    text: 'The SI system is evaluated for privacy risks (see Section 3.6) and the effectiveness of data protection measures to ensure the SI system’s ability to adhere to organizational policies and applicable regulations (see GOVERN 1.1).',
    change: 'broadened',
    asks: 'Effectiveness of data protection measures, and adherence to policy and regulation',
    dropped: null
  },
  {
    fn: 'MEASURE',
    category: 2,
    n: 11,
    title: 'Measuring fairness and accuracy',
    text: 'The SI system is evaluated for risks associated with fairness (see Section 3.7) and accuracy, including systematic error (see Section 3.8), to ensure organization adherence to required policies and applicable regulations (see GOVERN 1.1).',
    change: 'shifted',
    asks: 'Fairness and accuracy, including systematic error, to ensure adherence to policy and regulation',
    dropped: 'Bias as a term, and with it systemic and human bias'
  },
  {
    fn: 'MEASURE',
    category: 2,
    n: 12,
    title: 'Measuring resource-efficiency',
    text: 'The SI system is evaluated for resource use and efficiency (e.g., energy, compute, resource consumption) in SI model training and in operations to inform subsequent cost-benefit analysis (see MAP 3.2).',
    change: 'shifted',
    asks: 'Resource use and efficiency, in training and operation, to inform cost-benefit',
    dropped: 'Environmental impact and sustainability'
  },
  {
    fn: 'MEASURE',
    category: 2,
    n: 13,
    title: 'Evaluating measurement efficacy',
    text: 'The TEVV process itself is evaluated to ensure that the chosen metrics and measurement approaches are/remain effective compared to emerging or alternative measurement approaches.',
    change: 'broadened',
    asks: 'Compared against emerging or alternative measurement approaches',
    dropped: null
  },
  {
    fn: 'MEASURE',
    category: 3,
    n: 1,
    title: 'Tracking known and emerging risks',
    text: 'In accordance with organizational risk tolerance (see Section 1.2), known risks are tracked and emerging SI risks are identified based on factors such as intended and actual performance in deployed contexts, expanded deployment contexts, or changes in SI system performance.',
    change: 'broadened',
    asks: 'Expanded deployment contexts and performance changes also prompt tracking',
    dropped: null
  },
  {
    fn: 'MEASURE',
    category: 3,
    n: 2,
    title: 'Qualitative risk tracking',
    text: 'Qualitative assessment approaches are applied for risks that lack mature quantitative metrics or standardized measurement techniques.',
    change: 'shifted',
    asks: 'Qualitative assessment is applied, not just considered',
    dropped: 'Tracking approaches other than qualitative'
  },
  {
    fn: 'MEASURE',
    category: 3,
    n: 3,
    title: 'Enabling feedback, appeal, and override',
    text: 'Feedback processes for end users and external individuals and organizations to report problems and appeal system outcomes are established and inform risk tracking, risk metrics, and identification of new risks. Override of SI system outputs is tracked and measured.',
    change: 'broadened',
    asks: 'Overrides of outputs are tracked and measured. Reports come from any external person or organisation',
    dropped: '"Impacted communities" by name'
  },
  {
    fn: 'MEASURE',
    category: 4,
    n: 1,
    title: 'Gathering feedback on measurement approaches',
    text: 'Measurement approaches for identifying SI risks are verified through consultation with domain experts and other end users.',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MEASURE',
    category: 4,
    n: 2,
    title: 'Gathering feedback on measurement results',
    text: 'Measurement results regarding SI system trustworthiness in deployment context(s) and across the SI lifecycle are validated by relevant SI actors to confirm that the system’s performance and trustworthiness align with its intended purpose.',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MEASURE',
    category: 4,
    n: 3,
    title: 'Gathering feedback on real-world performance',
    text: 'SI system measurement is informed by consultations with relevant SI actors and real-world performance data.',
    change: 'shifted',
    asks: 'Measurement is informed by consultation and real-world data',
    dropped:
      'Identifying measurable improvement or decline; affected communities'
  },
  {
    fn: 'MANAGE',
    category: 1,
    n: 1,
    title: 'Authorizing the system',
    text: 'Determinations regarding system authorization or re-authorization are made based on whether the SI system achieves its intended purposes and is ready for deployment or re-deployment.',
    change: 'shifted',
    asks: 'Authorisation and re-authorisation of the system',
    dropped: 'Deciding whether development should proceed'
  },
  {
    fn: 'MANAGE',
    category: 1,
    n: 2,
    title: 'Prioritizing risk responses',
    text: 'SI risks are ranked based on impact, likelihood, and available mitigation resources or methods.',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MANAGE',
    category: 1,
    n: 3,
    title: 'Responding to high-priority risks',
    text: 'Responses for SI risks that are deemed high-priority by the organization (see Section 1.3) are implemented by mitigating, transferring, avoiding, or accepting those risks (see Section 4.2).',
    change: 'broadened',
    asks: 'Responses are implemented, not only planned',
    dropped: null
  },
  {
    fn: 'MANAGE',
    category: 1,
    n: 4,
    title: null,
    text: 'Residual risks (see Section 1.3) to both downstream acquirers of SI systems and end users are tracked and communicated in accordance with organizational policies and applicable regulation (see GOVERN 1.1).',
    change: 'broadened',
    asks: 'Residual risk is tracked and communicated',
    dropped: 'The definition: the sum of all unmitigated risks'
  },
  {
    fn: 'MANAGE',
    category: 2,
    n: 1,
    title: 'Allocating resources',
    text: 'Risk management resources are prioritized and allocated based on risk magnitude or likelihood to reduce potential negative impacts.',
    change: 'narrowed',
    asks: 'Resources allocated by risk',
    dropped: 'Viable non-AI alternatives'
  },
  {
    fn: 'MANAGE',
    category: 2,
    n: 2,
    title: 'Ensuring sustained value',
    text: 'Risk management controls and mechanisms are deployed and monitored throughout the SI system lifecycle to inform and sustain original benefit-risk determinations.',
    change: 'shifted',
    asks: 'Controls are monitored to sustain the original benefit-risk decision',
    dropped: 'Sustaining the value of the system as such'
  },
  {
    fn: 'MANAGE',
    category: 2,
    n: 3,
    title: 'Responding to emerging risks',
    text: 'The organization responds to emerging risks in accordance with the severity of the risk and organizational risk tolerance.',
    change: 'shifted',
    asks: 'Response is proportionate to severity and tolerance',
    dropped: 'Recovering from a previously unknown risk'
  },
  {
    fn: 'MANAGE',
    category: 2,
    n: 4,
    title: 'Decommissioning or superseding SI systems',
    text: 'Mechanisms are in place to supersede, disengage, or deactivate SI systems that exceed organizational risk tolerance or demonstrate performance or outcomes inconsistent with intended use.',
    change: 'broadened',
    asks: 'Exceeding risk tolerance is also a reason to withdraw a system',
    dropped: 'Responsibilities being assigned and understood'
  },
  {
    fn: 'MANAGE',
    category: 3,
    n: 1,
    title: 'Monitoring and responding to third-party risks',
    text: 'SI benefits and risks from third-party resources are regularly monitored, and risk controls are applied.',
    change: 'reworded',
    asks: null,
    dropped: null
  },
  {
    fn: 'MANAGE',
    category: 3,
    n: 2,
    title: 'Monitoring pre-trained model risks',
    text: 'Changes to pre-trained models that are used for SI system development are monitored.',
    change: 'narrowed',
    asks: 'Changes to pre-trained models are monitored',
    dropped: 'Monitoring the models themselves as part of maintenance'
  },
  {
    fn: 'MANAGE',
    category: 4,
    n: 1,
    title: 'Post-deployment risk management',
    text: 'Post-deployment SI system monitoring plans are implemented, including mechanisms for capturing and evaluating input from users and other relevant SI actors, appeal and override, decommissioning, incident response, recovery, and change management.',
    change: 'same',
    asks: null,
    dropped: null
  },
  {
    fn: 'MANAGE',
    category: 4,
    n: 2,
    title: 'Continuously improving SI systems',
    text: 'Continual improvements to manage SI system risks are integrated into SI system updates and communicated to stakeholders.',
    change: 'narrowed',
    asks: 'Improvements are communicated to stakeholders',
    dropped: 'Measurable activities, and regular engagement'
  },
  {
    fn: 'MANAGE',
    category: 4,
    n: 3,
    title: 'Incident response',
    text: 'Incidents and errors are communicated to impacted stakeholders and other relevant SI actors. Processes for tracking, responding to, and recovering from incidents and errors are followed.',
    change: 'reworded',
    asks: null,
    dropped: null
  }
];

/** Whether a status recorded against 1.0 needs judging again under the draft. */
export function meaningChanged(change: SiRmfChange): boolean {
  return change !== 'same' && change !== 'reworded';
}

/**
 * What 1.0 covers and the draft does not, said wherever Govern presents the
 * draft: opting in never removes these from Govern.
 */
export const DROPPED_FROM_AI_RMF: readonly string[] = [
  'Harmful bias, including the bias of institutions and of people. In the draft, bias means systematic error.',
  'Equity, inclusion and demographic diversity.',
  'Affected individuals and communities as a group of their own.',
  'Environmental impact and sustainability.',
  'Weighing alternatives that do not use AI.'
];
