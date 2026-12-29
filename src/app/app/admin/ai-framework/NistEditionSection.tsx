import Link from 'next/link';

import { HelpLink } from '@/components/help/HelpLink';
import {
  isNistEdition,
  NIST_EDITIONS,
  type NistEdition
} from '@/lib/ai-frameworks/nist-editions';
import { DROPPED_FROM_AI_RMF, SI_RMF } from '@/lib/ai-frameworks/nist-si-rmf';
import { APPETITE_LEVEL_LABEL } from '@/lib/risk/appetite';
import { nistEditionOf } from '@/services/ai-framework';
import {
  previewNistEdition,
  type NistEditionPreview
} from '@/services/nist-edition';

import { ConfirmEdition } from './ConfirmEdition';

const count = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/**
 * Opting in to NIST's SI RMF 2.0 draft. Shown only to an organisation that
 * follows NIST, and previewed before anything changes, as a move of framework is.
 */
export async function NistEditionSection({
  organisationId,
  mayChoose,
  asked,
  justSet
}: {
  organisationId: string;
  mayChoose: boolean;
  asked: string | undefined;
  justSet: string | undefined;
}) {
  const current = await nistEditionOf(organisationId);
  const on = current === 'si_rmf_2_0_draft';
  const other: NistEdition = on ? 'ai_rmf_1_0' : 'si_rmf_2_0_draft';
  const preview =
    mayChoose && isNistEdition(asked) && asked === other
      ? await previewNistEdition(organisationId, other)
      : null;

  return (
    <section
      id="edition"
      className="scroll-mt-6 space-y-4 border-t border-line pt-8"
    >
      <div className="space-y-2">
        <h2 className="text-lg font-semibold tracking-tight">
          SI RMF 2.0 features (draft){' '}
          <span
            className={`ml-1 rounded border px-2 py-0.5 align-middle font-mono text-[11px] font-normal ${on ? 'border-emerald-700 bg-emerald-50 text-emerald-900' : 'border-line text-ink-soft'}`}
          >
            {on ? 'on' : 'off'}
          </span>
        </h2>
        <p className="max-w-prose text-sm text-ink-soft">
          What NIST&rsquo;s draft successor to AI RMF 1.0 adds. It is the{' '}
          {SI_RMF.status} (
          <a
            href={SI_RMF.source}
            className="underline hover:text-brand"
          >
            {SI_RMF.publication}
          </a>
          ), and it may change. AI RMF 1.0 remains NIST&rsquo;s current version.
          NIST does not endorse Govern. The draft says &ldquo;SI&rdquo; where
          1.0 says &ldquo;AI&rdquo;; it means the same systems.
        </p>
        <HelpLink topic="si-rmf-draft" />
      </div>

      {justSet === current ? (
        <p
          role="status"
          className="rounded border border-emerald-700 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {on
            ? 'The SI RMF 2.0 draft features are on. '
            : 'The SI RMF 2.0 draft features are off. The organisation works to AI RMF 1.0, as it was left. '}
          <Link
            href="/app/ai/profile"
            className="underline"
          >
            Open the profile
          </Link>
        </p>
      ) : null}

      {preview ? (
        <Preview preview={preview} />
      ) : mayChoose ? (
        <Link
          href={`/app/admin/ai-framework?edition=${other}#edition`}
          className="inline-block rounded border border-line bg-surface px-4 py-2 text-sm hover:border-brand"
        >
          See what switching {on ? 'off' : 'on'} would change
        </Link>
      ) : (
        <p className="text-xs text-ink-soft">
          An owner or an AI governance lead across the whole organisation can
          change this.
        </p>
      )}
    </section>
  );
}

function Preview({ preview }: { preview: NistEditionPreview }) {
  const { profile, appetite, accuracyRisks, to } = preview;
  const on = to === 'si_rmf_2_0_draft';
  return (
    <div className="space-y-4 rounded border border-brand bg-surface p-5 text-sm">
      <h3 className="font-semibold">
        Moving from {NIST_EDITIONS[preview.from].label} to{' '}
        {NIST_EDITIONS[to].label}
      </h3>
      {on ? (
        <>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              The profile shows the draft&rsquo;s wording for the same 72
              subcategories, with what changed in each. 1.0 stays one click
              away, to read.
            </li>
            <li>
              {count(profile.carried, 'status stands', 'statuses stand')},
              because the subcategory means the same.{' '}
              {count(profile.toConfirm, 'waits', 'wait')} to be confirmed,
              because it does not, and {profile.toConfirm === 1 ? 'does' : 'do'}{' '}
              not count until then. Targets carry over.
            </li>
            {profile.underDraft ? (
              <li>
                {count(profile.underDraft, 'status', 'statuses')} recorded when
                the draft was on before come back.
              </li>
            ) : null}
            <li>
              Risks can also be filed under &ldquo;Accurate, with systematic
              error managed&rdquo;, with its own appetite and treatments. No
              risk already on the register moves.
            </li>
            <li>
              {appetite
                ? `An appetite for it is proposed for an approver, copied from Valid and reliable: ${APPETITE_LEVEL_LABEL[appetite.level]}, tolerating ${appetite.toleratedTier}. Until it is signed off, risks there are judged against the organisation default.`
                : 'No appetite is proposed for it: it already has one, an approver has rejected the same one, or none is approved for Valid and reliable to copy.'}
            </li>
          </ul>
          <div className="space-y-1.5">
            <p>
              Nothing is removed from Govern. The draft itself no longer covers
              these, which Govern still asks about and UK law may still require:
            </p>
            <ul className="list-disc space-y-1 pl-5 text-ink-soft">
              {DROPPED_FROM_AI_RMF.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          </div>
        </>
      ) : (
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            The profile goes back to AI RMF 1.0, exactly as it was when the
            draft was switched on.
          </li>
          <li>
            {count(profile.underDraft, 'status', 'statuses')} recorded under the
            draft {profile.underDraft === 1 ? 'is' : 'are'} hidden and kept, and{' '}
            {profile.underDraft === 1 ? 'does' : 'do'} not change the 1.0
            profile.
          </li>
          <li>
            {accuracyRisks
              ? `${count(accuracyRisks, 'open risk stays', 'open risks stay')} filed under “Accurate, with systematic error managed”, judged against any appetite signed off for it. `
              : ''}
            New risks can no longer be filed under &ldquo;Accurate, with
            systematic error managed&rdquo;.
          </li>
        </ul>
      )}
      <ConfirmEdition
        to={to}
        on={on}
      />
    </div>
  );
}
