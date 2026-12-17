import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { eq } from 'drizzle-orm';

import { db, sql as pg } from '@/db/client';
import { entities } from '@/db/schema';
import {
  givableRoles,
  givingEntityIds,
  mayGiveNamedRole,
  mayGiveRole,
  type AppRole,
  type Grant
} from '@/lib/rbac';
import {
  inviteMember,
  listMembers,
  revokeRole,
  RoleRefused,
  setMembershipActive
} from '@/services/access';
import { createOrganisation } from '@/services/organisation-requests';

after(() => pg.end());

const actor = {
  actorKind: 'system' as const,
  actorUserId: null,
  actorLabel: 'role giving test'
};

const wide = (role: AppRole): Grant => ({ role, scope: 'organisation' });

async function world() {
  const tag = crypto.randomUUID().slice(0, 8);
  const org = await createOrganisation({
    organisationName: `Role giving ${tag}`,
    entityName: `Role giving ${tag} Ltd`,
    ownerEmail: `owner-${tag}@client.example`,
    createdByEmail: `operator-${tag}@waivern.example`
  });
  const [entity] = await db
    .select()
    .from(entities)
    .where(eq(entities.organisationId, org.id));
  return { org, entity: entity!, tag };
}

const rolesOf = async (organisationId: string, email: string) =>
  (await listMembers(organisationId)).find((m) => m.email === email)?.roles ??
  [];

describe('who may give which role', () => {
  it('lets an owner give every role', () => {
    assert.equal(givableRoles([wide('owner')]).length, 8);
    assert.ok(mayGiveRole([wide('owner')], 'owner', null));
  });

  it('lets an AI governance lead give the AI roles and no others', () => {
    const lead = [wide('ai_governance_lead')];
    assert.deepEqual(givableRoles(lead), [
      'ai_governance',
      'ai_governance_lead'
    ]);
    for (const role of [
      'owner',
      'privacy_admin',
      'approver',
      'contributor',
      'auditor'
    ] as const)
      assert.equal(mayGiveRole(lead, role, null), false, role);
  });

  it('lets a privacy administrator give the privacy roles and no others', () => {
    const lead = [wide('privacy_admin')];
    assert.deepEqual(givableRoles(lead), ['privacy_admin', 'privacy_analyst']);
    assert.equal(mayGiveRole(lead, 'ai_governance_lead', null), false);
    assert.equal(mayGiveRole(lead, 'owner', null), false);
  });

  it('gives nothing to the roles that do the work', () => {
    for (const role of [
      'privacy_analyst',
      'ai_governance',
      'approver',
      'contributor',
      'auditor'
    ] as const)
      assert.deepEqual(givableRoles([wide(role)]), [], role);
  });

  it('keeps a lead confined to one entity giving on that entity alone', () => {
    const lead: Grant[] = [
      { role: 'ai_governance_lead', scope: 'entity', entityId: 'e1' }
    ];
    assert.ok(mayGiveRole(lead, 'ai_governance', 'e1'));
    assert.equal(mayGiveRole(lead, 'ai_governance', 'e2'), false);
    assert.equal(mayGiveRole(lead, 'ai_governance', null), false);
    assert.deepEqual(givingEntityIds(lead), ['e1']);
  });

  it('gives nothing during a trial', () => {
    assert.deepEqual(givableRoles([{ ...wide('owner'), trial: true }]), []);
  });

  it('answers for a role named by a stored record, refusing one that no longer exists', () => {
    const lead = [wide('ai_governance_lead')];
    assert.ok(mayGiveNamedRole(lead, 'ai_governance', null));
    assert.equal(mayGiveNamedRole(lead, 'approver', null), false);
    assert.equal(mayGiveNamedRole([wide('owner')], 'dpo', null), false);
  });

  it('gives an owner who is also a lead every role', () => {
    const both = [wide('owner'), wide('ai_governance_lead')];
    assert.equal(givableRoles(both).length, 8);
  });
});

