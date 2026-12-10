import { and, desc, eq, inArray, isNull, lte } from 'drizzle-orm';

import { db, withOrganisation, type Db } from '@/db/client';
import {
  aiUseCases,
  assessments,
  cyberScopes,
  mitigations,
  organisations,
  processingActivities,
  recordLinks,
  riskAcceptances,
  risks,
  suppliers
} from '@/db/schema';
import { suggestionByKey } from '@/lib/ai-frameworks';
import { appendAuditEvent } from '@/lib/audit';
import { nextReference } from '@/lib/references';
import { judge, type AppetiteInForce } from '@/lib/risk/appetite';
import {
  DEFAULT_SCALE,
  rate,
  type RiskScaleId,
  type RiskTier
} from '@/lib/risk/scale';

import { appetiteInForce } from './appetite-in-force';
import type { Actor } from './templates';
import {
  assertEntityIn,
  assertMemberOf,
  assertRecordIn
} from './tenancy-guards';
import { queueEvent } from './webhooks';
import { queueNotification } from './workflow';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export class RiskNotAcceptable extends Error {}
export class SegregationOfDuties extends Error {}

/**
 * The scale the organisation rates on. Read with a share lock inside a
 * transaction, so the scale cannot change between reading it and writing a
 * risk rated on it.
 */
export async function riskScaleOf(
  organisationId: string,
  tx: Tx | Db = db
): Promise<RiskScaleId> {
  return withOrganisation(organisationId, async () => {
    const query = tx
      .select({ riskScale: organisations.riskScale })
      .from(organisations)
      .where(eq(organisations.id, organisationId));
    const [org] = tx === db ? await query : await query.for('share');
    return (org?.riskScale as RiskScaleId | undefined) ?? DEFAULT_SCALE;
  });
}

type RiskInput = {
  organisationId: string;
  entityId: string;
  title: string;
  description: string;
  category?: string;
  likelihood: number;
  impact: number;
  ownerId?: string;
  assessmentId?: string;
  source?: 'assessment' | 'manual' | 'integration';
  actor: Actor;
};

export async function createRisk(input: RiskInput) {
  return withOrganisation(input.organisationId, () =>
    db.transaction((tx) => insertRisk(tx, input))
  );
}

/**
 * A new risk, written in the caller's transaction, for a change that raises a
 * risk alongside something else and must not half-happen.
 */
export async function insertRisk(tx: Tx, input: RiskInput) {
  // Throws if either input is off the organisation's scale, before anything
  // is written.
  const scale = await riskScaleOf(input.organisationId, tx);
  const inherent = rate(input.likelihood, input.impact, scale);
  await assertEntityIn(input.organisationId, input.entityId, tx);
  if (input.ownerId)
    await assertMemberOf(input.organisationId, input.ownerId, tx);
  if (input.assessmentId)
    await assertRecordIn(
      input.organisationId,
      'assessment',
      input.assessmentId,
      tx
    );

  const reference = await nextReference(
    tx,
    input.organisationId,
    'RISK',
    new Date().getUTCFullYear()
  );

  const [risk] = await tx
    .insert(risks)
    .values({
      organisationId: input.organisationId,
      entityId: input.entityId,
      reference,
      title: input.title,
      description: input.description,
      category: input.category,
      source: input.source ?? (input.assessmentId ? 'assessment' : 'manual'),
      assessmentId: input.assessmentId,
      ownerId: input.ownerId,
      scale,
      inherentLikelihood: input.likelihood,
      inherentImpact: input.impact,
      inherentScore: inherent.score,
      inherentTier: inherent.tier,
      status: 'identified'
    })
    .returning();

  await appendAuditEvent(tx, {
    ...input.actor,
    organisationId: input.organisationId,
    action: 'risk.created',
    subjectType: 'risk',
    subjectId: risk.id,
    entityId: input.entityId,
    after: {
      reference,
      title: risk.title,
      inherent: {
        scale,
        likelihood: input.likelihood,
        impact: input.impact,
        score: inherent.score,
        tier: inherent.tier
      }
    }
  });

  return risk;
}

