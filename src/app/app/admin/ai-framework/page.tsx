import Link from 'next/link';
import { redirect } from 'next/navigation';

import { HelpLink } from '@/components/help/HelpLink';
import { NotPermitted } from '@/components/NotPermitted';
import {
  AI_FRAMEWORKS,
  categoryLabel,
  isAiFramework,
  type AiFrameworkId
} from '@/lib/ai-frameworks';
import {
  COMPETENCE_LEVELS,
  isCompetenceLevel,
  LEVEL_DETAIL,
  LEVEL_LABEL,
  type CompetenceLevel
} from '@/lib/ai-frameworks/levels/levels';
import {
  DECLARATION_LABEL,
  DECLARATIONS
} from '@/lib/ai-frameworks/levels/triggers';
import { can, mayChooseAiFramework, mayChooseNistEdition } from '@/lib/rbac';
import { APPETITE_LEVEL_LABEL } from '@/lib/risk/appetite';
import { getActiveSession } from '@/lib/session';
import {
  escalationStatus,
  previewCompetenceLevel
} from '@/services/ai-competence';
import { aiFrameworkOf } from '@/services/ai-framework';
import { previewAiFrameworkSwitch } from '@/services/ai-framework-switch';
import { GAP_WORDS } from '@/services/ai-register';

import { ConfirmLevel } from './ConfirmLevel';
import { ConfirmSwitch } from './ConfirmSwitch';
import { DeclarationsForm } from './DeclarationsForm';
import { LevelChoiceForm } from './LevelChoiceForm';
import { NistEditionSection } from './NistEditionSection';

const label =
  'block text-xs font-medium uppercase tracking-wider text-ink-soft';

/**
 * Which AI governance framework the organisation follows.
 *
 * Choosing one shows what would change before anything does: a switch re-files
 * risks and asks an approver for appetite, and nobody should find that out
 * afterwards.
 */
