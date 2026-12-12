import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn
} from 'drizzle-orm/pg-core';

import { jsonb } from '../jsonb';
import { documents } from './documents';
import { dataSubjectRequests, dataSubjectRequestScope } from './requests';
import { organisations, users } from './tenancy';

/**
 * Subject access disclosure: the records found for a request, what a person
 * decided to redact from each and why, and the people other than the
 * requester those records mention. See issue #117.
 *
 * The original file is a `document` and is never altered (DPA 2018 s.173).
 * Redaction works on the text read from it, and a disclosure is generated
 * afresh from that text, so nothing redacted is carried underneath.
 *
 * Decisions are kept rather than overwritten: the latest decision on a
 * redaction is what it comes to, and the ones before it show who changed
 * their mind and why. The audit trail refers to text by position and hash,
 * never by content.
 */

export const dsrRecordTextStatus = pgEnum('dsr_record_text_status', [
  'read',
  'unreadable'
]);

/**
 * What happens to a record in the disclosure: released (with any redactions),
 * withheld entirely under a provision, left out as not the requester's
 * personal data, or left out as manual unstructured data under s.24.
 */
export const dsrRecordDisposition = pgEnum('dsr_record_disposition', [
  'undecided',
  'release',
  'withhold',
  'not_requester',
  'manual_unstructured'
]);

/** Where a redaction came from. Phase 1a has only people; the rest arrive with model reading. */
export const dsrRedactionOrigin = pgEnum('dsr_redaction_origin', [
  'manual',
  'pattern',
  'model',
  'propagated'
]);

export const dsrRedactionCategory = pgEnum('dsr_redaction_category', [
  'third_party',
  // Special category or criminal offence data about someone else: always
  // shown in full to the approver.
  'third_party_special',
  'not_requester',
  'exemption'
]);

/** Redacted as proposed, disclosed after all, or redacted with its span or provision changed. */
export const dsrRedactionOutcome = pgEnum('dsr_redaction_outcome', [
  'redact',
  'disclose',
  'changed'
]);

/** Sch 2 para 16(3)(c)-(e): what was done about the other person's consent. */
export const dsrConsent = pgEnum('dsr_consent', [
  'not_sought',
  'sought',
  'given',
  'refused',
  'not_possible'
]);

export const dsrCapacity = pgEnum('dsr_capacity', [
  'official',
  'private',
  'unknown'
]);

export const dsrThirdPartyDecision = pgEnum('dsr_third_party_decision', [
  'undecided',
  'disclose',
  'redact'
]);

/**
 * One record found for a request: an uploaded file, read for its text.
 *
 * `extractedText` is a working copy of personal data, the text everyone
 * redacts against; positions in every redaction count UTF-16 code units in
 * it. A record that could not be read says why, so nothing is silently
 * skipped.
 */
