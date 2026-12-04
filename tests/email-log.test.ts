import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { eq } from 'drizzle-orm';

import { db, sql as pg, withOrganisation } from '@/db/client';
import {
  emailMessages,
  entities,
  memberships,
  notifications,
  organisations,
  users
} from '@/db/schema';
import { REDACTED } from '@/lib/email/log';
import { sendEmail, type EmailConfig } from '@/lib/email/resend';
import { can, scopedEntityIds, type Grant } from '@/lib/rbac';
import {
  emailLog,
  emailMessageFor,
  forgetOldEmails,
  settleEmailRecord
} from '@/services/email-log';
import { deliverNotifications } from '@/services/member-email';

after(() => pg.end());

const config: EmailConfig = { apiKey: 're_test', from: 'govern@example.org' };

/** A stand-in for Resend: accepts, refuses, or cannot be reached. */
function resend(mode: 'ok' | 'refuse' | 'down' = 'ok') {
  const sent: Array<{ to: string[]; subject: string; text: string }> = [];
  const fake = (async (_url: string, init: RequestInit) => {
    if (mode === 'down') throw new TypeError('fetch failed');
    if (mode === 'refuse')
      return new Response(JSON.stringify({ name: 'validation_error' }), {
        status: 422
      });
    sent.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ id: `m${sent.length}` }), {
      status: 200
    });
  }) as unknown as typeof fetch;
  return { fake, sent };
}

async function world() {
  const tag = crypto.randomUUID().slice(0, 8);
  const [org] = await db
    .insert(organisations)
    .values({ name: `Log ${tag}`, slug: `log-${tag}` })
    .returning();
  const [main, other] = await db
    .insert(entities)
    .values([
      { organisationId: org.id, name: 'Main', isDefault: true },
      { organisationId: org.id, name: 'Other' }
    ])
    .returning();
  const [user] = await db
    .insert(users)
    .values({ email: `priya-${tag}@example.org`, emailNotifications: true })
    .returning();
  await db
    .insert(memberships)
    .values({ organisationId: org.id, userId: user.id });
  return { org, main, other, user };
}

/** Who may read which emails, as the screens decide it. */
const reader = (grants: Grant[]) => ({
  may: can(grants, 'email.read'),
  entityIds: scopedEntityIds(grants, 'email.read')
});

async function send(
  w: Awaited<ReturnType<typeof world>>,
  entityId: string | null,
  mode: 'ok' | 'refuse' | 'down' = 'ok',
  redact?: string[]
) {
  const mail = resend(mode);
  const outcome = await sendEmail(
    {
      to: [w.user.email],
      subject: `About ${entityId ?? 'everything'}`,
      text: 'Open https://govern.example/confirm#s3cret to go on.',
      tag: 'entity-erasure-link'
    },
    {
      config,
      fetch: mail.fake,
      record: { organisationId: w.org.id, entityId, redact }
    }
  );
  return { outcome, mail };
}

async function rowsOf(organisationId: string) {
  return db
    .select()
    .from(emailMessages)
    .where(eq(emailMessages.organisationId, organisationId));
}

describe('recording what is sent', () => {
  it('logs a sent email with its entity and what it said', async () => {
    const w = await world();
    await db.insert(notifications).values({
      organisationId: w.org.id,
      entityId: w.main.id,
      recipient: w.user.id,
      kind: 'mention',
      subject: 'Sam mentioned you on RISK-0003',
      body: 'B',
      idempotencyKey: crypto.randomUUID()
    });
    const mail = resend();
    const result = await deliverNotifications(w.org.id, {
      config,
      fetch: mail.fake,
      entityAuthorisation: false
    });
    assert.equal(result.emailed, 1);

    const [row] = await rowsOf(w.org.id);
    assert.equal(row.entityId, w.main.id);
    assert.deepEqual(row.recipients, [w.user.email]);
    assert.equal(row.subject, mail.sent[0].subject);
    assert.equal(row.body, mail.sent[0].text);
    assert.equal(row.kind, 'mention');
    assert.equal(row.status, 'sent');
    assert.equal(row.providerMessageId, 'm1');
    assert.ok(row.settledAt);
  });

  it('logs a failed send as failed, with why', async () => {
    const w = await world();
    const down = await send(w, w.main.id, 'down');
    const refused = await send(w, w.main.id, 'refuse');
    assert.equal(down.outcome.sent, false);
    assert.equal(refused.outcome.sent, false);
    const rows = await rowsOf(w.org.id);
    assert.deepEqual(rows.map((r) => r.status).sort(), ['failed', 'failed']);
    assert.deepEqual(rows.map((r) => r.failure).sort(), [
      'resend_validation_error',
      'unreachable'
    ]);
  });

  it('keeps a single-use link out of the stored copy, but sends it', async () => {
    const w = await world();
    const { mail } = await send(w, w.main.id, 'ok', [
      'https://govern.example/confirm#s3cret'
    ]);
    assert.match(mail.sent[0].text, /s3cret/);
    const [row] = await rowsOf(w.org.id);
    assert.equal(row.body, `Open ${REDACTED} to go on.`);
  });

  it('sends nothing it cannot record', async () => {
    const w = await world();
    const mail = resend();
    const outcome = await sendEmail(
      { to: [w.user.email], subject: 'S', text: 'T', tag: 'test' },
      {
        config,
        fetch: mail.fake,
        // An entity of no organisation: the record is refused, so the send is.
        record: { organisationId: w.org.id, entityId: crypto.randomUUID() }
      }
    );
    assert.deepEqual(outcome, { sent: false, reason: 'not_recorded' });
    assert.equal(mail.sent.length, 0);
  });

  it('records nothing for mail that concerns no organisation', async () => {
    const w = await world();
    const before = (await db.select().from(emailMessages)).length;
    const mail = resend();
    await sendEmail(
      { to: [w.user.email], subject: 'S', text: 'T', tag: 'trial-link' },
      { config, fetch: mail.fake, record: { notRecorded: 'sign-up' } }
    );
    assert.equal(mail.sent.length, 1);
    assert.equal((await db.select().from(emailMessages)).length, before);
  });
});

