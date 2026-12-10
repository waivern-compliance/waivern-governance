import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { and, eq, inArray } from 'drizzle-orm';

import { db, sql as pg } from '@/db/client';
import {
  entities,
  memberships,
  notifications,
  organisations,
  roleAssignments,
  tasks,
  users,
  webhookDeliveries
} from '@/db/schema';
import type { AuthedConnection } from '@/lib/integration/auth';
import { aiUseCaseIn } from '@/lib/integration/contracts';
import type { AppRole } from '@/lib/rbac';
import { inviteMember, revokeRole } from '@/services/access';
import { postComment } from '@/services/collaboration';
import { createConnection } from '@/services/connections';
import { handOver } from '@/services/handover';
import { ingestAiUseCases } from '@/services/ingest';
import { deliverNotifications } from '@/services/member-email';
import { decideAppetite, proposeAppetite } from '@/services/risk-policy';
import { createRisk, setResidual } from '@/services/risks';
import { sweepOrganisation } from '@/services/sweep';
import { queueEvent } from '@/services/webhooks';

after(() => pg.end());

const HOUR = 3600_000;

async function world(label: string) {
  const tag = crypto.randomUUID().slice(0, 8);
  const [org] = await db
    .insert(organisations)
    .values({ name: `Alerts ${label}`, slug: `alerts-${label}-${tag}` })
    .returning();
  const [entity] = await db
    .insert(entities)
    .values({ organisationId: org.id, name: 'Main', isDefault: true })
    .returning();
  async function person(name: string, roles: AppRole[] = []) {
    const [user] = await db
      .insert(users)
      .values({ email: `${name}-${tag}@example.org` })
      .returning();
    const [m] = await db
      .insert(memberships)
      .values({ organisationId: org.id, userId: user.id })
      .returning();
    for (const role of roles)
      await db
        .insert(roleAssignments)
        .values({ membershipId: m.id, role, scope: 'organisation' });
    return {
      user,
      actor: {
        actorKind: 'user' as const,
        actorUserId: user.id,
        actorLabel: user.email
      }
    };
  }
  const notices = async (kind: string) =>
    db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.organisationId, org.id),
          eq(notifications.kind, kind)
        )
      );
  return { org, entity, person, notices };
}

describe('alerts about access', () => {
  it('tells somebody given a role, or losing one, unless they did it themselves', async () => {
    const w = await world('access');
    const boss = await w.person('boss', ['owner']);
    const ann = await w.person('ann');

    await inviteMember({
      organisationId: w.org.id,
      email: ann.user.email,
      role: 'privacy_analyst',
      entityId: w.entity.id,
      actor: boss.actor
    });
    let told = await w.notices('access.changed');
    assert.equal(told.length, 1);
    assert.equal(told[0].recipient, ann.user.id);
    assert.equal(told[0].entityId, w.entity.id);
    assert.match(told[0].subject, /gave you the Privacy analyst role for Main/);

    const [grant] = await db
      .select({ id: roleAssignments.id })
      .from(roleAssignments)
      .innerJoin(memberships, eq(memberships.id, roleAssignments.membershipId))
      .where(
        and(
          eq(memberships.userId, ann.user.id),
          eq(roleAssignments.role, 'privacy_analyst')
        )
      );
    await revokeRole({
      organisationId: w.org.id,
      roleAssignmentId: grant.id,
      actor: boss.actor
    });
    told = await w.notices('access.changed');
    assert.equal(told.length, 2);
    assert.ok(
      told.some((n) => /took away your Privacy analyst role/.test(n.subject))
    );

    await inviteMember({
      organisationId: w.org.id,
      email: boss.user.email,
      role: 'auditor',
      actor: boss.actor
    });
    assert.equal(
      (await w.notices('access.changed')).length,
      2,
      'nobody is told of a change they made themselves'
    );
  });
});

