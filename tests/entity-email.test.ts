import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { and, eq } from 'drizzle-orm';

import { db, sql as pg, withOrganisation } from '@/db/client';
import {
  auditEvents,
  entities,
  entityEmailAuthorisations,
  memberships,
  notifications,
  organisations,
  roleAssignments,
  tasks,
  trials,
  users
} from '@/db/schema';
import {
  entityAllowsEmail,
  entityAuthorisationRequired
} from '@/lib/email/member';
import type { EmailConfig } from '@/lib/email/resend';
import { postComment } from '@/services/collaboration';
import {
  authorisedEntityIds,
  emailAccounts,
  entityEmailFor,
  EntityEmailRefused,
  setEntityEmailAuthorisation
} from '@/services/entity-email';
import { deliverNotifications } from '@/services/member-email';

after(() => pg.end());

const config: EmailConfig = { apiKey: 're_test', from: 'govern@example.org' };
const OPERATOR = 'operator@waivern.example';

/** The database's own refusal, under Drizzle's wrapper. */
const permissionDenied = (error: unknown) =>
  /permission denied/.test(String((error as Error).cause));

/** A stand-in for Resend that records who each email went to. */
function resend() {
  const sent: string[] = [];
  const fake = (async (_url: string, init: RequestInit) => {
    sent.push(...(JSON.parse(String(init.body)) as { to: string[] }).to);
    return new Response(JSON.stringify({ id: `m${sent.length}` }), {
      status: 200
    });
  }) as unknown as typeof fetch;
  return { fake, sent };
}

/** Deliver as Waivern's hosted service does: each entity needs authorising. */
const deliverHosted = (
  organisationId: string,
  fetch: typeof globalThis.fetch
) =>
  deliverNotifications(organisationId, {
    config,
    fetch,
    entityAuthorisation: true
  });

async function world() {
  const tag = crypto.randomUUID().slice(0, 8);
  const [org] = await db
    .insert(organisations)
    .values({ name: `Entity mail ${tag}`, slug: `entity-mail-${tag}` })
    .returning();
  const [main, branch] = await db
    .insert(entities)
    .values([
      { organisationId: org.id, name: 'Main', isDefault: true },
      { organisationId: org.id, name: 'Branch' }
    ])
    .returning();
  async function person(name: string, optedIn: boolean) {
    const [user] = await db
      .insert(users)
      .values({
        email: `${name}-${tag}@example.org`,
        emailNotifications: optedIn
      })
      .returning();
    const [m] = await db
      .insert(memberships)
      .values({ organisationId: org.id, userId: user.id })
      .returning();
    await db
      .insert(roleAssignments)
      .values({ membershipId: m.id, role: 'owner', scope: 'organisation' });
    return user;
  }
  async function notice(recipient: string, entityId: string | null) {
    const [n] = await db
      .insert(notifications)
      .values({
        organisationId: org.id,
        recipient,
        kind: 'mention',
        subject: 'Somebody mentioned you',
        body: 'B\n\n/app/tasks',
        entityId,
        idempotencyKey: crypto.randomUUID()
      })
      .returning();
    return n;
  }
  const outcome = async (id: string) =>
    (await db.select().from(notifications).where(eq(notifications.id, id)))[0]
      .outcome;
  return { org, main, branch, person, notice, outcome };
}

describe('whether a legal entity must be authorised', () => {
  it('is needed only where Waivern runs the service', () => {
    assert.equal(entityAuthorisationRequired({ WAIVERN_HOSTED: 'true' }), true);
    assert.equal(entityAuthorisationRequired({}), false);
  });

  it('lets a notice through for an authorised entity, and one about the whole organisation once any is', () => {
    const authorised = new Set(['a']);
    assert.equal(entityAllowsEmail('a', authorised), true);
    assert.equal(entityAllowsEmail('b', authorised), false);
    assert.equal(entityAllowsEmail(null, authorised), true);
    assert.equal(entityAllowsEmail(null, new Set()), false);
    assert.equal(entityAllowsEmail('b', null), true, 'not needed at all');
  });
});

