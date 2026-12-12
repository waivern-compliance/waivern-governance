import { createHash } from 'node:crypto';
import { and, asc, count, eq, inArray, isNull, sql } from 'drizzle-orm';

import { db, withOrganisation, type Db } from '@/db/client';
import {
  dataSubjectRequestDecisions,
  dataSubjectRequests,
  dataSubjectRequestScope,
  dsrOpens,
  dsrRecords,
  dsrRedactionDecisions,
  dsrRedactions,
  dsrSuggestionDecisions,
  dsrSuggestions,
  dsrThirdParties,
  entities
} from '@/db/schema';
import { appendAuditEvent } from '@/lib/audit';
import { textFrom } from '@/lib/documents/text';
import { reasonFor } from '@/lib/dsar/reasons';
import { stateOf } from '@/lib/dsar/spans';

import { checkFile, insertDocument } from './documents';
import { planRecords, type PlannedRecord } from './dsar-record-files';
import type { Actor } from './templates';
import { refuseDuringTrial } from './trial-guard';

/**
 * The records found for a subject access request, and what is decided about
 * each as a whole. See issue #117 and `db/schema/dsar.ts`.
 *
 * Upload copies: the original is stored as a document and never altered
 * (DPA 2018 s.173), and its text is read once, here, with the platform's own
 * reader. A record that cannot be read is kept and listed with the reason.
 */

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export type DsarRecord = typeof dsrRecords.$inferSelect;

export class RecordRefused extends Error {}

const sha256 = (s: string | Buffer) =>
  createHash('sha256').update(s).digest('hex');

/** The request a record belongs to, locked, refusing once it is closed. */
export async function openRequest(
  tx: Tx,
  organisationId: string,
  requestId: string
) {
  const [request] = await tx
    .select()
    .from(dataSubjectRequests)
    .where(
      and(
        eq(dataSubjectRequests.id, requestId),
        eq(dataSubjectRequests.organisationId, organisationId)
      )
    )
    .for('update');
  if (!request) throw new RecordRefused('No such request.');
  if (request.closedAt)
    throw new RecordRefused(
      'This request is closed. Its records are kept as they are.'
    );
  return request;
}

/** A record of the organisation's, with its request, the record locked. */
export async function lockedRecord(
  tx: Tx,
  organisationId: string,
  recordId: string
) {
  const [record] = await tx
    .select()
    .from(dsrRecords)
    .where(
      and(
        eq(dsrRecords.id, recordId),
        eq(dsrRecords.organisationId, organisationId)
      )
    )
    .for('update');
  if (!record) throw new RecordRefused('No such record.');
  const request = await openRequest(tx, organisationId, record.requestId);
  return { record, request };
}

/**
 * A change to what is decided about a record undoes its reviewer's statement
 * that it was read in full. A change to its redactions also undoes any
 * statement that its output was checked by eye against them; deciding what
 * happens to the record as a whole leaves its output as it was.
 */
export async function clearAttestation(
  tx: Tx,
  record: DsarRecord,
  opts: { outputUnchanged?: boolean } = {}
) {
  const eye = !opts.outputUnchanged && Boolean(record.checkedByEyeAt);
  if (!record.attestedAt && !eye) return false;
  await tx
    .update(dsrRecords)
    .set({
      attestedAt: null,
      attestedBy: null,
      attestedByLabel: null,
      ...(eye
        ? {
            checkedByEyeAt: null,
            checkedByEyeBy: null,
            checkedByEyeByLabel: null
          }
        : {})
    })
    .where(eq(dsrRecords.id, record.id));
  return true;
}

/**
 * Add one file found for a request: checked, scanned and hashed like any
 * document, stored as the original, and read for its text. An email's
 * attachments become records of their own beneath it, and a mailbox becomes
 * one record per message (`dsar-record-files.ts`).
 *
 * The file the person chose twice on one request is refused. An attachment
 * or message already on the request is not added again, and is said so.
 */