type Judged = {
  id: string;
  reference: string;
  title: string;
  entityId: string;
  ownerId: string | null;
  category: string | null;
  residualTier: RiskTier | null;
  status: string;
};

/**
 * Tell a risk's owner it has gone outside appetite, if it was not already:
 * re-rated above what is tolerated, or a new appetite statement tolerating
 * less than it carries. Only the move is announced. A risk that stays outside
 * is on the register for anybody to see, and repeating it is noise.
 */
export async function tellOwnerIfNowOutside(
  tx: Tx,
  input: {
    organisationId: string;
    before: Judged;
    after: Judged;
    inForceBefore: AppetiteInForce;
    inForceAfter: AppetiteInForce;
    because: string;
    actor: Actor;
  }
) {
  const was = judge(input.before, input.inForceBefore).state;
  const now = judge(input.after, input.inForceAfter).state;
  const owner = input.after.ownerId;
  if (now !== 'outside' || was === 'outside') return;
  if (!owner || owner === input.actor.actorUserId) return;
  await queueNotification(tx, {
    organisationId: input.organisationId,
    recipient: owner,
    kind: 'risk.outside_appetite',
    entityId: input.after.entityId,
    subject: `${input.after.reference} ${input.after.title} is now outside risk appetite: ${input.because}`,
    body: `/app/risks/${input.after.id}`,
    idempotencyKey: `outside-appetite:${input.after.id}:${crypto.randomUUID()}`
  });
}

/**
 * Record the residual rating after mitigations.
 *
 * A human sets this. Nothing derives residual risk from the mitigations that
 * happen to be recorded — whether a control actually reduces exposure is a
 * judgement, and a system that infers it would be making the call that the
 * assessor is accountable for.
 */
export async function setResidual(input: {
  riskId: string;
  organisationId: string;
  likelihood: number;
  impact: number;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, async () => {
    return db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(risks)
        .where(
          and(
            eq(risks.id, input.riskId),
            eq(risks.organisationId, input.organisationId)
          )
        );
      if (!existing) throw new Error('No such risk');
      if (existing.status === 'closed')
        throw new Error('A closed risk cannot be re-rated');
      // On the scale the risk was raised on, whatever the organisation uses now.
      const residual = rate(
        input.likelihood,
        input.impact,
        existing.scale as RiskScaleId
      );

      const [updated] = await tx
        .update(risks)
        .set({
          residualLikelihood: input.likelihood,
          residualImpact: input.impact,
          residualScore: residual.score,
          residualTier: residual.tier,
          status:
            existing.status === 'identified' ? 'treating' : existing.status,
          updatedAt: new Date()
        })
        .where(eq(risks.id, input.riskId))
        .returning();

      const inForce = await appetiteInForce(input.organisationId, tx);
      await tellOwnerIfNowOutside(tx, {
        organisationId: input.organisationId,
        before: existing,
        after: updated,
        inForceBefore: inForce,
        inForceAfter: inForce,
        because: `${input.actor.actorLabel} rated it ${residual.tier} after mitigation`,
        actor: input.actor
      });

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'risk.residual_rated',
        subjectType: 'risk',
        subjectId: input.riskId,
        entityId: existing.entityId,
        before: {
          residual: existing.residualScore
            ? { score: existing.residualScore, tier: existing.residualTier }
            : null
        },
        after: {
          residual: {
            likelihood: input.likelihood,
            impact: input.impact,
            score: residual.score,
            tier: residual.tier
          }
        }
      });

      return updated;
    });
  });
}

type MitigationInput = {
  riskId: string;
  organisationId: string;
  description: string;
  controlRef?: string;
  treatmentType?: 'avoidance' | 'limitation' | 'transference';
  /** A key from the toolkit's treatment library, where the person started from one. */
  suggestionKey?: string;
  ownerId?: string;
  dueAt?: Date;
  actor: Actor;
};

export async function addMitigation(input: MitigationInput) {
  return withOrganisation(input.organisationId, () =>
    db.transaction((tx) => insertMitigation(tx, input))
  );
}