describe('alerts about work', () => {
  it('tells whoever is handed work what they now hold', async () => {
    const w = await world('handover');
    const boss = await w.person('boss', ['owner']);
    const leaver = await w.person('leaver');
    const taker = await w.person('taker');
    await db.insert(tasks).values({
      organisationId: w.org.id,
      entityId: w.entity.id,
      type: 'review_assessment',
      title: 'Review it',
      subjectType: 'assessment',
      subjectId: crypto.randomUUID(),
      assigneeUserId: leaver.user.id
    });

    await handOver({
      organisationId: w.org.id,
      fromUserId: leaver.user.id,
      toUserId: taker.user.id,
      actor: boss.actor
    });
    const [told] = await w.notices('work.handed_over');
    assert.equal(told.recipient, taker.user.id);
    assert.match(told.subject, /handed you leaver-.*'s work: 1 open task$/);
  });

  it('reminds once, when a quarter of the time is left', async () => {
    const w = await world('due-soon');
    const now = Date.now();
    const task = async (title: string, createdHoursAgo: number) =>
      (
        await db
          .insert(tasks)
          .values({
            organisationId: w.org.id,
            entityId: w.entity.id,
            type: 'review_assessment',
            title,
            subjectType: 'assessment',
            subjectId: crypto.randomUUID(),
            assigneeRole: 'privacy_admin',
            slaHours: 96,
            createdAt: new Date(now - createdHoursAgo * HOUR),
            dueAt: new Date(now - createdHoursAgo * HOUR + 96 * HOUR)
          })
          .returning()
      )[0];
    const nearlyDue = await task('Nearly due', 80);
    await task('Plenty of time', 10);
    // Raised by hand with a short date: most of its time is left.
    await db.insert(tasks).values({
      organisationId: w.org.id,
      entityId: w.entity.id,
      type: 'review_assessment',
      title: 'Short date',
      subjectType: 'assessment',
      subjectId: crypto.randomUUID(),
      slaHours: 96,
      dueAt: new Date(now + 10 * HOUR)
    });
    // A breach recorded a day after anybody knew of it, six hours of its
    // seventy-two left: its time is what was left when it was raised.
    const [breach] = await db
      .insert(tasks)
      .values({
        organisationId: w.org.id,
        entityId: w.entity.id,
        type: 'breach_deadline',
        title: 'Report the breach',
        subjectType: 'breach',
        subjectId: crypto.randomUUID(),
        assigneeRole: 'privacy_admin',
        slaHours: 72,
        createdAt: new Date(now - 26 * HOUR),
        dueAt: new Date(now + 6 * HOUR)
      })
      .returning();

    const first = await sweepOrganisation(w.org.id);
    assert.equal(first.dueSoonReminded, 2);
    const reminded = await w.notices('task.due_soon');
    assert.deepEqual(
      reminded.map((n) => [n.taskId, n.recipient]).sort(),
      [
        [nearlyDue.id, 'privacy_admin'],
        [breach!.id, 'privacy_admin']
      ].sort()
    );

    const second = await sweepOrganisation(w.org.id);
    assert.equal(second.dueSoonReminded, 0);
    assert.equal((await w.notices('task.due_soon')).length, 2);
  });
});

describe('alerts about discussion', () => {
  it("tells a record's owner of a comment, unless they wrote it or were mentioned", async () => {
    const w = await world('comments');
    const owner = await w.person('owner', ['privacy_admin']);
    const other = await w.person('other', ['privacy_admin']);
    const risk = await createRisk({
      organisationId: w.org.id,
      entityId: w.entity.id,
      title: 'Profiling',
      description: 'For the alert tests.',
      likelihood: 2,
      impact: 2,
      ownerId: owner.user.id,
      actor: owner.actor
    });
    const comment = (body: string, by: typeof owner) =>
      postComment({
        organisationId: w.org.id,
        entityId: w.entity.id,
        subjectType: 'risk',
        subjectId: risk.id,
        subjectLabel: risk.reference,
        body,
        actor: by.actor
      });

    await comment('Is this still open?', other);
    await comment(`@${owner.user.email} can you look?`, other);
    await comment('Yes, still open.', owner);

    const told = await w.notices('comment.on_owned');
    assert.equal(told.length, 1);
    assert.equal(told[0].recipient, owner.user.id);
    assert.match(told[0].subject, /commented on RISK-.*, which you own/);
    assert.equal((await w.notices('mention')).length, 1);
  });
});

describe('alerts about risk appetite', () => {
  it('asks the approvers but not the author to sign off, tells the author how it ended, and tells owners whose risks it puts outside', async () => {
    const w = await world('appetite');
    const author = await w.person('author', ['privacy_admin', 'approver']);
    const approver = await w.person('approver', ['approver']);
    const owner = await w.person('owner', ['privacy_analyst']);
    const risk = await createRisk({
      organisationId: w.org.id,
      entityId: w.entity.id,
      title: 'Drift',
      description: 'For the alert tests.',
      likelihood: 3,
      impact: 3,
      ownerId: owner.user.id,
      actor: author.actor
    });
    // Medium is within the platform's own assumption.
    await setResidual({
      riskId: risk.id,
      organisationId: w.org.id,
      likelihood: 2,
      impact: 2,
      actor: author.actor
    });
    assert.equal((await w.notices('risk.outside_appetite')).length, 0);

    const proposal = await proposeAppetite({
      organisationId: w.org.id,
      scope: 'default',
      level: 'averse',
      toleratedTier: 'low',
      statement: 'We take on as little risk as we can.',
      actor: author.actor
    });
    const [task] = await db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.organisationId, w.org.id),
          eq(tasks.type, 'appetite_approval')
        )
      );
    assert.equal(task.assigneeRole, 'approver');
    assert.equal(task.status, 'open');
    const asked = await w.notices('risk_appetite.proposed');
    assert.deepEqual(
      asked.map((n) => n.recipient),
      [approver.user.id],
      'the author may not sign it off, so is not asked'
    );
    assert.equal(asked[0].taskId, task.id);
    assert.equal(
      (await w.notices('task.raised')).length,
      0,
      'told once, as a proposal, not again as new work'
    );

    // The task's later alerts go to its role, but not to the author.
    await db
      .update(users)
      .set({ emailNotifications: true })
      .where(inArray(users.id, [author.user.id, approver.user.id]));
    await db.insert(notifications).values({
      organisationId: w.org.id,
      recipient: 'approver',
      kind: 'task.due_soon',
      subject: `Due soon: ${task.title}`,
      body: '',
      taskId: task.id,
      idempotencyKey: `notify:due-soon:${task.id}`
    });
    const sent: Array<{ to: string[]; subject: string }> = [];
    await deliverNotifications(w.org.id, {
      config: { apiKey: 're_test', from: 'govern@example.org' },
      fetch: (async (_url: string, init: RequestInit) => {
        sent.push(JSON.parse(String(init.body)));
        return new Response(JSON.stringify({ id: `m${sent.length}` }));
      }) as unknown as typeof fetch
    });
    assert.deepEqual(
      sent.filter((e) => /due soon/i.test(e.subject)).map((e) => e.to),
      [[approver.user.email]]
    );

    await decideAppetite({
      appetiteId: proposal.id,
      organisationId: w.org.id,
      decision: 'approved',
      approvalReference: 'Board, 3 December, minute 7',
      actor: approver.actor
    });
    const [closed] = await db.select().from(tasks).where(eq(tasks.id, task.id));
    assert.equal(closed.status, 'done');
    const [decided] = await w.notices('risk_appetite.decided');
    assert.equal(decided.recipient, author.user.id);
    assert.match(decided.subject, /approved the risk appetite you proposed/);
    const [outside] = await w.notices('risk.outside_appetite');
    assert.equal(outside.recipient, owner.user.id);
    assert.match(outside.subject, /was approved$/);
  });

  it("tells a risk's owner when a new rating takes it outside appetite, once", async () => {
    const w = await world('rerated');
    const assessor = await w.person('assessor', ['privacy_admin']);
    const owner = await w.person('owner', ['privacy_analyst']);
    const risk = await createRisk({
      organisationId: w.org.id,
      entityId: w.entity.id,
      title: 'Leak',
      description: 'For the alert tests.',
      likelihood: 4,
      impact: 4,
      ownerId: owner.user.id,
      actor: assessor.actor
    });
    const rate = (likelihood: number, impact: number) =>
      setResidual({
        riskId: risk.id,
        organisationId: w.org.id,
        likelihood,
        impact,
        actor: assessor.actor
      });
    await rate(3, 3);
    await rate(3, 4);
    const told = await w.notices('risk.outside_appetite');
    assert.equal(told.length, 1, 'staying outside is not news');
    assert.equal(told[0].recipient, owner.user.id);
    assert.match(told[0].subject, /rated it high after mitigation$/);
  });
});