export async function addRecord(input: {
  organisationId: string;
  requestId: string;
  filename: string;
  contentType: string;
  content: Buffer;
  scopeId?: string | null;
  actor: Actor;
}): Promise<{ records: DsarRecord[]; skipped: string[] }> {
  await refuseDuringTrial(input.organisationId, 'file.upload');
  const request = await withOrganisation(input.organisationId, () =>
    db.transaction((tx) =>
      openRequest(tx, input.organisationId, input.requestId)
    )
  );
  // Outside the transaction, so the refusal of an infected file is kept.
  const planned = await planRecords({
    organisationId: input.organisationId,
    entityId: request.entityId,
    requestId: request.id,
    filename: input.filename,
    contentType: input.contentType,
    content: input.content,
    actor: input.actor
  });

  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      await openRequest(tx, input.organisationId, input.requestId);
      if (input.scopeId) {
        const [scope] = await tx
          .select({ id: dataSubjectRequestScope.id })
          .from(dataSubjectRequestScope)
          .where(
            and(
              eq(dataSubjectRequestScope.id, input.scopeId),
              eq(dataSubjectRequestScope.requestId, input.requestId)
            )
          );
        if (!scope)
          throw new RecordRefused(
            'That place searched is not on this request.'
          );
      }
      // A millisecond apart in upload order, so each attachment is listed and
      // numbered in the pack straight after its email. A mailbox takes
      // hundreds of them, so each upload starts after the request's latest
      // record (the request is locked) and never lands among its records.
      const [{ latest }] = await tx
        .select({
          latest: sql<Date | null>`max(${dsrRecords.createdAt})`.mapWith(
            dsrRecords.createdAt
          )
        })
        .from(dsrRecords)
        .where(eq(dsrRecords.requestId, input.requestId));
      let at = Math.max(Date.now(), (latest?.getTime() ?? 0) + 1);
      const out = {
        records: [] as DsarRecord[],
        skipped: [] as string[],
        seen: new Map<string, string>()
      };
      const store = async (
        p: PlannedRecord,
        parent: DsarRecord | null
      ): Promise<void> => {
        const [existing] = await tx
          .select({ filename: dsrRecords.filename })
          .from(dsrRecords)
          .where(
            and(
              eq(dsrRecords.requestId, input.requestId),
              eq(dsrRecords.sha256, p.sha256)
            )
          );
        const same = existing?.filename ?? out.seen.get(p.sha256);
        if (same !== undefined) {
          if (!parent && !planned.mailbox)
            throw new RecordRefused(
              `${p.filename} is the same file as ${same}, already on this request.`
            );
          out.skipped.push(
            `${p.filename} is the same file as ${same}, already on this request, so it was not added again.`
          );
          return;
        }
        out.seen.set(p.sha256, p.filename);
        const record = await insertRecord(tx, {
          organisationId: input.organisationId,
          entityId: request.entityId,
          requestId: request.id,
          scopeId: input.scopeId || null,
          parent,
          planned: p,
          createdAt: new Date(at++),
          actor: input.actor
        });
        out.records.push(record);
        for (const child of p.children) await store(child, record);
      };
      for (const p of planned.records) await store(p, null);
      if (out.records.length === 0)
        throw new RecordRefused(
          'Every message in it is already on this request.'
        );
      return { records: out.records, skipped: out.skipped };
    })
  );
}