/** A new mitigation, written in the caller's transaction. */
export async function insertMitigation(tx: Tx, input: MitigationInput) {
  if (
    input.suggestionKey !== undefined &&
    !suggestionByKey(input.suggestionKey)
  ) {
    throw new Error('No such treatment suggestion');
  }

  const [risk] = await tx
    .select()
    .from(risks)
    .where(
      and(
        eq(risks.id, input.riskId),
        eq(risks.organisationId, input.organisationId)
      )
    );
  if (!risk) throw new Error('No such risk');
  if (input.ownerId)
    await assertMemberOf(input.organisationId, input.ownerId, tx);

  const [mitigation] = await tx
    .insert(mitigations)
    .values({
      riskId: input.riskId,
      description: input.description,
      controlRef: input.controlRef,
      treatmentType: input.treatmentType,
      suggestionKey: input.suggestionKey,
      ownerId: input.ownerId,
      dueAt: input.dueAt
    })
    .returning();

  if (risk.status === 'identified') {
    await tx
      .update(risks)
      .set({ status: 'treating' })
      .where(eq(risks.id, input.riskId));
  }

  await appendAuditEvent(tx, {
    ...input.actor,
    organisationId: input.organisationId,
    action: 'mitigation.added',
    subjectType: 'mitigation',
    subjectId: mitigation.id,
    entityId: risk.entityId,
    after: {
      risk: risk.reference,
      description: input.description,
      treatmentType: input.treatmentType ?? null,
      suggestionKey: input.suggestionKey ?? null,
      dueAt: input.dueAt?.toISOString() ?? null
    }
  });

  return mitigation;
}

/**
 * Move a mitigation along.
 *
 * Verification is deliberately not something the owner can do to their own
 * mitigation. "I did it and I checked it" is not evidence, and a control that
 * was never independently confirmed is the most common thing to find missing
 * when an incident is investigated.
 */
export async function updateMitigation(input: {
  mitigationId: string;
  organisationId: string;
  status: 'planned' | 'in_progress' | 'implemented' | 'verified' | 'abandoned';
  evidenceRef?: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, async () => {
    return db.transaction(async (tx) => {
      const [row] = await tx
        .select({ mitigation: mitigations, risk: risks })
        .from(mitigations)
        .innerJoin(risks, eq(risks.id, mitigations.riskId))
        .where(
          and(
            eq(mitigations.id, input.mitigationId),
            eq(risks.organisationId, input.organisationId)
          )
        );
      if (!row) throw new Error('No such mitigation');

      if (input.status === 'verified') {
        if (!input.actor.actorUserId) {
          throw new SegregationOfDuties(
            'Verification must be attributed to a named person'
          );
        }
        if (
          row.mitigation.ownerId &&
          row.mitigation.ownerId === input.actor.actorUserId
        ) {
          throw new SegregationOfDuties(
            'A mitigation cannot be verified by the person who owns it'
          );
        }
      }

      const now = new Date();
      const [updated] = await tx
        .update(mitigations)
        .set({
          status: input.status,
          evidenceRef: input.evidenceRef ?? row.mitigation.evidenceRef,
          implementedAt:
            input.status === 'implemented' || input.status === 'verified'
              ? (row.mitigation.implementedAt ?? now)
              : row.mitigation.implementedAt,
          verifiedByUserId:
            input.status === 'verified'
              ? input.actor.actorUserId
              : row.mitigation.verifiedByUserId,
          verifiedAt:
            input.status === 'verified' ? now : row.mitigation.verifiedAt,
          updatedAt: now
        })
        .where(eq(mitigations.id, input.mitigationId))
        .returning();

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'mitigation.updated',
        subjectType: 'mitigation',
        subjectId: input.mitigationId,
        entityId: row.risk.entityId,
        before: { status: row.mitigation.status },
        after: { status: input.status }
      });

      return updated;
    });
  });
}

