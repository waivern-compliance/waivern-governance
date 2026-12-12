import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  lt,
  notInArray,
  or,
  sql
} from 'drizzle-orm';

import { db, withOrganisation } from '@/db/client';
import {
  dsrReadJobs,
  dsrReadRuns,
  dsrRecords,
  memberships,
  roleAssignments
} from '@/db/schema';
import { appendAuditEvent } from '@/lib/audit';
import { DSAR_PROMPT_VERSION } from '@/lib/dsar/prompt';
import { log } from '@/lib/log';
import { can, type Grant } from '@/lib/rbac';

import { providerFor } from './assistant';
import { READING_UNAVAILABLE, readRecord } from './dsar-read';
import { openRequest, RecordRefused } from './dsar-records';
import type { Actor } from './templates';
import { refuseDuringTrial, TrialRestricted } from './trial-guard';

/**
 * Reading every record of a request, off the request path (issue #117,
 * section 4.2).
 *
 * Asking queues one job per record that has text and has not been read this
 * way already. The server works the queue once the handler has their answer,
 * and the sweep works whatever a restart or a crash left. Each job is read
 * by `readRecord`, exactly as if the handler had asked for that record alone,
 * on behalf of the person who asked, whose permission is checked again when
 * the job is worked.
 */

/**
 * A job claimed this long ago and not finished was abandoned: a restart or a
 * crash. Well beyond the longest `readRecord` takes (its model budget), so a
 * job still being read is never taken by a second worker.
 */
const STALE_AFTER_MS = 15 * 60_000;
/** Tries before a job that keeps failing unexpectedly is given up. */
const MAX_ATTEMPTS = 3;

const GAVE_UP =
  'Reading this record stopped without finishing three times. Read it on its own from the record, or review it by hand.';
const NO_LONGER_PERMITTED =
  'The person who asked for it to be read can no longer handle this request.';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Records of the request with text that this way of reading has not read yet. */
async function unreadRecords(tx: Tx, requestId: string, model: string | null) {
  const records = await tx
    .select({ id: dsrRecords.id, textSha256: dsrRecords.textSha256 })
    .from(dsrRecords)
    .where(
      and(
        eq(dsrRecords.requestId, requestId),
        eq(dsrRecords.textStatus, 'read'),
        isNotNull(dsrRecords.textSha256)
      )
    )
    .orderBy(asc(dsrRecords.createdAt));
  if (records.length === 0) return [];

  const runs = await tx
    .select({
      recordId: dsrReadRuns.recordId,
      textSha256: dsrReadRuns.textSha256,
      model: dsrReadRuns.model,
      promptVersion: dsrReadRuns.promptVersion,
      failure: dsrReadRuns.failure
    })
    .from(dsrReadRuns)
    .where(eq(dsrReadRuns.requestId, requestId));
  // The same tests `readRecord` refuses on, so nothing queued is refused.
  const read = new Set(
    runs
      .filter((r) =>
        model === null
          ? true
          : r.model === model &&
            r.promptVersion === DSAR_PROMPT_VERSION &&
            !r.failure
      )
      .map((r) => `${r.recordId}:${r.textSha256}`)
  );

  const open = await tx
    .select({ recordId: dsrReadJobs.recordId })
    .from(dsrReadJobs)
    .where(
      and(
        eq(dsrReadJobs.requestId, requestId),
        eq(dsrReadJobs.withModel, model !== null),
        inArray(dsrReadJobs.status, ['queued', 'running'])
      )
    );
  const waiting = new Set(open.map((j) => j.recordId));

  return records.filter(
    (r) => !read.has(`${r.id}:${r.textSha256}`) && !waiting.has(r.id)
  );
}

/**
 * Queue every record of a request that has not been read this way. With the
 * model, refused where the organisation has not set it up for this, as
 * reading one record is.
 */