type Params = {
  to?: string;
  switched?: string;
  refiled?: string;
  proposed?: string;
  installed?: string;
  edition?: string;
  editionSet?: string;
  level?: string;
  levelSet?: string;
  levelKept?: string;
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export default async function AiFrameworkPage({
  searchParams
}: {
  searchParams: Promise<Params>;
}) {
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');

  const grants = active.membership.grants;
  if (!can(grants, 'workflow.configure')) {
    return (
      <NotPermitted
        what="AI governance framework"
        organisationName={active.membership.organisationName}
      />
    );
  }
  const mayChoose = mayChooseAiFramework(grants);

  const organisationId = active.membership.organisationId;
  const current = await aiFrameworkOf(organisationId);
  const {
    to,
    switched,
    refiled,
    proposed,
    installed,
    edition,
    editionSet,
    level,
    levelSet,
    levelKept
  } = await searchParams;
  const escalation = await escalationStatus(organisationId);
  const currentLevel = escalation.level;
  const targetLevel: CompetenceLevel | null =
    mayChoose && isCompetenceLevel(level) && level !== currentLevel
      ? level
      : null;
  const levelPreview = targetLevel
    ? await previewCompetenceLevel(organisationId, targetLevel)
    : null;
  // Asked for the level it is already at: say so where the preview would be.
  const alreadyAt = mayChoose && level === currentLevel ? currentLevel : null;
  const justLevelled = levelSet === currentLevel ? currentLevel : null;
  const justKept = levelKept === currentLevel ? currentLevel : null;
  const justSwitched = switched === current ? AI_FRAMEWORKS[current] : null;
  const target: AiFrameworkId | null =
    mayChoose && isAiFramework(to) && to !== current ? to : null;
  const preview = target
    ? await previewAiFrameworkSwitch(organisationId, target)
    : null;

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-6 py-12">
      <header className="space-y-2 border-b border-line pb-6">
        <Link
          href="/app/admin"
          className="text-xs text-ink-soft hover:text-brand"
        >
          ← Settings
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          AI governance framework
        </h1>
        <p className="max-w-prose text-sm text-ink-soft">
          The framework the organisation&rsquo;s AI risk work follows: the
          categories risks are filed and appetite is set under, the treatments
          suggested, and the AI risk identification template. UK law applies
          either way, so data protection, equality and transparency records are
          asked about whichever is chosen.
        </p>
      </header>

      <HelpLink topic="ai-framework" />

      {justSwitched ? (
        <p
          role="status"
          className="rounded border border-emerald-700 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          This organisation now follows {justSwitched.label}.{' '}
          {plural(Number(refiled) || 0, 'risk')} re-filed,{' '}
          {plural(Number(proposed) || 0, 'appetite statement')} proposed for an
          approver, and {plural(Number(installed) || 0, 'template')} installed.
        </p>
      ) : null}

      {mayChoose ? (
        <form
          method="get"
          className="space-y-4 rounded border border-line bg-surface p-5"
        >
          <fieldset className="space-y-3">
            <legend className={label}>Follow</legend>
            {Object.values(AI_FRAMEWORKS).map((f) => (
              <label
                key={f.id}
                className="flex gap-3 rounded border border-line p-3 has-[:checked]:border-brand"
              >
                <input
                  type="radio"
                  name="to"
                  value={f.id}
                  defaultChecked={f.id === (target ?? current)}
                  className="mt-1"
                />
                <span className="space-y-1">
                  <span className="block text-sm font-medium">
                    {f.label}
                    {f.id === current ? (
                      <span className="ml-2 rounded border border-emerald-700 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] text-emerald-900">
                        followed now
                      </span>
                    ) : null}
                  </span>
                  <span className="block text-sm text-ink-soft">
                    {f.summary}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <button
            type="submit"
            className="rounded border border-line bg-surface px-4 py-2 text-sm hover:border-brand"
          >
            See what would change
          </button>
        </form>
      ) : (
        <section className="space-y-1 rounded border border-line bg-surface p-5">
          <p className="text-sm font-medium">{AI_FRAMEWORKS[current].label}</p>
          <p className="text-sm text-ink-soft">
            {AI_FRAMEWORKS[current].summary}
          </p>
          <p className="pt-2 text-xs text-ink-soft">
            An owner, a privacy administrator or an AI governance lead across
            the whole organisation can change this.
          </p>
        </section>
      )}

      {preview && target ? (
        <section className="space-y-5 rounded border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">
            Moving from {AI_FRAMEWORKS[preview.from].label} to{' '}
            {AI_FRAMEWORKS[target].label}
          </h2>

          <div className="space-y-2">
            <h3 className={label}>Risks re-filed ({preview.refiled.length})</h3>
            {preview.refiled.length ? (
              <ul className="divide-y divide-line rounded border border-line text-sm">
                {preview.refiled.map((r) => (
                  <li
                    key={r.riskId}
                    className="flex flex-wrap justify-between gap-x-4 px-3 py-2"
                  >
                    <span>
                      <span className="font-mono text-xs text-ink-soft">
                        {r.reference}
                      </span>{' '}
                      {r.title}
                    </span>
                    <span className="text-ink-soft">
                      {categoryLabel(r.from)} → {categoryLabel(r.to)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft">
                None. No risk is filed under a category that changes.
              </p>
            )}
            <p className="text-xs text-ink-soft">
              Each move is recorded against the risk. Risks under categories of
              the organisation&rsquo;s own, or under Financial and Legal, stay
              where they are.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className={label}>
              Appetite proposed for an approver ({preview.appetite.length})
            </h3>
            {preview.appetite.length ? (
              <ul className="divide-y divide-line rounded border border-line text-sm">
                {preview.appetite.map((a) => (
                  <li
                    key={a.category}
                    className="px-3 py-2"
                  >
                    <span className="font-medium">
                      {categoryLabel(a.category)}
                    </span>
                    : {APPETITE_LEVEL_LABEL[a.level]}, tolerating{' '}
                    {a.toleratedTier}
                    <span className="block text-xs text-ink-soft">
                      Carried over from {a.carriedFrom.join(', ')}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft">
                None. No approved appetite maps into a new category.
              </p>
            )}
            {preview.withoutAppetite.length ? (
              <p className="text-xs text-ink-soft">
                Until an approver signs one off, risks under{' '}
                {preview.withoutAppetite
                  .map((c) => categoryLabel(c))
                  .join(', ')}{' '}
                are judged against the organisation default.
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <h3 className={label}>
              Templates installed ({preview.templatesToInstall.length})
            </h3>
            <p className="text-sm">
              {preview.templatesToInstall.length
                ? preview.templatesToInstall.join(', ')
                : 'None. The organisation already holds them.'}
            </p>
            <p className="text-xs text-ink-soft">
              Templates already held stay available. Assessments under way keep
              the template version they started on.
            </p>
          </div>

          {preview.refusal ? (
            <p
              role="status"
              className="rounded border-l-2 border-amber-600 bg-amber-50 px-3 py-2 text-sm text-amber-950"
            >
              {preview.refusal}
            </p>
          ) : (
            <ConfirmSwitch
              to={target}
              label={AI_FRAMEWORKS[target].label}
            />
          )}
        </section>
      ) : null}
      {current === 'nist_ai_rmf' ? (
        <NistEditionSection
          organisationId={organisationId}
          mayChoose={mayChooseNistEdition(grants)}
          asked={edition}
          justSet={editionSet}
        />
      ) : null}
      <section
        id="level"
        className="space-y-4 border-t border-line pt-8"
      >
        <div className="space-y-2">
          <h2 className="text-lg font-semibold tracking-tight">
            Competence level
          </h2>
          <p className="max-w-prose text-sm text-ink-soft">
            How much of the framework the organisation is set up to run. A
            lighter level asks fewer questions and claims less: what it leaves
            out is deferred, with what brings it back, never dropped. UK law is
            asked about at every level. One AI system can be raised above the
            organisation from its own page.
          </p>
          <HelpLink topic="ai-competence-level" />
        </div>

        {justLevelled ? (
          <p
            role="status"
            className="rounded border border-emerald-700 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            The organisation is now at {LEVEL_LABEL[justLevelled]}.
          </p>
        ) : null}
        {justKept ? (
          <p
            role="status"
            className="rounded border border-emerald-700 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            The organisation stays at {LEVEL_LABEL[justKept]}, recorded as its
            decision.
          </p>
        ) : null}

        {mayChoose ? (
          <LevelChoiceForm className="space-y-4 rounded border border-line bg-surface p-5">
            <fieldset className="space-y-3">
              <legend className={label}>Run at</legend>
              {COMPETENCE_LEVELS.map((l) => (
                <label
                  key={l}
                  className="flex gap-3 rounded border border-line p-3 has-[:checked]:border-brand"
                >
                  <input
                    type="radio"
                    name="level"
                    value={l}
                    defaultChecked={l === (targetLevel ?? currentLevel)}
                    className="mt-1"
                  />
                  <span className="space-y-1">
                    <span className="block text-sm font-medium">
                      {LEVEL_LABEL[l]}
                      {l === currentLevel ? (
                        <span className="ml-2 rounded border border-emerald-700 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] text-emerald-900">
                          now
                        </span>
                      ) : null}
                    </span>
                    <span className="block text-sm text-ink-soft">
                      {LEVEL_DETAIL[l].summary}
                    </span>
                    <span className="block text-xs text-ink-soft">
                      {LEVEL_DETAIL[l].who}. {LEVEL_DETAIL[l].time}.
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
            <button
              type="submit"
              className="rounded border border-line bg-surface px-4 py-2 text-sm hover:border-brand"
            >
              Review and save
            </button>
          </LevelChoiceForm>
        ) : (
          <section className="space-y-1 rounded border border-line bg-surface p-5">
            <p className="text-sm font-medium">{LEVEL_LABEL[currentLevel]}</p>
            <p className="text-sm text-ink-soft">
              {LEVEL_DETAIL[currentLevel].summary}
            </p>
          </section>
        )}

        {alreadyAt ? (
          <p
            id="level-change"
            role="status"
            className="scroll-mt-6 rounded border border-line bg-surface px-4 py-3 text-sm"
          >
            The organisation is already at {LEVEL_LABEL[alreadyAt]}. Keep it to
            record that as the organisation&rsquo;s decision, or choose another
            level to see what would change.
          </p>
        ) : null}
        {alreadyAt ? (
          <ConfirmLevel
            to={alreadyAt}
            label={LEVEL_LABEL[alreadyAt]}
            keep
          />
        ) : null}

        {levelPreview && targetLevel ? (
          <section
            id="level-change"
            className="scroll-mt-6 space-y-5 rounded border border-brand bg-surface p-5"
          >
            <h3 className="text-sm font-semibold">
              Moving from {LEVEL_LABEL[levelPreview.from]} to{' '}
              {LEVEL_LABEL[targetLevel]}
            </h3>
            <p className="text-sm text-ink-soft">
              Nothing recorded is deleted. Answers and fields the new level does
              not ask for stay on each record and are still shown.
            </p>
            {levelPreview.scope ? (
              <p className="text-sm">
                The profile claims towards{' '}
                <strong>{levelPreview.scope.to}</strong> of the 72 NIST AI RMF
                subcategories, from {levelPreview.scope.from}. The rest are
                shown as coming later or deferred, with what brings them in.
              </p>
            ) : null}
            <div className="space-y-2">
              <h4 className={label}>Register flags that change</h4>
              {levelPreview.flags.length ? (
                <ul className="divide-y divide-line rounded border border-line text-sm">
                  {levelPreview.flags.map((f) => (
                    <li
                      key={f.gap}
                      className="flex justify-between gap-4 px-3 py-2"
                    >
                      <span>{GAP_WORDS[f.gap]}</span>
                      <span className="font-mono text-xs text-ink-soft">
                        {f.from} → {f.to} systems
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-soft">None.</p>
              )}
            </div>
            {levelPreview.absorbed ? (
              <p className="text-sm">
                {plural(levelPreview.absorbed, 'system')} raised above the
                organisation will be at or below the new level, so will follow
                it.
              </p>
            ) : null}
            <p className="text-sm">
              Templates installed:{' '}
              {levelPreview.templatesToInstall.length
                ? levelPreview.templatesToInstall.join(', ')
                : 'none, the organisation already holds them'}
              . Assessments under way keep the template they started on.
            </p>
            <ConfirmLevel
              to={targetLevel}
              label={LEVEL_LABEL[targetLevel]}
            />
          </section>
        ) : null}

        <div className="space-y-3 rounded border border-line bg-surface p-5">
          <h3 className="text-sm font-semibold">Escalation triggers</h3>
          <p className="text-sm text-ink-soft">
            Signs that the organisation, or one system, has outgrown its level.
            Govern checks them against what is recorded; they are not settings
            to switch on. A trigger met is listed here, and on the system&apos;s
            own page when it concerns one, until that system is raised or the
            organisation moves up. They never change a level by themselves.
          </p>
          {escalation.met.length ? (
            <ul className="space-y-3">
              {escalation.met.map((m) => (
                <li
                  key={m.trigger.id}
                  className="space-y-1 rounded border-l-2 border-amber-600 bg-amber-50 px-3 py-2 text-sm text-amber-950"
                >
                  <p className="font-medium">
                    {m.trigger.title}: calls for {LEVEL_LABEL[m.trigger.to]}
                    {m.trigger.scope === 'system' ? ' for the system' : ''}
                  </p>
                  <p>{m.trigger.detail}</p>
                  <TriggerSystems
                    systems={m.systems.filter((sys) =>
                      can(grants, 'record.read', sys.entityId)
                    )}
                    unseen={
                      m.systems.filter(
                        (sys) => !can(grants, 'record.read', sys.entityId)
                      ).length
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-soft">
              None met at {LEVEL_LABEL[currentLevel]}.
            </p>
          )}
          <h4 className="pt-2 text-sm font-semibold">
            What is true of the organisation today
          </h4>
          <p className="text-sm text-ink-soft">
            Most triggers are read from the register, its assessments and AI
            incidents. Govern cannot see these four, so answer them as facts:
            tick only those that are true now. Each one ticked is a trigger met.
          </p>
          {mayChoose ? (
            <DeclarationsForm
              options={DECLARATIONS.map((d) => ({
                value: d,
                label: DECLARATION_LABEL[d],
                checked: escalation.declarations[d] === true
              }))}
            />
          ) : (
            <ul className="list-disc pl-5 text-sm">
              {DECLARATIONS.filter((d) => escalation.declarations[d]).map(
                (d) => (
                  <li key={d}>{DECLARATION_LABEL[d]}</li>
                )
              )}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}

/**
 * The systems that meet a trigger, named only where the viewer may read them:
 * the page is open to anyone configuring workflows for one entity, and the
 * triggers are counted across the organisation.
 */
function TriggerSystems({
  systems,
  unseen
}: {
  systems: ReadonlyArray<{ id: string; reference: string; name: string }>;
  unseen: number;
}) {
  if (!systems.length && !unseen) return null;
  return (
    <p className="text-xs">
      {systems.map((sys, i) => (
        <span key={sys.id}>
          {i ? ', ' : ''}
          <Link
            href={`/app/ai/${sys.id}#level`}
            className="underline hover:text-brand"
          >
            {sys.reference} {sys.name}
          </Link>
        </span>
      ))}
      {unseen
        ? `${systems.length ? ', and ' : ''}${plural(unseen, 'system')} in entities you do not see`
        : ''}
    </p>
  );
}