describe('emailing on the shared service', () => {
  it('sends nothing for a legal entity that is not authorised, and says why', async () => {
    const w = await world();
    const ann = await w.person('ann', true);
    const n = await w.notice(ann.email, w.main.id);

    const { fake, sent } = resend();
    await deliverHosted(w.org.id, fake);
    assert.deepEqual(sent, []);
    assert.equal(
      await w.outcome(n.id),
      'not emailed: legal entity not authorised for email'
    );
  });

  it('sends for an authorised legal entity, to the people who asked, and not for its sibling', async () => {
    const w = await world();
    const ann = await w.person('ann', true);
    await setEntityEmailAuthorisation({
      entityId: w.main.id,
      authorised: true,
      operatorEmail: OPERATOR
    });
    const forMain = await w.notice(ann.email, w.main.id);
    const forBranch = await w.notice(ann.email, w.branch.id);

    const { fake, sent } = resend();
    await deliverHosted(w.org.id, fake);
    assert.deepEqual(sent, [ann.email]);
    assert.equal(await w.outcome(forMain.id), 'emailed 1');
    assert.equal(
      await w.outcome(forBranch.id),
      'not emailed: legal entity not authorised for email'
    );
  });

  it("still honours a person's own choice not to be emailed", async () => {
    const w = await world();
    const cal = await w.person('cal', false);
    await setEntityEmailAuthorisation({
      entityId: w.main.id,
      authorised: true,
      operatorEmail: OPERATOR
    });
    const n = await w.notice(cal.email, w.main.id);

    const { fake, sent } = resend();
    await deliverHosted(w.org.id, fake);
    assert.deepEqual(sent, []);
    assert.equal(await w.outcome(n.id), 'not emailed: nobody asked for email');
  });

  it('sends a notice about the whole organisation only once one of its entities is authorised', async () => {
    const w = await world();
    const ann = await w.person('ann', true);
    const before = await w.notice(ann.email, null);
    const first = resend();
    await deliverHosted(w.org.id, first.fake);
    assert.deepEqual(first.sent, []);
    assert.equal(
      await w.outcome(before.id),
      'not emailed: legal entity not authorised for email'
    );

    await setEntityEmailAuthorisation({
      entityId: w.branch.id,
      authorised: true,
      operatorEmail: OPERATOR
    });
    await w.notice(ann.email, null);
    const second = resend();
    await deliverHosted(w.org.id, second.fake);
    assert.deepEqual(second.sent, [ann.email]);
  });

  it('stops sending once the authorisation is withdrawn', async () => {
    const w = await world();
    const ann = await w.person('ann', true);
    await setEntityEmailAuthorisation({
      entityId: w.main.id,
      authorised: true,
      operatorEmail: OPERATOR
    });
    await setEntityEmailAuthorisation({
      entityId: w.main.id,
      authorised: false,
      operatorEmail: OPERATOR
    });
    await w.notice(ann.email, w.main.id);
    const { fake, sent } = resend();
    await deliverHosted(w.org.id, fake);
    assert.deepEqual(sent, []);
  });

  it('needs no authorisation on a copy somebody else runs', async () => {
    const w = await world();
    const ann = await w.person('ann', true);
    await w.notice(ann.email, w.main.id);
    const { fake, sent } = resend();
    await deliverNotifications(w.org.id, {
      config,
      fetch: fake,
      entityAuthorisation: false
    });
    assert.deepEqual(sent, [ann.email]);
  });
});

