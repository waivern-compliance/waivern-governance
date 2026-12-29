import Link from 'next/link';
import { redirect } from 'next/navigation';

import { HelpLink } from '@/components/help/HelpLink';
import { NotPermitted } from '@/components/NotPermitted';
import { control, type ControlId } from '@/lib/ai-frameworks/levels/controls';
import { COVERAGE_LABEL, inScope } from '@/lib/ai-frameworks/levels/coverage';
import { LEVEL_LABEL } from '@/lib/ai-frameworks/levels/levels';
import { trigger } from '@/lib/ai-frameworks/levels/triggers';
import {
  NIST_EDITIONS,
  type NistEdition
} from '@/lib/ai-frameworks/nist-editions';
import { playbookFor } from '@/lib/ai-frameworks/nist-playbook';
import {
  DROPPED_FROM_AI_RMF,
  meaningChanged,
  SI_RMF_CHANGE_LABEL
} from '@/lib/ai-frameworks/nist-si-rmf';
import {
  isGap,
  PROFILE_STATUS_LABEL,
  tally as tallyOf,
  type ProfileStatus
} from '@/lib/ai-frameworks/profile';
import { can, mayEditAiProfile } from '@/lib/rbac';
import { getActiveSession } from '@/lib/session';
import { nistProfile, type ProfileRow } from '@/services/ai-profile';

import { ProfileItemForm } from './ProfileItemForm';
import { TargetsForLevel } from './TargetsForLevel';

type View = 'scope' | 'all' | 'gaps' | 'unassessed' | 'confirm';

/** The profile's address, keeping what is on screen; `path` for the download beside it. */
function hrefOf(params: { view?: View; edition?: NistEdition }, path = '') {
  const query = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined)
  ).toString();
  return `/app/ai/profile${path}${query ? `?${query}` : ''}`;
}

const VIEWS: Array<{ value: View; label: string }> = [
  { value: 'scope', label: 'In scope at this level' },
  { value: 'all', label: 'All 72' },
  { value: 'gaps', label: 'Short of target' },
  { value: 'unassessed', label: 'Not assessed' },
  { value: 'confirm', label: 'To confirm from AI RMF 1.0' }
];

const statusText = (s: ProfileStatus | null, unset: string) =>
  s ? PROFILE_STATUS_LABEL[s] : unset;

/**
 * The NIST AI RMF profile: for each subcategory, where the organisation stands
 * now, where it means to be, and what Govern already holds towards it.
 *
 * Available whichever framework the organisation follows. An organisation on
 * the UK set that is asked to show alignment with NIST answers it here.
 */
