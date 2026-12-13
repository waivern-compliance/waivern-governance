import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { HelpLink } from '@/components/help/HelpLink';
import { NotPermitted } from '@/components/NotPermitted';
import { DISPOSITION_LABEL } from '@/lib/dsar/labels';
import { FULL_REASON_LABEL } from '@/lib/dsar/review';
import { can } from '@/lib/rbac';
import { getActiveSession } from '@/lib/session';
import { disclosureFor, disclosureReview } from '@/services/dsar-disclosure';
import { dsarEntityOf } from '@/services/dsar-records';

import { ActionForm } from '../../ActionForm';
import { ChannelSelect, inputClass, Label, stamp } from '../../fields';
import { Opened } from '../records/Opened';
import {
  approveDisclosureAction,
  checkItemAction,
  disclosureOpenedAction,
  releaseDisclosureAction,
  returnDisclosureAction,
  submitDisclosureAction
} from './actions';

const STATUS: Record<string, string> = {
  awaiting_approval: 'Waiting for approval',
  returned: 'Returned to the handler',
  approved: 'Approved, not yet released',
  released: 'Released',
  superseded: 'Replaced by a later version'
};

const LEAK: Record<string, string> = {
  passed: 'Passed',
  failed: 'Failed',
  unreadable: 'Could not be read',
  checked_by_eye: 'Checked by eye'
};

/**
 * The disclosure pack for a request: submitted by the handler, looked at and
 * approved by a second person, then released. The approver reaches it without
 * handling requests, through their task.
 */
