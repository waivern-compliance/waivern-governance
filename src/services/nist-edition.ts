import { and, eq, inArray, isNotNull, ne } from 'drizzle-orm';

import { db, withOrganisation, type Db } from '@/db/client';
import {
  frameworkProfileItems,
  organisations,
  riskAppetites,
  risks
} from '@/db/schema';
import { categoryLabel } from '@/lib/ai-frameworks';
import {
  isNistEdition,
  NIST_EDITIONS,
  type NistEdition
} from '@/lib/ai-frameworks/nist-editions';
import { ACCURACY_CATEGORY } from '@/lib/ai-frameworks/nist-si-pack';
import { appendAuditEvent } from '@/lib/audit';
import type { AppetiteLevel } from '@/lib/risk/appetite';
import type { RiskTier } from '@/lib/risk/scale';

import { standingsOf } from './ai-profile';
import { insertProposal } from './risk-policy';
import type { Actor } from './templates';

/**
 * Opting in to the features of NIST's SI RMF 2.0 draft, and out again.
 *
 * Opting in only adds: the 1.0 profile and everything recorded stay as they
 * are, and opting out finds them so. What is recorded under the draft is kept
 * and hidden, and comes back if the organisation opts in again.
 */

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export class NistEditionRefused extends Error {}

export type NistEditionPreview = {
  from: NistEdition;
  to: NistEdition;
  profile: {
    /** Statuses under 1.0 that stand under the draft, the outcome meaning the same. */
    carried: number;
    /** Statuses under 1.0 that wait to be confirmed against the draft's wording. */
    toConfirm: number;
    /** Statuses recorded under the draft: brought back on opting in, hidden on opting out. */
    underDraft: number;
  };
  /**
   * The appetite proposed for accuracy on opting in: AI RMF 1.0 deals with
   * accuracy under Valid and reliable, so what an approver signed there is the
   * nearest thing to a decision. Null where there is none to copy, accuracy
   * already has a statement, or an approver has already rejected this one.
   */
  appetite: { level: AppetiteLevel; toleratedTier: RiskTier } | null;
  /** Open risks filed under accuracy, which stay there on opting out. */
  accuracyRisks: number;
};

const EARLIER = 'valid_reliable';

async function compute(tx: Tx | Db, organisationId: string, to: NistEdition) {
  const [standing, underDraft, statements, accuracyRisks] = await Promise.all([
    standingsOf(tx, organisationId, 'si_rmf_2_0_draft'),
    tx
      .select({ id: frameworkProfileItems.id })
      .from(frameworkProfileItems)
      .where(
        and(
          eq(frameworkProfileItems.organisationId, organisationId),
          eq(
            frameworkProfileItems.framework,
            NIST_EDITIONS.si_rmf_2_0_draft.profileFramework
          ),
          isNotNull(frameworkProfileItems.currentStatus)
        )
      ),
    tx
      .select()
      .from(riskAppetites)
      .where(
        and(
          eq(riskAppetites.organisationId, organisationId),
          inArray(riskAppetites.category, [EARLIER, ACCURACY_CATEGORY.value]),
          inArray(riskAppetites.status, ['approved', 'proposed', 'rejected'])
        )
      ),
    tx
      .select({ id: risks.id })
      .from(risks)
      .where(
        and(
          eq(risks.organisationId, organisationId),
          eq(risks.category, ACCURACY_CATEGORY.value),
          ne(risks.status, 'closed')
        )
      )
  ]);
  const earlier = statements.find(
    (s) => s.category === EARLIER && s.status === 'approved'
  );
  // A rejection answers the statement it was copied from. Only one signed off
  // since is a new question.
  const settled = statements.some(
    (s) =>
      s.category === ACCURACY_CATEGORY.value &&
      (s.status !== 'rejected' ||
        !earlier?.decidedAt ||
        !s.decidedAt ||
        s.decidedAt >= earlier.decidedAt)
  );
  const source = to === 'si_rmf_2_0_draft' && !settled ? earlier : undefined;
  const outcomes = [...standing.values()];
  return {
    profile: {
      carried: outcomes.filter((o) => !o.judged && o.current).length,
      toConfirm: outcomes.filter((o) => o.toConfirm).length,
      underDraft: underDraft.length
    },
    appetite: source
      ? {
          level: source.level as AppetiteLevel,
          toleratedTier: source.toleratedTier as RiskTier,
          statement: source.statement
        }
      : null,
    accuracyRisks: accuracyRisks.length
  };
}

async function current(tx: Tx | Db, organisationId: string, lock: boolean) {
  const query = tx
    .select({
      aiFramework: organisations.aiFramework,
      nistEdition: organisations.nistEdition
    })
    .from(organisations)
    .where(eq(organisations.id, organisationId));
  const [org] = lock ? await query.for('update') : await query;
  if (!org) throw new NistEditionRefused('No such organisation');
  if (org.aiFramework !== 'nist_ai_rmf')
    throw new NistEditionRefused(
      'The SI RMF 2.0 draft features need NIST AI RMF. Move the organisation to it first.'
    );
  return org.nistEdition;
}

/** What working to `to` would change, without changing it. */
export async function previewNistEdition(
  organisationId: string,
  to: NistEdition
): Promise<NistEditionPreview> {
  return withOrganisation(organisationId, async () => {
    const from = await current(db, organisationId, false);
    return { from, to, ...(await compute(db, organisationId, to)) };
  });
}

/**
 * Work to `to` from now on. Who may is for the caller: an owner or an AI
 * governance lead across the whole organisation (`mayChooseNistEdition`).
 */
export async function setNistEdition(input: {
  organisationId: string;
  to: string;
  actor: Actor;
}) {
  const { to } = input;
  if (!isNistEdition(to)) throw new NistEditionRefused('No such edition');

  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const from = await current(tx, input.organisationId, true);
      if (from === to)
        throw new NistEditionRefused(
          to === 'si_rmf_2_0_draft'
            ? 'The SI RMF 2.0 draft features are already on.'
            : 'The SI RMF 2.0 draft features are already off.'
        );
      const plan = await compute(tx, input.organisationId, to);
      await tx
        .update(organisations)
        .set({ nistEdition: to, updatedAt: new Date() })
        .where(eq(organisations.id, input.organisationId));

      if (plan.appetite)
        await insertProposal(tx, {
          organisationId: input.organisationId,
          scope: ACCURACY_CATEGORY.value,
          level: plan.appetite.level,
          toleratedTier: plan.appetite.toleratedTier,
          statement: `Carried over on switching on the SI RMF 2.0 draft features, from the appetite for ${categoryLabel(EARLIER)}: ${plan.appetite.statement}`,
          actor: input.actor,
          metadata: { reason: 'nist_edition_set', nistEdition: to }
        });

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'organisation.nist_edition_set',
        subjectType: 'organisation',
        subjectId: input.organisationId,
        before: { nistEdition: from },
        after: { nistEdition: to },
        metadata: {
          textEdition: NIST_EDITIONS.si_rmf_2_0_draft.textEdition,
          profile: plan.profile,
          accuracyRisks: plan.accuracyRisks,
          appetiteProposed: plan.appetite !== null
        }
      });
      return plan;
    })
  );
}