describe('alerts about integrations', () => {
  it('tells AI governance once per push of the systems it proposed', async () => {
    const w = await world('portal');
    const conn = await createConnection({
      organisationId: w.org.id,
      kind: 'waivern_portal',
      name: 'Portal',
      defaultEntityId: w.entity.id,
      actor: { actorKind: 'system', actorUserId: null, actorLabel: 'test' }
    });
    const portal: AuthedConnection = {
      id: conn.id,
      organisationId: w.org.id,
      kind: 'waivern_portal',
      name: 'Portal',
      defaultEntityId: w.entity.id
    };
    const system = (ref: string, extra: Record<string, unknown> = {}) =>
      aiUseCaseIn.parse({
        externalRef: ref,
        name: `System ${ref}`,
        purpose: 'Scores applications.',
        systemType: 'predictive',
        provenance: 'built_in_house',
        ...extra
      });

    await ingestAiUseCases(portal, [
      system('a'),
      system('b'),
      system('c', { lifecycleStage: 'production' })
    ]);
    const told = await w.notices('ai_system.proposed');
    assert.equal(told.length, 1);
    assert.equal(told[0].recipient, 'ai_governance|ai_governance_lead');
    assert.equal(told[0].entityId, w.entity.id);
    assert.match(told[0].subject, /Portal proposed 2 AI systems/);

    await ingestAiUseCases(portal, [system('a')]);
    assert.equal(
      (await w.notices('ai_system.proposed')).length,
      1,
      'a system already on the register is not proposed again'
    );
  });

  it('tells owners and privacy administrators of a webhook delivery given up', async () => {
    const w = await world('webhook');
    await createConnection({
      organisationId: w.org.id,
      kind: 'waivern_portal',
      name: 'Portal',
      webhookUrl: 'http://127.0.0.1:1/hook',
      actor: { actorKind: 'system', actorUserId: null, actorLabel: 'test' }
    });
    await db.transaction((tx) =>
      queueEvent(tx, {
        organisationId: w.org.id,
        event: 'assessment.approved',
        payload: {},
        idempotencyKey: 'a:1'
      })
    );
    // One retry left.
    await db
      .update(webhookDeliveries)
      .set({ attempts: 5, status: 'failed', nextAttemptAt: null })
      .where(eq(webhookDeliveries.organisationId, w.org.id));

    await sweepOrganisation(w.org.id);
    const [told] = await w.notices('webhook.abandoned');
    assert.equal(told.recipient, 'owner|privacy_admin');
    assert.equal(told.entityId, null);
    assert.match(
      told.subject,
      /assessment\.approved event to Portal was given up/
    );
  });
});
