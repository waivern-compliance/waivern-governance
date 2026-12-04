import { and, asc, eq, ne, notExists } from 'drizzle-orm';

import { db, withOrganisation } from '@/db/client';
import {
  entities,
  entityEmailAuthorisations,
  organisations,
  trials
} from '@/db/schema';
import { appendAuditEvent, type ActorKind } from '@/lib/audit';
import type { Grant } from '@/lib/rbac';

/**
 * Which legal entities' people may be sent alert and action emails where
 * Waivern runs the service (`lib/email/member.ts`).
 *
 * The decision is Waivern's, made by a platform administrator. The database
 * lets an organisation's own work read it but never write it, so changing it
 * runs as the owner, outside any organisation, as the platform's other work
 * does. Its audit event still goes in the organisation's own trail, where its
 * people can see who switched their email on or off, and when.
 */

export class EntityEmailRefused extends Error {}

/** The entities of one organisation authorised for email. */
export async function authorisedEntityIds(
  organisationId: string
): Promise<Set<string>> {
  const rows = await withOrganisation(organisationId, () =>
    db
      .select({ entityId: entityEmailAuthorisations.entityId })
      .from(entityEmailAuthorisations)
      .where(eq(entityEmailAuthorisations.organisationId, organisationId))
  );
  return new Set(rows.map((r) => r.entityId));
}

/**
 * The legal entities somebody's grants reach in one organisation, and whether
 * each is authorised for email, for their profile: so they can see why work
 * for one of them is not emailed, whatever they have chosen.
 */
export async function entityEmailFor(
  organisationId: string,
  grants: readonly Grant[]
): Promise<Array<{ id: string; name: string; authorised: boolean }>> {
  const everyEntity = grants.some((g) => g.scope === 'organisation');
  const reached = new Set(
    grants.flatMap((g) => (g.scope === 'entity' ? [g.entityId] : []))
  );
  const rows = await withOrganisation(organisationId, () =>
    db
      .select({
        id: entities.id,
        name: entities.name,
        authorisedAt: entityEmailAuthorisations.authorisedAt
      })
      .from(entities)
      .leftJoin(
        entityEmailAuthorisations,
        eq(entityEmailAuthorisations.entityId, entities.id)
      )
      .where(eq(entities.organisationId, organisationId))
      .orderBy(asc(entities.name))
  );
  return rows
    .filter((r) => everyEntity || reached.has(r.id))
    .map((r) => ({ id: r.id, name: r.name, authorised: !!r.authorisedAt }));
}

export type EmailAccount = {
  id: string;
  name: string;
  entities: Array<{
    id: string;
    name: string;
    authorisedByEmail: string | null;
    authorisedAt: Date | null;
  }>;
};

/**
 * Every organisation and its legal entities, with their email authorisation,
 * for the platform page. Trials that have not been converted are left out:
 * there are as many as people sign up, and a trial emails only the person
 * trying it whatever is decided here.
 */
export async function emailAccounts(): Promise<EmailAccount[]> {
  const rows = await db
    .select({
      organisationId: organisations.id,
      organisationName: organisations.name,
      entityId: entities.id,
      entityName: entities.name,
      authorisedByEmail: entityEmailAuthorisations.authorisedByEmail,
      authorisedAt: entityEmailAuthorisations.authorisedAt
    })
    .from(entities)
    .innerJoin(organisations, eq(organisations.id, entities.organisationId))
    .leftJoin(
      entityEmailAuthorisations,
      eq(entityEmailAuthorisations.entityId, entities.id)
    )
    .where(
      notExists(
        db
          .select({ id: trials.id })
          .from(trials)
          .where(
            and(
              eq(trials.organisationId, organisations.id),
              ne(trials.status, 'converted')
            )
          )
      )
    )
    .orderBy(asc(organisations.name), asc(entities.name));

  const byId = new Map<string, EmailAccount>();
  for (const r of rows) {
    const account = byId.get(r.organisationId) ?? {
      id: r.organisationId,
      name: r.organisationName,
      entities: []
    };
    account.entities.push({
      id: r.entityId,
      name: r.entityName,
      authorisedByEmail: r.authorisedByEmail,
      authorisedAt: r.authorisedAt
    });
    byId.set(r.organisationId, account);
  }
  return [...byId.values()];
}

const operatorActor = (email: string) => ({
  actorKind: 'user' as ActorKind,
  actorUserId: null,
  actorLabel: `Waivern: ${email.trim().toLowerCase()}`
});

/**
 * A platform administrator authorising a legal entity's people to be
 * emailed, or withdrawing it. The entity's organisation is read from the
 * entity, never taken from the request.
 */
export async function setEntityEmailAuthorisation(input: {
  entityId: string;
  authorised: boolean;
  operatorEmail: string;
}): Promise<{ entityName: string; organisationName: string }> {
  const operatorEmail = input.operatorEmail.trim().toLowerCase();
  return db.transaction(async (tx) => {
    const [entity] = await tx
      .select({
        id: entities.id,
        name: entities.name,
        organisationId: entities.organisationId,
        organisationName: organisations.name
      })
      .from(entities)
      .innerJoin(organisations, eq(organisations.id, entities.organisationId))
      .where(eq(entities.id, input.entityId));
    if (!entity) throw new EntityEmailRefused('That legal entity is gone.');

    if (input.authorised) {
      const [row] = await tx
        .insert(entityEmailAuthorisations)
        .values({
          organisationId: entity.organisationId,
          entityId: entity.id,
          authorisedByEmail: operatorEmail
        })
        .onConflictDoNothing()
        .returning();
      if (!row)
        throw new EntityEmailRefused(`Email is already on for ${entity.name}.`);
    } else {
      const [row] = await tx
        .delete(entityEmailAuthorisations)
        .where(
          and(
            eq(entityEmailAuthorisations.entityId, entity.id),
            eq(entityEmailAuthorisations.organisationId, entity.organisationId)
          )
        )
        .returning();
      if (!row)
        throw new EntityEmailRefused(
          `Email is already off for ${entity.name}.`
        );
    }

    await appendAuditEvent(tx, {
      ...operatorActor(operatorEmail),
      organisationId: entity.organisationId,
      action: input.authorised
        ? 'entity.email_authorised'
        : 'entity.email_withdrawn',
      subjectType: 'entity',
      subjectId: entity.id,
      entityId: entity.id,
      before: { emailAuthorised: !input.authorised },
      after: { emailAuthorised: input.authorised }
    });
    return {
      entityName: entity.name,
      organisationName: entity.organisationName
    };
  });
}