export default async function ProfilePage({
  searchParams
}: {
  searchParams: Promise<{ view?: string; edition?: string }>;
}) {
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');
  if (!can(active.membership.grants, 'record.read')) {
    return (
      <NotPermitted
        what="NIST AI RMF profile"
        organisationName={active.membership.organisationName}
      />
    );
  }
  const { view: rawView, edition: rawEdition } = await searchParams;
  const organisationId = active.membership.organisationId;
  // Only an organisation on the draft has a second profile to look at: its
  // own from 1.0. The draft is opted in to, not browsed from here.
  const profile = await nistProfile(
    organisationId,
    rawEdition === 'ai_rmf_1_0' ? rawEdition : undefined
  );
  const { edition, inForce } = profile;
  const isDraft = edition === 'si_rmf_2_0_draft';
  const isPast = edition !== inForce;
  // Read-only while the draft is on, so opting out finds 1.0 as it was.
  const mayEdit = !isPast && mayEditAiProfile(active.membership.grants);
  const asked = isPast ? edition : undefined;
  const toConfirm = profile.rows.filter((r) => r.toConfirm).length;
  const lighter = profile.level !== 'professional';
  // At a lighter level the subcategories it claims towards come first; the
  // rest are one click away, each saying why it waits and what brings it in.
  const view: View =
    rawView === 'gaps' ||
    rawView === 'unassessed' ||
    rawView === 'all' ||
    (rawView === 'confirm' && isDraft) ||
    (rawView === 'scope' && lighter)
      ? rawView
      : lighter
        ? 'scope'
        : 'all';
  const views = VIEWS.filter(
    (v) =>
      (v.value !== 'scope' || lighter) && (v.value !== 'confirm' || isDraft)
  );
  const defaultView: View = lighter ? 'scope' : 'all';
  const shown = (r: ProfileRow) =>
    view === 'gaps'
      ? isGap(r.current, r.target)
      : view === 'unassessed'
        ? r.current === null
        : view === 'confirm'
          ? r.toConfirm !== null
          : view === 'scope'
            ? inScope(r.coverage.coverage)
            : true;

  const tally = lighter ? profile.scope.tally : profile.tally;
  const of = lighter ? profile.scope.count : 72;
  const assessed = of - tally.unassessed;

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-6 py-12">
      <header className="space-y-2 border-b border-line pb-6">
        <Link
          href="/app/ai"
          className="text-xs text-ink-soft hover:text-brand"
        >
          ← AI register
        </Link>
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">
            {isDraft ? 'SI RMF 2.0 profile (draft)' : 'NIST AI RMF profile'}
          </h1>
          <a
            href={hrefOf({ edition: asked }, '/export')}
            download
            className="text-xs text-ink-soft hover:text-brand"
          >
            Download as a spreadsheet ↓
          </a>
        </div>
        <p className="max-w-prose text-sm text-ink-soft">
          Where the organisation stands against each of the 72 subcategories of
          NIST {NIST_EDITIONS[edition].label}, and where it means to be:
          NIST&rsquo;s current and target profiles, side by side, so the gap
          between them is what you see. The evidence under each is what Govern
          already holds towards it. It is counted, not judged; whether it meets
          the outcome is for you to say.
        </p>
      </header>

      <HelpLink topic="ai-profile" />

      {isDraft ? (
        <section className="space-y-2 rounded border-l-2 border-amber-600 bg-amber-50 p-4 text-sm text-amber-950">
          <p>
            <strong>This is a draft NIST may change</strong> (
            {NIST_EDITIONS[edition].publication}). AI RMF 1.0 remains
            NIST&rsquo;s current version. &ldquo;SI&rdquo; is the draft&rsquo;s
            term for the systems Govern calls AI.{' '}
            <Link
              href={hrefOf({ edition: 'ai_rmf_1_0' })}
              className="underline"
            >
              See the AI RMF 1.0 profile
            </Link>
          </p>
          {toConfirm ? (
            <p>
              {toConfirm === 1
                ? '1 status from 1.0 waits to be confirmed, and does'
                : `${toConfirm} statuses from 1.0 wait to be confirmed, and do`}{' '}
              not count below until then. The draft asks for something different
              there, so judge each against the new wording.
            </p>
          ) : null}
          <details>
            <summary className="cursor-pointer">
              What the draft no longer covers
            </summary>
            <ul className="list-disc space-y-1 pl-5 pt-2">
              {DROPPED_FROM_AI_RMF.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
            <p className="pt-2">
              Govern still asks about these, and UK law may still require them.
              Which subcategories changed, and how, is Waivern&rsquo;s reading;
              NIST has not published a comparison.
            </p>
          </details>
        </section>
      ) : null}
      {isPast ? (
        <p className="rounded border border-line bg-surface p-4 text-sm">
          The AI RMF 1.0 profile, as it was when the SI RMF 2.0 draft was
          switched on. It can be read but not changed while the draft is on.{' '}
          <Link
            href="/app/ai/profile"
            className="underline hover:text-brand"
          >
            Back to the draft
          </Link>
        </p>
      ) : null}

      {lighter ? (
        <section className="space-y-2 rounded border border-line bg-surface p-4 text-sm">
          <p>
            At <strong>{LEVEL_LABEL[profile.level]}</strong> the organisation
            works towards {profile.scope.count} of the 72 subcategories
            {profile.scope.partial
              ? `, ${profile.scope.partial} of them only partly`
              : ''}
            . The figures below count those. The others are deferred, not
            dropped: each says why, and what would bring it into scope.
            &ldquo;Partly&rdquo; means the intent is met in a simplified form a
            reviewer should not take for achievement.
          </p>
          {mayEdit ? (
            <TargetsForLevel level={LEVEL_LABEL[profile.level]} />
          ) : null}
        </section>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-4">
        <Tile
          label="Assessed"
          value={`${assessed} of ${of}`}
        />
        <Tile
          label="Achieved now"
          value={String(tally.achieved)}
        />
        <Tile
          label="Targets set"
          value={String(tally.targetsSet)}
        />
        <Tile
          label="Short of target"
          value={String(tally.gaps)}
          warn={tally.gaps > 0}
        />
      </section>

      <nav
        className="flex flex-wrap gap-2 text-sm"
        aria-label="Which subcategories to show"
      >
        {views.map((v) => (
          <Link
            key={v.value}
            href={hrefOf({
              view: v.value === defaultView ? undefined : v.value,
              edition: asked
            })}
            aria-current={v.value === view ? 'page' : undefined}
            className={`rounded border px-3 py-1.5 ${v.value === view ? 'border-brand text-brand' : 'border-line hover:border-brand'}`}
          >
            {v.label}
          </Link>
        ))}
      </nav>

      {profile.functions.map((fn) => {
        const categories = fn.categories
          .map((c) => ({ ...c, rows: c.rows.filter(shown) }))
          .filter((c) => c.rows.length > 0);
        if (categories.length === 0) return null;
        // In the scope view the heading counts what the level works towards, as the tiles do.
        const fnTally =
          view === 'scope'
            ? tallyOf(categories.flatMap((c) => c.rows))
            : fn.tally;
        return (
          <section
            key={fn.fn}
            id={fn.fn.toLowerCase()}
            className="scroll-mt-6 space-y-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
              <h2 className="text-lg font-semibold">{fn.label}</h2>
              <span className="text-xs text-ink-soft">
                {fnTally.achieved} achieved · {fnTally.partial} partly ·{' '}
                {fnTally.not_started} not started · {fnTally.unassessed} not
                assessed · {fnTally.gaps} short of target
              </span>
            </div>
            <p className="max-w-prose text-sm text-ink-soft">{fn.summary}</p>

            {categories.map((c) => (
              <div
                key={c.category}
                className="space-y-2"
              >
                <h3 className="text-sm font-medium">
                  <span className="font-mono text-xs text-ink-soft">
                    {fn.fn} {c.category}
                  </span>{' '}
                  {c.title ? `${c.title}. ` : ''}
                  {c.text}
                </h3>
                <ul className="divide-y divide-line rounded border border-line bg-surface">
                  {c.rows.map((r) => (
                    <Row
                      key={r.id}
                      row={r}
                      edition={edition}
                      mayEdit={mayEdit}
                      lighter={lighter}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        );
      })}

      {tally.gaps === 0 && view === 'gaps' ? (
        <p className="text-sm text-ink-soft">Nothing is short of its target.</p>
      ) : null}
      {toConfirm === 0 && view === 'confirm' ? (
        <p className="text-sm text-ink-soft">
          Nothing is waiting to be confirmed.
        </p>
      ) : null}
    </main>
  );
}

function Tile({
  label,
  value,
  warn = false
}: {
  label: string;
  value: string;
  warn?: boolean;
}) {
  return (
    <div
      className={`rounded border p-4 ${warn ? 'border-amber-700 bg-amber-50' : 'border-line bg-surface'}`}
    >
      <p className="text-xs uppercase tracking-wider text-ink-soft">{label}</p>
      <p className="text-xl font-semibold">{value}</p>
    </div>
  );
}

const controlName = (id: string) =>
  id === 'cadence'
    ? 'the review cadence'
    : id === 'annual_cycle'
      ? 'the annual cycle'
      : `${id} ${control(id as ControlId).title}`;

function Row({
  row,
  edition,
  mayEdit,
  lighter
}: {
  row: ProfileRow;
  edition: NistEdition;
  mayEdit: boolean;
  lighter: boolean;
}) {
  const playbook = playbookFor(row.id);
  const gap = isGap(row.current, row.target);
  const { draft, toConfirm } = row;
  const changed = draft !== null && meaningChanged(draft.change);
  const { coverage, controls, deferred } = row.coverage;
  return (
    <li className="space-y-3 px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="max-w-prose text-sm">
          <span className="font-mono text-xs font-medium">{row.id}</span>{' '}
          {draft?.title ? <strong>{draft.title}. </strong> : null}
          {row.text}
        </p>
        <span className="flex flex-wrap gap-2">
          {changed ? (
            <span className="rounded border border-line px-2 py-0.5 font-mono text-[11px] text-ink-soft">
              changed from 1.0
            </span>
          ) : null}
          {lighter ? (
            <span
              className={`rounded border px-2 py-0.5 font-mono text-[11px] ${inScope(coverage) ? 'border-line text-ink-soft' : 'border-dashed border-line text-ink-soft'}`}
            >
              {COVERAGE_LABEL[coverage]}
            </span>
          ) : null}
          {gap ? (
            <span className="rounded border border-amber-700 bg-amber-50 px-2 py-0.5 font-mono text-[11px] text-amber-900">
              short of target
            </span>
          ) : null}
        </span>
      </div>

      {draft && changed ? (
        <p className="max-w-prose text-xs text-ink-soft">
          <strong>{SI_RMF_CHANGE_LABEL[draft.change]}.</strong> {draft.asks}.
          {draft.dropped ? ` No longer asked: ${draft.dropped}.` : ''}
        </p>
      ) : null}

      {lighter && controls.length ? (
        <p className="text-xs text-ink-soft">
          {coverage === 'later' ? 'At Basic GRC competence: ' : 'Through '}
          {controls.map(controlName).join(', ')}.
        </p>
      ) : null}
      {lighter && deferred ? (
        <p className="text-xs text-ink-soft">
          {deferred.why} Comes into scope when:{' '}
          {deferred.triggers
            .map((t) => trigger(t).title.toLowerCase())
            .join('; or ')}
          .
        </p>
      ) : null}

      {row.evidence.length ? (
        <ul
          className="flex flex-wrap gap-2"
          aria-label="Evidence in Govern"
        >
          {row.evidence.map((e) => (
            <li
              key={e.feature}
              className="rounded border border-line px-2 py-0.5 text-[11px] text-ink-soft"
            >
              {e.label} · {e.count}
            </li>
          ))}
        </ul>
      ) : null}

      {toConfirm ? (
        <p className="rounded border-l-2 border-amber-600 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          {PROFILE_STATUS_LABEL[toConfirm]} under AI RMF 1.0, to confirm against
          this wording.
        </p>
      ) : null}

      {mayEdit ? (
        <ProfileItemForm
          edition={edition}
          code={row.id}
          current={row.current}
          target={row.target}
          notes={row.notes}
          toConfirm={toConfirm}
        />
      ) : (
        <p className="text-sm">
          Now: {statusText(row.current, 'not assessed')} · Target:{' '}
          {statusText(row.target, 'not set')}
          {row.notes ? (
            <span className="block text-ink-soft">{row.notes}</span>
          ) : null}
        </p>
      )}
      {row.updatedBy ? (
        <p className="text-[11px] text-ink-soft">
          Last set by {row.updatedBy}
          {row.updatedAt ? `, ${row.updatedAt.toISOString().slice(0, 10)}` : ''}
        </p>
      ) : null}

      {playbook ? (
        <details>
          <summary className="cursor-pointer text-xs text-brand">
            What the NIST Playbook suggests{draft ? ' for AI RMF 1.0' : ''} (
            {playbook.actions.length} actions, {playbook.documentation.length}{' '}
            questions)
          </summary>
          {changed ? (
            <p className="pt-2 text-xs text-ink-soft">
              Written for 1.0. This subcategory has changed since, so some of it
              may not fit.
            </p>
          ) : null}
          <div className="grid gap-4 pt-2 text-xs text-ink-soft md:grid-cols-2">
            <div className="space-y-1">
              <p className="font-medium text-ink">Suggested actions</p>
              {playbook.actionsIntro ? <p>{playbook.actionsIntro}</p> : null}
              <ul className="list-disc space-y-1 pl-4">
                {playbook.actions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-1">
              <p className="font-medium text-ink">Questions to document</p>
              <ul className="list-disc space-y-1 pl-4">
                {playbook.documentation.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </div>
          </div>
        </details>
      ) : null}
    </li>
  );
}
