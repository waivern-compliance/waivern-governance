import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from 'drizzle-orm/pg-core';

import type {
  ImportLink,
  ImportMapping,
  ImportRecord,
  ImportSuggestion
} from '@/lib/import/types';

import { bytea } from '../columns';
import { jsonb } from '../jsonb';
import { entities, organisations, users } from './tenancy';

/**
 * Records moved in from another governance platform: see
 * docs/migration-plan.md. A batch is one uploaded file and what became of
 * each of its rows; an import source is the platform it came from, whose own
 * identifiers make a re-import update rather than duplicate.
 */

export const importRecordType = pgEnum('import_record_type', [
  'supplier',
  'processing_activity',
  'dpa',
  'evidence',
  'ai_use_case',
  'information_asset',
  'risk',
  'mitigation',
  'policy_document',
  'policy',
  'assessment',
  'data_subject_request',
  'breach',
  'data_protection_complaint',
  'information_request'
]);

export const importBatchStatus = pgEnum('import_batch_status', [
  /** Uploaded, columns not yet matched to fields. */
  'uploaded',
  /** Matched and previewed: every row has the outcome it would have. */
  'previewed',
  'committed',
  'undone'
]);

export const importRowAction = pgEnum('import_row_action', [
  'create',
  'update',
  /** A supplier of the same name is already recorded: the row adds to it. */
  'merge',
  'refuse',
  /** An empty row. */
  'skip'
]);

/** A platform records come from: "OneTrust", "Vanta", "Our spreadsheet". */
export const importSources = pgTable(
  'import_source',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    uniqueIndex('import_source_name_key').on(
      t.organisationId,
      sql`lower(${t.name})`
    )
  ]
);

export const importBatches = pgTable(
  'import_batch',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => importSources.id, { onDelete: 'restrict' }),
    recordType: importRecordType('record_type').notNull(),
    /** Where processing activities land. Suppliers belong to the organisation. */
    entityId: uuid('entity_id').references(() => entities.id, {
      onDelete: 'restrict'
    }),
    filename: text('filename').notNull(),
    contentType: text('content_type').notNull(),
    /** The file as uploaded, kept with what was made of it. */
    file: bytea('file').notNull(),
    /** The header row, in order. */
    columns: jsonb('columns').$type<string[]>().notNull(),
    rowCount: integer('row_count').notNull(),
    mapping: jsonb('mapping').$type<ImportMapping>(),
    /**
     * The model's last suggestion for matching the columns, shown beside the
     * matching until a person previews, when it is cleared: from then on the
     * mapping is the person's own.
     */
    suggestion: jsonb('suggestion').$type<ImportSuggestion>(),
    /**
     * The values each rating column held at the last preview, for a person
     * to say what each is here: kept so the page need not read the file again.
     */
    valuesFound: jsonb('values_found').$type<Record<string, string[]>>(),
    /**
     * What the last preview found that a person should know before importing:
     * how many open cases are already past their statutory deadline, and so
     * will raise tasks as soon as they are in, and which fields have more
     * values to say the meaning of than were offered.
     */
    previewNotes: jsonb('preview_notes').$type<{
      overdue?: number;
      /**
       * Rating or choice fields with more values not yet said than are offered
       * at once: the rest are offered once those are said.
       */
      valuesBeyond?: string[];
    }>(),
    status: importBatchStatus('status').notNull().default('uploaded'),
    counts: jsonb('counts')
      .$type<
        Partial<Record<(typeof importRowAction.enumValues)[number], number>>
      >()
      .notNull()
      .default({}),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null'
    }),
    createdByLabel: text('created_by_label').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    committedAt: timestamp('committed_at', { withTimezone: true }),
    committedByLabel: text('committed_by_label'),
    undoneAt: timestamp('undone_at', { withTimezone: true }),
    undoneByLabel: text('undone_by_label')
  },
  (t) => [index('import_batch_org_idx').on(t.organisationId, t.createdAt)]
);

/** One row of a batch, and what it became. */
export const importRows = pgTable(
  'import_row',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => importBatches.id, { onDelete: 'cascade' }),
    /** Counting the header as row 1, as a spreadsheet shows it. */
    rowNumber: integer('row_number').notNull(),
    /** The record's identifier in the source platform. */
    sourceRef: text('source_ref'),
    action: importRowAction('action').notNull(),
    reason: text('reason'),
    /** What the row becomes, checked, so committing writes what was previewed. */
    record: jsonb('record').$type<ImportRecord>(),
    /** The record it created or changed. */
    recordId: uuid('record_id'),
    /** The fields it changed, as they were, so an undo can put them back. */
    before: jsonb('before').$type<Record<string, unknown>>(),
    /** The file the import attached to the record, removed again on undo. */
    documentId: uuid('document_id'),
    /** The link to the record it supports, made by the import (evidence). */
    linkId: uuid('link_id'),
    /**
     * Links between registers the import made (an asset to an activity), so
     * undo removes those and no others, and they are not counted as work done
     * on the record since.
     */
    links: jsonb('links').$type<ImportLink[]>()
  },
  (t) => [index('import_row_batch_idx').on(t.batchId, t.rowNumber)]
);

/** The column matching last used for a source and record type, offered again. */
export const importMappings = pgTable(
  'import_mapping',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => importSources.id, { onDelete: 'cascade' }),
    recordType: importRecordType('record_type').notNull(),
    mapping: jsonb('mapping').$type<ImportMapping>().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    uniqueIndex('import_mapping_key').on(
      t.organisationId,
      t.sourceId,
      t.recordType
    )
  ]
);

/**
 * A file added to a batch, for its rows to name: a signed agreement, a piece
 * of evidence. Checked as any attachment is when added; copied onto the record
 * it belongs to when the batch is imported.
 */
export const importFiles = pgTable(
  'import_file',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => importBatches.id, { onDelete: 'cascade' }),
    filename: text('filename').notNull(),
    contentType: text('content_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    sha256: text('sha256').notNull(),
    content: bytea('content').notNull(),
    scannedAt: timestamp('scanned_at', { withTimezone: true }),
    scannerVersion: text('scanner_version'),
    addedByLabel: text('added_by_label').notNull(),
    addedAt: timestamp('added_at', { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (t) => [
    uniqueIndex('import_file_name_key').on(t.batchId, sql`lower(${t.filename})`)
  ]
);
