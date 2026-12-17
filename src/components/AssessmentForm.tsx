'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition
} from 'react';

import type { DataProtectionLaw } from '@/lib/dpa2018/applies';
import type { ResolvedRef } from '@/lib/legal-refs';
import { optionsForType } from '@/lib/templates/catalogues';
import { citedFor } from '@/lib/templates/cited';
import {
  evaluate,
  type Answers,
  type AnswerValue
} from '@/lib/templates/logic';
import type { Question, TemplateDefinition } from '@/lib/templates/schema';

export type SaveResult = { ok: true } | { ok: false; message: string };

/**
 * How long after the last change answers are saved on their own. Long enough
 * that a save follows a pause rather than every keystroke, since each save is
 * one entry in the audit trail; short enough that leaving the page, to raise
 * a risk say, rarely finds anything unsaved.
 */
const AUTO_SAVE_AFTER_MS = 2000;

/**
 * Where answers that could not be saved on the way out are kept, in this tab
 * only, until the form is opened again and they are put back or discarded.
 */
const DRAFT_PREFIX = 'govern:unsaved-answers:';

type Props = {
  definition: TemplateDefinition;
  initialAnswers: Answers;
  /** Restricts the form to one section, for a contributor working on their part. */
  onlySection?: string | null;
  /** Answered through a contributor link, which never reaches the organisation's own sections. */
  contributor?: boolean;
  readOnly?: boolean;
  legalRefs: Record<string, ResolvedRef>;
  /** The law the assessment's entity is under, which decides whether UK or EU GDPR articles are shown. */
  law?: DataProtectionLaw;
  answerMeta?: Record<string, { by: string; at: string }>;
  /** Names this form's answers in the tab's storage, should a save on leaving fail. */
  draftKey: string;
  /**
   * `refresh` false saves without re-rendering the page around the form, for
   * the saves that happen while somebody is still typing.
   */
  onSave: (
    answers: Record<string, AnswerValue>,
    refresh?: boolean
  ) => Promise<SaveResult>;
  onFinish?: () => Promise<SaveResult>;
  finishLabel?: string;
};

/**
 * The same evaluator runs here and on the server. Here it makes the form
 * respond as you answer; there it is the guarantee. Neither substitutes for the
 * other — a rule enforced only in the browser is a suggestion.
 */
