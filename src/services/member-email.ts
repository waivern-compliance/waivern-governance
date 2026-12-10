import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm';

import { db, withOrganisation } from '@/db/client';
import {
  memberships,
  notifications,
  organisations,
  riskAppetites,
  roleAssignments,
  tasks,
  userEmailPreferences,
  users
} from '@/db/schema';
import { appRole } from '@/db/schema/enums';
import {
  ALERTS,
  CHOOSABLE_KINDS,
  isAlertKind,
  wantsAlert,
  type AlertChoices,
  type AlertKind
} from '@/lib/email/alerts';
import {
  entityAllowsEmail,
  entityAuthorisationRequired,
  memberEmail,
  memberEmailConfig,
  STALE_AFTER_HOURS,
  type MemberNotice
} from '@/lib/email/member';
import { sendEmail, type EmailConfig } from '@/lib/email/resend';
import { log } from '@/lib/log';
import { pathFor } from '@/lib/records';
import { isUndeliverable } from '@/lib/trial-rules';

import { authorisedEntityIds } from './entity-email';

/**
 * Hands recorded notifications (`notification`) to email, for the people who
 * asked for them. Run by the sweep, after the governance work.
 *
 * Where member email is not switched on, nothing is read or marked: the
 * notifications stay the record they always were. Where it is, each one is
 * dealt with once and its `outcome` says what happened — how many people were
 * emailed, or why nobody was. Where Waivern runs the service, that includes
 * its legal entity not being authorised for email: the check is here, where
 * every notice passes, so nothing that queues one can get round it. A send
 * that fails is left to be tried again on the next sweep, until it is too old
 * to be worth sending.
 */

const BATCH = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLES = new Set<string>(appRole.enumValues);

type Recipient = { userId: string; email: string; optedIn: boolean };

/**
 * Who a notification is for. It names a person by user id or email address,
 * or a role — everybody holding it over the task's legal entity. Several roles
 * may be named, as "owner|privacy_admin": somebody holding more than one is
 * still one recipient. Only active
 * members of the organisation count; a bare address with no account (an
 * outside contributor) cannot have opted in, so is never emailed from here.
 */
async function recipientsOf(
  organisationId: string,
  recipient: string,
  entityId: string | null
): Promise<Recipient[]> {
  const base = db
    .selectDistinct({
      userId: users.id,
      email: users.email,
      optedIn: users.emailNotifications
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId));
  const active = and(
    eq(memberships.organisationId, organisationId),
    eq(memberships.isActive, true)
  );

  if (UUID.test(recipient))
    return base.where(and(active, eq(users.id, recipient)));
  if (recipient.includes('@'))
    return base.where(
      and(active, eq(users.email, recipient.trim().toLowerCase()))
    );
  const roles = recipient.split('|');
  if (roles.every((r) => ROLES.has(r))) {
    return base
      .innerJoin(
        roleAssignments,
        eq(roleAssignments.membershipId, memberships.id)
      )
      .where(
        and(
          active,
          inArray(
            roleAssignments.role,
            roles as Array<(typeof appRole.enumValues)[number]>
          ),
          entityId
            ? or(
                eq(roleAssignments.scope, 'organisation'),
                eq(roleAssignments.entityId, entityId)
              )
            : eq(roleAssignments.scope, 'organisation')
        )
      );
  }
  return [];
}

/** The alert choices of these people, by person: only the kinds they changed. */
async function choicesOf(
  userIds: string[]
): Promise<Map<string, AlertChoices>> {
  const byUser = new Map<string, AlertChoices>();
  if (userIds.length === 0) return byUser;
  const rows = await db
    .select({
      userId: userEmailPreferences.userId,
      kind: userEmailPreferences.kind,
      enabled: userEmailPreferences.enabled
    })
    .from(userEmailPreferences)
    .where(inArray(userEmailPreferences.userId, userIds));
  for (const r of rows) {
    if (!isAlertKind(r.kind)) continue;
    byUser.set(r.userId, { ...byUser.get(r.userId), [r.kind]: r.enabled });
  }
  return byUser;
}

/**
 * Who holds a task's role but may not do it, so is not emailed about it: the
 * author of a proposed risk appetite, who may not sign off their own. The
 * task names the role, because the role is who decides; the author is still
 * one of its holders.
 */
