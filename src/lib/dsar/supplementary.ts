import type { Jurisdiction } from '@/lib/dsr/statutory';

import type { Regime } from '../dpa2018/part3';

/**
 * The information that comes with a copy of someone's data (Article 15(1)(a)
 * to (h) and 15(2); under Part 3, s.45(2)): why it is used, what it is, who
 * gets it, for how long, the person's rights, where it came from, automated
 * decisions and safeguards for transfers. Built from the processing
 * activities in the request's scope where their data was found, so it
 * describes this person's data, not everything the organisation does.
 */

export type SupplementaryActivity = {
  name: string;
  purposes: string[];
  dataCategories: string[];
  recipients: string[];
  retention: string | null;
  transfers: Array<{ country: string; mechanism?: string }>;
  automatedDecisions: boolean;
};

export type SupplementaryInput = {
  reference: string;
  entityName: string;
  regime: Regime;
  jurisdiction: Jurisdiction;
  complainTo: string;
  activities: SupplementaryActivity[];
};

/**
 * Left in a generated letter where only a person can say what is needed.
 * A pack is refused while the letter still holds it.
 */
export const TO_COMPLETE = '[To complete:';

const listed = (items: string[]) =>
  items.length ? items.map((i) => `  - ${i}`) : ['  - Not recorded.'];

const uniq = (items: string[]) => [
  ...new Set(items.map((i) => i.trim()).filter(Boolean))
];

/** The processing activities that involve decisions made by automated means. */
export function automatedIn(activities: SupplementaryActivity[]): string[] {
  return activities.filter((a) => a.automatedDecisions).map((a) => a.name);
}

export function supplementaryText(input: SupplementaryInput): string {
  const part3 = input.regime === 'dpa_part3';
  const eu = input.jurisdiction === 'eu';
  const lines: string[] = [
    `How we use your personal data - ${input.reference}`,
    '',
    `${input.entityName} holds your personal data in the course of the activities below. For each, this says why we use it, what it is, who we give it to and how long we keep it.`,
    ''
  ];
  if (input.activities.length === 0) {
    lines.push(
      'We did not find your personal data in any of the activities recorded in our register of processing. The covering letter says what we found.',
      ''
    );
  }
  for (const a of input.activities) {
    lines.push(
      a.name,
      'Why we use it:',
      ...listed(uniq(a.purposes)),
      'What it is:',
      ...listed(uniq(a.dataCategories)),
      'Who we give it to:',
      ...(uniq(a.recipients).length
        ? listed(uniq(a.recipients))
        : ['  - Nobody outside our organisation.']),
      `How long we keep it: ${a.retention?.trim() || 'Not recorded. Ask us and we will tell you.'}`
    );
    if (a.transfers.length) {
      lines.push(
        `Sent outside the ${eu ? 'European Economic Area' : 'UK'}:`,
        ...a.transfers.map(
          (t) =>
            `  - ${t.country}${t.mechanism ? `, protected by ${t.mechanism}` : ''}`
        )
      );
    }
    if (a.automatedDecisions)
      lines.push(
        'Decisions made about you by automated means: yes. The covering letter explains the logic involved and what it means for you.'
      );
    lines.push('');
  }
  lines.push(
    'Where your data came from',
    'Where we did not collect it from you, the schedule and the records enclosed show where it came from, as far as we know.',
    '',
    'Your rights',
    part3
      ? 'You may ask us to correct personal data that is inaccurate, and to erase it or restrict how we use it where the law allows (Data Protection Act 2018 ss.46 and 47).'
      : 'You may ask us to correct personal data that is inaccurate, to erase it, to restrict how we use it, and to object to our using it, where the law allows.',
    `You may complain to ${input.complainTo}.`
  );
  return lines.join('\n');
}