describe('who may read the log', () => {
  it('shows an entity owner only their own entity, and the whole organisation to an owner of all of it', async () => {
    const w = await world();
    await send(w, w.main.id);
    await send(w, w.other.id);
    await send(w, null);

    const mainOwner = reader([
      { role: 'owner', scope: 'entity', entityId: w.main.id }
    ]);
    assert.equal(mainOwner.may, true);
    const mine = await emailLog(w.org.id, mainOwner.entityIds);
    assert.deepEqual(
      mine.map((m) => m.entityId),
      [w.main.id]
    );

    const orgOwner = reader([{ role: 'owner', scope: 'organisation' }]);
    const all = await emailLog(w.org.id, orgOwner.entityIds);
    assert.equal(all.length, 3);
    assert.deepEqual(
      (await emailLog(w.org.id, null, { entity: 'organisation' })).map(
        (m) => m.entityName
      ),
      [null]
    );
    assert.equal(
      (await emailLog(w.org.id, null, { status: 'failed' })).length,
      0
    );
    // Newest first.
    const times = all.map((m) => m.createdAt.getTime());
    assert.deepEqual(
      times,
      [...times].sort((a, b) => b - a)
    );
  });

  it("refuses an owner of another entity, even with the email's id", async () => {
    const w = await world();
    await send(w, w.main.id);
    const [row] = await rowsOf(w.org.id);
    const otherOwner = reader([
      { role: 'owner', scope: 'entity', entityId: w.other.id }
    ]);
    assert.equal(
      await emailMessageFor(w.org.id, otherOwner.entityIds, row.id),
      null
    );
    assert.deepEqual(
      await emailLog(w.org.id, otherOwner.entityIds, { entity: w.main.id }),
      []
    );
    const owner = reader([
      { role: 'owner', scope: 'entity', entityId: w.main.id }
    ]);
    const seen = await emailMessageFor(w.org.id, owner.entityIds, row.id);
    assert.equal(seen?.body, row.body);
    assert.equal(seen?.entityName, 'Main');
  });

  it('refuses everybody who is not an owner', async () => {
    const w = await world();
    await send(w, w.main.id);
    const [row] = await rowsOf(w.org.id);
    for (const role of [
      'privacy_admin',
      'privacy_analyst',
      'auditor',
      'approver',
      'contributor'
    ] as const) {
      const someone = reader([{ role, scope: 'organisation' }]);
      assert.equal(someone.may, false, role);
      assert.deepEqual(someone.entityIds, [], role);
      assert.deepEqual(await emailLog(w.org.id, someone.entityIds), [], role);
      assert.equal(
        await emailMessageFor(w.org.id, someone.entityIds, row.id),
        null,
        role
      );
    }
  });

  it("keeps one organisation's log from another's", async () => {
    const a = await world();
    const b = await world();
    await send(a, a.main.id);
    const [row] = await rowsOf(a.org.id);
    assert.equal(await emailMessageFor(b.org.id, null, row.id), null);
    assert.deepEqual(await emailLog(b.org.id, null), []);
    // Under b's row-level security, a's rows are not there at all.
    const seen = await withOrganisation(b.org.id, () =>
      db.select().from(emailMessages).where(eq(emailMessages.id, row.id))
    );
    assert.deepEqual(seen, []);
    await assert.rejects(
      withOrganisation(b.org.id, () =>
        db.insert(emailMessages).values({
          organisationId: a.org.id,
          entityId: a.main.id,
          kind: 'test',
          recipients: ['x@example.org'],
          subject: 'S',
          body: 'B',
          status: 'sent'
        })
      )
    );
  });
});

describe('keeping the log honest', () => {
  it('refuses to rewrite an email, or settle it twice', async () => {
    const w = await world();
    await send(w, w.main.id);
    const [row] = await rowsOf(w.org.id);
    await assert.rejects(
      withOrganisation(w.org.id, () =>
        db
          .update(emailMessages)
          .set({ subject: 'Something else' })
          .where(eq(emailMessages.id, row.id))
      )
    );
    await assert.rejects(
      settleEmailRecord(w.org.id, row.id, { sent: false, reason: 'x' })
    );
  });

  it('deletes emails past a year, and refuses to delete any sooner', async () => {
    const w = await world();
    await send(w, w.main.id);
    const [young] = await rowsOf(w.org.id);
    // As the owner, outside any organisation: a year-old email, as if sent then.
    const [old] = await db
      .insert(emailMessages)
      .values({
        organisationId: w.org.id,
        entityId: w.main.id,
        kind: 'mention',
        recipients: [w.user.email],
        subject: 'Old',
        body: 'B',
        status: 'sent',
        createdAt: new Date(Date.now() - 366 * 86_400_000)
      })
      .returning();
    assert.equal(await forgetOldEmails(w.org.id), 1);
    assert.deepEqual(
      (await rowsOf(w.org.id)).map((r) => r.id),
      [young.id]
    );
    assert.ok(old.id);
    // Asked to forget as if a year had passed, the database still keeps what
    // is younger than a year.
    const later = new Date(Date.now() + 400 * 86_400_000);
    assert.equal(await forgetOldEmails(w.org.id, later), 0);
    assert.equal((await rowsOf(w.org.id)).length, 1);
  });
});
