import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid
} from 'drizzle-orm/pg-core';

import { entities, organisations } from './tenancy';

export const EMAIL_MESSAGE_STATUSES = ['sending', 'sent', 'failed'] as const;
export type EmailMessageStatus = (typeof EMAIL_MESSAGE_STATUSES)[number];

/**
 * Every email Govern sends to an organisation's people, as it was sent
 * (`lib/email/resend.ts`), so the organisation's owners can see what went out
 * in its name (`services/email-log.ts`).
 *
 * Written before the email leaves, as `sending`, and settled afterwards as
 * `sent` or `failed`: a send that cannot be recorded is not made. The tenant
 * may settle a row, never rewrite what it says, and may delete only what is
 * past retention (migration guards).
 *
 * Recipients and bodies are personal data, kept for `EMAIL_LOG_RETENTION_DAYS`
 * and then deleted by the sweep. Single-use links are removed from the body
 * before it is stored.
 */
export const emailMessages = pgTable(
  'email_message',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    /**
     * The legal entity it is about. Null for an email about the whole
     * organisation, or about an entity since deleted, which only owners
     * across the organisation see.
     */
    entityId: uuid('entity_id').references(() => entities.id, {
      onDelete: 'cascade'
    }),
    /** What kind of email it is: the tag it was sent with. */
    kind: text('kind').notNull(),
    recipients: text('recipients').array().notNull(),
    subject: text('subject').notNull(),
    /** Plain text, as sent, less any single-use link. */
    body: text('body').notNull(),
    status: text('status').$type<EmailMessageStatus>().notNull(),
    /** Why sending failed, in the mail service's words. */
    failure: text('failure'),
    providerMessageId: text('provider_message_id'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    settledAt: timestamp('settled_at', { withTimezone: true })
  },
  (t) => [
    index('email_message_entity_idx').on(
      t.organisationId,
      t.entityId,
      t.createdAt
    ),
    index('email_message_created_idx').on(t.organisationId, t.createdAt),
    check(
      'email_message_status',
      sql`${t.status} in ('sending', 'sent', 'failed')`
    )
  ]
);

export type EmailMessage = typeof emailMessages.$inferSelect;
