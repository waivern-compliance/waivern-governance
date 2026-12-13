import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { HelpLink } from '@/components/help/HelpLink';
import { NotPermitted } from '@/components/NotPermitted';
import { opinionInPeriod, type HealthOpinion } from '@/lib/dpa2018/exemptions';
import { DISPOSITION_LABEL } from '@/lib/dsar/labels';
import { reasonFor, reasonsFor } from '@/lib/dsar/reasons';
import { segments } from '@/lib/dsar/spans';
import { can } from '@/lib/rbac';
import { getActiveSession } from '@/lib/session';
import { carriedFrom } from '@/services/dsar-propagate';
import {
  READING_UNAVAILABLE,
  readingAvailable,
  recordSuggestions,
  runsFor
} from '@/services/dsar-read';
import { recordQueued } from '@/services/dsar-read-queue';
import { loadRecord, needsCheckingByEye } from '@/services/dsar-records';

import { ActionForm } from '../../../ActionForm';
import { inputClass, Label, stamp } from '../../../fields';
import {
  addRedactionAction,
  attestRecordAction,
  checkByEyeAction,
  confirmMentionsAction,
  decideRedactionAction,
  disposeRecordAction,
  readRecordAction,
  recordOpenedAction,
  rejectSuggestionAction,
  uploadOutputAction
} from '../actions';
import { Opened } from '../Opened';
import {
  Workbench,
  type WorkbenchItem,
  type WorkbenchSuggestion
} from './Workbench';

const CAPACITY: Record<string, string> = {
  official: 'appears to act in an official capacity',
  private: 'appears to act privately',
  unknown: 'capacity unclear'
};

const PARA17: Record<string, string> = {
  health: 'possibly a health professional (para 17)',
  social_work: 'possibly a social worker (para 17)',
  education: 'possibly working in education (para 17)'
};

const OUTCOME: Record<string, string> = {
  redact: 'Redacted',
  disclose: 'Disclosed',
  changed: 'Changed'
};

/**
 * The redaction workbench: one record's full text, every redaction on it,
 * the mentions of third parties to confirm, and what happens to the record.
 */
