import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { HelpLink } from '@/components/help/HelpLink';
import { NotPermitted } from '@/components/NotPermitted';
import { thirdPartyReason } from '@/lib/dsar/reasons';
import { can } from '@/lib/rbac';
import { getActiveSession } from '@/lib/session';
import { loadRequest } from '@/services/data-subject-requests';
import {
  CAPACITY_LABEL,
  CONSENT_LABEL,
  PARA17,
  thirdPartiesFor
} from '@/services/dsar-third-parties';

import { ActionForm } from '../../ActionForm';
import { inputClass, Label, stamp } from '../../fields';
import {
  addThirdPartyAction,
  decideThirdPartyAction
} from '../records/actions';

/**
 * The people other than the requester that the records mention, each decided
 * once under Schedule 2 paragraph 16, and confirmed at every mention.
 */
export default async function ThirdPartiesPage({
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
  const parties = await thirdPartiesFor(organisationId, request.id);
  const reason = thirdPartyReason(request);
  const editable = !request.closedAt;

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-12">
      <header className="space-y-2 border-b border-line pb-6">
        <Link
          href={`/app/requests/${request.id}/records`}
          className="text-xs text-ink-soft hover:text-brand"
        >
          ← {request.reference} records
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Third parties</h1>
        <p className="max-w-prose text-sm text-ink-soft">
          {reason.provision}: the requester is not owed information about
          another identifiable person unless that person consented, or it is
          reasonable to disclose without their consent. Decide that once for
          each person, weighing the type of information, any duty of confidence
          owed to them, the steps taken to seek consent, whether they can
          consent, and any refusal (Schedule 2 paragraph 16(3)). Remove what
          identifies them and disclose the rest where you can.
        </p>
        <p className="max-w-prose text-xs text-ink-soft">
          Identifiable includes from what the requester knows or is likely to
          get (para 16(4)(b)), and being the source of information counts too
          (para 16(4)(a)): &ldquo;a neighbour reported&rdquo; can identify
          someone without a name. Staff acting in their official role, more so
          senior staff and those who deal with the public, are often reasonable
          to name. Disclosure is treated as reasonable for health, social work
          and education workers acting as such (para 17).
        </p>
        <HelpLink topic="subject-access-records" />
      </header>

      {editable ? (
        <ActionForm
          action={addThirdPartyAction.bind(null, request.id)}
          submit="Add the person"
        >
          <label className="block space-y-1">
            <Label
              text="Add a person"
              hint='A label the team will recognise, such as "Person B" or "Housing officer". It stays inside this request.'
            />
            <input
              name="label"
              required
              maxLength={120}
              className={inputClass}
            />
          </label>
        </ActionForm>
      ) : null}

      <ul className="space-y-4">
        {parties.map((p) => (
          <li
            key={p.id}
            className="space-y-3 rounded border border-line bg-surface p-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold">{p.label}</h2>
              <span className="text-xs text-ink-soft">
                {p.decision === 'undecided'
                  ? 'Not yet decided'
                  : p.decision === 'redact'
                    ? 'Redact'
                    : 'Disclose'}{' '}
                · {p.mentions} {p.mentions === 1 ? 'mention' : 'mentions'}
                {p.toConfirm > 0 ? `, ${p.toConfirm} to confirm` : ''}
                {p.special ? ' · special category data' : ''}
              </span>
            </div>
            {p.decidedAt ? (
              <p className="text-xs text-ink-soft">
                {CAPACITY_LABEL[p.capacity]}
                {p.para17
                  ? ` · ${PARA17[p.para17 as keyof typeof PARA17]}`
                  : ''}{' '}
                · {CONSENT_LABEL[p.consent]}
                {p.consentNote ? ` (${p.consentNote})` : ''}. {p.rationale} ·{' '}
                {p.decidedByLabel} {stamp(p.decidedAt)}
              </p>
            ) : null}
            {p.records.length > 0 ? (
              <ul className="text-xs">
                {p.records.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/app/requests/${request.id}/records/${r.id}`}
                      className="text-brand hover:underline"
                    >
                      {r.filename}
                    </Link>
                    {r.toConfirm > 0 ? ` - ${r.toConfirm} to confirm` : ''}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-ink-soft">
                No mentions marked yet. Select them in each record.
              </p>
            )}
            {editable ? (
              <details>
                <summary className="cursor-pointer text-sm text-brand">
                  {p.decision === 'undecided' ? 'Decide' : 'Decide again'}
                </summary>
                <ActionForm
                  action={decideThirdPartyAction.bind(null, p.id)}
                  submit="Record the decision"
                  className="mt-3 space-y-3"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1">
                      <Label text="Capacity" />
                      <select
                        name="capacity"
                        defaultValue={p.capacity}
                        className={inputClass}
                      >
                        {Object.entries(CAPACITY_LABEL).map(([k, v]) => (
                          <option
                            key={k}
                            value={k}
                          >
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <Label text="Para 17" />
                      <select
                        name="para17"
                        defaultValue={p.para17 ?? ''}
                        className={inputClass}
                      >
                        <option value="">None of these</option>
                        {Object.entries(PARA17).map(([k, v]) => (
                          <option
                            key={k}
                            value={k}
                          >
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <Label text="Consent (para 16(3)(c)-(e))" />
                      <select
                        name="consent"
                        defaultValue={p.consent}
                        className={inputClass}
                      >
                        {Object.entries(CONSENT_LABEL).map(([k, v]) => (
                          <option
                            key={k}
                            value={k}
                          >
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <Label text="About consent" />
                      <input
                        name="consentNote"
                        defaultValue={p.consentNote ?? ''}
                        placeholder="Asked by letter on 1 December"
                        className={inputClass}
                      />
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <Label
                      text="The information, and any duty of confidence (para 16(3)(a)-(b))"
                      hint="Describe it in general terms; do not copy it here."
                    />
                    <input
                      name="information"
                      defaultValue={p.information ?? ''}
                      className={inputClass}
                    />
                  </label>
                  <fieldset className="flex gap-6 text-sm">
                    <label className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="decision"
                        value="redact"
                        defaultChecked={p.decision !== 'disclose'}
                        className="accent-brand"
                      />
                      Redact what identifies them
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="decision"
                        value="disclose"
                        defaultChecked={p.decision === 'disclose'}
                        className="accent-brand"
                      />
                      Disclose
                    </label>
                  </fieldset>
                  <label className="block space-y-1">
                    <Label
                      text="Why"
                      hint="Weigh the factors. Every mention is confirmed again after a change."
                    />
                    <textarea
                      name="rationale"
                      rows={3}
                      required
                      className={inputClass}
                    />
                  </label>
                </ActionForm>
              </details>
            ) : null}
          </li>
        ))}
        {parties.length === 0 ? (
          <li className="text-sm text-ink-soft">Nobody added yet.</li>
        ) : null}
      </ul>
    </main>
  );
}