async function barredFrom(
  task: { type: string; subjectId: string } | null
): Promise<ReadonlySet<string>> {
  if (task?.type !== 'appetite_approval') return new Set();
  const [proposal] = await db
    .select({ by: riskAppetites.proposedByUserId })
    .from(riskAppetites)
    .where(eq(riskAppetites.id, task.subjectId));
  return new Set(proposal?.by ? [proposal.by] : []);
}

type Planned = {
  id: string;
  /** Set when it needs no sending: why. */
  outcome?: string;
  /** The legal entity it is about, for the log of emails sent. */
  entityId?: string | null;
  emails?: Array<{ to: string; message: ReturnType<typeof memberEmail> }>;
};

/** Where a notification's link goes: its task's record, else what its body names. */
function pathOf(
  body: string,
  task: { subjectType: string; subjectId: string } | null
): string {
  if (task) return pathFor(task.subjectType, task.subjectId) ?? '/app/tasks';
  const last = body.trim().split('\n').at(-1)?.trim() ?? '';
  return last.startsWith('/app') ? last : '/app/tasks';
}

export type DeliveryResult = {
  emailed: number;
  dealtWith: number;
  failed: number;
};

export async function deliverNotifications(
  organisationId: string,
  options: {
    config?: EmailConfig | null;
    fetch?: typeof fetch;
    now?: Date;
    /** Whether each legal entity must be authorised for email first. */
    entityAuthorisation?: boolean;
  } = {}
): Promise<DeliveryResult> {
  const config =
    options.config === undefined ? memberEmailConfig() : options.config;
  const requireAuthorisation =
    options.entityAuthorisation ?? entityAuthorisationRequired();
  const result: DeliveryResult = { emailed: 0, dealtWith: 0, failed: 0 };
  if (!config) return result;
  const now = options.now ?? new Date();
  const staleBefore = new Date(now.getTime() - STALE_AFTER_HOURS * 3600_000);

  // Read and plan inside the organisation; send outside it, so a slow mail
  // service never holds a database transaction open.
  const planned = await withOrganisation(organisationId, async () => {
    const [org] = await db
      .select({ name: organisations.name })
      .from(organisations)
      .where(eq(organisations.id, organisationId));
    const pending = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.organisationId, organisationId),
          isNull(notifications.sentAt)
        )
      )
      .orderBy(asc(notifications.createdAt))
      .limit(BATCH);
    const taskIds = pending
      .map((n) => n.taskId)
      .filter((id): id is string => Boolean(id));
    const taskRows = taskIds.length
      ? await db
          .select({
            id: tasks.id,
            entityId: tasks.entityId,
            type: tasks.type,
            title: tasks.title,
            dueAt: tasks.dueAt,
            subjectType: tasks.subjectType,
            subjectId: tasks.subjectId
          })
          .from(tasks)
          .where(inArray(tasks.id, taskIds))
      : [];
    const taskById = new Map(taskRows.map((t) => [t.id, t]));
    const authorised = requireAuthorisation
      ? await authorisedEntityIds(organisationId)
      : null;

    const plans: Planned[] = [];
    for (const n of pending) {
      if (!isAlertKind(n.kind)) {
        plans.push({ id: n.id, outcome: 'not emailed: not an alert kind' });
        continue;
      }
      if (n.createdAt < staleBefore) {
        plans.push({
          id: n.id,
          outcome: `not emailed: older than ${STALE_AFTER_HOURS} hours`
        });
        continue;
      }
      const task = n.taskId ? (taskById.get(n.taskId) ?? null) : null;
      const entityId = n.entityId ?? task?.entityId ?? null;
      if (!entityAllowsEmail(entityId, authorised)) {
        plans.push({
          id: n.id,
          outcome: 'not emailed: legal entity not authorised for email'
        });
        continue;
      }
      const barred = await barredFrom(task);
      const people = (
        await recipientsOf(organisationId, n.recipient, task?.entityId ?? null)
      ).filter((p) => !barred.has(p.userId));
      // A trial's simulated colleagues are told in the app only.
      const optedIn = people.filter(
        (p) => p.optedIn && !isUndeliverable(p.email)
      );
      const choices = await choicesOf(optedIn.map((p) => p.userId));
      const wanting = optedIn.filter((p) =>
        wantsAlert(choices.get(p.userId) ?? {}, n.kind as AlertKind, task?.type)
      );
      if (wanting.length === 0) {
        plans.push({
          id: n.id,
          outcome:
            people.length === 0
              ? 'not emailed: nobody to send to'
              : optedIn.length === 0
                ? 'not emailed: nobody asked for email'
                : 'not emailed: everybody turned this kind of alert off'
        });
        continue;
      }
      const notice: MemberNotice = {
        kind: n.kind,
        subject: n.subject,
        organisationName: org?.name ?? 'your organisation',
        task: task ? { title: task.title, dueAt: task.dueAt } : null,
        path: pathOf(n.body, task)
      };
      const message = memberEmail(notice);
      plans.push({
        id: n.id,
        entityId,
        emails: wanting.map((p) => ({ to: p.email, message }))
      });
    }
    return plans;
  });

  const outcomes: Array<{ id: string; outcome: string }> = [];
  for (const plan of planned) {
    if (plan.outcome) {
      outcomes.push({ id: plan.id, outcome: plan.outcome });
      continue;
    }
    let sent = 0;
    let failed = 0;
    // One email per person, so nobody sees who else was told.
    for (const e of plan.emails ?? []) {
      const outcome = await sendEmail(
        { ...e.message, to: [e.to] },
        {
          config,
          fetch: options.fetch,
          record: { organisationId, entityId: plan.entityId ?? null }
        }
      );
      if (outcome.sent) sent += 1;
      else failed += 1;
    }
    result.emailed += sent;
    result.failed += failed;
    // Nobody reached: leave it to be tried again. Anybody reached: done, so a
    // retry never emails the same person twice.
    if (sent > 0)
      outcomes.push({
        id: plan.id,
        outcome: `emailed ${sent}${failed ? `, ${failed} failed` : ''}`
      });
  }

  if (outcomes.length > 0) {
    await withOrganisation(organisationId, async () => {
      for (const o of outcomes) {
        await db
          .update(notifications)
          .set({ sentAt: now, outcome: o.outcome })
          .where(
            and(
              eq(notifications.id, o.id),
              eq(notifications.organisationId, organisationId)
            )
          );
      }
    });
  }
  result.dealtWith = outcomes.length;
  if (result.emailed || result.failed) {
    log('info', 'member_email.delivered', {
      emailed: result.emailed,
      failed: result.failed,
      dealtWith: result.dealtWith
    });
  }
  return result;
}