/**
 * Accept a risk.
 *
 * Four conditions, all of them refusals rather than warnings:
 *
 *  - the residual rating must be set, because accepting an unrated risk is
 *    accepting something nobody has measured;
 *  - a rationale is required, because "accepted" with no reason is not a
 *    decision anyone can review later;
 *  - it must expire, because circumstances change and an open-ended acceptance
 *    quietly becomes a permanent one;
 *  - the acceptor must not be the risk owner, because signing off your own
 *    exposure is not an independent decision.
 *
 * The capability check lives in the caller — this enforces the rules that hold
 * regardless of who is asking.
 */
export async function acceptRisk(input: {
  riskId: string;
  organisationId: string;
  rationale: string;
  expiresAt: Date;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, async () => {
    const rationale = input.rationale.trim();
    if (!rationale)
      throw new RiskNotAcceptable('A rationale is required to accept a risk');
    if (input.expiresAt.getTime() <= Date.now()) {
      throw new RiskNotAcceptable('An acceptance must expire in the future');
    }

    return db.transaction(async (tx) => {
      const [risk] = await tx
        .select()
        .from(risks)
        .where(
          and(
            eq(risks.id, input.riskId),
            eq(risks.organisationId, input.organisationId)
          )
        );
      if (!risk) throw new Error('No such risk');
      if (risk.status === 'closed')
        throw new RiskNotAcceptable('A closed risk cannot be accepted');
      if (risk.residualScore === null || risk.residualTier === null) {
        throw new RiskNotAcceptable(
          'Rate the residual risk before accepting it - there is nothing to accept until someone has judged what remains'
        );
      }
      if (
        risk.ownerId &&
        input.actor.actorUserId &&
        risk.ownerId === input.actor.actorUserId
      ) {
        throw new SegregationOfDuties(
          'A risk cannot be accepted by the person who owns it'
        );
      }

      const now = new Date();

      // Supersede any live acceptance rather than editing it: the register should
      // show the succession of decisions, not just the latest one.
      await tx
        .update(riskAcceptances)
        .set({ supersededAt: now })
        .where(
          and(
            eq(riskAcceptances.riskId, input.riskId),
            isNull(riskAcceptances.supersededAt),
            isNull(riskAcceptances.revokedAt)
          )
        );

      const [acceptance] = await tx
        .insert(riskAcceptances)
        .values({
          riskId: input.riskId,
          acceptedByUserId: input.actor.actorUserId ?? null,
          acceptedByLabel: input.actor.actorLabel,
          rationale,
          residualScoreAtAcceptance: risk.residualScore,
          residualTierAtAcceptance: risk.residualTier,
          expiresAt: input.expiresAt
        })
        .returning();

      await tx
        .update(risks)
        .set({
          status: 'accepted',
          nextReviewAt: input.expiresAt,
          updatedAt: now
        })
        .where(eq(risks.id, input.riskId));

      await queueEvent(tx, {
        organisationId: input.organisationId,
        event: 'risk.accepted',
        payload: {
          reference: risk.reference,
          title: risk.title,
          entityId: risk.entityId,
          residualScore: risk.residualScore,
          residualTier: risk.residualTier,
          acceptedBy: input.actor.actorLabel,
          rationale,
          expiresAt: input.expiresAt.toISOString()
        },
        idempotencyKey: `risk-accepted:${acceptance.id}`
      });

      // Accepting a risk outside appetite is allowed — that is what escalation to
      // an approver is for — but it is recorded as such. Months later "was this
      // within appetite when it was accepted?" is the first question an auditor
      // asks, and the appetite may have changed since.
      const appetite = judge(
        {
          category: risk.category,
          residualTier: risk.residualTier as RiskTier,
          status: risk.status
        },
        await appetiteInForce(input.organisationId, tx)
      );

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'risk.accepted',
        subjectType: 'risk_acceptance',
        subjectId: acceptance.id,
        entityId: risk.entityId,
        after: {
          risk: risk.reference,
          residual: { score: risk.residualScore, tier: risk.residualTier },
          rationale,
          expiresAt: input.expiresAt.toISOString(),
          appetite:
            appetite.state === 'within' || appetite.state === 'outside'
              ? {
                  withinAppetite: appetite.state === 'within',
                  judgedAgainst: appetite.basis.source,
                  toleratedTier: appetite.basis.toleratedTier,
                  ...(appetite.basis.source === 'platform'
                    ? {}
                    : { statement: appetite.basis.id })
                }
              : null
        }
      });

      return acceptance;
    });
  });
}