/** One planned record stored, with its original where it is kept, and audited. */
async function insertRecord(
  tx: Tx,
  input: {
    organisationId: string;
    entityId: string;
    requestId: string;
    scopeId: string | null;
    parent: DsarRecord | null;
    planned: PlannedRecord;
    createdAt: Date;
    actor: Actor;
  }
): Promise<DsarRecord> {
  const { planned: p, parent } = input;
  const text = p.read.ok ? p.read.text : null;
  const [inserted] = await tx
    .insert(dsrRecords)
    .values({
      organisationId: input.organisationId,
      requestId: input.requestId,
      parentRecordId: parent?.id ?? null,
      scopeId: input.scopeId,
      filename: p.filename,
      contentType: p.contentType,
      byteSize: p.bytes,
      sha256: p.sha256,
      textStatus: p.read.ok ? 'read' : 'unreadable',
      unreadableReason: p.read.ok ? null : p.read.reason,
      textNote: p.read.ok ? p.read.note : null,
      extractedText: text,
      textSha256: text === null ? null : sha256(text),
      createdBy: input.actor.actorUserId ?? null,
      createdByLabel: input.actor.actorLabel,
      createdAt: input.createdAt
    })
    .returning();
  let record = inserted;
  if (p.file) {
    const document = await insertDocument(tx, {
      organisationId: input.organisationId,
      entityId: input.entityId,
      subjectType: 'dsr_record',
      subjectId: record.id,
      file: p.file,
      hashFilename: true,
      actor: input.actor
    });
    await tx
      .update(dsrRecords)
      .set({ documentId: document.id })
      .where(eq(dsrRecords.id, record.id));
    record = { ...record, documentId: document.id };
  }

  await appendAuditEvent(tx, {
    ...input.actor,
    organisationId: input.organisationId,
    entityId: input.entityId,
    action: 'dsr_record.added',
    subjectType: 'data_subject_request',
    subjectId: input.requestId,
    after: {
      record: record.id,
      parent: parent?.id ?? null,
      document: record.documentId,
      // The name can itself identify somebody, so only its hash.
      filenameSha256: sha256(p.filename),
      sha256: p.sha256,
      bytes: p.bytes,
      contentType: p.contentType,
      scanner: p.file?.scan?.scannerVersion ?? null,
      scope: input.scopeId,
      textSha256: record.textSha256,
      characters: text?.length ?? null
    }
  });
  if (!p.read.ok) {
    await appendAuditEvent(tx, {
      actorKind: 'system',
      actorUserId: null,
      actorLabel: 'text reader',
      organisationId: input.organisationId,
      entityId: input.entityId,
      action: 'dsr_record.unreadable',
      subjectType: 'data_subject_request',
      subjectId: input.requestId,
      after: { record: record.id, reason: p.read.reason }
    });
  }
  return record;
}

export type RecordSummary = DsarRecord & {
  pending: number;
  redacted: number;
  disclosed: number;
  scopeLabel: string | null;
};

/** What each redaction on these records comes to now, with the decisions behind it. */
export async function redactionStates(
  executor: Pick<Db, 'select'>,
  recordIds: string[]
) {
  if (recordIds.length === 0) return [];
  const redactions = await executor
    .select()
    .from(dsrRedactions)
    .where(inArray(dsrRedactions.recordId, recordIds))
    .orderBy(asc(dsrRedactions.start), asc(dsrRedactions.createdAt));
  const ids = redactions.map((r) => r.id);
  const decisions = ids.length
    ? await executor
        .select()
        .from(dsrRedactionDecisions)
        .where(inArray(dsrRedactionDecisions.redactionId, ids))
        .orderBy(asc(dsrRedactionDecisions.decidedAt))
    : [];
  const partyIds = [
    ...new Set(
      redactions.flatMap((r) => (r.thirdPartyId ? [r.thirdPartyId] : []))
    )
  ];
  const parties = partyIds.length
    ? await executor
        .select()
        .from(dsrThirdParties)
        .where(inArray(dsrThirdParties.id, partyIds))
    : [];
  const party = new Map(parties.map((p) => [p.id, p]));
  return redactions.map((r) => {
    const own = decisions.filter((d) => d.redactionId === r.id);
    return {
      redaction: r,
      decisions: own,
      thirdParty: r.thirdPartyId ? (party.get(r.thirdPartyId) ?? null) : null,
      ...stateOf(
        r,
        own,
        r.thirdPartyId ? (party.get(r.thirdPartyId) ?? null) : null
      )
    };
  });
}

/** The records on a request, with how far each has got. */
export async function recordsFor(
  organisationId: string,
  requestId: string
): Promise<RecordSummary[]> {
  return withOrganisation(organisationId, async () => {
    const rows = await db
      .select({ record: dsrRecords, scopeLabel: dataSubjectRequestScope.label })
      .from(dsrRecords)
      .leftJoin(
        dataSubjectRequestScope,
        eq(dataSubjectRequestScope.id, dsrRecords.scopeId)
      )
      .where(
        and(
          eq(dsrRecords.organisationId, organisationId),
          eq(dsrRecords.requestId, requestId)
        )
      )
      .orderBy(asc(dsrRecords.createdAt));
    const states = await redactionStates(
      db,
      rows.map((r) => r.record.id)
    );
    return rows.map(({ record, scopeLabel }) => {
      const mine = states.filter((s) => s.redaction.recordId === record.id);
      return {
        ...record,
        scopeLabel,
        pending: mine.filter((s) => s.state === 'pending').length,
        redacted: mine.filter((s) => s.state === 'redact').length,
        disclosed: mine.filter((s) => s.state === 'disclose').length
      };
    });
  });
}

