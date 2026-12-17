import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';

import { db, withOrganisation, type Db } from '@/db/client';
import {
  entities,
  memberships,
  organisations,
  roleAssignments,
  users
} from '@/db/schema';
import { appendAuditEvent } from '@/lib/audit';
import type { Persona } from '@/lib/persona';
import {
  can,
  givableRoles,
  mayGiveRole,
  ROLE_LABEL,
  type AppRole,
  type Grant
} from '@/lib/rbac';

import type { Actor } from './templates';
import { assertEntityIn } from './tenancy-guards';
import { refuseDuringTrial } from './trial-guard';
import { queueNotification } from './workflow';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Tell somebody their access changed, unless they changed it themselves.
 * Somebody given a role should know what is now theirs to do, and somebody
 * losing one should hear it from the tool rather than from a refusal.
 */
async function tellAboutAccess(
  tx: Tx,
  input: {
    organisationId: string;
    userId: string;
    role: AppRole;
    entityId: string | null;
    change: 'granted' | 'revoked';
    grantId: string;
    actor: Actor;
  }
) {
  if (input.actor.actorUserId === input.userId) return;
  const [entity] = input.entityId
    ? await tx
        .select({ name: entities.name })
        .from(entities)
        .where(eq(entities.id, input.entityId))
    : [];
  const role = `${ROLE_LABEL[input.role]} role${entity ? ` for ${entity.name}` : ''}`;
  await queueNotification(tx, {
    organisationId: input.organisationId,
    recipient: input.userId,
    kind: 'access.changed',
    entityId: input.entityId,
    subject:
      input.change === 'granted'
        ? `${input.actor.actorLabel} gave you the ${role}`
        : `${input.actor.actorLabel} took away your ${role}`,
    body: '/app',
    idempotencyKey: `access:${input.change}:${input.grantId}`
  });
}

/**
 * Who may use this, and as what.
 *
 * The same operations the `grant` script performs, so a change made at a
 * terminal and one made in the interface cannot drift apart. Everything here
 * is audited: an access change is a governance event, and a platform that
 * records who approved an assessment but not who granted the power to approve
 * has a gap where the interesting question is.
 */

export class LastOwnerRemains extends Error {
  constructor() {
    super('An organisation must keep at least one owner');
    this.name = 'LastOwnerRemains';
  }
}

/** The person giving or removing a role may not give that one, there. */
export class RoleRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RoleRefused';
  }
}

/**
 * Refuse a role the giver may not give or remove over `entityId`. Said in
 * terms of what they may give, so the refusal tells them where to look.
 */
function assertMayGive(
  giver: readonly Grant[],
  role: AppRole,
  entityId: string | null
) {
  if (mayGiveRole(giver, role, entityId)) return;
  const givable = givableRoles(giver);
  throw new RoleRefused(
    givable.includes(role)
      ? `Your own role reaches only some entities, so you can give the ${ROLE_LABEL[role]} role on those alone.`
      : `You can give and remove only these roles: ${givable.map((r) => ROLE_LABEL[r]).join(', ')}. Ask an owner for the ${ROLE_LABEL[role]} role.`
  );
}

export type MemberRow = {
  membershipId: string;
  userId: string;
  email: string;
  name: string | null;
  persona: Persona | null;
  isActive: boolean;
  lastSeenAt: Date | null;
  roles: Array<{
    id: string;
    role: AppRole;
    scope: 'organisation' | 'entity';
    entityId: string | null;
    entityName: string | null;
  }>;
};

export async function listMembers(
  organisationId: string
): Promise<MemberRow[]> {
  return withOrganisation(organisationId, async () => {
    const rows = await db
      .select({ membership: memberships, user: users })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.organisationId, organisationId))
      .orderBy(asc(users.email));
    if (rows.length === 0) return [];

    const grants = await db
      .select({ grant: roleAssignments, entityName: entities.name })
      .from(roleAssignments)
      .leftJoin(entities, eq(entities.id, roleAssignments.entityId))
      .where(
        inArray(
          roleAssignments.membershipId,
          rows.map((r) => r.membership.id)
        )
      );

    const byMembership = new Map<string, MemberRow['roles']>();
    for (const { grant, entityName } of grants) {
      const list = byMembership.get(grant.membershipId) ?? [];
      list.push({
        id: grant.id,
        role: grant.role as AppRole,
        scope: grant.scope as 'organisation' | 'entity',
        entityId: grant.entityId,
        entityName
      });
      byMembership.set(grant.membershipId, list);
    }

    return rows.map(({ membership, user }) => ({
      membershipId: membership.id,
      userId: user.id,
      email: user.email,
      name: user.name,
      persona: membership.persona as Persona | null,
      isActive: membership.isActive,
      lastSeenAt: user.lastSeenAt,
      roles: byMembership.get(membership.id) ?? []
    }));
  });
}