export async function revokeAcceptance(input: {
  acceptanceId: string;
  organisationId: string;
  reason: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, async () => {
    if (!input.reason.trim())
      throw new Error('A reason is required to revoke an acceptance');

    return db.transaction(async (tx) => {
      const [row] = await tx
        .select({ acceptance: riskAcceptances, risk: risks })
        .from(riskAcceptances)
        .innerJoin(risks, eq(risks.id, riskAcceptances.riskId))
        .where(
          and(
            eq(riskAcceptances.id, input.acceptanceId),
            eq(risks.organisationId, input.organisationId)
          )
        );
      if (!row) throw new Error('No such acceptance');

      const now = new Date();
      await tx
        .update(riskAcceptances)
        .set({ revokedAt: now, revokedReason: input.reason })
        .where(eq(riskAcceptances.id, input.acceptanceId));

      await tx
        .update(risks)
        .set({ status: 'treating', nextReviewAt: null, updatedAt: now })
        .where(eq(risks.id, row.risk.id));

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'risk.acceptance_revoked',
        subjectType: 'risk_acceptance',
        subjectId: input.acceptanceId,
        entityId: row.risk.entityId,
        after: { risk: row.risk.reference, reason: input.reason }
      });
    });
  });
}

/** The acceptance currently in force, if any. Expiry is a fact about time. */
export async function liveAcceptance(riskId: string) {
  const [row] = await db
    .select()
    .from(riskAcceptances)
    .where(
      and(
        eq(riskAcceptances.riskId, riskId),
        isNull(riskAcceptances.supersededAt),
        isNull(riskAcceptances.revokedAt)
      )
    );
  if (!row) return null;
  return { ...row, expired: row.expiresAt.getTime() <= Date.now() };
}

/**
 * Acceptances that have run out.
 *
 * The risk is still accepted in the database — nothing silently changes state
 * behind a person's back. This is the list the scheduler turns into review
 * tasks, so an expiry produces a prompt to a human rather than an invisible
 * change of posture.
 */
export async function expiredAcceptances(organisationId: string) {
  return withOrganisation(organisationId, async () => {
    return db
      .select({ acceptance: riskAcceptances, risk: risks })
      .from(riskAcceptances)
      .innerJoin(risks, eq(risks.id, riskAcceptances.riskId))
      .where(
        and(
          eq(risks.organisationId, organisationId),
          isNull(riskAcceptances.supersededAt),
          isNull(riskAcceptances.revokedAt),
          lte(riskAcceptances.expiresAt, new Date())
        )
      );
  });
}

export async function closeRisk(input: {
  riskId: string;
  organisationId: string;
  reason: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, async () => {
    if (!input.reason.trim())
      throw new Error('A reason is required to close a risk');
    return db.transaction(async (tx) => {
      const [risk] = await tx
        .select()
        .from(risks)
        .where(
          and(
            eq(risks.id, input.riskId),
            eq(risks.organisationId, input.organisationId)
          )
        );
      if (!risk) throw new Error('No such risk');

      const now = new Date();
      const [updated] = await tx
        .update(risks)
        .set({
          status: 'closed',
          closedAt: now,
          nextReviewAt: null,
          updatedAt: now
        })
        .where(eq(risks.id, input.riskId))
        .returning();

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'risk.closed',
        subjectType: 'risk',
        subjectId: input.riskId,
        entityId: risk.entityId,
        before: { status: risk.status },
        after: { status: 'closed', reason: input.reason }
      });
      return updated;
    });
  });
}

export async function listRisks(
  organisationId: string,
  entityIds: string[] | null
) {
  return withOrganisation(organisationId, async () => {
    return db
      .select()
      .from(risks)
      .where(
        entityIds === null
          ? eq(risks.organisationId, organisationId)
          : and(
              eq(risks.organisationId, organisationId),
              inArray(risks.entityId, entityIds)
            )
      )
      .orderBy(desc(risks.inherentScore), desc(risks.updatedAt));
  });
}