/** One record, with the request, its redactions and the request's third parties. */
export async function loadRecord(organisationId: string, recordId: string) {
  return withOrganisation(organisationId, async () => {
    const [row] = await db
      .select({
        record: dsrRecords,
        request: dataSubjectRequests,
        foiAct: entities.foiAct,
        entityName: entities.name
      })
      .from(dsrRecords)
      .innerJoin(
        dataSubjectRequests,
        eq(dataSubjectRequests.id, dsrRecords.requestId)
      )
      .innerJoin(entities, eq(entities.id, dataSubjectRequests.entityId))
      .where(
        and(
          eq(dsrRecords.id, recordId),
          eq(dsrRecords.organisationId, organisationId)
        )
      );
    if (!row) return null;
    const redactions = await redactionStates(db, [recordId]);
    const thirdParties = await db
      .select()
      .from(dsrThirdParties)
      .where(eq(dsrThirdParties.requestId, row.request.id))
      .orderBy(asc(dsrThirdParties.createdAt));
    const opinions = await db
      .select()
      .from(dataSubjectRequestDecisions)
      .where(
        and(
          eq(dataSubjectRequestDecisions.requestId, row.request.id),
          eq(dataSubjectRequestDecisions.kind, 'health_opinion')
        )
      );
    // The email an attachment came in, to read it in its place.
    const [parent] = row.record.parentRecordId
      ? await db
          .select({ id: dsrRecords.id, filename: dsrRecords.filename })
          .from(dsrRecords)
          .where(eq(dsrRecords.id, row.record.parentRecordId))
      : [];
    return {
      ...row,
      parent: parent ?? null,
      redactions,
      thirdParties,
      opinions
    };
  });
}

/**
 * Note that a person opened a record or a disclosure: the first time, and
 * each time after. Shown to the approver as information, and said so where
 * the person works.
 */
export async function recordOpened(input: {
  organisationId: string;
  requestId: string;
  subject: { kind: 'record' | 'disclosure'; id: string };
  userId: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const [request] = await tx
        .select({
          id: dataSubjectRequests.id,
          entityId: dataSubjectRequests.entityId
        })
        .from(dataSubjectRequests)
        .where(
          and(
            eq(dataSubjectRequests.id, input.requestId),
            eq(dataSubjectRequests.organisationId, input.organisationId)
          )
        );
      if (!request) throw new RecordRefused('No such request.');
      const [row] = await tx
        .insert(dsrOpens)
        .values({
          organisationId: input.organisationId,
          requestId: request.id,
          subjectId: input.subject.id,
          userId: input.userId
        })
        .onConflictDoUpdate({
          target: [dsrOpens.subjectId, dsrOpens.userId],
          set: {
            lastOpenedAt: sql`now()`,
            opens: sql`${dsrOpens.opens} + 1`
          }
        })
        .returning();
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action:
          input.subject.kind === 'record'
            ? 'dsr_record.opened'
            : 'dsr_disclosure.opened',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        after: {
          [input.subject.kind]: input.subject.id,
          first: row.opens === 1,
          opens: row.opens
        }
      });
      return row;
    })
  );
}

/** When each person first opened each record of a request. */
export async function opensFor(organisationId: string, requestId: string) {
  return withOrganisation(organisationId, () =>
    db
      .select()
      .from(dsrOpens)
      .where(
        and(
          eq(dsrOpens.organisationId, organisationId),
          eq(dsrOpens.requestId, requestId)
        )
      )
  );
}

export type Disposition = Exclude<DsarRecord['disposition'], 'undecided'>;

/**
 * Decide what happens to a record as a whole: released with its redactions,
 * withheld entirely under a provision, left out as not the requester's data,
 * or, for an FOI public authority, left out as manual unstructured data under
 * s.24.
 */