export async function queueReading(input: {
  organisationId: string;
  requestId: string;
  withModel: boolean;
  actor: Actor;
}) {
  // Sending records to a model is reaching outside, which a trial may not do.
  if (input.withModel)
    await refuseDuringTrial(input.organisationId, 'contact.outside');
  const configured = input.withModel
    ? await providerFor(input.organisationId)
    : null;
  if (input.withModel && !configured?.surfaces.includes('dsar_redaction'))
    throw new RecordRefused(READING_UNAVAILABLE);

  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const request = await openRequest(
        tx,
        input.organisationId,
        input.requestId
      );
      const due = await unreadRecords(
        tx,
        request.id,
        configured ? configured.config.model : null
      );
      // Two asks at once both find the same records unread; the open-job
      // index keeps one job for each, and the other ask queues nothing.
      const queued =
        due.length > 0
          ? await tx
              .insert(dsrReadJobs)
              .values(
                due.map((r) => ({
                  organisationId: input.organisationId,
                  requestId: request.id,
                  recordId: r.id,
                  withModel: input.withModel,
                  requestedBy: input.actor.actorUserId ?? null,
                  requestedByLabel: input.actor.actorLabel
                }))
              )
              .onConflictDoNothing()
              .returning({ recordId: dsrReadJobs.recordId })
          : [];
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_record.reading_queued',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        after: {
          records: queued.map((r) => r.recordId),
          withModel: input.withModel,
          model: configured?.config.model ?? null,
          promptVersion: input.withModel ? DSAR_PROMPT_VERSION : null
        }
      });
      return { queued: queued.length };
    })
  );
}

/** Stop the request's records that have not started being read. */
export async function cancelReading(input: {
  organisationId: string;
  requestId: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const request = await openRequest(
        tx,
        input.organisationId,
        input.requestId
      );
      const cancelled = await tx
        .update(dsrReadJobs)
        .set({ status: 'cancelled', finishedAt: new Date() })
        .where(
          and(
            eq(dsrReadJobs.requestId, request.id),
            eq(dsrReadJobs.organisationId, input.organisationId),
            eq(dsrReadJobs.status, 'queued')
          )
        )
        .returning({ id: dsrReadJobs.id, recordId: dsrReadJobs.recordId });
      if (cancelled.length > 0)
        await appendAuditEvent(tx, {
          ...input.actor,
          organisationId: input.organisationId,
          entityId: request.entityId,
          action: 'dsr_record.reading_cancelled',
          subjectType: 'data_subject_request',
          subjectId: request.id,
          after: { records: cancelled.map((j) => j.recordId) }
        });
      return { cancelled: cancelled.length };
    })
  );
}

/** Whether a person still holds `dsr.handle` on the request's entity. */
async function stillHandles(
  organisationId: string,
  userId: string | null,
  entityId: string
) {
  if (!userId) return false;
  const roles = await withOrganisation(organisationId, () =>
    db
      .select({
        role: roleAssignments.role,
        scope: roleAssignments.scope,
        entityId: roleAssignments.entityId
      })
      .from(roleAssignments)
      .innerJoin(memberships, eq(memberships.id, roleAssignments.membershipId))
      .where(
        and(
          eq(memberships.organisationId, organisationId),
          eq(memberships.userId, userId),
          eq(memberships.isActive, true)
        )
      )
  );
  const grants: Grant[] = roles.map((r) =>
    r.scope === 'entity' && r.entityId
      ? { role: r.role, scope: 'entity', entityId: r.entityId }
      : { role: r.role, scope: 'organisation' }
  );
  return can(grants, 'dsr.handle', entityId);
}

/**
 * Take the oldest job waiting, or one abandoned, so no other worker takes it.
 * Jobs in `passed` failed unexpectedly in this pass and are left for the next.
 */