export const dsrRecords = pgTable(
  'dsr_record',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    requestId: uuid('request_id')
      .notNull()
      .references(() => dataSubjectRequests.id, { onDelete: 'cascade' }),
    /** The place searched that it came from, where the handler said. */
    scopeId: uuid('scope_id').references(() => dataSubjectRequestScope.id, {
      onDelete: 'set null'
    }),
    /**
     * The email this was attached to, or the message it was inside. An
     * attachment is a record of its own, read and decided like any other.
     */
    parentRecordId: uuid('parent_record_id').references(
      (): AnyPgColumn => dsrRecords.id,
      { onDelete: 'cascade' }
    ),
    /**
     * The original, never altered. Set in the transaction that stores it,
     * and never for an attachment of a type the platform does not keep,
     * which is listed as unreadable and found in its email.
     */
    documentId: uuid('document_id').references(() => documents.id, {
      onDelete: 'restrict'
    }),
    filename: text('filename').notNull(),
    contentType: text('content_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    sha256: text('sha256').notNull(),

    textStatus: dsrRecordTextStatus('text_status').notNull(),
    unreadableReason: text('unreadable_reason'),
    /** What the reader said about a partial read, such as text cut short. */
    textNote: text('text_note'),
    extractedText: text('extracted_text'),
    textSha256: text('text_sha256'),

    disposition: dsrRecordDisposition('disposition')
      .notNull()
      .default('undecided'),
    /** For a withheld record: the reason key relied on, from `lib/dsar/reasons.ts`. */
    dispositionReason: text('disposition_reason'),
    dispositionRationale: text('disposition_rationale'),
    /**
     * Why the requester is not told the provision a withheld record relies
     * on: telling them would undermine its purpose. The schedule then says
     * only that the record was not given.
     */
    dispositionReasonWithheld: text('disposition_reason_withheld'),
    disposedBy: uuid('disposed_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    disposedAt: timestamp('disposed_at', { withTimezone: true }),

    /**
     * "I have read this record in full, including what was not highlighted."
     * The reviewer's statement under their name, cleared by any later change
     * to the record's redactions or disposition.
     */
    attestedBy: uuid('attested_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    attestedByLabel: text('attested_by_label'),
    attestedAt: timestamp('attested_at', { withTimezone: true }),

    /**
     * The manual route: the record redacted in the reviewer's own tool and
     * uploaded, released in place of one generated from the text. It is
     * leak-checked like a generated one.
     */
    outputDocumentId: uuid('output_document_id').references(
      () => documents.id,
      { onDelete: 'restrict' }
    ),
    /** Whether the platform's reader could read the uploaded output. */
    outputReadable: boolean('output_readable'),
    /**
     * "Image only, checked by eye": the reviewer compared an output the leak
     * check cannot read against the original, and said so. The record joins
     * what the approver sees in full.
     */
    checkedByEyeBy: uuid('checked_by_eye_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    checkedByEyeByLabel: text('checked_by_eye_by_label'),
    checkedByEyeAt: timestamp('checked_by_eye_at', { withTimezone: true }),

    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    createdByLabel: text('created_by_label').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    index('dsr_record_request_idx').on(t.requestId, t.createdAt),
    index('dsr_record_parent_idx').on(t.parentRecordId),
    // The same file twice on one request is one record.
    uniqueIndex('dsr_record_request_sha_key').on(t.requestId, t.sha256)
  ]
);

/**
 * One person other than the requester, for one request.
 *
 * Sch 2 para 16 is a judgement about a person, not a span: whether they
 * consented or it is reasonable to disclose without their consent, weighing
 * para 16(3). So the factors and the decision are recorded once here, and
 * each place they are mentioned is confirmed against it.
 */
export const dsrThirdParties = pgTable(
  'dsr_third_party',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    requestId: uuid('request_id')
      .notNull()
      .references(() => dataSubjectRequests.id, { onDelete: 'cascade' }),
    /** How the handlers refer to them: "Person B", "Housing officer". A working copy. */
    label: text('label').notNull(),
    capacity: dsrCapacity('capacity').notNull().default('unknown'),
    /** Para 17: a health, social work or education worker, where disclosure is presumed reasonable. */
    para17: text('para17'),
    /** Para 16(3)(a)-(b): the type of information and any duty of confidence owed. */
    information: text('information'),
    consent: dsrConsent('consent').notNull().default('not_sought'),
    consentNote: text('consent_note'),
    decision: dsrThirdPartyDecision('decision').notNull().default('undecided'),
    rationale: text('rationale'),
    decidedBy: uuid('decided_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    decidedByLabel: text('decided_by_label'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [index('dsr_third_party_request_idx').on(t.requestId)]
);

/**
 * A span of a record's text proposed for redaction, or added by a person.
 *
 * `quotedText` is a working copy; `quotedSha256` stays when it is gone, so
 * the decision can still be shown to have been about that text.
 */
export const dsrRedactions = pgTable(
  'dsr_redaction',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    requestId: uuid('request_id')
      .notNull()
      .references(() => dataSubjectRequests.id, { onDelete: 'cascade' }),
    recordId: uuid('record_id')
      .notNull()
      .references(() => dsrRecords.id, { onDelete: 'cascade' }),
    thirdPartyId: uuid('third_party_id').references(() => dsrThirdParties.id, {
      onDelete: 'restrict'
    }),
    origin: dsrRedactionOrigin('origin').notNull(),
    category: dsrRedactionCategory('category').notNull(),
    start: integer('start').notNull(),
    end: integer('end').notNull(),
    quotedText: text('quoted_text'),
    quotedSha256: text('quoted_sha256').notNull(),
    /** The reason key proposed, from `lib/dsar/reasons.ts`. */
    proposedReason: text('proposed_reason'),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    createdByLabel: text('created_by_label').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    index('dsr_redaction_record_idx').on(t.recordId, t.start),
    index('dsr_redaction_third_party_idx').on(t.thirdPartyId)
  ]
);

/** What a decision on a redaction carries beyond its reason. */
export type RedactionDecisionDetail = {
  /** A Sch 3 para 5 redaction: the health professional's opinion relied on. */
  opinionDecisionId?: string;
  /** EU "restriction under member state law": the provision and its test, in words. */
  memberStateProvision?: string;
  memberStateTest?: string;
  /**
   * Telling the requester the reason would undermine its purpose (Part 3
   * s.45(5), or an exemption whose explanation would itself prejudice): why.
   * The reason is then left out of the marker and the schedule.
   */
  reasonWithheld?: string;
  /** A confirmed mention: the third party decision it follows, as it stood. */
  thirdPartyDecidedAt?: string;
};

/** One decision on one redaction. Append-only: the latest is what it comes to. */
export const dsrRedactionDecisions = pgTable(
  'dsr_redaction_decision',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    redactionId: uuid('redaction_id')
      .notNull()
      .references(() => dsrRedactions.id, { onDelete: 'cascade' }),
    outcome: dsrRedactionOutcome('outcome').notNull(),
    /** A changed span; otherwise the redaction's own. */
    start: integer('start'),
    end: integer('end'),
    /** The reason key relied on. Null where disclosed. */
    reason: text('reason'),
    detail: jsonb('detail')
      .$type<RedactionDecisionDetail>()
      .notNull()
      .default({}),
    rationale: text('rationale'),
    decidedBy: uuid('decided_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    decidedByLabel: text('decided_by_label').notNull(),
    decidedAt: timestamp('decided_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    index('dsr_redaction_decision_redaction_idx').on(t.redactionId, t.decidedAt)
  ]
);

/**
 * One reading of a record: identifiers found by shape, and, where the
 * organisation's model is set up for it, the model's findings (issue #117,
 * section 7). Mirrors `extraction`: what was sent is recorded by hash and by
 * counts of what was replaced, never as text, and a failure is kept with its
 * diagnostics.
 */
export const dsrReadRuns = pgTable(
  'dsr_read_run',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    requestId: uuid('request_id')
      .notNull()
      .references(() => dataSubjectRequests.id, { onDelete: 'cascade' }),
    recordId: uuid('record_id')
      .notNull()
      .references(() => dsrRecords.id, { onDelete: 'cascade' }),
    /** The text read, so a run is tied to one version of it. */
    textSha256: text('text_sha256').notNull(),
    /** Null for a run of the patterns alone, with no model. */
    model: text('model'),
    providerKind: text('provider_kind'),
    promptVersion: text('prompt_version'),
    chunks: integer('chunks').notNull().default(0),
    /** SHA-256 of everything sent, in order. */
    inputSha256: text('input_sha256'),
    /** What was replaced before sending, by kind. Counts only. */
    pseudonymised: jsonb('pseudonymised')
      .$type<Record<string, number>>()
      .notNull()
      .default({}),
    patternFindings: integer('pattern_findings').notNull().default(0),
    modelFindings: integer('model_findings').notNull().default(0),
    /** Findings that could not be tied to the text, or did not fit the shape. */
    droppedFindings: integer('dropped_findings').notNull().default(0),
    /** Why the model's part failed, in words for the person who asked. */
    failure: text('failure'),
    diagnostics: jsonb('diagnostics')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    requestedBy: uuid('requested_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    requestedByLabel: text('requested_by_label').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [index('dsr_read_run_record_idx').on(t.recordId, t.createdAt)]
);

export const dsrReadJobStatus = pgEnum('dsr_read_job_status', [
  'queued',
  'running',
  'done',
  'failed',
  'cancelled'
]);

/**
 * A record waiting to be read, asked for with the rest of a request's records
 * (issue #117, section 4.2). Reading a large request takes longer than anyone
 * can wait on a page, so it runs off the request path: the server starts on
 * the queue once the handler has their answer, and the sweep finishes what a
 * restart or a crash left behind. At most one open job per record and mode,
 * and a record already read by this model with these instructions is not
 * queued again.
 */
export const dsrReadJobs = pgTable(
  'dsr_read_job',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    requestId: uuid('request_id')
      .notNull()
      .references(() => dataSubjectRequests.id, { onDelete: 'cascade' }),
    recordId: uuid('record_id')
      .notNull()
      .references(() => dsrRecords.id, { onDelete: 'cascade' }),
    /** False to find identifiers by shape alone. */
    withModel: boolean('with_model').notNull(),
    status: dsrReadJobStatus('status').notNull().default('queued'),
    attempts: integer('attempts').notNull().default(0),
    /** The reading it produced, which carries any partial failure. */
    runId: uuid('run_id').references(() => dsrReadRuns.id, {
      onDelete: 'set null'
    }),
    /** Why it could not be read at all, in words for the handler. */
    failure: text('failure'),
    /** Whose request it is read on: checked again when it is worked. */
    requestedBy: uuid('requested_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    requestedByLabel: text('requested_by_label').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true })
  },
  (t) => [
    index('dsr_read_job_request_idx').on(t.requestId, t.createdAt),
    index('dsr_read_job_status_idx').on(t.organisationId, t.status),
    uniqueIndex('dsr_read_job_open_key')
      .on(t.recordId, t.withModel)
      .where(sql`status in ('queued', 'running')`)
  ]
);

/**
 * A reading's own finding by shape or by the model, or text decided in
 * another record found again here.
 */
export const dsrSuggestionOrigin = pgEnum('dsr_suggestion_origin', [
  'pattern',
  'model',
  'propagated'
]);

/** Taken up as a redaction or a mention, or rejected with a reason. */
export const dsrSuggestionOutcome = pgEnum('dsr_suggestion_outcome', [
  'taken',
  'rejected'
]);

/**
 * Something a reading proposes a person looks at. Inert: nothing is redacted
 * or disclosed because of it until a person takes it up, which makes it a
 * redaction or a mention of a third party, or rejects it. The model's reason
 * is its words, shown as such, never as a decision.
 */
export const dsrSuggestions = pgTable(
  'dsr_suggestion',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    requestId: uuid('request_id')
      .notNull()
      .references(() => dataSubjectRequests.id, { onDelete: 'cascade' }),
    recordId: uuid('record_id')
      .notNull()
      .references(() => dsrRecords.id, { onDelete: 'cascade' }),
    /** The reading that found it; none for one carried from another record. */
    runId: uuid('run_id').references(() => dsrReadRuns.id, {
      onDelete: 'cascade'
    }),
    /**
     * For one carried from another record: the redaction or mention decided
     * there, whose words these are.
     */
    sourceRedactionId: uuid('source_redaction_id').references(
      (): AnyPgColumn => dsrRedactions.id,
      { onDelete: 'cascade' }
    ),
    /** The person a carried mention is of, proposed for taking it up. */
    thirdPartyId: uuid('third_party_id').references(() => dsrThirdParties.id, {
      onDelete: 'set null'
    }),
    origin: dsrSuggestionOrigin('origin').notNull(),
    category: dsrRedactionCategory('category').notNull(),
    start: integer('start').notNull(),
    end: integer('end').notNull(),
    /** Working copy, as for redactions; the hash is kept. */
    quotedText: text('quoted_text'),
    quotedSha256: text('quoted_sha256').notNull(),
    /** For a pattern match: what it looks like, such as "email address". */
    kind: text('kind'),
    /** The model's label for the person, within this run: "Person B". */
    personLabel: text('person_label'),
    capacity: dsrCapacity('capacity'),
    para17: text('para17'),
    /** The reason key proposed, from `lib/dsar/reasons.ts`, where one fits the request. */
    proposedReason: text('proposed_reason'),
    /** The model's words: why it may matter. */
    modelReason: text('model_reason'),
    promptVersion: text('prompt_version'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    index('dsr_suggestion_record_idx').on(t.recordId, t.start),
    index('dsr_suggestion_run_idx').on(t.runId)
  ]
);

/** What a person did with a suggestion. Append-only; one per suggestion. */
export const dsrSuggestionDecisions = pgTable(
  'dsr_suggestion_decision',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    suggestionId: uuid('suggestion_id')
      .notNull()
      .references(() => dsrSuggestions.id, { onDelete: 'cascade' }),
    outcome: dsrSuggestionOutcome('outcome').notNull(),
    /** The redaction or mention it became, when taken up. */
    redactionId: uuid('redaction_id').references(() => dsrRedactions.id, {
      onDelete: 'cascade'
    }),
    /** Required to reject. */
    rationale: text('rationale'),
    decidedBy: uuid('decided_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    decidedByLabel: text('decided_by_label').notNull(),
    decidedAt: timestamp('decided_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [uniqueIndex('dsr_suggestion_decision_key').on(t.suggestionId)]
);

/**
 * When each person first and last opened a record or a disclosure, and how
 * often. Information for the approver, never a gate, and said so where the
 * person works; every open is audited as well.
 */
export const dsrOpens = pgTable(
  'dsr_open',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    requestId: uuid('request_id')
      .notNull()
      .references(() => dataSubjectRequests.id, { onDelete: 'cascade' }),
    /** A `dsr_record` or a `dsr_disclosure`. */
    subjectId: uuid('subject_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    firstOpenedAt: timestamp('first_opened_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastOpenedAt: timestamp('last_opened_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    opens: integer('opens').notNull().default(1)
  },
  (t) => [uniqueIndex('dsr_open_subject_user_key').on(t.subjectId, t.userId)]
);

export const dsrDisclosureStatus = pgEnum('dsr_disclosure_status', [
  'awaiting_approval',
  'returned',
  'approved',
  'released',
  /** A later version was submitted. */
  'superseded'
]);

/** One record as the disclosure gives it, by hash: what the approval is of. */
export type ManifestRecord = {
  id: string;
  number: number;
  disposition: string;
  reason: string | null;
  attestedAt: string | null;
  checkedByEye: boolean;
  output: {
    name: string;
    contentType: string;
    sha256: string;
    source: 'generated' | 'manual';
  } | null;
  /**
   * Who decided what happens to the record, and why, as approved: the
   * exemption log reads it from here. Absent from packs built before it was
   * added.
   */
  decision?: {
    by: string | null;
    rationale: string | null;
    reasonWithheld: string | null;
  };
  /** Each decided redaction: its position and reason, never its text. */
  redactions: Array<{
    id: string;
    state: string;
    start: number;
    end: number;
    reason: string | null;
    /**
     * For a mention, the person's decision as approved: where their consent
     * stood, who decided and why. Absent from packs built before it was added.
     */
    thirdParty?: {
      id: string;
      consent: string;
      decidedByLabel: string | null;
      rationale: string | null;
    };
  }>;
};

export type DisclosureManifest = {
  records: ManifestRecord[];
  markerShowsReason: boolean;
  letterSha256: string;
  scheduleSha256: string;
  /** The supplementary information; absent from packs built before it was added. */
  informationSha256?: string;
};

/** The leak check's result for each output: counts, never text. */
export type LeakCheckResult = {
  checkedAt: string;
  outputs: Array<{
    name: string;
    recordId: string | null;
    status: 'passed' | 'failed' | 'unreadable' | 'checked_by_eye';
    searched: number;
    hits: number;
  }>;
};

/**
 * A version of the disclosure pack for a request, submitted for approval.
 *
 * Generated and leak-checked when submitted, approved by a second person
 * against its manifest's hash, and released by the handler. Any change to
 * what it was generated from after that shows as a different manifest, and
 * the approval no longer holds.
 */
export const dsrDisclosures = pgTable(
  'dsr_disclosure',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    requestId: uuid('request_id')
      .notNull()
      .references(() => dataSubjectRequests.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    status: dsrDisclosureStatus('status').notNull(),
    manifest: jsonb('manifest').$type<DisclosureManifest>().notNull(),
    manifestSha256: text('manifest_sha256').notNull(),
    leakCheck: jsonb('leak_check').$type<LeakCheckResult>().notNull(),
    /** Recorded in the audit trail: with the approver, it redraws the sample. */
    sampleSeed: text('sample_seed').notNull(),
    letterText: text('letter_text').notNull(),
    /** The zip, stored as a document. */
    packDocumentId: uuid('pack_document_id').references(() => documents.id, {
      onDelete: 'restrict'
    }),
    packSha256: text('pack_sha256').notNull(),

    submittedBy: uuid('submitted_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    submittedByLabel: text('submitted_by_label').notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),

    decidedBy: uuid('decided_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    decidedByLabel: text('decided_by_label'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    approvalNote: text('approval_note'),
    returnReason: text('return_reason'),

    /** When the handler says the pack went to the requester, and how. */
    releasedAt: timestamp('released_at', { withTimezone: true }),
    releaseChannel: text('release_channel'),
    releasedBy: uuid('released_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    releasedByLabel: text('released_by_label')
  },
  (t) => [
    uniqueIndex('dsr_disclosure_request_version_key').on(t.requestId, t.version)
  ]
);

/**
 * An item the approver opened and looked at: a redaction or a whole record,
 * from the set shown in full or the sample. Every one must be opened before
 * the disclosure can be approved.
 */
export const dsrDisclosureChecks = pgTable(
  'dsr_disclosure_check',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    disclosureId: uuid('disclosure_id')
      .notNull()
      .references(() => dsrDisclosures.id, { onDelete: 'cascade' }),
    /** A `dsr_redaction`, a `dsr_record` or a rejected `dsr_suggestion`. */
    itemId: uuid('item_id').notNull(),
    checkedBy: uuid('checked_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    checkedByLabel: text('checked_by_label').notNull(),
    checkedAt: timestamp('checked_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    uniqueIndex('dsr_disclosure_check_key').on(
      t.disclosureId,
      t.itemId,
      t.checkedBy
    )
  ]
);
