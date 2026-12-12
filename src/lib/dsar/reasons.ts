/**
 * What a redaction may cite, by the law the request is under.
 *
 * Pure. The lists are built from the catalogues that already hold the law:
 * `EXEMPTIONS` for the UK GDPR (Schedules 2 to 4 of the Data Protection Act
 * 2018), `RESTRICTION_GROUNDS` for Part 3. "Not the requester's data" is not
 * an exemption: Article 15 gives a right to personal data, not to documents,
 * so information that is not about the requester may be left out without
 * citing one, and the exemption log does not count it.
 *
 * EU and dual requests get the generic EU list (issue #117 decision 8):
 * Article 15(4), not the requester's data, and a restriction under Member
 * State law (Article 23), which must name its provision and its test in words
 * so the record stays specific. Irish provisions are not offered yet.
 */
import type { Jurisdiction } from '@/lib/dsr/statutory';

import {
  EXEMPTION_KEYS,
  exemptionProvision,
  EXEMPTIONS,
  isExemption,
  type ExemptionKey
} from '../dpa2018/exemptions';
import type { Regime } from '../dpa2018/part3';
import { RESTRICTION_GROUNDS } from '../dpa2018/part3-rights';

export type ReasonNeed =
  /** Sch 3 para 5: an opinion of the appropriate health professional, on the request. */
  | 'health_opinion'
  /** A paragraph with tests of its own: the exemption decision must be on the request first. */
  | 'recorded_exemption'
  /** Article 23: the Member State provision and its test, in words. */
  | 'member_state';

export type Reason = {
  key: string;
  /** "DPA 2018 Sch. 2 para 16", "EU GDPR Article 15(4)". Empty for not the requester's data. */
  provision: string;
  label: string;
  /** What must be shown, in a line. */
  test: string;
  group: string;
  needs?: ReasonNeed;
  /** Counted in the exemption log, and written as a decision on release. */
  exemption: boolean;
  /** Health, social work or education serious harm, or the other Schedule 3 paragraphs: shown in full to the approver. */
  schedule3: boolean;
  /** Under Part 3, the person need not be told where that would undermine the purpose (s.45(5)). */
  part3: boolean;
};

export const NOT_REQUESTER = 'not_requester';

const notRequester: Reason = {
  key: NOT_REQUESTER,
  provision: '',
  label: "Not the requester's personal data",
  test: 'It is not about the requester. Article 15 gives a right to personal data, not to documents; leaving it out cites no exemption.',
  group: 'Not an exemption',
  exemption: false,
  schedule3: false,
  part3: false
};

const GROUP: Record<number, string> = {
  2: 'Schedule 2',
  3: 'Schedule 3: health, social work, education, child abuse',
  4: 'Schedule 4: restricted by another enactment'
};

function ukReason(key: ExemptionKey): Reason {
  const e = EXEMPTIONS[key];
  const extra = 'extra' in e ? e.extra : undefined;
  return {
    key: `exemption:${key}`,
    provision: exemptionProvision(key),
    label: e.label,
    test: e.test,
    group: key === 'sch2_p16' ? 'Other people' : GROUP[e.schedule],
    needs:
      extra === 'health_opinion'
        ? 'health_opinion'
        : extra
          ? 'recorded_exemption'
          : undefined,
    exemption: true,
    schedule3: e.schedule === 3,
    part3: false
  };
}

/** Part 3: access restricted on one of the s.45(4) grounds, or privilege, or national security. */
const PART3: Reason[] = [
  ...(
    Object.keys(RESTRICTION_GROUNDS) as Array<keyof typeof RESTRICTION_GROUNDS>
  ).map((g) => ({
    key: `p3:s45_4_${g}`,
    provision: `DPA 2018 s.45(4)(${g})`,
    label: RESTRICTION_GROUNDS[g],
    test: 'Necessary and proportionate, having regard to the fundamental rights and legitimate interests of the person.',
    group: g === 'e' ? 'Other people' : 'Section 45(4)',
    exemption: true,
    schedule3: false,
    part3: true
  })),
  {
    key: 'p3:s45a',
    provision: 'DPA 2018 s.45A',
    label: 'Legal professional privilege',
    test: 'Covered by legal professional privilege, or confidentiality of communications in Scotland.',
    group: 'Section 45A',
    exemption: true,
    schedule3: false,
    part3: true
  },
  {
    key: 'p3:s78a',
    provision: 'DPA 2018 s.78A',
    label: 'National security',
    test: 'Exemption is required to safeguard national security.',
    group: 'Section 78A',
    needs: 'recorded_exemption',
    exemption: true,
    schedule3: false,
    part3: true
  }
];

