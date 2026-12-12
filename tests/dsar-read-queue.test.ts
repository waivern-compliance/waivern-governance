import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { and, eq } from 'drizzle-orm';

import { db, sql as pg } from '@/db/client';
import {
  auditEvents,
  dsrReadJobs,
  dsrReadRuns,
  entities,
  memberships,
  organisations,
  roleAssignments,
  users
} from '@/db/schema';
import { saveProvider } from '@/services/assistant';
import { confirmProviderTerms } from '@/services/assistant-terms';
import { closeRequest, recordRequest } from '@/services/data-subject-requests';
import { READING_UNAVAILABLE, suggestionsFor } from '@/services/dsar-read';
import {
  cancelReading,
  queueReading,
  readingQueueFor,
  recordQueued,
  workReadingQueue
} from '@/services/dsar-read-queue';
import { addRecord, RecordRefused } from '@/services/dsar-records';
import { sweepOrganisation } from '@/services/sweep';

const SYSTEM_ACTOR = {
  actorKind: 'system' as const,
  actorUserId: null,
  actorLabel: 'queue test'
};
const DAY = 86_400_000;

/** A model that finds every "Mr Patel", and can be told to fail. */
let model: Server;
let modelUrl = '';
let calls = 0;
let failing = false;

before(async () => {
  model = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      calls += 1;
      if (failing) {
        response.writeHead(500, { 'content-type': 'application/json' });
        response.end('{}');
        return;
      }
      const turn = (
        JSON.parse(body) as { messages: Array<{ content: string }> }
      ).messages[0].content;
      const findings = turn.includes('Mr Patel')
        ? [
            {
              quote: 'Mr Patel',
              category: 'third_party',
              person: { label: 'Person A', capacity: 'private', para17: null },
              reason: 'A neighbour.'
            }
          ]
        : [];
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify({
          content: [{ type: 'text', text: JSON.stringify({ findings }) }]
        })
      );
    });
  });
  await new Promise<void>((resolve) => model.listen(0, '127.0.0.1', resolve));
  const address = model.address();
  modelUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/v1/messages`;
});

after(async () => {
  await new Promise<void>((resolve) => model.close(() => resolve()));
  await pg.end();
});

async function member(organisationId: string) {
  const [user] = await db
    .insert(users)
    .values({ email: `handler-${crypto.randomUUID().slice(0, 8)}@example.com` })
    .returning();
  const [membership] = await db
    .insert(memberships)
    .values({ organisationId, userId: user.id, isActive: true })
    .returning();
  await db.insert(roleAssignments).values({
    membershipId: membership.id,
    role: 'privacy_analyst',
    scope: 'organisation'
  });
  return {
    user,
    membership,
    actor: {
      actorKind: 'user' as const,
      actorUserId: user.id,
      actorLabel: user.email
    }
  };
}

async function world(opts: { reading?: boolean; records?: number } = {}) {
  const [org] = await db
    .insert(organisations)
    .values({
      name: 'Queue',
      slug: `queue-${crypto.randomUUID().slice(0, 8)}`
    })
    .returning();
  const [entity] = await db
    .insert(entities)
    .values({
      organisationId: org.id,
      name: 'The Council',
      isDefault: true,
      dataProtectionLaw: 'uk'
    })
    .returning();
  const request = await recordRequest({
    organisationId: org.id,
    entityId: entity.id,
    rights: ['access'],
    jurisdiction: 'uk',
    channel: 'email',
    receivedAt: new Date(Date.now() - 2 * DAY),
    description: 'Everything you hold about me',
    requesterName: 'Jane Jones',
    requesterContact: 'jane.jones@example.test',
    actor: SYSTEM_ACTOR
  });
  const records = [];
  for (let i = 0; i < (opts.records ?? 2); i++) {
    const {
      records: [record]
    } = await addRecord({
      organisationId: org.id,
      requestId: request.id,
      filename: `note-${i}.txt`,
      contentType: 'text/plain',
      content: Buffer.from(
        `Note ${i}: Mr Patel (raj.patel${i}@example.test) called about Jane Jones.\n`
      ),
      actor: SYSTEM_ACTOR
    });
    records.push(record);
  }
  // A scan with no text is not queued: there is nothing to read.
  await addRecord({
    organisationId: org.id,
    requestId: request.id,
    filename: 'scan.png',
    contentType: 'image/png',
    content: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    actor: SYSTEM_ACTOR
  }).catch(() => null);
  if (opts.reading !== false) {
    await saveProvider({
      organisationId: org.id,
      kind: 'anthropic',
      baseUrl: modelUrl,
      model: 'test-model',
      surfaces: [],
      apiKey: 'not-a-real-key',
      isActive: true,
      actor: SYSTEM_ACTOR
    });
    await confirmProviderTerms({
      organisationId: org.id,
      terms: {
        hosting: 'own_infrastructure',
        retentionPeriod: 'none',
        noTraining: true,
        processingLocation: 'uk',
        processingPlace: 'Test'
      },
      actor: SYSTEM_ACTOR
    });
    await saveProvider({
      organisationId: org.id,
      kind: 'anthropic',
      baseUrl: modelUrl,
      model: 'test-model',
      surfaces: ['dsar_redaction'],
      isActive: true,
      actor: SYSTEM_ACTOR
    });
  }
  const handler = await member(org.id);
  return { org, entity, request, records, handler };
}

const jobsOf = (requestId: string) =>
  db.select().from(dsrReadJobs).where(eq(dsrReadJobs.requestId, requestId));

describe('reading every record in the background', () => {
  it('queues each record with text once, and reads them on behalf of who asked', async () => {
    const { org, request, records, handler } = await world();
    const { queued } = await queueReading({
      organisationId: org.id,
      requestId: request.id,
      withModel: true,
      actor: handler.actor
    });
    assert.equal(queued, 2);
    // Asking again while they wait queues nothing more.
    assert.equal(
      (
        await queueReading({
          organisationId: org.id,
          requestId: request.id,
          withModel: true,
          actor: handler.actor
        })
      ).queued,
      0
    );
    assert.equal(await recordQueued(org.id, records[0].id), 'queued');

    const done = await workReadingQueue(org.id, { budgetMs: 60_000 });
    assert.deepEqual(done, { read: 2, failed: 0 });

    const runs = await db
      .select()
      .from(dsrReadRuns)
      .where(eq(dsrReadRuns.requestId, request.id));
    assert.equal(runs.length, 2);
    assert.ok(runs.every((r) => r.requestedBy === handler.user.id));
    const found = await suggestionsFor(
      db,
      records.map((r) => r.id)
    );
    assert.ok(found.some((s) => s.origin === 'model'));
    assert.equal(await recordQueued(org.id, records[0].id), null);

    const queue = await readingQueueFor(org.id, request.id);
    assert.deepEqual(
      { queued: queue.queued, running: queue.running, done: queue.done },
      { queued: 0, running: 0, done: 2 }
    );

    // Read by this model with these instructions: not queued again.
    assert.equal(
      (
        await queueReading({
          organisationId: org.id,
          requestId: request.id,
          withModel: true,
          actor: handler.actor
        })
      ).queued,
      0
    );
    // Searching by pattern is its own way of reading, already done with the model.
    assert.equal(
      (
        await queueReading({
          organisationId: org.id,
          requestId: request.id,
          withModel: false,
          actor: handler.actor
        })
      ).queued,
      0
    );

    const [event] = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.organisationId, org.id),
          eq(auditEvents.action, 'dsr_record.reading_queued')
        )
      );
    assert.equal(event.actorUserId, handler.user.id);
    assert.ok(!JSON.stringify(event.after).includes('Patel'));
  });

  it('queues each record once when asked twice at the same moment', async () => {
    const { org, request, handler } = await world();
    const ask = () =>
      queueReading({
        organisationId: org.id,
        requestId: request.id,
        withModel: false,
        actor: handler.actor
      });
    const [a, b] = await Promise.all([ask(), ask()]);
    assert.equal(a.queued + b.queued, 2);
    assert.equal((await jobsOf(request.id)).length, 2);
  });

  it('refuses the model where it is not set up, and still searches by pattern', async () => {
    const { org, request, handler } = await world({ reading: false });
    await assert.rejects(
      queueReading({
        organisationId: org.id,
        requestId: request.id,
        withModel: true,
        actor: handler.actor
      }),
      (e: Error) =>
        e instanceof RecordRefused && e.message === READING_UNAVAILABLE
    );
    const { queued } = await queueReading({
      organisationId: org.id,
      requestId: request.id,
      withModel: false,
      actor: handler.actor
    });
    assert.equal(queued, 2);
    const before = calls;
    assert.deepEqual(await workReadingQueue(org.id, { budgetMs: 60_000 }), {
      read: 2,
      failed: 0
    });
    assert.equal(calls, before, 'nothing was sent to a model');
  });

  it('keeps a failed reading with its reason, and lets it be asked for again', async () => {
    const { org, request, handler } = await world({ records: 1 });
    await queueReading({
      organisationId: org.id,
      requestId: request.id,
      withModel: true,
      actor: handler.actor
    });
    failing = true;
    try {
      await workReadingQueue(org.id, { budgetMs: 60_000 });
    } finally {
      failing = false;
    }
    // The model failing is the run's failure: the job itself finished.
    const [run] = await db
      .select()
      .from(dsrReadRuns)
      .where(eq(dsrReadRuns.requestId, request.id));
    assert.ok(run.failure);
    // A failed model reading does not count as read, so it can be queued again.
    assert.equal(
      (
        await queueReading({
          organisationId: org.id,
          requestId: request.id,
          withModel: true,
          actor: handler.actor
        })
      ).queued,
      1
    );
    assert.deepEqual(await workReadingQueue(org.id, { budgetMs: 60_000 }), {
      read: 1,
      failed: 0
    });
  });

  it('does not read for somebody who can no longer handle the request', async () => {
    const { org, request, handler } = await world({ records: 1 });
    await queueReading({
      organisationId: org.id,
      requestId: request.id,
      withModel: false,
      actor: handler.actor
    });
    await db
      .update(memberships)
      .set({ isActive: false })
      .where(eq(memberships.id, handler.membership.id));
    assert.deepEqual(await workReadingQueue(org.id, { budgetMs: 60_000 }), {
      read: 0,
      failed: 1
    });
    const queue = await readingQueueFor(org.id, request.id);
    assert.equal(queue.failed.length, 1);
    assert.match(queue.failed[0].failure, /can no longer handle/);
    assert.equal(
      (
        await db
          .select()
          .from(dsrReadRuns)
          .where(eq(dsrReadRuns.requestId, request.id))
      ).length,
      0
    );
  });

  it('takes back a reading abandoned part way, and gives up after three tries', async () => {
    const { org, request, handler } = await world({ records: 1 });
    await queueReading({
      organisationId: org.id,
      requestId: request.id,
      withModel: false,
      actor: handler.actor
    });
    const [job] = await jobsOf(request.id);
    // Claimed by a worker that never came back.
    await db
      .update(dsrReadJobs)
      .set({
        status: 'running',
        attempts: 1,
        startedAt: new Date(Date.now() - 60 * 60_000)
      })
      .where(eq(dsrReadJobs.id, job.id));
    assert.deepEqual(await workReadingQueue(org.id, { budgetMs: 60_000 }), {
      read: 1,
      failed: 0
    });

    const second = await world({ records: 1 });
    await queueReading({
      organisationId: second.org.id,
      requestId: second.request.id,
      withModel: false,
      actor: second.handler.actor
    });
    const [stuck] = await jobsOf(second.request.id);
    await db
      .update(dsrReadJobs)
      .set({
        status: 'running',
        attempts: 3,
        startedAt: new Date(Date.now() - 60 * 60_000)
      })
      .where(eq(dsrReadJobs.id, stuck.id));
    assert.deepEqual(
      await workReadingQueue(second.org.id, { budgetMs: 60_000 }),
      { read: 0, failed: 1 }
    );
    const [given] = await jobsOf(second.request.id);
    assert.equal(given.status, 'failed');
    assert.match(given.failure ?? '', /three times/);
  });

  it('stops what has not started, and refuses once the request is closed', async () => {
    const { org, request, handler } = await world();
    await queueReading({
      organisationId: org.id,
      requestId: request.id,
      withModel: false,
      actor: handler.actor
    });
    assert.deepEqual(
      await cancelReading({
        organisationId: org.id,
        requestId: request.id,
        actor: handler.actor
      }),
      { cancelled: 2 }
    );
    assert.deepEqual(await workReadingQueue(org.id, { budgetMs: 60_000 }), {
      read: 0,
      failed: 0
    });

    await queueReading({
      organisationId: org.id,
      requestId: request.id,
      withModel: false,
      actor: handler.actor
    });
    await closeRequest({
      organisationId: org.id,
      requestId: request.id,
      rationale: 'Withdrawn by the requester.',
      withdrawn: true,
      actor: SYSTEM_ACTOR
    });
    assert.deepEqual(await workReadingQueue(org.id, { budgetMs: 60_000 }), {
      read: 0,
      failed: 2
    });
    await assert.rejects(
      queueReading({
        organisationId: org.id,
        requestId: request.id,
        withModel: false,
        actor: handler.actor
      }),
      /closed/
    );
  });

  it('is worked by the sweep', async () => {
    const { org, request, handler } = await world();
    await queueReading({
      organisationId: org.id,
      requestId: request.id,
      withModel: false,
      actor: handler.actor
    });
    const result = await sweepOrganisation(org.id);
    assert.equal(result.recordsRead, 2);
    assert.equal(result.recordsNotRead, 0);
  });
});