describe('authorising a legal entity', () => {
  it("records who did it in the organisation's own audit trail", async () => {
    const w = await world();
    await setEntityEmailAuthorisation({
      entityId: w.main.id,
      authorised: true,
      operatorEmail: OPERATOR
    });
    await setEntityEmailAuthorisation({
      entityId: w.main.id,
      authorised: false,
      operatorEmail: OPERATOR
    });
    const events = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.organisationId, w.org.id),
          eq(auditEvents.subjectId, w.main.id)
        )
      )
      .orderBy(auditEvents.seq);
    assert.deepEqual(
      events.map((e) => [e.action, e.actorLabel, e.entityId]),
      [
        ['entity.email_authorised', `Waivern: ${OPERATOR}`, w.main.id],
        ['entity.email_withdrawn', `Waivern: ${OPERATOR}`, w.main.id]
      ]
    );
  });

  it('refuses to authorise twice, or to withdraw what was never given', async () => {
    const w = await world();
    await assert.rejects(
      setEntityEmailAuthorisation({
        entityId: w.main.id,
        authorised: false,
        operatorEmail: OPERATOR
      }),
      EntityEmailRefused
    );
    await setEntityEmailAuthorisation({
      entityId: w.main.id,
      authorised: true,
      operatorEmail: OPERATOR
    });
    await assert.rejects(
      setEntityEmailAuthorisation({
        entityId: w.main.id,
        authorised: true,
        operatorEmail: OPERATOR
      }),
      /already on for Main/
    );
  });

  it('refuses an entity that does not exist', async () => {
    await assert.rejects(
      setEntityEmailAuthorisation({
        entityId: crypto.randomUUID(),
        authorised: true,
        operatorEmail: OPERATOR
      }),
      EntityEmailRefused
    );
  });

  it("cannot be done by an organisation's own work, even its owners'", async () => {
    const w = await world();
    await assert.rejects(
      withOrganisation(w.org.id, () =>
        db.insert(entityEmailAuthorisations).values({
          organisationId: w.org.id,
          entityId: w.main.id,
          authorisedByEmail: 'owner@example.org'
        })
      ),
      permissionDenied
    );

    await setEntityEmailAuthorisation({
      entityId: w.main.id,
      authorised: true,
      operatorEmail: OPERATOR
    });
    await assert.rejects(
      withOrganisation(w.org.id, () =>
        db
          .delete(entityEmailAuthorisations)
          .where(eq(entityEmailAuthorisations.entityId, w.main.id))
      ),
      permissionDenied
    );
    assert.deepEqual(
      [...(await authorisedEntityIds(w.org.id))],
      [w.main.id],
      'still authorised, and readable by the organisation'
    );
  });

  it('goes with its legal entity when the entity is deleted', async () => {
    const w = await world();
    await setEntityEmailAuthorisation({
      entityId: w.branch.id,
      authorised: true,
      operatorEmail: OPERATOR
    });
    await withOrganisation(w.org.id, () =>
      db.delete(entities).where(eq(entities.id, w.branch.id))
    );
    assert.equal((await authorisedEntityIds(w.org.id)).size, 0);
  });

  it('shows each person the entities they reach, and which are switched on', async () => {
    const w = await world();
    await setEntityEmailAuthorisation({
      entityId: w.main.id,
      authorised: true,
      operatorEmail: OPERATOR
    });
    assert.deepEqual(
      await entityEmailFor(w.org.id, [
        { role: 'owner', scope: 'organisation' }
      ]),
      [
        { id: w.branch.id, name: 'Branch', authorised: false },
        { id: w.main.id, name: 'Main', authorised: true }
      ]
    );
    assert.deepEqual(
      await entityEmailFor(w.org.id, [
        { role: 'contributor', scope: 'entity', entityId: w.branch.id }
      ]),
      [{ id: w.branch.id, name: 'Branch', authorised: false }]
    );
  });
});

describe('which legal entity a mention is about', () => {
  it('is read from the record, whatever entity the form names', async () => {
    const w = await world();
    const ann = await w.person('ann', true);
    const bea = await w.person('bea', true);
    const [task] = await db
      .insert(tasks)
      .values({
        organisationId: w.org.id,
        entityId: w.branch.id,
        type: 'approve_stage',
        title: 'Review',
        subjectType: 'assessment',
        subjectId: crypto.randomUUID(),
        dueAt: new Date()
      })
      .returning();
    await postComment({
      organisationId: w.org.id,
      // Names the authorised entity, though the task is the other one's.
      entityId: w.main.id,
      subjectType: 'task',
      subjectId: task.id,
      subjectLabel: 'Review',
      body: `@${bea.email} can you look?`,
      actor: { actorKind: 'user', actorUserId: ann.id, actorLabel: ann.email }
    });
    const [mention] = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.organisationId, w.org.id),
          eq(notifications.kind, 'mention')
        )
      );
    assert.equal(mention.entityId, w.branch.id);
  });
});

describe('the platform list', () => {
  it('leaves out trials that have not been converted', async () => {
    const w = await world();
    const ann = await w.person('ann', true);
    assert.ok((await emailAccounts()).some((a) => a.id === w.org.id));
    const [trial] = await db
      .insert(trials)
      .values({
        organisationId: w.org.id,
        userId: ann.id,
        canonicalEmail: ann.email,
        fictionalDataAcceptedAt: new Date(),
        endsAt: new Date(Date.now() + 86_400_000)
      })
      .returning();
    assert.ok(!(await emailAccounts()).some((a) => a.id === w.org.id));
    await db
      .update(trials)
      .set({ status: 'converted', convertedAt: new Date() })
      .where(eq(trials.id, trial.id));
    assert.ok((await emailAccounts()).some((a) => a.id === w.org.id));
  });
});
