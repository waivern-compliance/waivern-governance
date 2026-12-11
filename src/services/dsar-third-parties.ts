import { and, asc, eq, inArray, sql } from 'drizzle-orm';

import { db, withOrganisation } from '@/db/client';
import { dsrRecords, dsrRedactions, dsrThirdParties } from '@/db/schema';
import { appendAuditEvent } from '@/lib/audit';

import { openRequest, RecordRefused, redactionStates } from './dsar-records';
import type { Actor } from './templates';

/**
 * The people other than the requester that a request's records mention.
 *
 * DPA 2018 Sch 2 para 16 is decided about a person: whether they consented,
 * or whether it is reasonable to disclose without their consent, having
 * regard to the type of information, any duty of confidence, the steps taken
 * to seek consent, whether they can consent, and any refusal (para 16(3)).
 * Para 17 treats disclosure as reasonable for a health, social work or
 * education worker acting as such. One decision per person, confirmed at
 * each mention.
 */

export type ThirdParty = typeof dsrThirdParties.$inferSelect;

export const CAPACITY_LABEL: Record<ThirdParty['capacity'], string> = {
  official: 'Acting in an official or professional capacity',
  private: 'In a private capacity',
  unknown: 'Not yet known'
};

export const PARA17 = {
  health:
    'A health professional who compiled or contributed to a health record, or cared for the requester (para 17(2))',
  social_work:
    'A social worker or children’s court officer acting officially (para 17(3))',
  education: 'An education-related worker acting as such (para 17(4))'
} as const;
export type Para17 = keyof typeof PARA17;

export const CONSENT_LABEL: Record<ThirdParty['consent'], string> = {
  not_sought: 'Consent not sought',
  sought: 'Consent sought, no answer yet',
  given: 'Consent given',
  refused: 'Consent refused',
  not_possible: 'Consent not possible to seek, or they cannot give it'
};

export async function addThirdParty(input: {
  organisationId: string;
  requestId: string;
  label: string;
  actor: Actor;
}) {
  const label = input.label.trim();
  if (!label)
    throw new RecordRefused(
      'Give them a label the team will recognise: "Person B", "Housing officer".'
    );
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const request = await openRequest(
        tx,
        input.organisationId,
        input.requestId
      );
      const [party] = await tx
        .insert(dsrThirdParties)
        .values({
          organisationId: input.organisationId,
          requestId: request.id,
          label: label.slice(0, 120),
          createdBy: input.actor.actorUserId ?? null
        })
        .returning();
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_third_party.added',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        // The label can name them, so it stays out of the trail.
        after: { thirdParty: party.id }
      });
      return party;
    })
  );
}

/**
 * Record the para 16(3) factors and the decision about one person. A changed
 * decision is allowed, and every mention of them then needs confirming
 * again.
 */
export async function decideThirdParty(input: {
  organisationId: string;
  thirdPartyId: string;
  capacity: ThirdParty['capacity'];
  para17: Para17 | null;
  information: string | null;
  consent: ThirdParty['consent'];
  consentNote: string | null;
  decision: 'disclose' | 'redact';
  rationale: string;
  actor: Actor;
}) {
  const rationale = input.rationale.trim();
  if (!rationale)
    throw new RecordRefused(
      'Say why, weighing the para 16(3) factors: the type of information, any duty of confidence, the steps taken to seek consent, whether they can consent, and any refusal.'
    );
  if (input.para17 && !(input.para17 in PARA17))
    throw new RecordRefused('Choose one of the para 17 cases, or none.');
  if (input.para17 && input.capacity !== 'official')
    throw new RecordRefused(
      'Para 17 covers a worker acting in that capacity. Mark them as acting officially, or choose none.'
    );
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const [party] = await tx
        .select()
        .from(dsrThirdParties)
        .where(
          and(
            eq(dsrThirdParties.id, input.thirdPartyId),
            eq(dsrThirdParties.organisationId, input.organisationId)
          )
        )
        .for('update');
      if (!party) throw new RecordRefused('No such person on this request.');
      const request = await openRequest(
        tx,
        input.organisationId,
        party.requestId
      );
      const [after] = await tx
        .update(dsrThirdParties)
        .set({
          capacity: input.capacity,
          para17: input.para17,
          information: input.information?.trim() || null,
          consent: input.consent,
          consentNote: input.consentNote?.trim() || null,
          decision: input.decision,
          rationale,
          decidedBy: input.actor.actorUserId ?? null,
          decidedByLabel: input.actor.actorLabel,
          // The database's clock, as every mention decision uses: whether a
          // mention was confirmed before or after this decision is decided by
          // comparing the two.
          decidedAt: sql`now()`
        })
        .where(eq(dsrThirdParties.id, party.id))
        .returning();
      // Every mention is confirmed again against the new decision, so every
      // record mentioning them is no longer as its reviewer attested it, nor
      // its output as it was compared by eye.
      const mentioned = await tx
        .selectDistinct({ recordId: dsrRedactions.recordId })
        .from(dsrRedactions)
        .where(eq(dsrRedactions.thirdPartyId, party.id));
      const ids = mentioned.map((m) => m.recordId);
      if (ids.length > 0)
        await tx
          .update(dsrRecords)
          .set({
            attestedAt: null,
            attestedBy: null,
            attestedByLabel: null,
            checkedByEyeAt: null,
            checkedByEyeBy: null,
            checkedByEyeByLabel: null
          })
          .where(inArray(dsrRecords.id, ids));
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_third_party.decided',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        before: { thirdParty: party.id, decision: party.decision },
        after: {
          thirdParty: party.id,
          capacity: input.capacity,
          para17: input.para17,
          consent: input.consent,
          decision: input.decision,
          rationale,
          mentionsToConfirm: ids.length > 0
        }
      });
      return after;
    })
  );
}

/** The request's third parties, with how many mentions each has and how many wait to be confirmed. */
export async function thirdPartiesFor(
  organisationId: string,
  requestId: string
) {
  return withOrganisation(organisationId, async () => {
    const parties = await db
      .select()
      .from(dsrThirdParties)
      .where(
        and(
          eq(dsrThirdParties.organisationId, organisationId),
          eq(dsrThirdParties.requestId, requestId)
        )
      )
      .orderBy(asc(dsrThirdParties.createdAt));
    const records = await db
      .select({ id: dsrRecords.id, filename: dsrRecords.filename })
      .from(dsrRecords)
      .where(eq(dsrRecords.requestId, requestId));
    const states = await redactionStates(
      db,
      records.map((r) => r.id)
    );
    return parties.map((p) => {
      const mine = states.filter((s) => s.redaction.thirdPartyId === p.id);
      return {
        ...p,
        mentions: mine.length,
        toConfirm: mine.filter((s) => s.state === 'pending').length,
        special: mine.some(
          (s) => s.redaction.category === 'third_party_special'
        ),
        records: records
          .filter((r) => mine.some((s) => s.redaction.recordId === r.id))
          .map((r) => ({
            id: r.id,
            filename: r.filename,
            toConfirm: mine.filter(
              (s) => s.redaction.recordId === r.id && s.state === 'pending'
            ).length
          }))
      };
    });
  });
}