export async function disposeRecord(input: {
  organisationId: string;
  recordId: string;
  disposition: Disposition;
  reason?: string | null;
  rationale?: string | null;
  /** For a withheld record: why telling the requester the provision would undermine its purpose. */
  reasonWithheld?: string | null;
  actor: Actor;
}) {
  const rationale = input.rationale?.trim() || null;
  const reasonWithheld =
    input.disposition === 'withhold'
      ? input.reasonWithheld?.trim() || null
      : null;
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const { record, request } = await lockedRecord(
        tx,
        input.organisationId,
        input.recordId
      );
      let reason: string | null = null;
      if (input.disposition === 'release') {
        if (record.textStatus !== 'read' && !record.outputDocumentId)
          throw new RecordRefused(
            'This record could not be read, so it cannot be regenerated with redactions. Withhold it, or redact it outside the platform and upload the result first.'
          );
      } else {
        if (!rationale)
          throw new RecordRefused(
            'Say why. Leaving a whole record out is a decision the requester and the regulator may ask about.'
          );
      }
      if (input.disposition === 'withhold') {
        const r = input.reason ? reasonFor(request, input.reason) : null;
        if (!r || !r.exemption)
          throw new RecordRefused(
            'Choose the provision relied on to withhold the whole record.'
          );
        if (r.needs) {
          throw new RecordRefused(
            `${r.provision} has tests of its own. Redact the passages it covers, recording what it needs, and release the rest; or record it on the request first and withhold under another provision.`
          );
        }
        reason = r.key;
      }
      if (input.disposition === 'manual_unstructured') {
        const [entity] = await tx
          .select({ foiAct: entities.foiAct })
          .from(entities)
          .where(eq(entities.id, request.entityId));
        if (
          !entity?.foiAct ||
          request.regime === 'dpa_part3' ||
          request.jurisdiction === 'eu'
        )
          throw new RecordRefused(
            'Section 24 is for FOI public authorities, under the UK GDPR. It is not available for this request.'
          );
        const [decision] = await tx
          .select({ id: dataSubjectRequestDecisions.id })
          .from(dataSubjectRequestDecisions)
          .where(
            and(
              eq(dataSubjectRequestDecisions.requestId, request.id),
              eq(dataSubjectRequestDecisions.kind, 'manual_unstructured')
            )
          );
        if (!decision)
          throw new RecordRefused(
            'Record the s.24 decision on the request first: which condition applies, or the cost estimate.'
          );
      }
      const cleared = await clearAttestation(tx, record, {
        outputUnchanged: true
      });
      await tx
        .update(dsrRecords)
        .set({
          disposition: input.disposition,
          dispositionReason: reason,
          dispositionRationale: rationale,
          dispositionReasonWithheld: reasonWithheld,
          disposedBy: input.actor.actorUserId ?? null,
          disposedAt: new Date()
        })
        .where(eq(dsrRecords.id, record.id));
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_record.disposed',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        before: { record: record.id, disposition: record.disposition },
        after: {
          record: record.id,
          disposition: input.disposition,
          reason,
          provision: reason ? reasonFor(request, reason)?.provision : null,
          rationale,
          reasonWithheld: Boolean(reasonWithheld),
          attestationCleared: cleared
        }
      });
    })
  );
}

/** What a record redacted outside the platform may be uploaded as: what the leak check can read in full. */
export const OUTPUT_TYPES = new Map([
  ['application/pdf', 'PDF'],
  ['text/plain', 'Plain text']
]);

/**
 * The manual route: the record redacted in the reviewer's own tool, uploaded
 * to be released in place of one generated from its text. It is checked like
 * any upload, and leak-checked with the rest of the disclosure. A later
 * upload replaces it; each is kept as a document.
 */
