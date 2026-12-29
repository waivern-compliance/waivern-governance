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

import type { EscalationDeclarations } from '@/lib/ai-frameworks/levels/triggers';
import type { ClassificationScheme } from '@/lib/assets/register';
import type { DataProtectionLaw } from '@/lib/dpa2018/applies';
import type { Regime } from '@/lib/dpa2018/part3';
import type { Dpo } from '@/lib/dpa2018/public-authority';
import type { FoiAct, TimeProfile } from '@/lib/foi/statutory';
import type {
  Representative,
  RepresentativeExemption
} from '@/lib/gdpr/establishment';
import { DEFAULT_LIFESPAN_THRESHOLD_MONTHS } from '@/lib/ie-eprivacy/storage';
import type { SupplierTier } from '@/lib/thirdparty/tier';

import { jsonb } from '../jsonb';
import {
  aiCompetenceLevel,
  aiFramework,
  appRole,
  guidanceMode,
  nistEdition,
  organisationRequestStatus,
  persona,
  recordType,
  riskScale,
  roleScope,
  tourOutcome
} from './enums';

/** A client of the platform. One organisation, one governance programme. */
export const organisations = pgTable('organisation', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  settings: jsonb('settings')
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  /**
   * The scale its risk register rates on. A column rather than a setting,
   * because it governs how every risk is checked and has to be impossible to
   * change by accident. See `lib/risk/scale.ts`.
   */
  riskScale: riskScale('risk_scale').notNull().default('4x4'),
  /**
   * The AI governance framework its AI defaults follow. A column for the same
   * reason as the scale: it decides how AI risk is categorised and judged
   * across the whole register. See `lib/ai-frameworks`.
   */
  aiFramework: aiFramework('ai_framework').notNull().default('uk_dsit'),
  /**
   * The edition of NIST's framework it works to while it follows NIST. The
   * draft is opted in to, never moved to; a database check keeps it to
   * organisations following NIST.
   */
  nistEdition: nistEdition('nist_edition').notNull().default('ai_rmf_1_0'),
  /**
   * How much AI governance it is set up to run (`lib/ai-frameworks/levels`).
   * Professional by default, so an organisation that never chose is asked for
   * everything, as it was before levels existed.
   */
  aiCompetenceLevel: aiCompetenceLevel('ai_competence_level')
    .notNull()
    .default('professional'),
  /**
   * Escalation triggers Govern cannot see in its own records, as somebody
   * declared them: a customer asked for evidence, AI is sold to customers.
   */
  aiEscalationDeclarations: jsonb('ai_escalation_declarations')
    .$type<EscalationDeclarations>()
    .notNull()
    .default({}),
  /**
   * How many objections to one processing activity in twelve months — upheld
   * or overridden — before its legitimate interests assessment is put back in
   * front of somebody. Zero turns it off.
   */
  objectionReviewThreshold: integer('objection_review_threshold')
    .notNull()
    .default(3),
  /**
   * The organisation's own standard for "without undue delay" (DPA 2018
   * s.164A(4)): days from acknowledging a complaint to telling the complainant
   * the outcome. The Act sets no figure, so this is never shown as the law.
   * Zero turns it off.
   */
  complaintOutcomeTargetDays: integer('complaint_outcome_target_days')
    .notNull()
    .default(30),
  /** How often a complainant is told how things stand while it is open (s.164A(5)(b)). Zero turns it off. */
  complaintUpdateIntervalDays: integer('complaint_update_interval_days')
    .notNull()
    .default(30),
  /**
   * Whether a redaction marker in a subject access disclosure names the
   * provision relied on ("[redacted - DPA 2018 Sch. 2 para 16]") or only says
   * "[redacted]", leaving the reasons to the schedule. Where telling the
   * requester would undermine the purpose, the reason is left out either way.
   */
  dsarMarkerShowsReason: boolean('dsar_marker_shows_reason')
    .notNull()
    .default(false),
  /**
   * The data protection officer (UK GDPR Articles 37–39). An entity may name its
   * own; otherwise this one acts for it. Null: none designated.
   */
  dpo: jsonb('dpo').$type<Dpo>(),
  /**
   * The Waivern Consent Analyser this organisation scans its websites with, and
   * its API token, sealed like an integration secret: a dump of the tables
   * alone does not yield a token that can spend the owner's scan credits. The
   * hint is the token's last four characters, so people can tell which one is
   * set without it ever being shown.
   */
  consentAnalyserUrl: text('consent_analyser_url')
    .notNull()
    .default('https://consent-analyser-emea.waivern.com'),
  consentAnalyserTokenCiphertext: text('consent_analyser_token_ciphertext'),
  consentAnalyserTokenIv: text('consent_analyser_token_iv'),
  consentAnalyserTokenTag: text('consent_analyser_token_tag'),
  consentAnalyserTokenHint: text('consent_analyser_token_hint'),
  /**
   * How long a strictly necessary cookie may last under the Irish ePrivacy
   * Regulations before it is flagged for a check, in months beyond the
   * session. Changed from the default only with a justification
   * (`lib/ie-eprivacy/storage.ts`).
   */
  cookieLifespanThresholdMonths: integer('cookie_lifespan_threshold_months')
    .notNull()
    .default(DEFAULT_LIFESPAN_THRESHOLD_MONTHS),
  cookieLifespanJustification: text('cookie_lifespan_justification'),
  /**
   * The classification scheme its information asset register uses. Fixed once
   * any asset is classified, as the risk scale is once any risk is rated: a
   * register classified on two schemes cannot be compared. See
   * `lib/assets/register.ts`.
   */
  assetClassificationScheme: text('asset_classification_scheme')
    .$type<ClassificationScheme>()
    .notNull()
    .default('neutral'),
  /**
   * Months between supplier reviews, by tier. Read through
   * `reviewMonthsFrom`, which fills any tier missing with its default.
   */
  supplierReviewMonths: jsonb('supplier_review_months')
    .$type<Partial<Record<SupplierTier, number>>>()
    .notNull()
    .default({}),
  /**
   * Prepares for Cyber Essentials certification: shows its scopes and, later,
   * its readiness assessment and certificates. A choice, not a jurisdiction:
   * Cyber Essentials is a scheme an organisation takes up, not a law it is
   * under, so it is not set per entity (`lib/cyber-essentials`).
   */
  cyberEssentials: boolean('cyber_essentials').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
});