async function claim(organisationId: string, passed: readonly string[]) {
  return withOrganisation(organisationId, () =>
    db.transaction(async (tx) => {
      const [job] = await tx
        .select()
        .from(dsrReadJobs)
        .where(
          and(
            eq(dsrReadJobs.organisationId, organisationId),
            passed.length ? notInArray(dsrReadJobs.id, [...passed]) : undefined,
            or(
              eq(dsrReadJobs.status, 'queued'),
              and(
                eq(dsrReadJobs.status, 'running'),
                lt(dsrReadJobs.startedAt, new Date(Date.now() - STALE_AFTER_MS))
              )
            )
          )
        )
        .orderBy(asc(dsrReadJobs.createdAt))
        .limit(1)
        .for('update', { skipLocked: true });
      if (!job) return null;
      if (job.attempts >= MAX_ATTEMPTS) {
        await tx
          .update(dsrReadJobs)
          .set({ status: 'failed', failure: GAVE_UP, finishedAt: new Date() })
          .where(eq(dsrReadJobs.id, job.id));
        return { ...job, status: 'failed' as const };
      }
      const [running] = await tx
        .update(dsrReadJobs)
        .set({
          status: 'running',
          startedAt: new Date(),
          attempts: sql`${dsrReadJobs.attempts} + 1`
        })
        .where(eq(dsrReadJobs.id, job.id))
        .returning();
      return running;
    })
  );
}

async function finish(
  organisationId: string,
  jobId: string,
  outcome:
    | { status: 'done'; runId: string | null }
    | { status: 'failed'; failure: string }
    | { status: 'queued' }
) {
  await withOrganisation(organisationId, () =>
    db
      .update(dsrReadJobs)
      .set(
        outcome.status === 'done'
          ? { status: 'done', runId: outcome.runId, finishedAt: new Date() }
          : outcome.status === 'failed'
            ? {
                status: 'failed',
                failure: outcome.failure,
                finishedAt: new Date()
              }
            : { status: 'queued', startedAt: null }
      )
      .where(eq(dsrReadJobs.id, jobId))
  );
}

/** Refusals meaning the record needs no reading this way after all. */
const ALREADY_READ = /has already been (read|searched)/;

/**
 * Work an organisation's queue until it is empty or `budgetMs` has passed.
 * A job is only started inside the budget; one started runs to its end,
 * which `readRecord` itself bounds.
 */
export async function workReadingQueue(
  organisationId: string,
  opts: { budgetMs: number }
): Promise<{ read: number; failed: number }> {
  const done = { read: 0, failed: 0 };
  const until = Date.now() + opts.budgetMs;
  // A job that failed unexpectedly is not tried again in the same pass: a
  // model that is briefly down would use up every attempt in seconds.
  const passed: string[] = [];
  while (Date.now() < until) {
    const job = await claim(organisationId, passed);
    if (!job) break;
    if (job.status === 'failed') {
      done.failed += 1;
      continue;
    }

    const [record] = await withOrganisation(organisationId, () =>
      db
        .select({ requestId: dsrRecords.requestId })
        .from(dsrRecords)
        .where(eq(dsrRecords.id, job.recordId))
    );
    const request = record
      ? await withOrganisation(organisationId, () =>
          db.transaction((tx) =>
            openRequest(tx, organisationId, record.requestId).catch(() => null)
          )
        )
      : null;
    if (!request) {
      await finish(organisationId, job.id, {
        status: 'failed',
        failure: 'The request was closed before this record was read.'
      });
      done.failed += 1;
      continue;
    }
    if (
      !(await stillHandles(organisationId, job.requestedBy, request.entityId))
    ) {
      await finish(organisationId, job.id, {
        status: 'failed',
        failure: NO_LONGER_PERMITTED
      });
      done.failed += 1;
      continue;
    }

    try {
      const { run } = await readRecord({
        organisationId,
        recordId: job.recordId,
        withModel: job.withModel,
        actor: {
          actorKind: 'user',
          actorUserId: job.requestedBy,
          actorLabel: job.requestedByLabel
        }
      });
      await finish(organisationId, job.id, { status: 'done', runId: run.id });
      done.read += 1;
    } catch (error) {
      if (error instanceof RecordRefused && ALREADY_READ.test(error.message)) {
        await finish(organisationId, job.id, { status: 'done', runId: null });
        done.read += 1;
      } else if (
        error instanceof RecordRefused ||
        error instanceof TrialRestricted
      ) {
        await finish(organisationId, job.id, {
          status: 'failed',
          failure: error.message
        });
        done.failed += 1;
      } else {
        // Unexpected: tried again by the next worker, up to the limit.
        passed.push(job.id);
        log('warn', 'dsar.read_job_failed', {
          job: job.id,
          attempts: job.attempts,
          error: error instanceof Error ? error.name : 'unknown'
        });
        await finish(
          organisationId,
          job.id,
          job.attempts >= MAX_ATTEMPTS
            ? { status: 'failed', failure: GAVE_UP }
            : { status: 'queued' }
        );
        if (job.attempts >= MAX_ATTEMPTS) done.failed += 1;
      }
    }
  }
  return done;
}

