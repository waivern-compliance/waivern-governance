import { and, desc, eq, inArray, isNull, lt, type SQL } from 'drizzle-orm';

import { db, withOrganisation } from '@/db/client';
import {
  emailMessages,
  entities,
  type EmailMessage,
  type EmailMessageStatus
} from '@/db/schema';
import { EMAIL_LOG_RETENTION_DAYS, redactBody } from '@/lib/email/log';

/**
 * The emails Govern sent to an organisation's people, for its owners to read
 * (`lib/email/log.ts`).
 *
 * `sendEmail` records each one before it leaves and settles it afterwards, in
 * transactions of their own, so a slow mail service never holds one open.
 * Owners read the emails of the entities they own; only owners across the
 * whole organisation read those about all of it, as they are the ones such
 * emails go to.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Record an email about to be sent, as `sending`. Returns its id. */
export async function openEmailRecord(input: {
  organisationId: string;
  entityId: string | null;
  kind: string;
  recipients: string[];
  subject: string;
  text: string;
  redact?: readonly string[];
}): Promise<string> {
  return withOrganisation(input.organisationId, async () => {
    const [row] = await db
      .insert(emailMessages)
      .values({
        organisationId: input.organisationId,
        entityId: input.entityId,
        kind: input.kind,
        recipients: input.recipients,
        subject: input.subject,
        body: redactBody(input.text, input.redact),
        status: 'sending'
      })
      .returning({ id: emailMessages.id });
    return row.id;
  });
}

/** Record how a send went. Once only: the database refuses a second. */
export async function settleEmailRecord(
  organisationId: string,
  id: string,
  outcome: { sent: true; messageId: string } | { sent: false; reason: string },
  now = new Date()
) {
  await withOrganisation(organisationId, async () => {
    await db
      .update(emailMessages)
      .set(
        outcome.sent
          ? {
              status: 'sent',
              providerMessageId: outcome.messageId,
              settledAt: now
            }
          : { status: 'failed', failure: outcome.reason, settledAt: now }
      )
      .where(
        and(
          eq(emailMessages.id, id),
          eq(emailMessages.organisationId, organisationId)
        )
      );
  });
}

/**
 * Which emails a viewer may read: every one where they own the whole
 * organisation (`entityIds` null), else those about the entities they own.
 */
function readable(organisationId: string, entityIds: readonly string[] | null) {
  const own = eq(emailMessages.organisationId, organisationId);
  if (entityIds === null) return own;
  if (entityIds.length === 0) return undefined;
  return and(own, inArray(emailMessages.entityId, [...entityIds]));
}

export type EmailLogFilter = {
  /** One entity, or "organisation" for the emails about the whole of it. */
  entity?: string;
  status?: EmailMessageStatus;
};

export const EMAIL_LOG_PAGE = 200;

export type EmailLogRow = Pick<
  EmailMessage,
  'id' | 'entityId' | 'kind' | 'recipients' | 'subject' | 'status' | 'createdAt'
> & { entityName: string | null };

/** The emails a viewer may read, newest first. */
export async function emailLog(
  organisationId: string,
  entityIds: readonly string[] | null,
  filter: EmailLogFilter = {}
): Promise<EmailLogRow[]> {
  const scope = readable(organisationId, entityIds);
  if (!scope) return [];
  const where: Array<SQL | undefined> = [scope];
  if (filter.entity === 'organisation')
    where.push(isNull(emailMessages.entityId));
  else if (filter.entity && UUID.test(filter.entity))
    where.push(eq(emailMessages.entityId, filter.entity));
  if (filter.status) where.push(eq(emailMessages.status, filter.status));
  return withOrganisation(organisationId, () =>
    db
      .select({
        id: emailMessages.id,
        entityId: emailMessages.entityId,
        entityName: entities.name,
        kind: emailMessages.kind,
        recipients: emailMessages.recipients,
        subject: emailMessages.subject,
        status: emailMessages.status,
        createdAt: emailMessages.createdAt
      })
      .from(emailMessages)
      .leftJoin(entities, eq(entities.id, emailMessages.entityId))
      .where(and(...where))
      .orderBy(desc(emailMessages.createdAt), desc(emailMessages.id))
      .limit(EMAIL_LOG_PAGE)
  );
}

/** One email, if the viewer may read it; null otherwise, as if there were none. */
export async function emailMessageFor(
  organisationId: string,
  entityIds: readonly string[] | null,
  id: string
): Promise<(EmailMessage & { entityName: string | null }) | null> {
  const scope = readable(organisationId, entityIds);
  if (!scope || !UUID.test(id)) return null;
  const [row] = await withOrganisation(organisationId, () =>
    db
      .select({ message: emailMessages, entityName: entities.name })
      .from(emailMessages)
      .leftJoin(entities, eq(entities.id, emailMessages.entityId))
      .where(and(scope, eq(emailMessages.id, id)))
  );
  return row ? { ...row.message, entityName: row.entityName } : null;
}

/** Delete emails past retention. Run by the sweep. */
export async function forgetOldEmails(
  organisationId: string,
  now = new Date()
): Promise<number> {
  const before = new Date(
    now.getTime() - EMAIL_LOG_RETENTION_DAYS * 86_400_000
  );
  return withOrganisation(organisationId, async () => {
    const removed = await db
      .delete(emailMessages)
      .where(
        and(
          eq(emailMessages.organisationId, organisationId),
          lt(emailMessages.createdAt, before)
        )
      )
      .returning({ id: emailMessages.id });
    return removed.length;
  });
}