export async function addRecordOutput(input: {
  organisationId: string;
  recordId: string;
  filename: string;
  contentType: string;
  content: Buffer;
  actor: Actor;
}) {
  await refuseDuringTrial(input.organisationId, 'file.upload');
  if (!OUTPUT_TYPES.has(input.contentType))
    throw new RecordRefused(
      'Upload the redacted record as a PDF or a plain text file: the leak check reads those in full. Word and Excel files can hide text in headers, comments and earlier revisions.'
    );
  const [{ entityId, requestId }] = await withOrganisation(
    input.organisationId,
    () =>
      db
        .select({
          entityId: dataSubjectRequests.entityId,
          requestId: dsrRecords.requestId
        })
        .from(dsrRecords)
        .innerJoin(
          dataSubjectRequests,
          eq(dataSubjectRequests.id, dsrRecords.requestId)
        )
        .where(
          and(
            eq(dsrRecords.id, input.recordId),
            eq(dsrRecords.organisationId, input.organisationId)
          )
        )
  ).then((rows) => {
    if (!rows.length) throw new RecordRefused('No such record.');
    return rows;
  });
  const file = await checkFile({
    organisationId: input.organisationId,
    entityId,
    filename: input.filename,
    contentType: input.contentType,
    content: input.content,
    actor: input.actor,
    auditAs: { subjectType: 'data_subject_request', subjectId: requestId }
  });
  const readable = textFrom(file.contentType, file.content, {
    whole: true
  }).ok;
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const { record, request } = await lockedRecord(
        tx,
        input.organisationId,
        input.recordId
      );
      const document = await insertDocument(tx, {
        organisationId: input.organisationId,
        entityId: request.entityId,
        subjectType: 'dsr_record',
        subjectId: record.id,
        file,
        hashFilename: true,
        actor: input.actor
      });
      const cleared = await clearAttestation(tx, record);
      await tx
        .update(dsrRecords)
        .set({
          outputDocumentId: document.id,
          outputReadable: readable,
          checkedByEyeBy: null,
          checkedByEyeByLabel: null,
          checkedByEyeAt: null
        })
        .where(eq(dsrRecords.id, record.id));
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_record.output_uploaded',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        before: { record: record.id, output: record.outputDocumentId },
        after: {
          record: record.id,
          output: document.id,
          sha256: file.sha256,
          contentType: file.contentType,
          readable,
          attestationCleared: cleared
        }
      });
      return {
        readable,
        byEye: needsCheckingByEye({
          ...record,
          outputDocumentId: document.id,
          outputReadable: readable
        })
      };
    })
  );
}

/** Whether a record's output can only be checked by a person: the leak check cannot read it, or has nothing to search for. */
export function needsCheckingByEye(
  record: Pick<DsarRecord, 'outputDocumentId' | 'outputReadable' | 'textStatus'>
): boolean {
  return Boolean(
    record.outputDocumentId &&
    (record.outputReadable === false || record.textStatus !== 'read')
  );
}

/**
 * "Image only, checked by eye": the reviewer compared an output the leak check
 * cannot rely on against the original, and says so under their name. The
 * record is then shown in full to the approver, and the schedule says it was
 * checked by a person.
 */
export async function checkRecordByEye(input: {
  organisationId: string;
  recordId: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const { record, request } = await lockedRecord(
        tx,
        input.organisationId,
        input.recordId
      );
      if (!needsCheckingByEye(record))
        throw new RecordRefused(
          record.outputDocumentId
            ? 'The leak check can read this output, so it is checked by machine.'
            : 'Upload the record redacted outside the platform first.'
        );
      const at = new Date();
      await tx
        .update(dsrRecords)
        .set({
          checkedByEyeBy: input.actor.actorUserId ?? null,
          checkedByEyeByLabel: input.actor.actorLabel,
          checkedByEyeAt: at
        })
        .where(eq(dsrRecords.id, record.id));
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_record.checked_by_eye',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        after: {
          record: record.id,
          output: record.outputDocumentId,
          statement:
            'I compared the redacted output with the original, and everything decided to be left out is left out.'
        }
      });
    })
  );
}

/**
 * The reviewer's statement that they read the record in full, including what
 * was not highlighted. It is their statement, recorded under their name: the
 * platform does not pretend that scrolling proves reading.
 */