/** One worker per organisation in this process: a second ask joins the first. */
const working = new Map<string, Promise<unknown>>();

/**
 * Start working an organisation's queue in the background, unless this
 * process already is. Called after the response, so the handler is not kept
 * waiting; anything left is worked by the next sweep.
 */
export async function startReadingQueue(organisationId: string) {
  const running = working.get(organisationId);
  if (running) return running;
  const work = workReadingQueue(organisationId, { budgetMs: 30 * 60_000 })
    .catch((error: unknown) =>
      log('warn', 'dsar.read_queue_stopped', {
        error: error instanceof Error ? error.name : 'unknown'
      })
    )
    .finally(() => working.delete(organisationId));
  working.set(organisationId, work);
  return work;
}

export type ReadingQueue = {
  queued: number;
  running: number;
  done: number;
  failed: Array<{
    jobId: string;
    recordId: string;
    filename: string;
    withModel: boolean;
    failure: string;
  }>;
};

/**
 * Where reading the request's records has got: what is waiting, what is
 * being read, and what could not be read and why. Failures that a later job
 * for the same record has since put right are not shown.
 */
export async function readingQueueFor(
  organisationId: string,
  requestId: string
): Promise<ReadingQueue> {
  const jobs = await withOrganisation(organisationId, () =>
    db
      .select({
        id: dsrReadJobs.id,
        recordId: dsrReadJobs.recordId,
        withModel: dsrReadJobs.withModel,
        status: dsrReadJobs.status,
        failure: dsrReadJobs.failure,
        filename: dsrRecords.filename
      })
      .from(dsrReadJobs)
      .innerJoin(dsrRecords, eq(dsrRecords.id, dsrReadJobs.recordId))
      .where(
        and(
          eq(dsrReadJobs.requestId, requestId),
          eq(dsrReadJobs.organisationId, organisationId)
        )
      )
      .orderBy(asc(dsrReadJobs.createdAt))
  );
  // The latest job for each record and mode is where it stands.
  const latest = new Map<string, (typeof jobs)[number]>();
  for (const j of jobs) latest.set(`${j.recordId}:${j.withModel}`, j);
  const current = [...latest.values()];
  return {
    queued: current.filter((j) => j.status === 'queued').length,
    running: current.filter((j) => j.status === 'running').length,
    done: current.filter((j) => j.status === 'done').length,
    failed: current
      .filter((j) => j.status === 'failed')
      .map((j) => ({
        jobId: j.id,
        recordId: j.recordId,
        filename: j.filename,
        withModel: j.withModel,
        failure: j.failure ?? ''
      }))
  };
}

/** Whether a record is waiting to be read, or being read, for the workbench. */
export async function recordQueued(organisationId: string, recordId: string) {
  const [open] = await withOrganisation(organisationId, () =>
    db
      .select({ status: dsrReadJobs.status })
      .from(dsrReadJobs)
      .where(
        and(
          eq(dsrReadJobs.recordId, recordId),
          eq(dsrReadJobs.organisationId, organisationId),
          inArray(dsrReadJobs.status, ['queued', 'running'])
        )
      )
      .limit(1)
  );
  return open?.status ?? null;
}