/**
 * A legal entity within the organisation — for the BBC, BBC Public Service and
 * BBC Studios. Explicitly not a service, product or department: the buyer was
 * specific that iPlayer, TV Licensing, News and the World Service are not
 * entities. Records are classified and reported by entity, and access and
 * retention can be scoped to one.
 */
export const entities = pgTable(
  'entity',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    /** The client's own identifier for the entity: company number, ledger code. */
    legalEntityRef: text('legal_entity_ref'),
    /** Where a record arrives with no entity stated, it lands here. */
    isDefault: boolean('is_default').notNull().default(false),
    /**
     * A provider of a public electronic communications service — a telecoms or
     * internet provider. Its breaches in providing that service fall under PECR
     * regulation 5A, which runs its own seventy-two hours with no risk test.
     */
    /**
     * The data protection law the entity is subject to: UK, EU, or both. The
     * Data Protection Act 2018's questions, decisions and flags are shown only
     * where UK law applies (`lib/dpa2018/applies.ts`).
     */
    dataProtectionLaw: text('data_protection_law')
      .$type<DataProtectionLaw>()
      .notNull()
      .default('uk'),
    /**
     * Whether the entity is subject to UK or EU data protection law at all. A
     * company established outside both, which neither offers goods or services
     * to people there nor monitors them (Article 3), is subject to neither:
     * a US company using Govern only for AI governance, say. Where false,
     * `dataProtectionLaw` is dormant and the privacy programme's registers,
     * clocks and questions are not offered for it (`services/programme-scope.ts`).
     * A flag rather than a fourth law, because records carry a law of their
     * own and an entity under neither holds no such records.
     */
    dataProtectionLawApplies: boolean('data_protection_law_applies')
      .notNull()
      .default(true),
    /**
     * Where the entity is established, who represents it and which EU
     * authority leads, for the laws it is subject to (Articles 3, 27, 56).
     * See `lib/gdpr/establishment.ts`. Recorded by a person: the main
     * establishment and the lead authority are judgements.
     */
    ukEstablishment: boolean('uk_establishment').notNull().default(true),
    /** ISO codes of the EEA States it is established in. */
    euEstablishments: jsonb('eu_establishments')
      .$type<string[]>()
      .notNull()
      .default([]),
    euMainEstablishment: text('eu_main_establishment'),
    /** A code from `lib/gdpr/authorities.ts`. */
    euLeadAuthority: text('eu_lead_authority'),
    euRepresentative: jsonb('eu_representative').$type<Representative>(),
    euRepresentativeExemption: text(
      'eu_representative_exemption'
    ).$type<RepresentativeExemption>(),
    ukRepresentative: jsonb('uk_representative').$type<Representative>(),
    ukRepresentativeExemption: text(
      'uk_representative_exemption'
    ).$type<RepresentativeExemption>(),
    /**
     * A public authority or body in the EU sense, decided by member State
     * law: it may not rely on legitimate interests for its tasks (Article
     * 6(1)) and must have a DPO (Article 37(1)(a)). `publicAuthority` is the
     * UK's (DPA 2018 s.7).
     */
    euPublicBody: boolean('eu_public_body').notNull().default(false),
    /**
     * Subject to the Irish ePrivacy Regulations, S.I. No. 336 of 2011, beside
     * PECR, which follows UK law. Allowed only where EU law applies. Null means
     * nobody has answered, which counts as no. See `lib/ie-eprivacy/scope.ts`.
     */
    ieEprivacy: boolean('ie_eprivacy'),
    /**
     * Provides a publicly available electronic communications network or
     * service in the State, under S.I. 336/2011 (regulation 4 and the duties
     * on providers in regulations 6 to 12). Separate from the UK flag
     * (`public_comms_provider`): a company can be a provider in one country
     * and not the other. Allowed only where `ie_eprivacy` is on.
     */
    ieCommsProvider: boolean('ie_comms_provider').notNull().default(false),
    publicCommsProvider: boolean('public_comms_provider')
      .notNull()
      .default(false),
    /**
     * A public authority within the Data Protection Act 2018 s.7. For its tasks
     * it may not rely on legitimate interests or recognised legitimate
     * interests (Article 6(1)), and it must have a data protection officer
     * (Article 37(1)(a)).
     */
    publicAuthority: boolean('public_authority').notNull().default(false),
    /**
     * A competent authority for some of its functions (DPA 2018 s.30 and
     * Schedule 7): makes Part 3 available on its processing activities, and
     * requires a data protection officer (s.69).
     */
    competentAuthority: boolean('competent_authority').notNull().default(false),
    /** The regime new processing activities start under. Part 3 only for a competent authority. */
    defaultRegime: text('default_regime')
      .$type<Regime>()
      .notNull()
      .default('gdpr'),
    /**
     * The freedom of information Act the entity answers requests under: the
     * Freedom of Information Act 2000 (with the EIR) or the Freedom of
     * Information (Scotland) Act 2002 (with the EI(S)R). Either makes it a
     * public authority for the Data Protection Act 2018 s.7 as well. Null where
     * neither applies. See `lib/foi/statutory.ts`.
     */
    foiAct: text('foi_act').$type<FoiAct>(),
    /**
     * Where the authority is covered only for some of its information, what
     * for: "its NHS work". Shown on each request; not a rule.
     */
    foiCoveredFor: text('foi_covered_for'),
    /** Schools and archives get longer to respond. */
    foiTimeProfile: text('foi_time_profile')
      .$type<TimeProfile>()
      .notNull()
      .default('standard'),
    /** This entity's own data protection officer, where it is not the organisation's. */
    dpo: jsonb('dpo').$type<Dpo>(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [uniqueIndex('entity_org_name_key').on(t.organisationId, t.name)]
);

/**
 * A legal entity whose people may be sent alert and action emails from
 * Waivern's shared hosted service (`lib/email/member.ts`). A row means yes;
 * none means no, which is where every entity starts.
 *
 * Waivern's decision as the operator, not the organisation's: only a platform
 * administrator writes here, and the database refuses writes from work done
 * for an organisation. Withdrawing deletes the row; the audit trail keeps who
 * decided what, and when.
 */
export const entityEmailAuthorisations = pgTable(
  'entity_email_authorisation',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    entityId: uuid('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    authorisedByEmail: text('authorised_by_email').notNull(),
    authorisedAt: timestamp('authorised_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [uniqueIndex('entity_email_authorisation_entity_key').on(t.entityId)]
);

/**
 * Retention varies by record type and follows the client's own corporate
 * retention schedule, so it is data rather than a constant. A profile with a
 * null entity applies organisation-wide; one naming an entity overrides it.
 */
export const retentionProfiles = pgTable(
  'retention_profile',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    entityId: uuid('entity_id').references(() => entities.id, {
      onDelete: 'cascade'
    }),
    subjectType: recordType('subject_type').notNull(),
    retentionMonths: integer('retention_months').notNull(),
    /** Why this period — the schedule reference or statutory basis. */
    basis: text('basis'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    uniqueIndex('retention_scope_key').on(
      t.organisationId,
      t.entityId,
      t.subjectType
    )
  ]
);

/**
 * A person, global across organisations — a Waivern consultant may hold
 * memberships of several client organisations under one identity. Note this is
 * separate from a contributor who completes work through a single-use link and
 * never gets a row here.
 */
export const users = pgTable('app_user', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  name: text('name'),
  /** Stable subject claim from the identity provider, once they have signed in. */
  ssoSubject: text('sso_subject').unique(),
  /**
   * The Microsoft Entra account this person is bound to, as
   * `entra:<tenant id>:<object id>`, once they have signed in through a
   * multi-tenant registration. Kept apart from `ssoSubject`, which follows
   * whichever provider they last used: a Google sign-in must not unbind them.
   */
  entraSubject: text('entra_subject').unique(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  /**
   * Whether this person wants alert and action emails: tasks naming them,
   * overdue work, mentions, decisions on their assessments. Their choice,
   * off until they turn it on, and only acted on where the deployment has
   * switched member email on (`lib/email/member.ts`).
   */
  emailNotifications: boolean('email_notifications').notNull().default(false),
  emailNotificationsChangedAt: timestamp('email_notifications_changed_at', {
    withTimezone: true
  }),
  /**
   * A fictional colleague in a trial organisation, so its approvals and
   * tasks have somebody to go to. Never signs in and is never emailed: the
   * address is at `simulated.invalid`, a domain that cannot receive mail
   * (`lib/trial-rules.ts`).
   */
  simulated: boolean('simulated').notNull().default(false),
  /**
   * Whether this person has been through, or turned down, the guided tour of
   * the home page. Per person rather than per membership: the tour shows how
   * the product is meant to be used, which does not change between the
   * organisations somebody works in. Null means it has never been offered an
   * answer, so it is still offered.
   */
  tourOutcome: tourOutcome('tour_outcome'),
  tourOutcomeAt: timestamp('tour_outcome_at', { withTimezone: true }),
  /**
   * When this person asked not to be shown offers of paid advice beside their
   * work. Per person, like the tour: they turned the offer down, not one
   * organisation's copy of it. Null means they are still shown.
   */
  advicePromptsHiddenAt: timestamp('advice_prompts_hidden_at', {
    withTimezone: true
  })
});

/**
 * A person's choice about one kind of alert email, where it differs from that
 * kind's default (`ALERTS` in `lib/email/alerts.ts`). No row means the
 * default. Theirs across every organisation they belong to, like the switch
 * on `app_user` it sits under: that switch says whether they are emailed at
 * all, these say about what.
 */
export const userEmailPreferences = pgTable(
  'user_email_preference',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    enabled: boolean('enabled').notNull(),
    changedAt: timestamp('changed_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [uniqueIndex('user_email_preference_kind_idx').on(t.userId, t.kind)]
);

/** Ties a person to an organisation. Revoking this revokes all their roles. */
export const memberships = pgTable(
  'membership',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    isActive: boolean('is_active').notNull().default(true),
    /**
     * How the platform presents itself to this person. Nullable on purpose:
     * an unset persona is derived from what they can do rather than guessed at
     * during a migration, and a grant that does not state one should not invent
     * an answer. Presentation only — never consulted by an access check.
     */
    persona: persona('persona'),

    /**
     * Whether to show the step-by-step guide, and which stage of it.
     *
     * Per membership rather than per user, because the same person can be
     * finding their feet in one organisation and running another by heart.
     * Null is not "off" — it means nobody has chosen, and the stage is derived
     * from what the registers actually contain.
     */
    guidance: guidanceMode('guidance'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    uniqueIndex('membership_org_user_key').on(t.organisationId, t.userId),
    index('membership_user_idx').on(t.userId)
  ]
);

/**
 * Somebody's request for a new organisation, awaiting a Waivern operator.
 *
 * The platform's, not any organisation's: until it is approved there is no
 * organisation for it to belong to. Row-level security is on with no policy,
 * so no organisation's work can read it; only the platform can.
 */
export const organisationRequests = pgTable(
  'organisation_request',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    requestedBy: uuid('requested_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    requestedByEmail: text('requested_by_email').notNull(),
    organisationName: text('organisation_name').notNull(),
    entityName: text('entity_name').notNull(),
    note: text('note'),
    status: organisationRequestStatus('status').notNull().default('pending'),
    decidedByEmail: text('decided_by_email'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionNote: text('decision_note'),
    /** The organisation an approval created. */
    createdOrganisationId: uuid('created_organisation_id').references(
      () => organisations.id,
      {
        onDelete: 'set null'
      }
    ),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    // One request in the queue per person at a time.
    uniqueIndex('organisation_request_one_pending_key')
      .on(t.requestedBy)
      .where(sql`${t.status} = 'pending'`),
    index('organisation_request_status_idx').on(t.status, t.createdAt)
  ]
);

/**
 * An email domain an organisation has claimed.
 *
 * Once verified — by a DNS record only the domain's owner can publish — anyone
 * who signs in with an address at it, verified by their identity provider,
 * joins this organisation as a contributor without an invitation. A verified
 * domain belongs to one organisation only; an unverified claim is just a
 * request, and several can exist for the same domain until one is proved.
 */
export const organisationDomains = pgTable(
  'organisation_domain',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    domain: text('domain').notNull(),
    /** Published as govern-verification=<token> at _govern-verification.<domain>. */
    token: text('token').notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    verifiedBy: uuid('verified_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    uniqueIndex('organisation_domain_org_domain_key').on(
      t.organisationId,
      t.domain
    ),
    uniqueIndex('organisation_domain_verified_key')
      .on(t.domain)
      .where(sql`${t.verifiedAt} is not null`)
  ]
);

/**
 * A Microsoft Entra tenant an organisation trusts, found through one of its
 * verified domains: Microsoft names the tenant that has verified the same
 * domain, so both proofs rest on DNS. Removing the domain removes the trust.
 */
export const organisationEntraTenants = pgTable(
  'organisation_entra_tenant',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    domainId: uuid('domain_id')
      .notNull()
      .references(() => organisationDomains.id, { onDelete: 'cascade' }),
    tenantId: text('tenant_id').notNull(),
    trustedBy: uuid('trusted_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    // People from a tenant join one organisation, as with a domain.
    uniqueIndex('organisation_entra_tenant_tenant_key').on(t.tenantId),
    index('organisation_entra_tenant_domain_idx').on(t.domainId)
  ]
);

/**
 * One role, at one scope. A person holds several rows: an analyst across the
 * organisation plus approver on a single entity is a normal shape. Scoping the
 * grant to an entity is what turns "entity-specific access control" into
 * enforcement rather than a filter on a list.
 */
export const roleAssignments = pgTable(
  'role_assignment',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    membershipId: uuid('membership_id')
      .notNull()
      .references(() => memberships.id, { onDelete: 'cascade' }),
    role: appRole('role').notNull(),
    scope: roleScope('scope').notNull(),
    /** Required when scope is 'entity', forbidden when scope is 'organisation'. */
    entityId: uuid('entity_id').references(() => entities.id, {
      onDelete: 'cascade'
    }),
    grantedBy: uuid('granted_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    grantedAt: timestamp('granted_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    // Two partial indexes rather than one over all four columns. Postgres
    // treats NULLs as distinct in a unique index, so an index including the
    // nullable entity_id never fires for organisation-scoped grants and the
    // same role could be granted to one person repeatedly.
    uniqueIndex('role_assignment_org_key')
      .on(t.membershipId, t.role)
      .where(sql`${t.entityId} is null`),
    uniqueIndex('role_assignment_entity_key')
      .on(t.membershipId, t.role, t.entityId)
      .where(sql`${t.entityId} is not null`),
    index('role_assignment_membership_idx').on(t.membershipId)
  ]
);

export const organisationRelations = relations(organisations, ({ many }) => ({
  entities: many(entities),
  memberships: many(memberships),
  retentionProfiles: many(retentionProfiles)
}));

export const entityRelations = relations(entities, ({ one }) => ({
  organisation: one(organisations, {
    fields: [entities.organisationId],
    references: [organisations.id]
  })
}));

export const membershipRelations = relations(memberships, ({ one, many }) => ({
  organisation: one(organisations, {
    fields: [memberships.organisationId],
    references: [organisations.id]
  }),
  user: one(users, { fields: [memberships.userId], references: [users.id] }),
  roles: many(roleAssignments)
}));

export const roleAssignmentRelations = relations(
  roleAssignments,
  ({ one }) => ({
    membership: one(memberships, {
      fields: [roleAssignments.membershipId],
      references: [memberships.id]
    }),
    entity: one(entities, {
      fields: [roleAssignments.entityId],
      references: [entities.id]
    })
  })
);