export function AssessmentForm({
  definition,
  initialAnswers,
  onlySection,
  contributor = false,
  readOnly = false,
  legalRefs,
  law,
  answerMeta = {},
  draftKey,
  onSave,
  onFinish,
  finishLabel = 'Submit for review'
}: Props) {
  const [answers, setAnswers] = useState<Answers>(initialAnswers);
  const [dirty, setDirty] = useState<Record<string, AnswerValue>>({});
  const [message, setMessage] = useState<{
    tone: 'ok' | 'error';
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const evaluation = useMemo(
    () => evaluate(definition.schema, answers),
    [definition.schema, answers]
  );

  const sections = definition.schema.sections.filter(
    (s) =>
      (!onlySection || s.key === onlySection) &&
      !(contributor && s.organisationOnly) &&
      evaluation.sections[s.key]?.visible
  );

  /**
   * Progress counts only what this person was actually asked.
   *
   * A contributor sent one section must not be told they have nineteen
   * questions outstanding across an assessment they cannot see — and, more
   * seriously, must not have their "finished" button held shut by required
   * questions that belong to somebody else.
   */
  const inScope = useMemo(() => {
    const keys = new Set<string>();
    for (const s of definition.schema.sections) {
      if (onlySection && s.key !== onlySection) continue;
      if (contributor && s.organisationOnly) continue;
      for (const q of s.questions) keys.add(q.key);
    }
    return keys;
  }, [definition.schema.sections, onlySection, contributor]);

  const scoped = Object.entries(evaluation.questions).filter(
    ([key, q]) => q.visible && inScope.has(key)
  );
  const visibleCount = scoped.length;
  const answeredCount = scoped.filter(([key]) => !isBlank(answers[key])).length;
  /**
   * The required questions still unanswered, in the order the form shows
   * them. Submit stays clickable and names these rather than sitting greyed
   * out: a long template such as a DPIA can leave somebody hunting for the one
   * question they missed.
   */
  const unanswered = sections.flatMap((s) =>
    s.questions.filter((q) => {
      const state = evaluation.questions[q.key];
      return (
        state?.visible &&
        state.required &&
        inScope.has(q.key) &&
        isBlank(answers[q.key])
      );
    })
  );
  // Counts attempts rather than flagging one, so a second click moves focus
  // back to the list and a screen reader reads it again.
  const [finishAttempts, setFinishAttempts] = useState(0);
  const stillToAnswer = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (finishAttempts > 0) stillToAnswer.current?.focus();
  }, [finishAttempts]);

  function finish(then: () => Promise<SaveResult>) {
    if (unanswered.length === 0) return save(then);
    setFinishAttempts((n) => n + 1);
    // What was typed is kept, as Save would keep it, even though it cannot be
    // submitted yet.
    if (Object.keys(dirty).length > 0) save();
    else setMessage(null);
  }

  function set(key: string, value: AnswerValue) {
    setAnswers((a) => ({ ...a, [key]: value }));
    setDirty((d) => ({ ...d, [key]: value }));
    setMessage(null);
  }

  // Only what changed, and only what is still being asked: a value for a
  // question the logic has since hidden would be rejected server-side anyway,
  // and sending it turns a save into a confusing error.
  const unsaved = Object.fromEntries(
    Object.entries(dirty).filter(([k]) => evaluation.questions[k]?.visible)
  );
  const unsavedKey = JSON.stringify(unsaved);

  // The answers a save has sent and not yet heard back about, so a second
  // save does not send them again and write a second entry in the audit trail.
  const sending = useRef<Record<string, AnswerValue> | null>(null);
  // Set when a save went without refreshing the page: the copy of the page
  // the browser keeps for Back still shows the answers from before it.
  const stale = useRef(false);
  const mounted = useRef(true);
  // An automatic save that failed is not tried again until something changes:
  // the reason (a submitted assessment, an expired link) will not go away.
  const [failedKey, setFailedKey] = useState<string | null>(null);

  /**
   * Forget what was sent, but only where it is still what was sent: an answer
   * changed again while the save was on its way stays unsaved.
   */
  function saved(payload: Record<string, AnswerValue>) {
    setDirty((d) => {
      const left = without(d, payload);
      return Object.keys(left).length === Object.keys(d).length ? d : left;
    });
  }

  function save(then?: () => Promise<SaveResult>, auto = false) {
    if (auto && sending.current) return;
    const payload = without(unsaved, sending.current);
    startTransition(async () => {
      if (Object.keys(payload).length > 0) {
        sending.current = payload;
        const result = await onSave(payload, !auto).catch((): SaveResult => ({
          ok: false,
          message: 'Could not save. Check your connection and try again.'
        }));
        sending.current = null;
        if (!result.ok) {
          if (!mounted.current) keepDraft(draftKey, payload);
          if (auto) setFailedKey(JSON.stringify(payload));
          setMessage({ tone: 'error', text: result.message });
          return;
        }
        stale.current = auto;
        // Left while this was on its way: the refresh it skipped is due now.
        if (auto && !mounted.current) void onSave({}, true);
        saved(payload);
      } else if (auto) return;
      if (then) {
        const result = await then();
        setMessage(
          result.ok
            ? { tone: 'ok', text: 'Submitted.' }
            : { tone: 'error', text: result.message }
        );
        return;
      }
      setMessage({
        tone: 'ok',
        text: auto ? 'Draft saved automatically.' : 'Saved.'
      });
    });
  }

  // What the effects below act on, kept current after every render: they
  // run on their own clocks and must send what is unsaved then, not then-was.
  const latest = useRef({ unsaved, onSave, readOnly, save, draftKey });
  useEffect(() => {
    latest.current = { unsaved, onSave, readOnly, save, draftKey };
  });

  // A draft keeps what was typed without anybody pressing Save: people move
  // between the assessment and the risks it raises, and a form that drops
  // half an answer when they come back loses the work it exists to record.
  // Not while a save is on its way: what it leaves is picked up once it is back.
  useEffect(() => {
    if (readOnly || pending || unsavedKey === '{}' || unsavedKey === failedKey)
      return;
    const timer = setTimeout(
      () => latest.current.save(undefined, true),
      AUTO_SAVE_AFTER_MS
    );
    return () => clearTimeout(timer);
  }, [unsavedKey, readOnly, pending, failedKey]);

  // Leaving before the timer fires: within the app (raising a risk takes you
  // to the new risk) the form unmounts, and what is unsaved is sent then,
  // refreshing the page so Back shows it. Closing or reloading the tab cannot
  // wait for a save, so the browser asks, and what was typed is kept in the
  // tab for when the form opens again. So is a save on leaving that fails.
  useEffect(() => {
    const ref = latest;
    mounted.current = true;
    const warn = (e: BeforeUnloadEvent) => {
      const { unsaved: left, readOnly: ro, draftKey: key } = ref.current;
      if (ro || Object.keys(left).length === 0) return;
      keepDraft(key, left);
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      mounted.current = false;
      const {
        unsaved,
        onSave: send,
        readOnly: ro,
        draftKey: key
      } = ref.current;
      if (ro) return;
      const left = without(unsaved, sending.current);
      if (Object.keys(left).length === 0 && !stale.current) return;
      stale.current = false;
      void send(left, true)
        .catch((): SaveResult => ({ ok: false, message: '' }))
        .then((result) => {
          if (!result.ok) keepDraft(key, left);
        });
    };
  }, []);

  // Answers kept in the tab because they could not be saved, offered back
  // where they differ from what was saved since.
  const kept = useSyncExternalStore(
    noSubscription,
    () => readDraft(draftKey),
    () => null
  );
  const [keptDecided, setKeptDecided] = useState(false);
  const offered = useMemo(() => {
    if (readOnly || keptDecided || !kept) return null;
    const draft = parseDraft(kept);
    const differing = Object.entries(draft).filter(
      ([k, v]) => inScope.has(k) && !same(v, initialAnswers[k])
    );
    return differing.length > 0 ? Object.fromEntries(differing) : null;
  }, [readOnly, keptDecided, kept, inScope, initialAnswers]);

  function decideKept(restore: boolean) {
    if (restore && offered) {
      for (const [k, v] of Object.entries(offered)) set(k, v);
    }
    forgetDraft(draftKey);
    setKeptDecided(true);
  }

  return (
    <div className="space-y-8">
      <div className="sticky top-0 z-10 -mx-6 border-b border-line bg-ground/95 px-6 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-xs text-ink-soft">
            {answeredCount} of {visibleCount} answered
            {unanswered.length > 0
              ? ` · ${unanswered.length} still required`
              : ' · nothing outstanding'}
          </p>
          {!readOnly ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => save()}
                disabled={pending || Object.keys(dirty).length === 0}
                className="rounded border border-line bg-surface px-3 py-1.5 text-sm disabled:opacity-40 hover:border-brand focus-visible:outline-2 focus-visible:outline-brand"
              >
                {pending ? 'Saving…' : 'Save'}
              </button>
              {onFinish ? (
                <button
                  type="button"
                  onClick={() => finish(onFinish)}
                  disabled={pending}
                  className="rounded border border-brand bg-brand px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  {finishLabel}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
        {message ? (
          <p
            role="status"
            className={`mt-2 text-sm ${message.tone === 'error' ? 'text-red-800' : 'text-emerald-800'}`}
          >
            {message.text}
          </p>
        ) : null}
      </div>

      {offered ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-amber-800/30 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p>
            {Object.keys(offered).length === 1
              ? 'One answer you typed here was not saved before you left.'
              : `${Object.keys(offered).length} answers you typed here were not saved before you left.`}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => decideKept(true)}
              className="rounded border border-brand bg-brand px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Put them back
            </button>
            <button
              type="button"
              onClick={() => decideKept(false)}
              className="rounded border border-line bg-surface px-3 py-1.5 text-sm hover:border-brand focus-visible:outline-2 focus-visible:outline-brand"
            >
              Discard them
            </button>
          </div>
        </div>
      ) : null}

      {/*
       * Below the sticky bar rather than in it, so a long list does not stay
       * pinned over the questions while they are answered. Not a live region:
       * it would read every remaining question out again after each answer.
       * Focus brings it into view and has it read instead.
       */}
      {finishAttempts > 0 && unanswered.length > 0 ? (
        <div className="rounded border border-red-800/30 bg-red-50 px-4 py-3 text-sm text-red-800">
          <p
            ref={stillToAnswer}
            tabIndex={-1}
            className="scroll-mt-32 focus:outline-none"
          >
            {unanswered.length === 1
              ? 'One required question still needs an answer:'
              : `${unanswered.length} required questions still need an answer:`}
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {unanswered.map((q) => (
              <li key={q.key}>
                <a
                  href={`#question-${q.key}`}
                  onClick={(e) => {
                    e.preventDefault();
                    goTo(q.key);
                  }}
                  className="underline hover:text-brand"
                >
                  {q.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {sections.map((section) => (
        <section
          key={section.key}
          className="space-y-5"
        >
          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight">
              {section.title}
            </h2>
            {section.description ? (
              <p className="max-w-prose text-sm text-ink-soft">
                {section.description}
              </p>
            ) : null}
          </div>

          {section.questions
            .filter((q) => evaluation.questions[q.key]?.visible)
            .map((question) => (
              <Field
                key={question.key}
                question={question}
                value={answers[question.key]}
                required={evaluation.questions[question.key].required}
                readOnly={readOnly}
                legalRefs={legalRefs}
                law={law}
                meta={answerMeta[question.key]}
                onChange={(v) => set(question.key, v)}
              />
            ))}
        </section>
      ))}

      {sections.length === 0 ? (
        <p className="text-sm text-ink-soft">
          There is nothing to answer here yet. Earlier answers decide which
          questions apply.
        </p>
      ) : null}
    </div>
  );
}

function same(a: AnswerValue | undefined, b: AnswerValue | undefined) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** `answers` less those still equal to what `sent` carries. */
function without(
  answers: Record<string, AnswerValue>,
  sent: Record<string, AnswerValue> | null
): Record<string, AnswerValue> {
  if (!sent) return answers;
  return Object.fromEntries(
    Object.entries(answers).filter(
      ([k, v]) => !(k in sent) || !same(v, sent[k])
    )
  );
}

function noSubscription() {
  return () => {};
}

// Storage can be refused (private browsing, a full quota). Keeping a draft is
// a second chance, so a refusal leaves things as they were without it.
function readDraft(key: string): string | null {
  try {
    return window.sessionStorage.getItem(DRAFT_PREFIX + key);
  } catch {
    return null;
  }
}

function forgetDraft(key: string) {
  try {
    window.sessionStorage.removeItem(DRAFT_PREFIX + key);
  } catch {
    // Nothing kept, nothing to forget.
  }
}

function keepDraft(key: string, answers: Record<string, AnswerValue>) {
  const stored = readDraft(key);
  const merged = { ...(stored ? parseDraft(stored) : {}), ...answers };
  try {
    window.sessionStorage.setItem(DRAFT_PREFIX + key, JSON.stringify(merged));
  } catch {
    // As above: without storage the save on leaving was the only chance.
  }
}

/** Only this form writes it, but the tab's storage is anybody's to change. */
function parseDraft(raw: string): Record<string, AnswerValue> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
      return Object.fromEntries(
        Object.entries(parsed).filter((e): e is [string, AnswerValue] =>
          isAnswerValue(e[1])
        )
      );
  } catch {
    // Unreadable: offered as nothing.
  }
  return {};
}

function isAnswerValue(v: unknown): v is AnswerValue {
  return (
    v === null ||
    ['string', 'number', 'boolean'].includes(typeof v) ||
    (Array.isArray(v) && v.every((x) => typeof x === 'string'))
  );
}

/** Bring a question into view and put the cursor in its answer. */
function goTo(key: string) {
  const field = document.getElementById(`question-${key}`);
  if (!field) return;
  // From its top, clear of the sticky bar (`scroll-mt-32`): centring a long
  // question would push its label out of sight above.
  field.scrollIntoView({ block: 'start' });
  field
    .querySelector<HTMLElement>('input, textarea, select, button')
    ?.focus({ preventScroll: true });
}

function isBlank(v: AnswerValue | undefined): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

function Field({
  question,
  value,
  required,
  readOnly,
  legalRefs,
  law,
  meta,
  onChange
}: {
  question: Question;
  value: AnswerValue | undefined;
  required: boolean;
  readOnly: boolean;
  legalRefs: Props['legalRefs'];
  law?: DataProtectionLaw;
  meta?: { by: string; at: string };
  onChange: (v: AnswerValue) => void;
}) {
  const id = `q-${question.key}`;
  const options = question.options?.length
    ? question.options.map((o) => ({ value: o.value, label: o.label }))
    : optionsForType(question.type);

  const control = (() => {
    if (question.type === 'long_text') {
      return (
        <textarea
          id={id}
          rows={4}
          disabled={readOnly}
          value={typeof value === 'string' ? value : ''}
          placeholder={question.placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded border border-line bg-surface px-3 py-2 text-sm disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-brand"
        />
      );
    }
    if (question.type === 'boolean') {
      return (
        <div
          className="flex gap-2"
          role="group"
          aria-labelledby={`${id}-label`}
        >
          {[
            { v: true, label: 'Yes' },
            { v: false, label: 'No' }
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              disabled={readOnly}
              aria-pressed={value === o.v}
              onClick={() => onChange(o.v)}
              className={`rounded border px-4 py-1.5 text-sm disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-brand ${
                value === o.v
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-surface hover:border-brand'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      );
    }
    if (question.type === 'number') {
      return (
        <input
          id={id}
          type="number"
          disabled={readOnly}
          value={typeof value === 'number' ? value : ''}
          onChange={(e) =>
            onChange(e.target.value === '' ? null : Number(e.target.value))
          }
          className="w-56 rounded border border-line bg-surface px-3 py-2 text-sm tabular-nums disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-brand"
        />
      );
    }
    if (question.type === 'date') {
      return (
        <input
          id={id}
          type="date"
          disabled={readOnly}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          className="rounded border border-line bg-surface px-3 py-2 text-sm disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-brand"
        />
      );
    }
    if (question.type === 'single_select' && options) {
      return (
        <div className="space-y-1.5">
          {options.map((o) => (
            <label
              key={o.value}
              className="flex items-start gap-2.5 text-sm"
            >
              <input
                type="radio"
                name={id}
                disabled={readOnly}
                checked={value === o.value}
                onChange={() => onChange(o.value)}
                className="mt-1 accent-brand"
              />
              <span>{o.label}</span>
            </label>
          ))}
        </div>
      );
    }
    if (options) {
      const selected = Array.isArray(value) ? value : [];
      return (
        <div className="grid gap-1.5 sm:grid-cols-2">
          {options.map((o) => (
            <label
              key={o.value}
              className="flex items-start gap-2.5 text-sm"
            >
              <input
                type="checkbox"
                disabled={readOnly}
                checked={selected.includes(o.value)}
                onChange={(e) =>
                  onChange(
                    e.target.checked
                      ? [...selected, o.value]
                      : selected.filter((v) => v !== o.value)
                  )
                }
                className="mt-1 accent-brand"
              />
              <span>{o.label}</span>
            </label>
          ))}
        </div>
      );
    }
    return (
      <input
        id={id}
        type="text"
        disabled={readOnly}
        value={typeof value === 'string' ? value : ''}
        placeholder={question.placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded border border-line bg-surface px-3 py-2 text-sm disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-brand"
      />
    );
  })();

  const refs = citedFor(question.legalRefs, legalRefs, law);

  return (
    <div
      id={`question-${question.key}`}
      className="scroll-mt-32 space-y-2 border-l-2 border-line pl-4"
    >
      <label
        id={`${id}-label`}
        htmlFor={id}
        className="block text-sm font-medium"
      >
        {question.label}
        {required ? (
          <span
            className="ml-1 text-red-700"
            aria-label="required"
          >
            *
          </span>
        ) : null}
      </label>
      {question.help ? (
        <p className="text-xs text-ink-soft">{question.help}</p>
      ) : null}
      {control}
      {refs.length > 0 ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {refs.map((r) => (
            <li
              key={r.citation}
              className="text-[11px] text-ink-soft"
            >
              <span className="font-mono">
                {r.regime} {r.citation}
              </span>
              {' - '}
              {r.url ? (
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand hover:underline"
                >
                  {r.title}
                </a>
              ) : (
                r.title
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {meta ? (
        <p className="font-mono text-[11px] text-ink-soft">
          answered by {meta.by} · {meta.at}
        </p>
      ) : null}
    </div>
  );
}