export async function attestRecord(input: {
  organisationId: string;
  recordId: string;
  actor: Actor;
}) {
  return withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const { record, request } = await lockedRecord(
        tx,
        input.organisationId,
        input.recordId
      );
      if (record.disposition === 'undecided')
        throw new RecordRefused(
          'Decide what happens to the record first: release it with its redactions, withhold it, or leave it out.'
        );
      const states = await redactionStates(tx, [record.id]);
      const pending = states.filter((s) => s.state === 'pending').length;
      if (record.disposition === 'release' && pending > 0)
        throw new RecordRefused(
          `${pending} ${pending === 1 ? 'redaction is' : 'redactions are'} still undecided. Nothing is redacted until a person decides it.`
        );
      const [{ undecided }] = await tx
        .select({ undecided: count() })
        .from(dsrSuggestions)
        .leftJoin(
          dsrSuggestionDecisions,
          eq(dsrSuggestionDecisions.suggestionId, dsrSuggestions.id)
        )
        .where(
          and(
            eq(dsrSuggestions.recordId, record.id),
            isNull(dsrSuggestionDecisions.id)
          )
        );
      if (record.disposition === 'release' && undecided > 0)
        throw new RecordRefused(
          `${undecided} ${undecided === 1 ? 'suggestion is' : 'suggestions are'} still undecided. Take each up or reject it with a reason.`
        );
      const at = new Date();
      await tx
        .update(dsrRecords)
        .set({
          attestedAt: at,
          attestedBy: input.actor.actorUserId ?? null,
          attestedByLabel: input.actor.actorLabel
        })
        .where(eq(dsrRecords.id, record.id));
      await appendAuditEvent(tx, {
        ...input.actor,
        organisationId: input.organisationId,
        entityId: request.entityId,
        action: 'dsr_record.attested',
        subjectType: 'data_subject_request',
        subjectId: request.id,
        after: {
          record: record.id,
          disposition: record.disposition,
          textSha256: record.textSha256,
          redacted: states.filter((s) => s.state === 'redact').length,
          disclosed: states.filter((s) => s.state === 'disclose').length,
          statement:
            'I have read this record in full, including what was not highlighted.'
        }
      });
    })
  );
}

/** Records that could not be read, counted by the reason, across the organisation: what sizes reading scans later. */
export async function unreadableCounts(organisationId: string) {
  return withOrganisation(organisationId, () =>
    db
      .select({
        reason: dsrRecords.unreadableReason,
        count: sql<number>`count(*)::int`
      })
      .from(dsrRecords)
      .where(
        and(
          eq(dsrRecords.organisationId, organisationId),
          eq(dsrRecords.textStatus, 'unreadable')
        )
      )
      .groupBy(dsrRecords.unreadableReason)
  );
}

/**
 * The request and entity something in a disclosure belongs to, for an action
 * to check the capability against before it acts. Null where it is not this
 * organisation's.
 */
export async function dsarEntityOf(
  organisationId: string,
  of:
    | { requestId: string }
    | { recordId: string }
    | { redactionId: string }
    | { suggestionId: string }
    | { thirdPartyId: string }
): Promise<{ requestId: string; entityId: string } | null> {
  return withOrganisation(organisationId, async () => {
    const requestId =
      'requestId' in of
        ? of.requestId
        : 'recordId' in of
          ? (
              await db
                .select({ id: dsrRecords.requestId })
                .from(dsrRecords)
                .where(
                  and(
                    eq(dsrRecords.id, of.recordId),
                    eq(dsrRecords.organisationId, organisationId)
                  )
                )
            )[0]?.id
          : 'redactionId' in of
            ? (
                await db
                  .select({ id: dsrRedactions.requestId })
                  .from(dsrRedactions)
                  .where(
                    and(
                      eq(dsrRedactions.id, of.redactionId),
                      eq(dsrRedactions.organisationId, organisationId)
                    )
                  )
              )[0]?.id
            : 'suggestionId' in of
              ? (
                  await db
                    .select({ id: dsrSuggestions.requestId })
                    .from(dsrSuggestions)
                    .where(
                      and(
                        eq(dsrSuggestions.id, of.suggestionId),
                        eq(dsrSuggestions.organisationId, organisationId)
                      )
                    )
                )[0]?.id
              : (
                  await db
                    .select({ id: dsrThirdParties.requestId })
                    .from(dsrThirdParties)
                    .where(
                      and(
                        eq(dsrThirdParties.id, of.thirdPartyId),
                        eq(dsrThirdParties.organisationId, organisationId)
                      )
                    )
                )[0]?.id;
    if (!requestId) return null;
    const [request] = await db
      .select({ entityId: dataSubjectRequests.entityId })
      .from(dataSubjectRequests)
      .where(
        and(
          eq(dataSubjectRequests.id, requestId),
          eq(dataSubjectRequests.organisationId, organisationId)
        )
      );
    return request ? { requestId, entityId: request.entityId } : null;
  });
}