/** A person's own choice about alert and action emails. Theirs alone, so it is not tenant-scoped. */
export async function setEmailNotifications(userId: string, on: boolean) {
  await db
    .update(users)
    .set({ emailNotifications: on, emailNotificationsChangedAt: new Date() })
    .where(eq(users.id, userId));
}

/** Read back a person's choice, for their profile page. */
export async function emailNotificationsFor(userId: string) {
  const [row] = await db
    .select({
      on: users.emailNotifications,
      changedAt: users.emailNotificationsChangedAt
    })
    .from(users)
    .where(eq(users.id, userId));
  return row ?? { on: false, changedAt: null };
}

/**
 * A person's choices about each kind of alert. Only a choice that differs from
 * the kind's default is kept, so a person who never changed one follows the
 * default if it is ever changed. Locked kinds are not theirs to set, and are
 * ignored if sent.
 */
export async function setAlertChoices(
  userId: string,
  chosen: ReadonlySet<AlertKind>
) {
  const now = new Date();
  await db.transaction(async (tx) => {
    for (const kind of CHOOSABLE_KINDS) {
      const enabled = chosen.has(kind);
      if (enabled === ALERTS[kind].byDefault) {
        await tx
          .delete(userEmailPreferences)
          .where(
            and(
              eq(userEmailPreferences.userId, userId),
              eq(userEmailPreferences.kind, kind)
            )
          );
        continue;
      }
      await tx
        .insert(userEmailPreferences)
        .values({ userId, kind, enabled, changedAt: now })
        .onConflictDoUpdate({
          target: [userEmailPreferences.userId, userEmailPreferences.kind],
          set: { enabled, changedAt: now }
        });
    }
  });
}

/** A person's choices about each kind of alert, for their profile page. */
export async function alertChoicesFor(userId: string): Promise<AlertChoices> {
  return (await choicesOf([userId])).get(userId) ?? {};
}
