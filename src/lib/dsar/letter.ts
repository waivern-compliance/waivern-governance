/**
 * The covering letter and the schedule of records for a disclosure.
 *
 * Pure. The letter is a starting point the handler edits and owns; the
 * schedule is generated and not edited, because it states what the pack
 * holds.
 *
 * What a response that does not give everything must say: why, and that the
 * person may complain to the supervisory authority and seek a judicial remedy
 * (UK GDPR and EU GDPR Article 12(4)); under the UK GDPR, also that they may
 * complain to the controller first (DPA 2018 s.164A, in force since 19 June
 * 2026). Under Part 3 the controller tells the person of a restriction and its
 * reasons and of their rights to ask the Commissioner to check it (s.51), to
 * complain to the Commissioner and to apply to a court (s.167), unless telling
 * them would undermine the purpose of the restriction (s.45(5)).
 */
import type { Regime } from '@/lib/dpa2018/part3';
import type { Jurisdiction } from '@/lib/dsr/statutory';

import { TO_COMPLETE } from './supplementary';

const day = (d: Date) =>
  d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/London'
  });

export type ScheduleRecord = {
  /** "Record 3": records are not named by their filenames, which may name somebody else. */
  number: number;
  /** Where it was found: the scope entry, where one was chosen. */
  source: string | null;
  addedAt: Date;
  outcome:
    | { kind: 'full' }
    /** Could not be read here, so redacted outside the platform and checked by eye. */
    | { kind: 'by_hand' }
    | { kind: 'redacted'; passages: number; provisions: string[] }
    | { kind: 'withheld'; provision: string | null }
    | { kind: 'not_requester' }
    | { kind: 'manual_unstructured' };
  /** Set out as plain text, because it holds characters the PDF font cannot show. */
  asText: boolean;
  /** Redacted outside the platform and checked by a person, not by the leak check. */
  checkedByEye: boolean;
  /** Redacted outside the platform and uploaded. */
  manual: boolean;
};

export function scheduleText(input: {
  reference: string;
  entityName: string;
  records: ScheduleRecord[];
}): string {
  const lines = [
    `Schedule of records - ${input.reference}`,
    '',
    `${input.entityName}`,
    '',
    'The records below were found when we searched for your personal data.',
    'Each record we are giving you has been reformatted: its text was taken from',
    'the original and set out afresh, so the original layout, letterheads,',
    'images and formatting are not kept. Where something has been left out,',
    'it is replaced by a marker in square brackets. Records redacted outside',
    'this system keep the layout of the file they were redacted in.',
    ''
  ];
  for (const r of input.records) {
    const head = `Record ${r.number}${r.source ? ` - found in ${r.source}` : ''}, added ${day(r.addedAt)}`;
    lines.push(head);
    const o = r.outcome;
    const what =
      o.kind === 'full'
        ? 'Given in full.'
        : o.kind === 'by_hand'
          ? 'Given, with anything that had to be left out removed by hand.'
          : o.kind === 'redacted'
            ? `Given with ${o.passages} ${o.passages === 1 ? 'passage' : 'passages'} left out` +
              (o.provisions.length
                ? `, relying on ${o.provisions.join('; ')}.`
                : '.')
            : o.kind === 'withheld'
              ? `Not given${o.provision ? `, relying on ${o.provision}` : ''}.`
              : o.kind === 'not_requester'
                ? 'Not given: it is not your personal data.'
                : 'Not given: manual unstructured data held by a public authority (Data Protection Act 2018 s.24).';
    lines.push(`  ${what}`);
    if (r.asText)
      lines.push(
        '  Given as a plain text file, because it holds characters the PDF format used here cannot show.'
      );
    if (r.manual)
      lines.push(
        r.checkedByEye
          ? '  Redacted by hand, and checked by a person against the original rather than by machine.'
          : '  Redacted by hand, and checked by machine against what was decided.'
      );
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}

export type LetterInput = {
  requesterName: string;
  reference: string;
  receivedAt: Date;
  entityName: string;
  regime: Regime;
  jurisdiction: Jurisdiction;
  /** The supervisory authority, in words. */
  complainTo: string;
  given: number;
  withheld: number;
  passages: number;
  /** Activities in scope that make decisions about the person by automated means. */
  automated: string[];
};

export function coveringLetter(input: LetterInput): string {
  const leftOut = input.withheld > 0 || input.passages > 0;
  const part3 = input.regime === 'dpa_part3';
  const uk = input.jurisdiction !== 'eu';
  const enclosed =
    input.given === 0
      ? 'We have not enclosed any records.'
      : `We enclose ${input.given} ${input.given === 1 ? 'record' : 'records'} holding your personal data, and a schedule listing every record we found.`;
  const omissions = !leftOut
    ? 'Nothing has been left out of the records we enclose.'
    : [
        'Some information has been left out',
        input.withheld > 0
          ? `, including ${input.withheld} ${input.withheld === 1 ? 'record' : 'records'} we have not given you`
          : '',
        '. The schedule says what was left out and the law relied on, except where saying so would itself prejudice what that law protects.',
        ' Information about other people is left out where it would identify them and it is not reasonable to give it to you without their consent.'
      ].join('');
  const rights = part3
    ? `If you are unhappy with how we have handled your request, you may complain to ${input.complainTo}. You may also ask the Commissioner to check that any restriction of your rights was lawful (Data Protection Act 2018 s.51), and you may apply to a court (s.167).`
    : uk
      ? `If you are unhappy with how we have handled your request, please tell us first: you may complain to us (Data Protection Act 2018 s.164A). You may also complain to ${input.complainTo}, and you may seek to enforce your rights through the courts (UK GDPR Article 12(4)).`
      : `If you are unhappy with how we have handled your request, you may complain to ${input.complainTo}, and you may seek a judicial remedy (GDPR Article 12(4)).`;
  return [
    `Dear ${input.requesterName},`,
    '',
    `Your request for your personal data (our reference ${input.reference})`,
    '',
    `Thank you for your request, which we received on ${day(input.receivedAt)}.`,
    '',
    enclosed,
    '',
    'We also enclose a statement of how we use your personal data: why, what it is, who we give it to, how long we keep it, where it came from and your rights.',
    '',
    ...(input.automated.length
      ? [
          `${input.automated.join(', ')} ${input.automated.length === 1 ? 'involves' : 'involve'} decisions made about you by automated means. ${TO_COMPLETE} explain the logic involved, and the significance and likely consequences for you.]`,
          ''
        ]
      : []),
    omissions,
    '',
    'The enclosed records have been reformatted so that what is left out is removed completely. The schedule explains this.',
    '',
    rights,
    '',
    'Yours sincerely,',
    '',
    input.entityName
  ].join('\n');
}