/**
 * Would this leave nobody in charge?
 *
 * Counted across active memberships only, because a deactivated owner cannot
 * sign in to undo anything. Both revoking the last owner role and deactivating
 * the last owner have to be refused, or the organisation locks itself out and
 * the remedy is a database console.
 */
async function ownersBesides(
  organisationId: string,
  exceptMembershipId: string
): Promise<number> {
  const owners = await db
    .select({ membershipId: roleAssignments.membershipId })
    .from(roleAssignments)
    .innerJoin(memberships, eq(memberships.id, roleAssignments.membershipId))
    .where(
      and(
        eq(memberships.organisationId, organisationId),
        eq(memberships.isActive, true),
        eq(roleAssignments.role, 'owner')
      )
    );
  return owners.filter((o) => o.membershipId !== exceptMembershipId).length;
}

/**
 * Give somebody a role, making them a member first if they are not one. A
 * trial is for one person, whoever asks.
 */
export async function inviteMember(input: {
  organisationId: string;
  email: string;
  name?: string;
  persona?: Persona;
  role: AppRole;
  entityId?: string | null;
  actor: Actor;
  /**
   * The grants of whoever gives the role, which decide which roles they may
   * give. Left out only where Waivern itself grants (`grantOperatorRole`,
   * the grant script), which answers to its own checks.
   */
  giver?: readonly Grant[];
}) {
  await refuseDuringTrial(input.organisationId, 'member.manage');
  if (input.giver)
    assertMayGive(input.giver, input.role, input.entityId ?? null);
  return withOrganisation(input.organisationId, async () => {
    const email = input.email.toLowerCase().trim();
    if (input.entityId)
      await assertEntityIn(input.organisationId, input.entityId);

    return db.transaction(async (tx) => {
      // People are shared across organisations, but each organisation sees
      // only its own members. Whether somebody already has an account is the
      // one question an invitation must ask across that line, so a database
      // function answers it with the id alone — nothing else about them.
      const [found] = (await tx.execute(
        sql`select app_user_id_for_email(${email}) as id`
      )) as unknown as Array<{ id: string | null }>;
      const userId = found?.id ?? crypto.randomUUID();
      if (!found?.id) {
        // No `returning`: until the membership below exists, this organisation
        // cannot see the person it has just created.
        await tx
          .insert(users)
          .values({ id: userId, email, name: input.name ?? null });
      }
      const user = { id: userId };

      const [existingMembership] = await tx
        .select()
        .from(memberships)
        .where(
          and(
            eq(memberships.organisationId, input.organisationId),
            eq(memberships.userId, user.id)
          )
        );

      const membership =
        existingMembership ??
        (
          await tx
            .insert(memberships)
            .values({
              organisationId: input.organisationId,
              userId: user.id,
              persona: input.persona ?? null
            })
            .returning()
        )[0];

      // Giving a role to somebody suspended reinstates them, which is a
      // decision about the person, not about one team's roles: a lead who may
      // give roles but not manage people is refused, and told who can.
      if (
        existingMembership &&
        !existingMembership.isActive &&
        input.giver &&
        !can(input.giver, 'member.manage')
      )
        throw new RoleRefused(
          `${email} is suspended. Somebody who manages people, such as an owner, has to reinstate them first.`
        );

      // Reactivate rather than refuse. Revoking and restoring access is ordinary,
      // and it should not need a database console.
      //
      // Written unconditionally rather than only when it differs: comparing the
      // stored persona to the supplied one saved nothing and meant this service
      // read a persona, which is the one thing it must never do.
      await tx
        .update(memberships)
        .set({
          isActive: true,
          ...(input.persona ? { persona: input.persona } : {})
        })
        .where(eq(memberships.id, membership.id));

      // Never overwrite a name they already have: theirs is likelier to be right
      // than one typed into an admin form. Visible to this organisation now that
      // they are a member of it.
      if (input.name) {
        await tx
          .update(users)
          .set({ name: input.name })
          .where(and(eq(users.id, user.id), isNull(users.name)));
      }

      const [granted] = await tx
        .insert(roleAssignments)
        .values({
          membershipId: membership.id,
          role: input.role,
          scope: input.entityId ? 'entity' : 'organisation',
          entityId: input.entityId ?? null
        })
        .onConflictDoNothing()
        .returning();

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: input.entityId ?? undefined,
        action: granted ? 'role_assignment.granted' : 'membership.confirmed',
        subjectType: granted ? 'role_assignment' : 'membership',
        subjectId: granted?.id ?? membership.id,
        after: {
          email,
          role: input.role,
          scope: input.entityId ? 'entity' : 'organisation'
        }
      });

      if (granted)
        await tellAboutAccess(tx, {
          organisationId: input.organisationId,
          userId: user.id,
          role: input.role,
          entityId: input.entityId ?? null,
          change: 'granted',
          grantId: granted.id,
          actor: input.actor
        });

      return { membershipId: membership.id, granted: Boolean(granted) };
    });
  });
}