describe('a lead giving roles', () => {
  it('gives an AI role to somebody new', async () => {
    const { org, tag } = await world();
    const email = `analyst-${tag}@client.example`;
    const { granted } = await inviteMember({
      organisationId: org.id,
      email,
      role: 'ai_governance',
      actor,
      giver: [wide('ai_governance_lead')]
    });
    assert.equal(granted, true);
    assert.deepEqual(
      (await rolesOf(org.id, email)).map((r) => r.role),
      ['ai_governance']
    );
  });

  it('refuses a role outside their team, saying which they may give', async () => {
    const { org, tag } = await world();
    const email = `someone-${tag}@client.example`;
    await assert.rejects(
      inviteMember({
        organisationId: org.id,
        email,
        role: 'owner',
        actor,
        giver: [wide('ai_governance_lead')]
      }),
      (error: unknown) =>
        error instanceof RoleRefused &&
        /AI governance, AI governance lead\./.test(error.message) &&
        /Ask an owner/.test(error.message)
    );
    assert.deepEqual(await rolesOf(org.id, email), []);
  });

  it('refuses a role on an entity their own grant does not reach', async () => {
    const { org, entity, tag } = await world();
    await assert.rejects(
      inviteMember({
        organisationId: org.id,
        email: `someone-${tag}@client.example`,
        role: 'ai_governance',
        actor,
        giver: [
          {
            role: 'ai_governance_lead',
            scope: 'entity',
            entityId: crypto.randomUUID()
          }
        ]
      }),
      RoleRefused
    );
    const { granted } = await inviteMember({
      organisationId: org.id,
      email: `someone-${tag}@client.example`,
      role: 'ai_governance',
      entityId: entity.id,
      actor,
      giver: [
        { role: 'ai_governance_lead', scope: 'entity', entityId: entity.id }
      ]
    });
    assert.equal(granted, true);
  });

  it('does not reinstate somebody suspended, which is for whoever manages people', async () => {
    const { org, tag } = await world();
    const email = `leaver-${tag}@client.example`;
    const { membershipId } = await inviteMember({
      organisationId: org.id,
      email,
      role: 'ai_governance',
      actor
    });
    await setMembershipActive({
      organisationId: org.id,
      membershipId,
      isActive: false,
      actor
    });
    await assert.rejects(
      inviteMember({
        organisationId: org.id,
        email,
        role: 'ai_governance_lead',
        actor,
        giver: [wide('ai_governance_lead')]
      }),
      (error: unknown) =>
        error instanceof RoleRefused && /suspended/.test(error.message)
    );
    const member = (await listMembers(org.id)).find((m) => m.email === email);
    assert.equal(member?.isActive, false);

    // An owner may: reinstating is part of what they manage.
    await inviteMember({
      organisationId: org.id,
      email,
      role: 'ai_governance_lead',
      actor,
      giver: [wide('owner')]
    });
    assert.equal(
      (await listMembers(org.id)).find((m) => m.email === email)?.isActive,
      true
    );
  });

  it('removes a role of their own team, and refuses any other', async () => {
    const { org, tag } = await world();
    const email = `person-${tag}@client.example`;
    for (const role of ['ai_governance', 'approver'] as const)
      await inviteMember({ organisationId: org.id, email, role, actor });
    const held = await rolesOf(org.id, email);
    const ai = held.find((r) => r.role === 'ai_governance')!;
    const approver = held.find((r) => r.role === 'approver')!;
    const lead = [wide('ai_governance_lead')];

    await assert.rejects(
      revokeRole({
        organisationId: org.id,
        roleAssignmentId: approver.id,
        actor,
        giver: lead
      }),
      RoleRefused
    );
    await revokeRole({
      organisationId: org.id,
      roleAssignmentId: ai.id,
      actor,
      giver: lead
    });
    assert.deepEqual(
      (await rolesOf(org.id, email)).map((r) => r.role),
      ['approver']
    );
  });

  it('lets an owner hold a lead role as well, and keeps both', async () => {
    const { org, tag } = await world();
    const owner = `owner-${tag}@client.example`;
    const { granted } = await inviteMember({
      organisationId: org.id,
      email: owner,
      role: 'ai_governance_lead',
      actor,
      giver: [wide('owner')]
    });
    assert.equal(granted, true);
    assert.deepEqual((await rolesOf(org.id, owner)).map((r) => r.role).sort(), [
      'ai_governance_lead',
      'owner'
    ]);
  });

  it('leaves suspending an owner to somebody who may make one', async () => {
    const { org, tag } = await world();
    const second = `second-owner-${tag}@client.example`;
    const { membershipId } = await inviteMember({
      organisationId: org.id,
      email: second,
      role: 'owner',
      actor
    });
    await assert.rejects(
      setMembershipActive({
        organisationId: org.id,
        membershipId,
        isActive: false,
        actor,
        giver: [wide('privacy_admin')]
      }),
      (error: unknown) =>
        error instanceof RoleRefused && /Only an owner/.test(error.message)
    );
    await setMembershipActive({
      organisationId: org.id,
      membershipId,
      isActive: false,
      actor,
      giver: [wide('owner')]
    });
    assert.equal(
      (await listMembers(org.id)).find((m) => m.email === second)?.isActive,
      false
    );
  });

  it('still lets a privacy administrator suspend somebody who is not an owner', async () => {
    const { org, tag } = await world();
    const { membershipId } = await inviteMember({
      organisationId: org.id,
      email: `analyst-${tag}@client.example`,
      role: 'privacy_analyst',
      actor
    });
    await setMembershipActive({
      organisationId: org.id,
      membershipId,
      isActive: false,
      actor,
      giver: [wide('privacy_admin')]
    });
  });
});
