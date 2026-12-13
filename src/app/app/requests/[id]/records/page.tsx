import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { HelpLink } from '@/components/help/HelpLink';
import { NotPermitted } from '@/components/NotPermitted';
import { DISPOSITION_LABEL } from '@/lib/dsar/labels';
import { reasonFor } from '@/lib/dsar/reasons';
import { can } from '@/lib/rbac';
import { getActiveSession } from '@/lib/session';
import { loadRequest } from '@/services/data-subject-requests';
import { propagationFor } from '@/services/dsar-propagate';
import { READING_UNAVAILABLE, readingAvailable } from '@/services/dsar-read';
import { readingQueueFor } from '@/services/dsar-read-queue';
import { recordsFor } from '@/services/dsar-records';
import { thirdPartiesFor } from '@/services/dsar-third-parties';

import { ActionForm } from '../../ActionForm';
import { stamp } from '../../fields';
import {
  cancelReadingAction,
  proposeAcrossRecordsAction,
  queueReadingAction,
  uploadRecordAction
} from './actions';
import { ReadingProgress } from './ReadingProgress';
import { RecordUpload } from './RecordUpload';

/**
 * The records found for a subject access request: what was uploaded, what
 * could be read, and how far each has got towards disclosure.
 */
export default async function RecordsPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');
  const organisationId = active.membership.organisationId;
  const loaded = await loadRequest(id, organisationId);
  if (!loaded) notFound();
  const { request } = loaded;
  if (!can(active.membership.grants, 'dsr.handle', request.entityId)) {
    return (
      <NotPermitted
        what={`${request.reference} is a request from a data subject, and`}
        organisationName={active.membership.organisationName}
      />
    );
  }
  const records = await recordsFor(organisationId, request.id);
  const parties = await thirdPartiesFor(organisationId, request.id);
  const queue = await readingQueueFor(organisationId, request.id);
  const canRead = await readingAvailable(organisationId);
  const withText = records.filter((r) => r.textStatus === 'read').length;
  const reading = queue.queued + queue.running > 0;
  const carry = await propagationFor(organisationId, request.id);
  const inconsistentPlaces = carry.inconsistent.reduce(
    (n, i) => n + i.places,
    0
  );
  const open = !request.closedAt;
  const mayUpload = can(
    active.membership.grants,
    'file.upload',
    request.entityId
  );
  const unreadable = new Map<string, number>();
  for (const r of records)
    if (r.textStatus === 'unreadable')
      unreadable.set(
        r.unreadableReason ?? 'Unknown',
        (unreadable.get(r.unreadableReason ?? 'Unknown') ?? 0) + 1
      );
  const attested = records.filter((r) => r.attestedAt).length;
  // Each attachment beneath the email it came in.
  const children = new Map<string | null, typeof records>();
  for (const r of records)
    children.set(r.parentRecordId, [
      ...(children.get(r.parentRecordId) ?? []),
      r
    ]);
  const filenames = new Map(records.map((r) => [r.id, r.filename]));
  const listed: Array<{ r: (typeof records)[number]; depth: number }> = [];
  const visit = (parent: string | null, depth: number) => {
    for (const r of children.get(parent) ?? []) {
      listed.push({ r, depth });
      visit(r.id, depth + 1);
    }
  };
  visit(null, 0);

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-12">
      <header className="space-y-2 border-b border-line pb-6">
        <Link
          href={`/app/requests/${request.id}`}
          className="text-xs text-ink-soft hover:text-brand"
        >
          ← {request.reference}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          Records and redaction
        </h1>
        <p className="max-w-prose text-sm text-ink-soft">
          The records your search found for this request. Open each to read it
          in full, redact what may be withheld with the reason, and say what
          happens to it. Nothing is redacted until a person decides it, and a
          second person approves the disclosure before it is released.
        </p>
        <p className="text-xs text-ink-soft">
          {records.length} {records.length === 1 ? 'record' : 'records'} ·{' '}
          {attested} read in full and attested · {parties.length} third{' '}
          {parties.length === 1 ? 'party' : 'parties'}
        </p>
        <HelpLink topic="subject-access-records" />
      </header>

      <section className="space-y-2 rounded border border-amber-700 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <p>
          Upload copies. Do not delete or change anything in your own systems
          because a request has been made: altering or destroying information to
          stop it being disclosed is an offence (Data Protection Act 2018
          s.173). The originals uploaded here are never altered either; the
          disclosure is generated afresh from their text.
        </p>
      </section>

      {open && mayUpload ? (
        <div className="space-y-2">
          <RecordUpload
            action={uploadRecordAction.bind(null, request.id)}
            scope={loaded.scope.map((s) => ({ id: s.id, label: s.label }))}
          />
          <p className="max-w-prose text-xs text-ink-soft">
            Emails: add each message as an .eml or .msg file, or a mailbox
            exported as MBOX, which is split into one record per message. The
            From, To, Cc, Date and Subject lines are part of the text you
            review, since the people they name are, and each attachment becomes
            a record of its own beneath its email, scanned and read the same
            way. An Outlook data file (.pst or .ost) is not read: export the
            messages your search found from it. Scans and photographs have no
            text to read, so they are listed as unreadable: redact them outside
            the platform. Old .doc and .xls files must be saved as .docx or
            .xlsx first.
          </p>
        </div>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Records ({records.length})</h2>
        {records.length === 0 ? (
          <p className="text-sm text-ink-soft">None added yet.</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded border border-line bg-surface">
            {listed.map(({ r, depth }) => (
              <li
                key={r.id}
                className="space-y-1 px-4 py-3"
                style={{ paddingLeft: `${1 + depth * 1.5}rem` }}
              >
                {r.parentRecordId ? (
                  <p className="text-xs text-ink-soft">
                    Attached to {filenames.get(r.parentRecordId)}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <Link
                    href={`/app/requests/${request.id}/records/${r.id}`}
                    className="text-sm font-medium text-brand hover:underline"
                  >
                    {r.filename}
                  </Link>
                  <span className="text-xs text-ink-soft">
                    {DISPOSITION_LABEL[r.disposition]}
                    {r.disposition === 'withhold' && r.dispositionReason
                      ? ` (${reasonFor(request, r.dispositionReason)?.provision ?? r.dispositionReason})`
                      : ''}
                  </span>
                </div>
                {r.textStatus === 'unreadable' ? (
                  <p className="text-xs text-amber-900">
                    Could not be read: {r.unreadableReason}
                  </p>
                ) : (
                  <p className="text-xs text-ink-soft">
                    {r.redacted} redacted · {r.disclosed} kept after review ·{' '}
                    {r.pending > 0 ? (
                      <span className="text-amber-900">
                        {r.pending} to decide
                      </span>
                    ) : (
                      'nothing waiting'
                    )}
                    {r.textNote ? ` · ${r.textNote}` : ''}
                  </p>
                )}
                <p className="font-mono text-[11px] text-ink-soft">
                  {r.scopeLabel ? `From ${r.scopeLabel} · ` : ''}
                  added by {r.createdByLabel} {stamp(r.createdAt)}
                  {r.attestedAt
                    ? ` · read in full by ${r.attestedByLabel} ${stamp(r.attestedAt)}`
                    : ' · not yet attested'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {withText > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Reading for suggestions</h2>
          <ReadingProgress active={reading} />
          <p className="max-w-prose text-xs text-ink-soft">
            Read every record that has text, rather than opening each in turn.
            It runs in the background, so you can carry on working or leave the
            page; records already read this way are not read again. What it
            finds are suggestions, decided in each record as usual.
          </p>
          {reading || queue.done > 0 || queue.failed.length > 0 ? (
            <p className="text-xs text-ink-soft">
              {queue.running > 0 ? `${queue.running} being read · ` : ''}
              {queue.queued > 0 ? `${queue.queued} waiting · ` : ''}
              {queue.done} read in the background
              {queue.failed.length > 0 ? (
                <span className="text-amber-900">
                  {' '}
                  · {queue.failed.length} could not be read
                </span>
              ) : null}
              {reading ? '. This page updates as they finish.' : '.'}
            </p>
          ) : null}
          {queue.failed.length > 0 ? (
            <ul className="space-y-1 text-xs text-amber-900">
              {queue.failed.map((f) => (
                <li key={f.jobId}>
                  <Link
                    href={`/app/requests/${request.id}/records/${f.recordId}`}
                    className="underline"
                  >
                    {f.filename}
                  </Link>
                  {f.withModel ? ' (by the model)' : ' (by pattern)'}:{' '}
                  {f.failure}
                </li>
              ))}
            </ul>
          ) : null}
          {!canRead ? (
            <p className="max-w-prose text-xs text-amber-900">
              {READING_UNAVAILABLE}
            </p>
          ) : null}
          {open ? (
            <div className="flex flex-wrap gap-3">
              {canRead ? (
                <ActionForm
                  action={queueReadingAction.bind(null, request.id)}
                  submit="Read every record with your organisation's model"
                >
                  <input
                    type="hidden"
                    name="mode"
                    value="model"
                  />
                </ActionForm>
              ) : null}
              <ActionForm
                action={queueReadingAction.bind(null, request.id)}
                submit="Find identifiers in every record by pattern"
              >
                <input
                  type="hidden"
                  name="mode"
                  value="patterns"
                />
              </ActionForm>
              {queue.queued > 0 ? (
                <ActionForm
                  action={cancelReadingAction.bind(null, request.id)}
                  submit="Stop reading the rest"
                >
                  {null}
                </ActionForm>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {withText > 1 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Across records</h2>
          <p className="max-w-prose text-xs text-ink-soft">
            Email threads quote earlier messages, and the same person is named
            in record after record. Text you redact, or mark as a mention of a
            person, is looked for in every record that may be released; where it
            appears with nothing decided about it, it can be proposed there, to
            take up or reject like any other suggestion. Quoting marks, line
            breaks and capitals are ignored when comparing.
          </p>
          {inconsistentPlaces > 0 ? (
            <div className="space-y-1 rounded border border-amber-700 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <p>
                Text redacted in one record appears in {inconsistentPlaces}{' '}
                {inconsistentPlaces === 1 ? 'place' : 'places'} elsewhere with
                nothing decided about {inconsistentPlaces === 1 ? 'it' : 'them'}
                . The disclosure cannot be submitted until each is decided.
              </p>
              <ul className="text-xs">
                {carry.inconsistent.map((i) => (
                  <li key={i.recordId}>
                    <Link
                      href={`/app/requests/${request.id}/records/${i.recordId}`}
                      className="underline"
                    >
                      {i.filename}
                    </Link>
                    : {i.places} {i.places === 1 ? 'place' : 'places'}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-ink-soft">
              Everywhere redacted text appears, something is decided about it.
            </p>
          )}
          {open ? (
            <ActionForm
              action={proposeAcrossRecordsAction.bind(null, request.id)}
              submit={
                carry.toPropose > 0
                  ? `Propose ${carry.toPropose} ${carry.toPropose === 1 ? 'place' : 'places'} as suggestions`
                  : 'Look again for places to propose'
              }
            >
              {null}
            </ActionForm>
          ) : null}
        </section>
      ) : null}

      {unreadable.size > 0 ? (
        <section className="space-y-1">
          <h2 className="text-sm font-semibold">Unreadable, by reason</h2>
          <ul className="text-sm text-ink-soft">
            {[...unreadable].map(([reason, count]) => (
              <li key={reason}>
                {count} × {reason}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">
          Third parties ({parties.length})
        </h2>
        <p className="max-w-prose text-xs text-ink-soft">
          People other than the requester the records mention. Each is decided
          once, weighing Schedule 2 paragraph 16(3), and every mention of them
          is then confirmed against that decision.
        </p>
        <Link
          href={`/app/requests/${request.id}/third-parties`}
          className="inline-block rounded border border-line bg-surface px-3 py-1.5 text-sm hover:border-brand"
        >
          Open the third parties panel
          {parties.some((p) => p.decision === 'undecided' || p.toConfirm > 0)
            ? ` (${parties.filter((p) => p.decision === 'undecided').length} undecided, ${parties.reduce((n, p) => n + p.toConfirm, 0)} mentions to confirm)`
            : ''}
        </Link>
      </section>
    </main>
  );
}
