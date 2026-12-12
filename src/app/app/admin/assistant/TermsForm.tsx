'use client';

import { useState } from 'react';
import Link from 'next/link';

import type { ProviderHosting } from '@/lib/assistant/terms';
import { useRefusableAction } from '@/lib/use-refusable-action';

import { confirmProviderTermsAction, type AdminResult } from '../actions';

type Choice = {
  supplierId: string;
  supplierName: string;
  dpaId: string;
  dpaTitle: string;
};

export type ConfirmedTerms = {
  hosting: ProviderHosting;
  supplierName: string | null;
  agreementTitle: string | null;
  retentionPeriod: string;
  processingLocation: 'uk' | 'outside_uk';
  processingPlace: string;
  baseUrl: string;
  model: string;
  confirmedByLabel: string;
  confirmedAt: string;
  reviewDue: string;
  covers: boolean;
  lapsed: string | null;
};

const field =
  'w-full rounded border border-line bg-ground px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-brand';

/**
 * The gate on reading subject access records (issue #117, decision 3): who
 * the provider is to the organisation, and what it does with what it is sent.
 */
export function TermsForm({
  confirmed,
  choices
}: {
  confirmed: ConfirmedTerms | null;
  choices: Choice[];
}) {
  const { result, pending, formProps } = useRefusableAction<AdminResult>(
    confirmProviderTermsAction,
    { resetOnSuccess: false }
  );
  const [hosting, setHosting] = useState<ProviderHosting>(
    confirmed?.hosting ?? 'supplier'
  );

  return (
    <section className="space-y-4 rounded border border-line bg-surface p-5">
      <div className="space-y-1.5">
        <h2 className="text-sm font-semibold">
          Terms for reading subject access records
        </h2>
        <p className="max-w-prose text-xs text-ink-soft">
          Records found for a subject access request hold other people&apos;s
          personal data, often sensitive. Before the model may read them, record
          who provides it and what it does with what it is sent. The platform
          cannot check these facts; it records that you confirmed them, for this
          endpoint and model. A DPIA is likely to be needed (UK GDPR Art 35):{' '}
          <Link
            href="/app/assessments"
            className="underline hover:text-brand"
          >
            start one from a template
          </Link>
          .
        </p>
      </div>

      {confirmed ? (
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-xs">
          <dt className="text-ink-soft">Provided by</dt>
          <dd>
            {confirmed.hosting === 'own_infrastructure'
              ? "The organisation's own infrastructure"
              : `${confirmed.supplierName ?? 'A supplier'}, under ${confirmed.agreementTitle ?? 'a processor agreement'}`}
          </dd>
          <dt className="text-ink-soft">Keeps inputs for</dt>
          <dd>{confirmed.retentionPeriod}</dd>
          <dt className="text-ink-soft">Trains on inputs</dt>
          <dd>No</dd>
          <dt className="text-ink-soft">Processes data</dt>
          <dd>
            {confirmed.processingLocation === 'uk'
              ? 'In the UK'
              : 'Outside the UK'}
            {` (${confirmed.processingPlace})`}
          </dd>
          <dt className="text-ink-soft">Confirmed</dt>
          <dd>
            {confirmed.confirmedByLabel}, {confirmed.confirmedAt}, for{' '}
            <span className="font-mono">{confirmed.model}</span>. Review by{' '}
            {confirmed.reviewDue}.
          </dd>
        </dl>
      ) : null}
      {confirmed && !confirmed.covers ? (
        <p className="rounded border border-amber-700 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          The endpoint or model has changed since these terms were confirmed, so
          reading subject access records is off. Confirm them again for the
          provider as it is now.
        </p>
      ) : null}
      {confirmed?.covers && confirmed.lapsed ? (
        <p className="rounded border border-amber-700 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          {confirmed.lapsed} Reading subject access records is off until the
          terms are confirmed again under an agreement in force.
        </p>
      ) : null}

      <form
        {...formProps}
        className="space-y-4"
      >
        <fieldset className="space-y-2">
          <legend className="text-xs font-medium uppercase tracking-wider text-ink-soft">
            Who runs the model
          </legend>
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="radio"
              name="hosting"
              value="supplier"
              checked={hosting === 'supplier'}
              onChange={() => setHosting('supplier')}
              className="mt-1 accent-brand"
            />
            A supplier, as our processor
          </label>
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="radio"
              name="hosting"
              value="own_infrastructure"
              checked={hosting === 'own_infrastructure'}
              onChange={() => setHosting('own_infrastructure')}
              className="mt-1 accent-brand"
            />
            Our own infrastructure
          </label>
        </fieldset>

        {hosting === 'supplier' ? (
          <label className="block space-y-1.5 text-sm">
            <span className="block font-medium">
              Processor agreement
              <span className="block text-xs font-normal text-ink-soft">
                The supplier must be in the register as a processor, with its
                agreement recorded (UK GDPR Art 28(3)), including a transfer
                mechanism if it processes outside the UK.
              </span>
            </span>
            {choices.length === 0 ? (
              <span className="block text-xs text-amber-900">
                No processor has an agreement recorded yet.{' '}
                <Link
                  href="/app/third-parties"
                  className="underline"
                >
                  Add the supplier and its agreement
                </Link>{' '}
                first.
              </span>
            ) : (
              <select
                name="agreement"
                required
                className={field}
              >
                {choices.map((c) => (
                  <option
                    key={c.dpaId}
                    value={`${c.supplierId}:${c.dpaId}`}
                  >
                    {c.supplierName} - {c.dpaTitle}
                  </option>
                ))}
              </select>
            )}
          </label>
        ) : null}

        <label className="block space-y-1.5 text-sm">
          <span className="block font-medium">
            How long the provider keeps what it is sent
            <span className="block text-xs font-normal text-ink-soft">
              As its terms state it, such as &ldquo;30 days for abuse
              monitoring&rdquo; or &ldquo;none (zero retention agreed)&rdquo;.
            </span>
          </span>
          <input
            name="retentionPeriod"
            required
            maxLength={200}
            defaultValue={confirmed?.retentionPeriod}
            className={field}
          />
        </label>

        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            name="noTraining"
            className="mt-1 accent-brand"
          />
          <span>The provider does not use what it is sent to train models</span>
        </label>

        <fieldset className="space-y-2">
          <legend className="text-xs font-medium uppercase tracking-wider text-ink-soft">
            Where it processes the data
          </legend>
          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="processingLocation"
                value="uk"
                defaultChecked={confirmed?.processingLocation !== 'outside_uk'}
                className="accent-brand"
              />
              In the UK
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="processingLocation"
                value="outside_uk"
                defaultChecked={confirmed?.processingLocation === 'outside_uk'}
                className="accent-brand"
              />
              Outside the UK
            </label>
          </div>
          <input
            name="processingPlace"
            required
            maxLength={200}
            placeholder="Region or country, such as UK South"
            defaultValue={confirmed?.processingPlace}
            className={field}
            aria-label="Region or country"
          />
        </fieldset>

        {result ? (
          <p
            role="status"
            className={`rounded border px-4 py-2.5 text-sm ${
              result.ok
                ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                : 'border-amber-700 bg-amber-50 text-amber-900'
            }`}
          >
            {result.message}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={pending}
          className="rounded border border-brand bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          {pending ? 'Recording…' : 'Confirm these terms'}
        </button>
      </form>
    </section>
  );
}
