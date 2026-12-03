import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from 'drizzle-orm/pg-core';

import type { BreachClassification } from '@/lib/breach/statutory';
import type { DataProtectionLaw } from '@/lib/dpa2018/applies';
import type { Regime } from '@/lib/dpa2018/part3';

import { jsonb } from '../jsonb';
import {
  breachDecisionKind,
  breachDecisionOutcome,
  breachStatus
} from './enums';
import { importBatches, importSources } from './imports';
import { entities, organisations, users } from './tenancy';

/**
 * A personal data breach, and what was decided about it.
 *
 * Article 33(5) requires every breach to be documented — not only the ones
 * that were reported. So this register holds all of them, and a decision that
 * a breach was not notifiable is recorded here with its reasoning rather than
 * being represented by the absence of a notification.
 *
 * The two statutory judgements are deliberately separate. Article 33 asks
 * whether the breach is likely to result in a risk to rights and freedoms, and
 * if so the supervisory authority must be told within seventy-two hours.
 * Article 34 asks whether the risk is *high*, and if so the people affected
 * must be told without undue delay. A breach can be notifiable and not
 * communicable; the same field cannot answer both.
 */
export const breaches = pgTable(
  'breach',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    entityId: uuid('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'restrict' }),
    reference: text('reference').notNull(),

    title: text('title').notNull(),
    description: text('description').notNull(),

    /**
     * A breach, or a near miss: an incident that put personal data at risk
     * without compromising it, such as a misdirected email recalled unread.
     * A near miss is recorded and handled like a breach, so the lessons are
     * kept, but Articles 33 and 34 are not engaged: no clock runs and nobody
     * is owed a notification.
     */
    classification: text('classification')
      .$type<BreachClassification>()
      .notNull()
      .default('breach'),
    /**
     * When the organisation became aware it was a breach, where that came
     * after it was recorded as a near miss: the seventy-two hours runs from
     * here instead of `discoveredAt`. Empty means from discovery, which is
     * where regulators are likely to start counting.
     */
    awareAt: timestamp('aware_at', { withTimezone: true }),
    /** The latest change between breach and near miss, and why. */
    reclassifiedAt: timestamp('reclassified_at', { withTimezone: true }),
    reclassificationRationale: text('reclassification_rationale'),

    /**
     * Which obligations apply at all. A processor's duty under Article 33(2)
     * is to tell the controller without undue delay; it does not notify the
     * authority in its own right, and a register that conflated the two would
     * have processors reporting breaches they should be escalating.
     */
    controllerRole: text('controller_role').notNull().default('controller'),
    /**
     * UK GDPR (Articles 33–34), or law enforcement processing under Part 3 of
     * the Data Protection Act 2018 (ss.67–68). Part 3 only on a competent
     * authority's entity.
     */
    regime: text('regime').$type<Regime>().notNull().default('gdpr'),
    /**
     * Which of the entity's laws the breach falls under: UK, EU or both. Set
     * from the entity and narrowed by a person. Each law brings its own
     * authority to notify (`authoritiesToNotify`).
     */
    laws: text('laws').$type<DataProtectionLaw>().notNull().default('uk'),
    /**
     * EEA member States where affected people live. Asked where EU law applies
     * and the entity has no EU establishment: then each of their authorities
     * is notified (EDPB Guidelines 9/2022).
     */
    affectedStates: jsonb('affected_states')
      .$type<string[]>()
      .notNull()
      .default([]),

    /**
     * When the organisation became aware. This starts the seventy-two hours,
     * not when the breach happened — Article 33(1) is explicit, and the two
     * are often weeks apart.
     */
    discoveredAt: timestamp('discovered_at', { withTimezone: true }).notNull(),
    /** When it happened, where that is known. Often it is not. */
    occurredAt: timestamp('occurred_at', { withTimezone: true }),
    containedAt: timestamp('contained_at', { withTimezone: true }),

    categories: jsonb('categories').$type<string[]>().notNull().default([]),

    /**
     * Article 33(3)(a) asks for categories and *approximate* numbers. Nullable
     * because "not yet known" is a legitimate state at hour one, and Article
     * 33(4) expressly allows information to be given in phases.
     */
    subjectCategories: jsonb('subject_categories')
      .$type<string[]>()
      .notNull()
      .default([]),
    dataCategories: jsonb('data_categories')
      .$type<string[]>()
      .notNull()
      .default([]),
    subjectsAffected: integer('subjects_affected'),
    recordsAffected: integer('records_affected'),
    specialCategory: boolean('special_category'),

    /** Article 33(3)(c). */
    likelyConsequences: text('likely_consequences'),
    /** Article 33(3)(d), including measures to mitigate possible adverse effects. */
    measuresTaken: text('measures_taken'),

    /**
     * Whether the data was rendered unintelligible — encryption, effective
     * pseudonymisation. Recorded here because it is the Article 34(3)(a)
     * exemption from telling the people affected, and it is a question of fact
     * that should be settled before it is relied on.
     */
    dataUnintelligible: boolean('data_unintelligible'),

    /**
     * Whether it arose in connection with providing a public electronic
     * communications service. Asked only where the entity is such a provider;
     * not yet answered counts as yes, so the PECR reg 5A clock runs meanwhile.
     */
    pecrServiceBreach: boolean('pecr_service_breach'),

    status: breachStatus('status').notNull().default('discovered'),

    ownerId: uuid('owner_id').references(() => users.id, {
      onDelete: 'set null'
    }),
    /** The assessment, where one was run to reach the severity judgement. */
    assessmentId: uuid('assessment_id'),

    closedAt: timestamp('closed_at', { withTimezone: true }),
    closureRationale: text('closure_rationale'),

    /**
     * Moved in from another platform, with its real dates, so its seventy-two
     * hours reads as it would have here (decision 6 of issue #64): an open one
     * never notified is overdue now. Who was told there came in as decisions,
     * each marked with the import that made it.
     */
    externalRef: text('external_ref'),
    importSourceId: uuid('import_source_id').references(
      () => importSources.id,
      { onDelete: 'set null' }
    ),
    importBatchId: uuid('import_batch_id').references(() => importBatches.id, {
      onDelete: 'set null'
    }),
    legacy: jsonb('legacy').$type<Record<string, string>>(),
    importConfirmedAt: timestamp('import_confirmed_at', { withTimezone: true }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    uniqueIndex('breach_imported')
      .on(t.organisationId, t.importSourceId, t.externalRef)
      .where(
        sql`${t.importSourceId} is not null and ${t.externalRef} is not null`
      ),
    uniqueIndex('breach_reference_key').on(t.organisationId, t.reference),
    index('breach_status_idx').on(t.organisationId, t.status),
    // The seventy-two hours is queried by the sweep on every run.
    index('breach_discovered_idx').on(t.organisationId, t.discoveredAt)
  ]
);

/**
 * One decision about one breach, kept rather than overwritten.
 *
 * Statutory and voluntary decisions share a shape on purpose. What separates
 * them is `statutoryBasis`: an Article reference where the law compelled it,
 * empty where the organisation chose to act anyway. Contacting an insurer and
 * notifying a supervisory authority are both worth an audit trail, and only
 * one of them is required.
 */
export const breachDecisions = pgTable(
  'breach_decision',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    breachId: uuid('breach_id')
      .notNull()
      .references(() => breaches.id, { onDelete: 'cascade' }),

    kind: breachDecisionKind('kind').notNull(),
    outcome: breachDecisionOutcome('outcome').notNull().default('pending'),

    /**
     * The provision relied on, either to act or not to. "Article 33(1)" where
     * the authority was told; "Article 34(3)(a)" where the people affected were
     * not, because the data was unintelligible. Absent means the organisation
     * acted without being obliged to.
     */
    statutoryBasis: text('statutory_basis'),
    /** Never optional. A decision without reasoning cannot be defended later. */
    rationale: text('rationale').notNull(),

    /** Who was told, or would have been. */
    recipient: text('recipient'),
    /**
     * For a supervisory authority decision: which authority it concerns. A
     * breach under both laws, or with people affected in several member
     * States, has one such decision per authority.
     */
    authorityCode: text('authority_code'),
    /** A case number, ticket or acknowledgement from the recipient. */
    externalRef: text('external_ref'),

    /** When it had to be done by, where a deadline applies. */
    dueAt: timestamp('due_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    /**
     * Article 33(1) requires reasons where the authority is told late. Recorded
     * against the decision rather than the breach, since only one decision
     * carries that deadline.
     */
    lateReason: text('late_reason'),

    decidedBy: uuid('decided_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    decidedByLabel: text('decided_by_label').notNull(),
    decidedAt: timestamp('decided_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    /**
     * The import that brought this decision in from another platform, where
     * one did: so undoing it removes the decisions it made, and a decision
     * made here since still stops the undo.
     */
    importBatchId: uuid('import_batch_id').references(() => importBatches.id, {
      onDelete: 'set null'
    })
  },
  (t) => [
    index('breach_decision_breach_idx').on(t.breachId, t.decidedAt),
    index('breach_decision_kind_idx').on(t.organisationId, t.kind, t.outcome)
  ]
);

export const breachRelations = relations(breaches, ({ many, one }) => ({
  decisions: many(breachDecisions),
  entity: one(entities, {
    fields: [breaches.entityId],
    references: [entities.id]
  }),
  owner: one(users, { fields: [breaches.ownerId], references: [users.id] })
}));

export const breachDecisionRelations = relations(
  breachDecisions,
  ({ one }) => ({
    breach: one(breaches, {
      fields: [breachDecisions.breachId],
      references: [breaches.id]
    })
  })
);
