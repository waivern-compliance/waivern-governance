import type { DisclosureManifest } from '@/db/schema';
import type { Jurisdiction } from '@/lib/dsr/statutory';

import type { Regime } from '../dpa2018/part3';
import { reasonFor } from './reasons';

/**
 * The exemption log (issue #117, section 4.8): for each released disclosure,
 * one row per provision relied on, from what the approver approved.
 *
 * Built from the released manifest and the decisions behind it, never kept
 * as a table of its own, so it cannot disagree with them. It holds counts,
 * names of the people who decided and their reasons, never the redacted text.
 * "Not the requester's data" is not an exemption, and is not counted.
 */

export type LogRedaction = {
  decidedByLabel: string | null;
  rationale: string | null;
  /** Why the requester was not told the reason, where they were not. */
  reasonWithheld: string | null;
  /** The person a mention is of, with where their consent stood. */
  thirdParty: { id: string; consent: string } | null;
};

export type LogRecord = {
  disposedByLabel: string | null;
  rationale: string | null;
  reasonWithheld: string | null;
};

export type LogDisclosure = {
  request: {
    id: string;
    reference: string;
    entityName: string;
    regime: Regime;
    jurisdiction: Jurisdiction;
  };
  disclosureId: string;
  version: number;
  releasedAt: Date;
  approvedByLabel: string | null;
  /** Approved by the person who submitted it, the handler signing off alone. */
  selfApproved: boolean;
  manifest: DisclosureManifest;
  redactions: ReadonlyMap<string, LogRedaction>;
  records: ReadonlyMap<string, LogRecord>;
};

export type LogRow = {
  requestId: string;
  reference: string;
  entityName: string;
  regime: Regime;
  jurisdiction: Jurisdiction;
  releasedAt: Date;
  version: number;
  reasonKey: string;
  provision: string;
  label: string;
  passages: number;
  records: number;
  withheld: number;
  thirdParties: number;
  /** How many of those third parties stood at each consent status. */
  consent: Record<string, number>;
  decidedBy: string[];
  approvedBy: string | null;
  /** No second person approved it: the handler signed off alone. */
  selfApproved: boolean;
  rationales: string[];
  /** How many uses the requester was not told of, and why. */
  notTold: number;
  notToldBecause: string[];
};

const uniq = (values: Array<string | null | undefined>) => [
  ...new Set(values.filter((v): v is string => Boolean(v)))
];

/** The log rows for one released disclosure, in the order of the reason list. */
export function logRows(d: LogDisclosure): LogRow[] {
  type Use = {
    passages: number;
    records: Set<string>;
    withheld: number;
    parties: Map<string, string>;
    decidedBy: Array<string | null>;
    rationales: Array<string | null>;
    notTold: Array<string | null>;
  };
  const uses = new Map<string, Use>();
  const tally = (key: string): Use => {
    const u: Use = uses.get(key) ?? {
      passages: 0,
      records: new Set<string>(),
      withheld: 0,
      parties: new Map(),
      decidedBy: [],
      rationales: [],
      notTold: []
    };
    uses.set(key, u);
    return u;
  };
  const counts = (key: string | null) =>
    Boolean(key && reasonFor(d.request, key)?.exemption);

  for (const record of d.manifest.records) {
    if (record.disposition === 'withhold' && counts(record.reason)) {
      const u = tally(record.reason!);
      const r = d.records.get(record.id);
      u.withheld += 1;
      u.decidedBy.push(r?.disposedByLabel ?? null);
      u.rationales.push(r?.rationale ?? null);
      if (r?.reasonWithheld) u.notTold.push(r.reasonWithheld);
      continue;
    }
    if (record.disposition !== 'release') continue;
    for (const red of record.redactions) {
      if (red.state !== 'redact' || !counts(red.reason)) continue;
      const u = tally(red.reason!);
      const r = d.redactions.get(red.id);
      u.passages += 1;
      u.records.add(record.id);
      u.decidedBy.push(r?.decidedByLabel ?? null);
      u.rationales.push(r?.rationale ?? null);
      if (r?.reasonWithheld) u.notTold.push(r.reasonWithheld);
      if (r?.thirdParty) u.parties.set(r.thirdParty.id, r.thirdParty.consent);
    }
  }

  const order = new Map(
    [...uses.keys()].map((k) => [k, reasonFor(d.request, k)!])
  );
  return [...uses.entries()]
    .sort(([a], [b]) =>
      order.get(a)!.provision.localeCompare(order.get(b)!.provision)
    )
    .map(([key, u]) => {
      const reason = order.get(key)!;
      const consent: Record<string, number> = {};
      for (const c of u.parties.values()) consent[c] = (consent[c] ?? 0) + 1;
      return {
        requestId: d.request.id,
        reference: d.request.reference,
        entityName: d.request.entityName,
        regime: d.request.regime,
        jurisdiction: d.request.jurisdiction,
        releasedAt: d.releasedAt,
        version: d.version,
        reasonKey: key,
        provision: reason.provision,
        label: reason.label,
        passages: u.passages,
        records: u.records.size,
        withheld: u.withheld,
        thirdParties: u.parties.size,
        consent,
        decidedBy: uniq(u.decidedBy),
        approvedBy: d.approvedByLabel,
        selfApproved: d.selfApproved,
        rationales: uniq(u.rationales),
        notTold: u.notTold.length,
        notToldBecause: uniq(u.notTold)
      };
    });
}

const CONSENT_WORDS: Record<string, string> = {
  not_sought: 'not sought',
  sought: 'sought, no answer',
  given: 'given',
  refused: 'refused',
  not_possible: 'not possible'
};

/** Where consent stood for a row's third parties, in words. */
export function consentWords(consent: Record<string, number>): string {
  return Object.entries(CONSENT_WORDS)
    .filter(([k]) => consent[k])
    .map(([k, words]) => `${consent[k]} ${words}`)
    .join(', ');
}