const EU: Reason[] = [
  {
    key: 'art15_4',
    provision: 'EU GDPR Article 15(4)',
    label: 'Rights and freedoms of others',
    test: 'The copy would adversely affect the rights and freedoms of another person.',
    group: 'Other people',
    exemption: true,
    schedule3: false,
    part3: false
  },
  {
    key: 'member_state',
    provision: 'EU GDPR Article 23',
    label: 'Restriction under Member State law',
    test: 'A Member State law restricting the right under Article 23: name the provision and its test.',
    group: 'Member State law',
    needs: 'member_state',
    exemption: true,
    schedule3: false,
    part3: false
  }
];

/** The reasons a redaction on this request may cite, in the order offered. */
export function reasonsFor(request: {
  regime: Regime;
  jurisdiction: Jurisdiction;
}): Reason[] {
  if (request.regime === 'dpa_part3') return [...PART3, notRequester];
  if (request.jurisdiction === 'eu' || request.jurisdiction === 'uk_eu')
    return [...EU, notRequester];
  return [
    ...EXEMPTION_KEYS.filter((k) =>
      (EXEMPTIONS[k].rights as readonly string[]).includes('access')
    ).map(ukReason),
    notRequester
  ];
}

export function reasonFor(
  request: { regime: Regime; jurisdiction: Jurisdiction },
  key: string
): Reason | null {
  return reasonsFor(request).find((r) => r.key === key) ?? null;
}

/** The reason a mention of another person cites when it is redacted. */
export function thirdPartyReason(request: {
  regime: Regime;
  jurisdiction: Jurisdiction;
}): Reason {
  const key =
    request.regime === 'dpa_part3'
      ? 'p3:s45_4_e'
      : request.jurisdiction === 'eu' || request.jurisdiction === 'uk_eu'
        ? 'art15_4'
        : 'exemption:sch2_p16';
  return reasonFor(request, key)!;
}

/** The Schedule 2, 3 or 4 paragraph a reason key cites, where it cites one. */
export function exemptionOf(key: string | null): ExemptionKey | null {
  if (!key?.startsWith('exemption:')) return null;
  const k = key.slice('exemption:'.length);
  return isExemption(k) ? k : null;
}

const UK_CANDIDATE: Record<string, string> = {
  legal_privilege: 'exemption:sch2_p19',
  negotiations: 'exemption:sch2_p23',
  management_forecast: 'exemption:sch2_p22',
  confidential_reference: 'exemption:sch2_p24',
  health_serious_harm: 'exemption:sch3_p5',
  social_work_serious_harm: 'exemption:sch3_p11',
  education_serious_harm: 'exemption:sch3_p19',
  crime: 'exemption:sch2_p2'
};

const PART3_CANDIDATE: Record<string, string> = {
  legal_privilege: 'p3:s45a',
  crime: 'p3:s45_4_b'
};

/**
 * The reason a model's candidate exemption points to on this request, if one
 * does. Only a pointer for the reviewer, who picks the provision and meets
 * its test; EU requests have no list to point into, so none is proposed.
 */
export function candidateReason(
  request: { regime: Regime; jurisdiction: Jurisdiction },
  candidate: string | null | undefined
): string | null {
  if (!candidate) return null;
  const key =
    request.regime === 'dpa_part3'
      ? PART3_CANDIDATE[candidate]
      : request.jurisdiction === 'eu' || request.jurisdiction === 'uk_eu'
        ? undefined
        : UK_CANDIDATE[candidate];
  return key && reasonFor(request, key) ? key : null;
}