/** Risks raised out of one assessment, most serious first. */
export async function risksForAssessment(
  assessmentId: string,
  organisationId: string
) {
  return withOrganisation(organisationId, async () => {
    return db
      .select()
      .from(risks)
      .where(
        and(
          eq(risks.assessmentId, assessmentId),
          eq(risks.organisationId, organisationId)
        )
      )
      .orderBy(desc(risks.inherentScore), risks.reference);
  });
}

/**
 * The processing activities, suppliers, AI systems and Cyber Essentials
 * scopes a risk concerns, where
 * it says so directly rather than through the assessment that raised it.
 * Read inside the organisation's scope.
 */
async function concernsOf(riskId: string) {
  const links = await db
    .select({ toType: recordLinks.toType, toId: recordLinks.toId })
    .from(recordLinks)
    .where(
      and(
        eq(recordLinks.fromType, 'risk'),
        eq(recordLinks.fromId, riskId),
        eq(recordLinks.relation, 'concerns')
      )
    );
  const ids = (type: string) =>
    links.filter((l) => l.toType === type).map((l) => l.toId);
  const [activities, partners, systems, scopes] = await Promise.all([
    ids('processing_activity').length
      ? db
          .select({
            id: processingActivities.id,
            name: processingActivities.name,
            reference: processingActivities.reference
          })
          .from(processingActivities)
          .where(inArray(processingActivities.id, ids('processing_activity')))
      : [],
    ids('supplier').length
      ? db
          .select({ id: suppliers.id, name: suppliers.name })
          .from(suppliers)
          .where(inArray(suppliers.id, ids('supplier')))
      : [],
    ids('ai_use_case').length
      ? db
          .select({ id: aiUseCases.id, name: aiUseCases.name })
          .from(aiUseCases)
          .where(inArray(aiUseCases.id, ids('ai_use_case')))
      : [],
    ids('cyber_scope').length
      ? db
          .select({
            id: cyberScopes.id,
            name: cyberScopes.name,
            reference: cyberScopes.reference
          })
          .from(cyberScopes)
          .where(inArray(cyberScopes.id, ids('cyber_scope')))
      : []
  ]);
  return [
    ...activities.map((a) => ({
      href: `/app/ropa/${a.id}`,
      label: `${a.reference} ${a.name}`,
      kind: 'Processing activity'
    })),
    ...partners.map((p) => ({
      href: `/app/third-parties/${p.id}`,
      label: p.name,
      kind: 'Supplier'
    })),
    ...systems.map((s) => ({
      href: `/app/ai/${s.id}`,
      label: s.name,
      kind: 'AI system'
    })),
    ...scopes.map((s) => ({
      href: `/app/cyber-essentials/scopes/${s.id}`,
      label: `${s.reference} ${s.name}`,
      kind: 'Cyber Essentials scope'
    }))
  ];
}

export async function loadRisk(riskId: string, organisationId: string) {
  return withOrganisation(organisationId, async () => {
    const [risk] = await db
      .select()
      .from(risks)
      .where(
        and(eq(risks.id, riskId), eq(risks.organisationId, organisationId))
      );
    if (!risk) return null;

    const [treatments, acceptances, assessment] = await Promise.all([
      db
        .select()
        .from(mitigations)
        .where(eq(mitigations.riskId, riskId))
        .orderBy(mitigations.createdAt),
      db
        .select()
        .from(riskAcceptances)
        .where(eq(riskAcceptances.riskId, riskId))
        .orderBy(desc(riskAcceptances.createdAt)),
      risk.assessmentId
        ? db
            .select()
            .from(assessments)
            .where(eq(assessments.id, risk.assessmentId))
        : Promise.resolve([])
    ]);

    return {
      risk,
      mitigations: treatments,
      acceptances,
      assessment: assessment[0] ?? null,
      concerns: await concernsOf(riskId)
    };
  });
}