export default async function WorkbenchPage({
  params
}: {
  params: Promise<{ id: string; recordId: string }>;
}) {
  const { id, recordId } = await params;
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');
  const loaded = await loadRecord(active.membership.organisationId, recordId);
  if (!loaded || loaded.request.id !== id) notFound();
  const { record, request, redactions, thirdParties } = loaded;
  if (!can(active.membership.grants, 'dsr.handle', request.entityId)) {
    return (
      <NotPermitted
        what={`${request.reference} is a request from a data subject, and`}
        organisationName={active.membership.organisationName}
      />
    );
  }
  const editable = !request.closedAt;
  const organisationId = active.membership.organisationId;
  const [allSuggestions, runs, canRead, queued] = await Promise.all([
    recordSuggestions(organisationId, record.id),
    runsFor(organisationId, record.id),
    readingAvailable(organisationId),
    recordQueued(organisationId, record.id)
  ]);
  const reasons = reasonsFor(request);
  const words = (key: string | null) => {
    const r = key ? reasonFor(request, key) : null;
    return r ? `${r.provision ? `${r.provision}: ` : ''}${r.label}` : null;
  };
  const now = new Date();
  const opinions = loaded.opinions
    .filter((o) => {
      const d = o.detail as HealthOpinion;
      return d.testMet && opinionInPeriod(d, now);
    })
    .map((o) => {
      const d = o.detail as HealthOpinion;
      return { id: o.id, label: `${d.professionalRole}, ${d.givenOn}` };
    });
  const items: WorkbenchItem[] = redactions.map((s) => ({
    id: s.redaction.id,
    start: s.span.start,
    end: s.span.end,
    state: s.state,
    reason: words(s.reason),
    reasonKey: s.reason,
    mention: s.thirdParty?.label ?? null,
    special: s.redaction.category === 'third_party_special',
    decisions: s.decisions.map((d) => ({
      outcome: OUTCOME[d.outcome],
      reason: words(d.reason),
      rationale: d.rationale,
      by: d.decidedByLabel,
      at: stamp(d.decidedAt) ?? ''
    }))
  }));
  const undecided = allSuggestions.filter((g) => !g.decision);
  const carried = await carriedFrom(
    organisationId,
    undecided.flatMap((g) => (g.sourceRedactionId ? [g.sourceRedactionId] : []))
  );
  const sourceOf = (g: (typeof undecided)[number]) => {
    if (g.origin === 'pattern')
      return `Pattern match: ${g.kind ?? 'identifier'}`;
    if (g.origin === 'model') return 'Suggested by the model';
    const from = g.sourceRedactionId ? carried.get(g.sourceRedactionId) : null;
    const where = from ? `in ${from.filename}` : 'in another record';
    return g.thirdPartyId
      ? `Marked as a mention ${where}`
      : `Redacted ${where}`;
  };
  const suggestions: WorkbenchSuggestion[] = undecided.map((g) => ({
    id: g.id,
    start: g.start,
    end: g.end,
    origin: g.origin,
    // A carried mention is proposed as the same person's; carried redacted
    // text, with the reason it was redacted for there.
    mode:
      g.origin === 'propagated'
        ? g.thirdPartyId
          ? 'mention'
          : 'redact'
        : g.category === 'third_party' || g.category === 'third_party_special'
          ? 'mention'
          : 'redact',
    special: g.category === 'third_party_special',
    thirdPartyId: g.thirdPartyId,
    source: sourceOf(g),
    person: g.personLabel
      ? [
          g.personLabel,
          g.capacity ? CAPACITY[g.capacity] : null,
          g.para17 ? PARA17[g.para17] : null
        ]
          .filter(Boolean)
          .join(', ')
      : null,
    reason: words(g.proposedReason),
    reasonKey: g.proposedReason,
    modelReason: g.modelReason
  }));
  const rejected = allSuggestions.filter(
    (g) => g.decision?.outcome === 'rejected'
  );
  const latestRun = runs[0] ?? null;
  const text = record.extractedText ?? '';
  const pending = items.filter((i) => i.state === 'pending').length;
  const mentionsBy = thirdParties
    .map((p) => ({
      party: p,
      mentions: redactions.filter((s) => s.redaction.thirdPartyId === p.id)
    }))
    .filter((m) => m.mentions.length > 0);
  const disposable = reasons.filter((r) => r.exemption && !r.needs);

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-6 py-10">
      <Opened
        note={recordOpenedAction.bind(null, request.id, {
          kind: 'record',
          id: record.id
        })}
      />
      <header className="space-y-2 border-b border-line pb-5">
        <Link
          href={`/app/requests/${request.id}/records`}
          className="text-xs text-ink-soft hover:text-brand"
        >
          ← {request.reference} records
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">
          {record.filename}
        </h1>
        {loaded.parent ? (
          <p className="text-xs text-ink-soft">
            Attached to{' '}
            <Link
              href={`/app/requests/${request.id}/records/${loaded.parent.id}`}
              className="text-brand hover:underline"
            >
              {loaded.parent.filename}
            </Link>
          </p>
        ) : null}
        <p className="text-xs text-ink-soft">
          {DISPOSITION_LABEL[record.disposition]} · {items.length} marked ·{' '}
          {pending} to decide · {suggestions.length} suggested ·{' '}
          {record.attestedAt
            ? `read in full by ${record.attestedByLabel} ${stamp(record.attestedAt)}`
            : 'not yet attested'}
        </p>
        <p className="max-w-prose rounded border border-line bg-ground px-3 py-2 text-xs text-ink-soft">
          When you first opened this record, every action you take on it, and
          when you attest it are recorded. They are shown to the person who
          approves the disclosure, with the time from first opening to
          attestation, and are kept in the audit trail.
        </p>
        <HelpLink topic="subject-access-records" />
      </header>

      {record.textStatus === 'read' ? (
        <section className="space-y-3 rounded border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">Suggestions</h2>
          <p className="max-w-prose text-xs text-ink-soft">
            A reading proposes what to look at; it decides nothing, and it
            misses things. Identifiers such as email addresses and telephone
            numbers are found by their shape. Your organisation&apos;s model can
            also read the record for other people, indirect identifiers and
            passages that may be exempt: the requester&apos;s name and
            identifiers are replaced before it is sent. Take each suggestion up
            or reject it with a reason, and read the whole record either way.
          </p>
          {latestRun ? (
            <p className="text-xs text-ink-soft">
              Last read {stamp(latestRun.createdAt)} by{' '}
              {latestRun.requestedByLabel}
              {latestRun.model
                ? ` with ${latestRun.model} (instructions ${latestRun.promptVersion})`
                : ', identifiers only'}
              : {latestRun.patternFindings} by pattern,{' '}
              {latestRun.modelFindings} by the model
              {latestRun.droppedFindings
                ? `, ${latestRun.droppedFindings} left out because they could not be found in the text`
                : ''}
              .{latestRun.failure ? ` ${latestRun.failure}` : ''}
              {rejected.length ? ` ${rejected.length} rejected so far.` : ''}
            </p>
          ) : null}
          {queued ? (
            <p className="text-xs text-ink-soft">
              {queued === 'running'
                ? 'Being read now, with the rest of the request. Its suggestions appear here when it finishes.'
                : 'Waiting to be read with the rest of the request. Its suggestions appear here when it has been.'}
            </p>
          ) : null}
          {!canRead ? (
            <p className="max-w-prose text-xs text-amber-900">
              {READING_UNAVAILABLE}
            </p>
          ) : null}
          {editable ? (
            <div className="flex flex-wrap gap-3">
              {canRead ? (
                <ActionForm
                  action={readRecordAction.bind(null, record.id)}
                  submit="Read it with your organisation's model"
                  pendingLabel="Reading… this can take a minute"
                >
                  <input
                    type="hidden"
                    name="mode"
                    value="model"
                  />
                </ActionForm>
              ) : null}
              {runs.length === 0 ? (
                <ActionForm
                  action={readRecordAction.bind(null, record.id)}
                  submit="Find identifiers by pattern"
                >
                  <input
                    type="hidden"
                    name="mode"
                    value="patterns"
                  />
                </ActionForm>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {record.textStatus === 'unreadable' ? (
        <p className="max-w-prose rounded border border-amber-700 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          This record could not be read: {record.unreadableReason} Withhold it,
          or leave it out, below; or redact it outside the platform, upload the
          result as its output below, and compare the two by eye.
        </p>
      ) : (
        <Workbench
          text={text}
          segments={segments(text.length, [
            ...items.map((i) => ({ id: i.id, start: i.start, end: i.end })),
            ...suggestions.map((g) => ({
              id: g.id,
              start: g.start,
              end: g.end
            }))
          ])}
          items={items}
          suggestions={suggestions}
          rejectAction={rejectSuggestionAction.bind(null, record.id)}
          reasons={reasons}
          parties={thirdParties.map((p) => ({ id: p.id, label: p.label }))}
          opinions={opinions}
          editable={editable}
          addAction={addRedactionAction.bind(null, record.id)}
          decideAction={decideRedactionAction}
        />
      )}

      {mentionsBy.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Mentions of third parties</h2>
          <p className="max-w-prose text-xs text-ink-soft">
            Each mention follows the decision made about the person. Check each
            one in the record, then confirm it: for this person, in this record.
          </p>
          {mentionsBy.map(({ party, mentions }) => (
            <ActionForm
              key={party.id}
              action={confirmMentionsAction.bind(null, record.id, party.id)}
              submit={`Confirm the ticked mentions of ${party.label}`}
            >
              <h3 className="text-sm font-medium">
                {party.label}:{' '}
                {party.decision === 'undecided' ? (
                  <Link
                    href={`/app/requests/${request.id}/third-parties`}
                    className="text-amber-900 underline"
                  >
                    not yet decided
                  </Link>
                ) : party.decision === 'redact' ? (
                  'redact'
                ) : (
                  'disclose'
                )}
              </h3>
              <ul className="space-y-1 text-sm">
                {mentions.map((m) => (
                  <li key={m.redaction.id}>
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        name="redactionId"
                        value={m.redaction.id}
                        defaultChecked={false}
                        disabled={m.state !== 'pending'}
                        className="mt-1 accent-brand"
                      />
                      <span>
                        “{text.slice(m.span.start, m.span.end)}”{' '}
                        <span className="text-xs text-ink-soft">
                          {m.state === 'pending'
                            ? 'to confirm'
                            : m.state === 'redact'
                              ? 'confirmed: redacted'
                              : 'confirmed: disclosed'}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </ActionForm>
          ))}
        </section>
      ) : null}

      {editable ? (
        <div className="grid gap-4 md:grid-cols-2">
          <ActionForm
            action={disposeRecordAction.bind(null, record.id)}
            submit="Save what happens to it"
          >
            <h2 className="text-sm font-semibold">The record as a whole</h2>
            <label className="block space-y-1">
              <Label text="What happens to it" />
              <select
                name="disposition"
                defaultValue={
                  record.disposition === 'undecided'
                    ? 'release'
                    : record.disposition
                }
                className={inputClass}
              >
                {['release', 'withhold', 'not_requester'].map((d) => (
                  <option
                    key={d}
                    value={d}
                  >
                    {DISPOSITION_LABEL[d]}
                  </option>
                ))}
                {loaded.foiAct &&
                request.regime === 'gdpr' &&
                request.jurisdiction !== 'eu' ? (
                  <option value="manual_unstructured">
                    {DISPOSITION_LABEL.manual_unstructured}
                  </option>
                ) : null}
              </select>
            </label>
            <label className="block space-y-1">
              <Label
                text="If withheld, the provision"
                hint="A paragraph with tests of its own is applied passage by passage instead."
              />
              <select
                name="reason"
                defaultValue={record.dispositionReason ?? ''}
                className={inputClass}
              >
                <option value="">None</option>
                {disposable.map((r) => (
                  <option
                    key={r.key}
                    value={r.key}
                  >
                    {r.provision.replace('DPA 2018 ', '')} - {r.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                name="withholdReason"
                defaultChecked={Boolean(record.dispositionReasonWithheld)}
                className="mt-1 accent-brand"
              />
              <span>
                Do not tell the requester the provision: telling them would
                undermine its purpose. The schedule then says only that the
                record was not given.
              </span>
            </label>
            <label className="block space-y-1">
              <Label
                text="If so, why"
                hint="Recorded for the approver and the regulator, never given to the requester."
              />
              <input
                name="reasonWithheld"
                defaultValue={record.dispositionReasonWithheld ?? ''}
                className={inputClass}
              />
            </label>
            <label className="block space-y-1">
              <Label
                text="Why"
                hint="Required to leave the whole record out."
              />
              <textarea
                name="rationale"
                rows={2}
                defaultValue={record.dispositionRationale ?? ''}
                className={inputClass}
              />
            </label>
          </ActionForm>

          <ActionForm
            action={attestRecordAction.bind(null, record.id)}
            submit="Record my statement"
          >
            <h2 className="text-sm font-semibold">Read in full</h2>
            <label className="flex items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                name="statement"
                className="mt-1 accent-brand"
              />
              <span>
                I have read this record in full, including what was not
                highlighted.
              </span>
            </label>
            <p className="text-xs text-ink-soft">
              Recorded under your name. Any later change to its redactions or
              what happens to it clears the statement, and it is made again.
            </p>
          </ActionForm>
        </div>
      ) : null}

      <section className="space-y-3 rounded border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold">What the requester receives</h2>
        <p className="max-w-prose text-xs text-ink-soft">
          {record.outputDocumentId
            ? 'The version redacted outside the platform, uploaded below, is released in place of one generated from the text.'
            : record.textStatus === 'read'
              ? 'A text PDF generated from this record with the redactions removed. Its layout is not kept. Where layout matters, redact it in your own tool, upload the result here, and mark the same passages above so the leak check knows what to look for.'
              : 'Nothing yet: this record could not be read, so redact it in your own tool and upload the result.'}
        </p>
        <p className="flex flex-wrap gap-3 text-xs">
          {record.documentId ? (
            <a
              href={`/api/documents/${record.documentId}`}
              className="text-brand underline"
            >
              The original
            </a>
          ) : null}
          {record.outputDocumentId ? (
            <a
              href={`/api/documents/${record.outputDocumentId}`}
              className="text-brand underline"
            >
              The version redacted by hand
            </a>
          ) : null}
          {record.checkedByEyeAt ? (
            <span className="text-ink-soft">
              Checked by eye by {record.checkedByEyeByLabel}{' '}
              {stamp(record.checkedByEyeAt)}
            </span>
          ) : null}
        </p>
        {editable ? (
          <div className="grid gap-4 md:grid-cols-2">
            <ActionForm
              action={uploadOutputAction.bind(null, record.id)}
              submit={
                record.outputDocumentId
                  ? 'Replace the redacted version'
                  : 'Upload the redacted version'
              }
              pendingLabel="Uploading…"
            >
              <label className="block space-y-1">
                <Label
                  text="Redacted outside the platform"
                  hint="PDF or plain text, which the leak check reads in full. Flatten it when you export, so nothing redacted stays underneath."
                />
                <input
                  name="file"
                  type="file"
                  accept=".pdf,.txt,application/pdf,text/plain"
                  className="block text-sm"
                />
              </label>
            </ActionForm>
            {needsCheckingByEye(record) ? (
              <ActionForm
                action={checkByEyeAction.bind(null, record.id)}
                submit="Record my statement"
              >
                <h3 className="text-sm font-semibold">Checked by eye</h3>
                <p className="text-xs text-ink-soft">
                  {record.textStatus !== 'read'
                    ? 'The original could not be read, so the leak check has nothing to search for.'
                    : 'The uploaded version has no text the leak check can read.'}{' '}
                  Compare it with the original yourself. The approver sees the
                  record in full, and the schedule says it was checked by a
                  person rather than by machine.
                </p>
                <label className="flex items-start gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    name="statement"
                    className="mt-1 accent-brand"
                  />
                  <span>
                    I compared the redacted version with the original, and
                    everything decided to be left out is left out.
                  </span>
                </label>
              </ActionForm>
            ) : null}
          </div>
        ) : null}
      </section>
    </main>
  );
}