export async function revokeRole(input: {
  organisationId: string;
  roleAssignmentId: string;
  actor: Actor;
  /** As for `inviteMember`: who may remove a role is who may give it. */
  giver?: readonly Grant[];
}) {
  return withOrganisation(input.organisationId, async () => {
    return db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          grant: roleAssignments,
          membership: memberships,
          email: users.email
        })
        .from(roleAssignments)
        .innerJoin(
          memberships,
          eq(memberships.id, roleAssignments.membershipId)
        )
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(
          and(
            eq(roleAssignments.id, input.roleAssignmentId),
            eq(memberships.organisationId, input.organisationId)
          )
        );
      if (!row) throw new Error('No such role assignment');
      if (input.giver)
        assertMayGive(input.giver, row.grant.role, row.grant.entityId);

      if (row.grant.role === 'owner') {
        const remaining = await ownersBesides(
          input.organisationId,
          row.membership.id
        );
        if (remaining === 0) throw new LastOwnerRemains();
      }

      await tx
        .delete(roleAssignments)
        .where(eq(roleAssignments.id, input.roleAssignmentId));

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: row.grant.entityId ?? undefined,
        action: 'role_assignment.revoked',
        subjectType: 'role_assignment',
        subjectId: input.roleAssignmentId,
        before: {
          email: row.email,
          role: row.grant.role,
          scope: row.grant.scope
        }
      });
      await tellAboutAccess(tx, {
        organisationId: input.organisationId,
        userId: row.membership.userId,
        role: row.grant.role,
        entityId: row.grant.entityId,
        change: 'revoked',
        grantId: input.roleAssignmentId,
        actor: input.actor
      });
    });
  });
}

export async function setMembershipActive(input: {
  organisationId: string;
  membershipId: string;
  isActive: boolean;
  actor: Actor;
  /**
   * The grants of whoever does it. Suspending or reinstating an owner is
   * for somebody who may give the owner role: otherwise a privacy
   * administrator, who may not make anybody an owner, could still take every
   * owner but one out of the organisation.
   */
  giver?: readonly Grant[];
}) {
  return withOrganisation(input.organisationId, async () => {
    return db.transaction(async (tx) => {
      const [row] = await tx
        .select({ membership: memberships, email: users.email })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(
          and(
            eq(memberships.id, input.membershipId),
            eq(memberships.organisationId, input.organisationId)
          )
        );
      if (!row) throw new Error('No such membership');

      const [ownsIt] = await tx
        .select({ id: roleAssignments.id })
        .from(roleAssignments)
        .where(
          and(
            eq(roleAssignments.membershipId, input.membershipId),
            eq(roleAssignments.role, 'owner')
          )
        );
      if (ownsIt && input.giver && !mayGiveRole(input.giver, 'owner', null))
        throw new RoleRefused(
          'Only an owner can suspend or reinstate an owner.'
        );
      if (ownsIt && !input.isActive) {
        const remaining = await ownersBesides(
          input.organisationId,
          input.membershipId
        );
        if (remaining === 0) throw new LastOwnerRemains();
      }

      await tx
        .update(memberships)
        .set({ isActive: input.isActive })
        .where(eq(memberships.id, input.membershipId));

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: input.isActive
          ? 'membership.reinstated'
          : 'membership.suspended',
        subjectType: 'membership',
        subjectId: input.membershipId,
        before: { email: row.email, isActive: row.membership.isActive },
        after: { isActive: input.isActive }
      });
    });
  });
}

export async function setPersona(input: {
  organisationId: string;
  membershipId: string;
  persona: Persona | null;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, async () => {
    return db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(memberships)
        .where(
          and(
            eq(memberships.id, input.membershipId),
            eq(memberships.organisationId, input.organisationId)
          )
        );
      if (!row) throw new Error('No such membership');

      await tx
        .update(memberships)
        .set({ persona: input.persona })
        .where(eq(memberships.id, input.membershipId));

      // Audited even though it changes no access, because somebody looking at
      // why a colleague sees a different screen should find the answer here.
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'membership.persona_set',
        subjectType: 'membership',
        subjectId: input.membershipId,
        before: { persona: row.persona },
        after: { persona: input.persona }
      });
    });
  });
}

/**
 * Rename the organisation, or change how it is referred to.
 *
 * The name appears in the masthead, on every export's provenance header and in
 * the audit manifest, so it is a governance-visible fact rather than a label.
 * Audited for that reason: a register exported last month under one name and
 * this month under another should be explicable.
 *
 * The slug is left alone deliberately. It is referenced by the `grant` script
 * and by anything an administrator has written down, and renaming a display
 * name should not break either.
 */
