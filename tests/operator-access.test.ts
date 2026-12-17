import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { and, eq } from 'drizzle-orm';

import { db, sql as pg } from '@/db/client';
import {
  auditEvents,
  memberships,
  roleAssignments,
  trials,
  users
} from '@/db/schema';
import {
  grantOperatorRole,
  operatorAccess,
  OperatorRefused,
  revokeOperatorRole,
  setMembershipActive
} from '@/services/access';
import { createOrganisation } from '@/services/organisation-requests';
import { TrialRestricted } from '@/services/trial-guard';

after(() => pg.end());

async function world() {
  const tag = crypto.randomUUID().slice(0, 8);
  const operator = `operator-${tag}@waivern.example`;
  const owner = `owner-${tag}@client.example`;
  const org = await createOrganisation({
    organisationName: `Operator access ${tag}`,
    entityName: `Operator access ${tag} Ltd`,
    ownerEmail: owner,
    createdByEmail: operator
  });
  return { org, operator, owner };
}

const mine = async (operator: string, organisationId: string) =>
  (await operatorAccess(operator)).find(
    (o) => o.organisationId === organisationId
  )?.roles ?? [];

const audited = (organisationId: string, action: string) =>
  db
    .select()
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.organisationId, organisationId),
        eq(auditEvents.action, action)
      )
    );

describe('a platform administrator giving themselves a role', () => {
  it('lists every organisation, with no role until one is given', async () => {
    const { org, operator } = await world();
    const access = await operatorAccess(operator);
    assert.ok(access.some((o) => o.organisationId === org.id));
    assert.deepEqual(await mine(operator, org.id), []);
  });

  it("grants the role in the organisation's own audit trail, under the operator's name", async () => {
    const { org, operator } = await world();
    const { granted } = await grantOperatorRole({
      organisationId: org.id,
      role: 'owner',
      operatorEmail: operator.toUpperCase()
    });
    assert.equal(granted, true);
    assert.deepEqual(
      (await mine(operator, org.id)).map((r) => r.role),
      ['owner']
    );
    const [event] = await audited(org.id, 'role_assignment.granted').then(
      (events) => events.filter((e) => e.actorLabel === `Waivern: ${operator}`)
    );
    assert.ok(event);

    const again = await grantOperatorRole({
      organisationId: org.id,
      role: 'owner',
      operatorEmail: operator
    });
    assert.equal(again.granted, false);
  });

  it('removes only a role of their own', async () => {
    const { org, operator, owner } = await world();
    await grantOperatorRole({
      organisationId: org.id,
      role: 'auditor',
      operatorEmail: operator
    });
    const [ownersGrant] = await db
      .select({ id: roleAssignments.id })
      .from(roleAssignments)
      .innerJoin(memberships, eq(memberships.id, roleAssignments.membershipId))
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(
        and(eq(memberships.organisationId, org.id), eq(users.email, owner))
      );
    await assert.rejects(
      revokeOperatorRole({
        organisationId: org.id,
        roleAssignmentId: ownersGrant.id,
        operatorEmail: operator
      }),
      OperatorRefused
    );

    const [own] = await mine(operator, org.id);
    await revokeOperatorRole({
      organisationId: org.id,
      roleAssignmentId: own.id,
      operatorEmail: operator
    });
    assert.deepEqual(await mine(operator, org.id), []);
    const revoked = await audited(org.id, 'role_assignment.revoked');
    assert.ok(revoked.some((e) => e.actorLabel === `Waivern: ${operator}`));
  });

  it('cannot join a trial, which is for one person', async () => {
    const { org, operator, owner } = await world();
    const [ownerRow] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, owner));
    await db.insert(trials).values({
      organisationId: org.id,
      userId: ownerRow.id,
      canonicalEmail: owner,
      fictionalDataAcceptedAt: new Date(),
      endsAt: new Date(Date.now() + 7 * 86_400_000)
    });
    await assert.rejects(
      grantOperatorRole({
        organisationId: org.id,
        role: 'owner',
        operatorEmail: operator
      }),
      TrialRestricted
    );
    assert.deepEqual(await mine(operator, org.id), []);
  });

  it("will not reinstate access the organisation's owners suspended", async () => {
    const { org, operator } = await world();
    const { membershipId } = await grantOperatorRole({
      organisationId: org.id,
      role: 'auditor',
      operatorEmail: operator
    });
    await setMembershipActive({
      organisationId: org.id,
      membershipId,
      isActive: false,
      actor: { actorKind: 'user', actorUserId: null, actorLabel: 'owner' }
    });
    const access = (await operatorAccess(operator)).find(
      (o) => o.organisationId === org.id
    );
    assert.equal(access?.suspended, true);
    await assert.rejects(
      grantOperatorRole({
        organisationId: org.id,
        role: 'owner',
        operatorEmail: operator
      }),
      OperatorRefused
    );
    const [membership] = await db
      .select({ isActive: memberships.isActive })
      .from(memberships)
      .where(eq(memberships.id, membershipId));
    assert.equal(membership.isActive, false);
  });

  it('says so when a role to remove has already gone', async () => {
    const { org, operator } = await world();
    await grantOperatorRole({
      organisationId: org.id,
      role: 'auditor',
      operatorEmail: operator
    });
    const [own] = await mine(operator, org.id);
    const remove = () =>
      revokeOperatorRole({
        organisationId: org.id,
        roleAssignmentId: own.id,
        operatorEmail: operator
      });
    await remove();
    await assert.rejects(remove(), OperatorRefused);
  });
});