export default async function DisclosurePage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');
  const org = active.membership.organisationId;
  const found = await dsarEntityOf(org, { requestId: id });
  if (!found) notFound();
  const grants = active.membership.grants;
  const handles = can(grants, 'dsr.handle', found.entityId);
  const approves = can(grants, 'dsr.approve_disclosure', found.entityId);
  if (!handles && !approves)
    return (
      <NotPermitted
        what="A disclosure to a data subject is their personal data, and"
        organisationName={active.membership.organisationName}
      />
    );

  const data = await disclosureFor(org, id);
  const current = data.versions.find((v) => v.status !== 'superseded') ?? null;
  // Somebody who only approves sees a disclosure once it is put in front of them.
  if (!handles && (!current || current.status === 'returned'))
    return (
      <NotPermitted
        what="There is no disclosure waiting for approval here, and"
        organisationName={active.membership.organisationName}
      />
    );
  const review = current
    ? await disclosureReview({
        organisationId: org,
        disclosureId: current.id,
        viewerUserId: active.userId
      })
    : null;
  const { request } = data;
  // Where the handler signs off alone, the submitter may approve.
  const alone = request.disclosureSignOff === 'handler';
  const mayApprove =
    approves &&
    current?.status === 'awaiting_approval' &&
    (alone || current.submittedBy !== active.userId);
  // Signed off alone, the submitter approves next, so must be able to.
  const maySubmit =
    handles &&
    (!alone || approves) &&
    !request.respondedAt &&
    !request.closedAt &&
    current?.status !== 'released';

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-10">
      {current ? (
        <Opened note={disclosureOpenedAction.bind(null, current.id)} />
      ) : null}
      <header className="space-y-2 border-b border-line pb-5">
        {handles ? (
          <Link
            href={`/app/requests/${request.id}`}
            className="text-xs text-ink-soft hover:text-brand"
          >
            ← {request.reference}
          </Link>
        ) : null}
        <h1 className="text-xl font-semibold tracking-tight">
          Disclosure for {request.reference}
        </h1>
        <p className="text-xs text-ink-soft">
          {current
            ? `Version ${current.version}: ${STATUS[current.status]}`
            : 'Not yet submitted'}
        </p>
        <p className="max-w-prose rounded border border-line bg-ground px-3 py-2 text-xs text-ink-soft">
          When you first open this disclosure, each item you open, and when you
          submit, approve, return or release it are recorded, shown with the
          disclosure and kept in the audit trail. The approver sees, for each
          reviewer, the time from first opening a record to attesting it.
        </p>
        <HelpLink topic="subject-access-disclosure" />
      </header>

      {current && review ? (
        <section className="space-y-4 rounded border border-line bg-surface p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">Version {current.version}</h2>
            {current.packDocumentId ? (
              <a
                href={`/api/documents/${current.packDocumentId}`}
                className="text-sm text-brand underline"
              >
                Download the pack (.zip)
              </a>
            ) : null}
          </div>
          <p className="text-xs text-ink-soft">
            Submitted by {current.submittedByLabel} {stamp(current.submittedAt)}
            {current.decidedAt
              ? ` · ${current.status === 'returned' ? 'returned' : 'approved'} by ${current.decidedByLabel} ${stamp(current.decidedAt)}`
              : ''}
            {current.releasedAt
              ? ` · released ${stamp(current.releasedAt)} by ${current.releasedByLabel}`
              : ''}
          </p>
          {current.returnReason ? (
            <p className="rounded border border-amber-700 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
              Returned: {current.returnReason}
            </p>
          ) : null}
          {current.approvalNote ? (
            <p className="text-sm">
              Approver&apos;s note: {current.approvalNote}
            </p>
          ) : null}
          {!review.unchanged && current.status !== 'released' ? (
            <p className="rounded border border-amber-700 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
              Something has changed since this version was submitted, so it can
              no longer be approved or released as it is.{' '}
              {handles ? 'Submit it again below.' : 'Return it to the handler.'}
            </p>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                Left out, by provision
              </h3>
              <ul className="text-sm">
                {review.byProvision.map(([p, n]) => (
                  <li key={p}>
                    {p}: {n} {n === 1 ? 'passage' : 'passages'}
                  </li>
                ))}
                {review.withheldByProvision.map(([p, n]) => (
                  <li key={`w-${p}`}>
                    {p}: {n} whole {n === 1 ? 'record' : 'records'}
                  </li>
                ))}
                {review.byProvision.length +
                  review.withheldByProvision.length ===
                0 ? (
                  <li className="text-ink-soft">Nothing left out.</li>
                ) : null}
              </ul>
            </div>
            <div className="space-y-1">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                Leak check
              </h3>
              <ul className="text-sm">
                {current.leakCheck.outputs.map((o) => (
                  <li key={o.name}>
                    {o.name}: {LEAK[o.status]}
                    {o.searched
                      ? ` (${o.searched} ${o.searched === 1 ? 'passage' : 'passages'} searched for)`
                      : ''}
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-1">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                Redactions decided, by reviewer
              </h3>
              <ul className="text-sm">
                {review.byReviewer.map(([who, n]) => (
                  <li key={who}>
                    {who}: {n}
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-1">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                From first opening to attesting
              </h3>
              <ul className="text-sm">
                {review.timings.map((t) => (
                  <li key={t.recordNumber}>
                    Record {t.recordNumber}, {t.reviewer}:{' '}
                    {t.minutes === null
                      ? 'not opened here before attesting'
                      : `${t.minutes} ${t.minutes === 1 ? 'minute' : 'minutes'}`}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-ink-soft">
                Information, not a test: reading takes as long as it takes.
              </p>
            </div>
          </div>

          <details className="rounded border border-line bg-ground p-3">
            <summary className="cursor-pointer text-sm font-medium">
              The covering letter
            </summary>
            <pre className="mt-2 whitespace-pre-wrap font-sans text-sm">
              {current.letterText}
            </pre>
          </details>
        </section>
      ) : null}

      {current?.status === 'awaiting_approval' && review && approves ? (
        <section className="space-y-4">
          <h2 className="text-sm font-semibold">Approval</h2>
          {!mayApprove ? (
            <p className="text-sm text-ink-soft">
              You submitted this version, so somebody else must approve it.
            </p>
          ) : (
            <>
              {alone ? (
                <p className="max-w-prose text-sm">
                  This request is signed off by the handler alone
                  {request.signOffReason ? ` (${request.signOffReason})` : ''}.
                  Open each item below and look at it again, as its approver
                  rather than its author. Shown in full are the decisions that
                  most need a second look; the rest is a sample of{' '}
                  {review.sample.length} drawn at random from all {review.pool}{' '}
                  other decisions, your own included. If you disagree with any
                  of them, return the disclosure and put it right; submitting it
                  again draws a new sample.
                </p>
              ) : (
                <p className="max-w-prose text-sm">
                  Open each item below and look at it. Shown in full are the
                  decisions that most need a second look; the rest is a sample
                  of {review.sample.length} drawn at random from {review.pool}{' '}
                  other decisions.{' '}
                  {review.theirs
                    ? `You made ${review.theirs} of the ${review.decisions} decisions in this disclosure yourself, so they are left out of your sample.`
                    : `You made none of the ${review.decisions} decisions in it.`}{' '}
                  If you disagree with any of them, return the disclosure with
                  the reason; submitting it again draws a new sample.
                </p>
              )}
              <p className="text-xs text-ink-soft">
                {review.remaining === 0
                  ? 'Every item has been opened.'
                  : `${review.remaining} of ${review.full.length + review.sample.length} still to open.`}
              </p>
              <ReviewList
                title="Shown in full"
                items={review.full}
                disclosureId={current.id}
              />
              <ReviewList
                title="Sample"
                items={review.sample}
                disclosureId={current.id}
              />
              <div className="grid gap-4 md:grid-cols-2">
                <ActionForm
                  action={approveDisclosureAction.bind(null, current.id)}
                  submit="Approve the disclosure"
                >
                  <h3 className="text-sm font-semibold">Approve</h3>
                  <label className="block space-y-1">
                    <Label
                      text="Note"
                      hint="Optional. Recorded with the approval."
                    />
                    <textarea
                      name="note"
                      rows={2}
                      className={inputClass}
                    />
                  </label>
                </ActionForm>
                <ActionForm
                  action={returnDisclosureAction.bind(null, current.id)}
                  submit="Return it"
                >
                  <h3 className="text-sm font-semibold">Return</h3>
                  <label className="block space-y-1">
                    <Label
                      text="What needs looking at again"
                      hint="Required. The handler sees it."
                    />
                    <textarea
                      name="reason"
                      rows={2}
                      className={inputClass}
                    />
                  </label>
                </ActionForm>
              </div>
            </>
          )}
        </section>
      ) : null}

      {current?.status === 'approved' && handles ? (
        <ActionForm
          action={releaseDisclosureAction.bind(null, current.id)}
          submit="Record the release"
        >
          <h2 className="text-sm font-semibold">Release</h2>
          <p className="max-w-prose text-xs text-ink-soft">
            Download the pack and send it the way you usually would. Then record
            it here: the request&apos;s response is recorded from the pack, and
            a decision for each provision relied on. The pack is checked once
            more first, and must be what was approved.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <Label
                text="Sent on"
                hint="Leave blank for now."
              />
              <input
                name="releasedAt"
                type="datetime-local"
                className={inputClass}
              />
            </label>
            <label className="block space-y-1">
              <Label text="How" />
              <ChannelSelect />
            </label>
          </div>
          <label className="block space-y-1">
            <Label
              text="If late, why"
              hint="Required only after the deadline."
            />
            <input
              name="lateReason"
              className={inputClass}
            />
          </label>
        </ActionForm>
      ) : null}
      {current?.status === 'approved' && !handles ? (
        <p className="text-sm text-ink-soft">
          Approved. A handler releases it.
        </p>
      ) : null}

      {maySubmit ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">
            {current?.status === 'awaiting_approval' ||
            current?.status === 'approved'
              ? 'Submit a new version'
              : 'Submit for approval'}
          </h2>
          {data.blockers.length ? (
            <div className="rounded border border-amber-700 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <p className="font-medium">Not ready yet:</p>
              <ul className="list-disc pl-5">
                {data.blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
              <Link
                href={`/app/requests/${request.id}/records`}
                className="underline"
              >
                Go to the records
              </Link>
            </div>
          ) : null}
          <ActionForm
            action={submitDisclosureAction.bind(null, request.id)}
            submit="Build, check and submit"
            pendingLabel="Building and checking…"
          >
            <p className="max-w-prose text-xs text-ink-soft">
              The pack is built from what is decided: each record released is
              set out afresh from its text with the redactions removed, or is
              the version redacted outside the platform. It holds a schedule of
              every record and this letter, and every file is read back and
              searched for each redacted passage. Markers{' '}
              {data.markerShowsReason
                ? 'name the provision relied on'
                : 'say only [redacted]'}
              , as the organisation chose on the requests page.
              {current?.status === 'awaiting_approval' ||
              current?.status === 'approved'
                ? ' Submitting again replaces the version waiting now.'
                : ''}
            </p>
            <label className="block space-y-1">
              <Label
                text="Covering letter"
                hint="Yours to edit: what is enclosed, what was left out and why, and the right to complain."
              />
              <textarea
                name="letter"
                rows={18}
                defaultValue={data.letter}
                className={`${inputClass} font-mono text-xs`}
              />
            </label>
          </ActionForm>
        </section>
      ) : handles &&
        alone &&
        !approves &&
        !request.respondedAt &&
        !request.closedAt &&
        current?.status !== 'released' ? (
        <p className="max-w-prose text-sm text-ink-soft">
          This request is approved by the handler alone, so it is submitted by
          someone who may approve disclosures, who then approves it.
        </p>
      ) : null}

      {data.versions.length > 1 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Earlier versions</h2>
          <ul className="space-y-1 text-sm">
            {data.versions
              .filter((v) => v.id !== current?.id)
              .map((v) => (
                <li key={v.id}>
                  Version {v.version}: {STATUS[v.status]}, submitted by{' '}
                  {v.submittedByLabel} {stamp(v.submittedAt)}
                  {v.returnReason ? ` - returned: ${v.returnReason}` : ''}
                </li>
              ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

type Item = NonNullable<
  Awaited<ReturnType<typeof disclosureReview>>
>['full'][number];

function ReviewList({
  title,
  items,
  disclosureId
}: {
  title: string;
  items: Item[];
  disclosureId: string;
}) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
        {title} ({items.length})
      </h3>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item.id}>
            <details className="rounded border border-line bg-surface p-3">
              <summary className="cursor-pointer text-sm">
                <span
                  className={item.checked ? 'text-ink-soft' : 'font-medium'}
                >
                  {item.checked ? '✓ ' : ''}Record {item.recordNumber} (
                  {item.filename}):{' '}
                  {item.suggestion
                    ? 'suggestion rejected, disclosed'
                    : item.redaction
                      ? item.redaction.state === 'redact'
                        ? `redacted${item.redaction.provision ? ` under ${item.redaction.provision}` : ''}`
                        : 'disclosed'
                      : DISPOSITION_LABEL[item.record!.disposition]}
                </span>{' '}
                <span className="text-xs text-ink-soft">
                  {FULL_REASON_LABEL[item.why]}
                </span>
              </summary>
              <div className="mt-3 space-y-2 text-sm">
                {item.suggestion ? (
                  <>
                    <p className="whitespace-pre-wrap rounded bg-ground p-3 font-mono text-xs">
                      …{item.suggestion.before}
                      <mark className="bg-sky-100 underline decoration-dashed">
                        {item.suggestion.passage}
                      </mark>
                      {item.suggestion.after}…
                    </p>
                    <p className="text-xs text-ink-soft">
                      {item.suggestion.source}
                      {item.suggestion.person
                        ? ` · ${item.suggestion.person}`
                        : ''}
                    </p>
                    {item.suggestion.modelReason ? (
                      <p className="text-xs">
                        <span className="text-ink-soft">
                          The model&apos;s words:{' '}
                        </span>
                        {item.suggestion.modelReason}
                      </p>
                    ) : null}
                    <p>Why it was rejected: {item.suggestion.rationale}</p>
                    <p className="text-xs text-ink-soft">
                      Rejected by {item.suggestion.rejectedByLabel}
                    </p>
                  </>
                ) : item.redaction ? (
                  <>
                    <p className="whitespace-pre-wrap rounded bg-ground p-3 font-mono text-xs">
                      …{item.redaction.before}
                      <mark
                        className={
                          item.redaction.state === 'redact'
                            ? 'bg-ink text-white'
                            : 'bg-emerald-100 underline'
                        }
                      >
                        {item.redaction.passage}
                      </mark>
                      {item.redaction.after}…
                    </p>
                    {item.redaction.thirdParty ? (
                      <p>About: {item.redaction.thirdParty}</p>
                    ) : null}
                    {item.redaction.rationale ? (
                      <p>Why: {item.redaction.rationale}</p>
                    ) : null}
                    <p className="text-xs text-ink-soft">
                      Decided by {item.redaction.decidedByLabel}
                      {item.redaction.history > 1
                        ? ` · ${item.redaction.history} decisions in its history`
                        : ''}
                    </p>
                  </>
                ) : (
                  <>
                    {item.record!.reason ? (
                      <p>
                        Provision: {item.record!.reason}
                        {item.record!.reasonWithheld
                          ? ` (not told to the requester: ${item.record!.reasonWithheld})`
                          : ''}
                      </p>
                    ) : null}
                    {item.record!.rationale ? (
                      <p>Why: {item.record!.rationale}</p>
                    ) : null}
                    {item.record!.checkedByEyeByLabel ? (
                      <p>
                        Checked by eye by {item.record!.checkedByEyeByLabel}.
                      </p>
                    ) : null}
                    <p className="flex flex-wrap gap-3 text-xs">
                      {item.record!.documentId ? (
                        <a
                          href={`/api/documents/${item.record!.documentId}`}
                          className="text-brand underline"
                        >
                          The original
                        </a>
                      ) : null}
                      {item.record!.outputDocumentId ? (
                        <a
                          href={`/api/documents/${item.record!.outputDocumentId}`}
                          className="text-brand underline"
                        >
                          The version redacted by hand
                        </a>
                      ) : null}
                    </p>
                    {item.record!.text ? (
                      <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded bg-ground p-3 font-mono text-xs">
                        {item.record!.text}
                      </pre>
                    ) : null}
                  </>
                )}
                {item.checked ? (
                  <p className="text-xs text-ink-soft">
                    You have looked at this.
                  </p>
                ) : (
                  <ActionForm
                    action={checkItemAction.bind(null, disclosureId, item.id)}
                    submit="I have looked at this"
                    className="space-y-2"
                  >
                    <></>
                  </ActionForm>
                )}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