export async function renameOrganisation(input: {
  organisationId: string;
  name: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, async () => {
    const name = input.name.trim();
    if (name.length < 2) throw new Error('An organisation needs a name');

    return db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(organisations)
        .where(eq(organisations.id, input.organisationId));
      if (!before) throw new Error('No such organisation');

      const [after] = await tx
        .update(organisations)
        .set({ name, updatedAt: new Date() })
        .where(eq(organisations.id, input.organisationId))
        .returning();

      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        action: 'organisation.renamed',
        subjectType: 'organisation',
        subjectId: input.organisationId,
        before: { name: before.name },
        after: { name: after.name }
      });

      return after;
    });
  });
}

export async function organisationDetail(organisationId: string) {
  return withOrganisation(organisationId, async () => {
    const [row] = await db
      .select()
      .from(organisations)
      .where(eq(organisations.id, organisationId));
    return row ?? null;
  });
}

/**
 * Waivern's operators reaching into an organisation to test or troubleshoot
 * it. A platform administrator is not a member, so nothing they can see
 * inside the organisation comes from here until they give themselves a role.
 * Only ever their own access: the people of an organisation are its owners'
 * to manage. Never into a trial, which the database keeps to the one person
 * trying it. The grant and its removal are written to the organisation's own
 * audit trail, under the operator's name, and its owners can see and remove
 * it on People and access like any other.
 */
export type OperatorAccess = {
  organisationId: string;
  organisationName: string;
  /** Its owners suspended the operator: theirs to undo, not the operator's. */
  suspended: boolean;
  roles: Array<{ id: string; role: AppRole; entityName: string | null }>;
};

/** Refused, with a reason the operator can act on. */
export class OperatorRefused extends Error {}

const operatorActor = (email: string): Actor => ({
  actorKind: 'user',
  actorUserId: null,
  actorLabel: `Waivern: ${email.trim().toLowerCase()}`
});

/** Every organisation, with the roles this operator holds in each. */
export async function operatorAccess(
  operatorEmail: string
): Promise<OperatorAccess[]> {
  const email = operatorEmail.trim().toLowerCase();
  const [orgs, own, held] = await Promise.all([
    db
      .select({ id: organisations.id, name: organisations.name })
      .from(organisations)
      .orderBy(asc(organisations.name)),
    db
      .select({
        organisationId: memberships.organisationId,
        isActive: memberships.isActive
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(sql`lower(${users.email})`, email)),
    db
      .select({
        organisationId: memberships.organisationId,
        id: roleAssignments.id,
        role: roleAssignments.role,
        entityName: entities.name
      })
      .from(roleAssignments)
      .innerJoin(memberships, eq(memberships.id, roleAssignments.membershipId))
      .innerJoin(users, eq(users.id, memberships.userId))
      .leftJoin(entities, eq(entities.id, roleAssignments.entityId))
      .where(
        and(
          eq(sql`lower(${users.email})`, email),
          eq(memberships.isActive, true)
        )
      )
  ]);
  return orgs.map((o) => ({
    organisationId: o.id,
    organisationName: o.name,
    suspended: own.some((m) => m.organisationId === o.id && !m.isActive),
    roles: held
      .filter((h) => h.organisationId === o.id)
      .map((h) => ({ id: h.id, role: h.role, entityName: h.entityName }))
  }));
}

/** An operator gives themselves a role across one organisation. */
export async function grantOperatorRole(input: {
  organisationId: string;
  role: AppRole;
  operatorEmail: string;
}) {
  const org = (await operatorAccess(input.operatorEmail)).find(
    (o) => o.organisationId === input.organisationId
  );
  if (!org) throw new Error('No such organisation');
  // Inviting reinstates a suspended member, which here would overturn the
  // owners' own decision to shut Waivern out.
  if (org.suspended)
    throw new OperatorRefused(
      `The owners of ${org.organisationName} suspended your access. Only they can reinstate it.`
    );
  return inviteMember({
    organisationId: org.organisationId,
    email: input.operatorEmail.trim().toLowerCase(),
    role: input.role,
    entityId: null,
    actor: operatorActor(input.operatorEmail)
  });
}

/** An operator removes a role of their own; never anybody else's. */
export async function revokeOperatorRole(input: {
  organisationId: string;
  roleAssignmentId: string;
  operatorEmail: string;
}) {
  const own = (await operatorAccess(input.operatorEmail))
    .find((o) => o.organisationId === input.organisationId)
    ?.roles.some((r) => r.id === input.roleAssignmentId);
  if (!own)
    throw new OperatorRefused(
      'That role has already gone. Reload the page to see what you hold.'
    );
  return revokeRole({
    organisationId: input.organisationId,
    roleAssignmentId: input.roleAssignmentId,
    actor: operatorActor(input.operatorEmail)
  });
}
