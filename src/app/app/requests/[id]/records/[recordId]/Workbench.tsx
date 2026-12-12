'use client';

import { useRef, useState, type ReactNode } from 'react';

import type { EditResult } from '@/lib/edit-result';
import { useRefusableAction } from '@/lib/use-refusable-action';

import { inputClass, Label } from '../../../fields';

export type WorkbenchReason = {
  key: string;
  provision: string;
  label: string;
  test: string;
  group: string;
  needs?: 'health_opinion' | 'recorded_exemption' | 'member_state';
  exemption: boolean;
};

export type WorkbenchItem = {
  id: string;
  start: number;
  end: number;
  state: 'pending' | 'redact' | 'disclose';
  /** The reason it is redacted under now, in words. */
  reason: string | null;
  reasonKey: string | null;
  /** Who it mentions, for a mention of a third party. */
  mention: string | null;
  special: boolean;
  decisions: Array<{
    outcome: string;
    reason: string | null;
    rationale: string | null;
    by: string;
    at: string;
  }>;
};

/** Something a reading proposed, not yet taken up or rejected. */
export type WorkbenchSuggestion = {
  id: string;
  start: number;
  end: number;
  origin: 'pattern' | 'model' | 'propagated';
  /** Whether taking it up marks a mention of a third party, or redacts with a reason. */
  mode: 'mention' | 'redact';
  special: boolean;
  /** For a mention carried from another record: the person it was marked as. */
  thirdPartyId: string | null;
  /** "Pattern match: email address", "Suggested by the model", "Redacted in letter.pdf". */
  source: string;
  /** The model's label for the person, and what it said about them. */
  person: string | null;
  /** The reason proposed, in words, and its key. */
  reason: string | null;
  reasonKey: string | null;
  /** The model's words, shown as such. */
  modelReason: string | null;
};

type Action = (prev: EditResult, formData: FormData) => Promise<EditResult>;

const SUGGESTED_CLASS =
  'bg-sky-100 text-ink underline decoration-sky-700 decoration-dashed';

const STATE_CLASS: Record<WorkbenchItem['state'], string> = {
  pending: 'bg-amber-200 text-ink underline decoration-amber-700',
  redact: 'bg-neutral-800 text-white',
  disclose: 'underline decoration-emerald-700 decoration-2'
};

const STATE_LABEL: Record<WorkbenchItem['state'], string> = {
  pending: 'Waiting for a decision',
  redact: 'Redacted',
  disclose: 'Disclosed after review'
};

/** Where a point in a selection falls in the record's text, from the pieces it is rendered as. */
function offsetOf(node: Node, offset: number): number | null {
  if (node.nodeType === Node.TEXT_NODE) {
    const base = node.parentElement?.dataset.start;
    return base === undefined ? null : Number(base) + offset;
  }
  const element = node as HTMLElement;
  if (element.dataset?.start !== undefined)
    return offset === 0
      ? Number(element.dataset.start)
      : Number(element.dataset.end);
  const after = element.childNodes[offset] as HTMLElement | undefined;
  if (after?.dataset?.start !== undefined) return Number(after.dataset.start);
  const before = element.childNodes[offset - 1] as HTMLElement | undefined;
  if (before?.dataset?.end !== undefined) return Number(before.dataset.end);
  return null;
}

function Result({ result }: { result: EditResult }) {
  if (!result) return null;
  return (
    <p
      role="alert"
      className={`rounded border px-3 py-2 text-sm ${
        result.ok
          ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
          : 'border-amber-700 bg-amber-50 text-amber-900'
      }`}
    >
      {result.message}
    </p>
  );
}

function Submit({
  pending,
  children
}: {
  pending: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded border border-brand bg-brand px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      {pending ? 'Saving…' : children}
    </button>
  );
}

/** The reason, and whatever that reason needs before it can be relied on. */
function ReasonFields({
  reasons,
  opinions,
  initial
}: {
  reasons: WorkbenchReason[];
  opinions: Array<{ id: string; label: string }>;
  initial?: string | null;
}) {
  const [key, setKey] = useState(initial ?? '');
  const [withhold, setWithhold] = useState(false);
  const reason = reasons.find((r) => r.key === key);
  const groups = [...new Set(reasons.map((r) => r.group))];
  return (
    <div className="space-y-2">
      <label className="block space-y-1">
        <Label text="Reason" />
        <select
          name="reason"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          required
          className={inputClass}
        >
          <option value="">Choose the reason</option>
          {groups.map((g) => (
            <optgroup
              key={g}
              label={g}
            >
              {reasons
                .filter((r) => r.group === g)
                .map((r) => (
                  <option
                    key={r.key}
                    value={r.key}
                  >
                    {r.provision
                      ? `${r.provision.replace('DPA 2018 ', '')} - `
                      : ''}
                    {r.label}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      {reason ? <p className="text-xs text-ink-soft">{reason.test}</p> : null}
      {reason?.needs === 'health_opinion' ? (
        <label className="block space-y-1">
          <Label
            text="The health professional's opinion relied on"
            hint="Schedule 3 paragraph 5: recorded on the request, that the serious harm test is met, within the last six months."
          />
          <select
            name="opinionDecisionId"
            required
            className={inputClass}
          >
            <option value="">
              {opinions.length ? 'Choose the opinion' : 'None recorded yet'}
            </option>
            {opinions.map((o) => (
              <option
                key={o.id}
                value={o.id}
              >
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {reason?.needs === 'recorded_exemption' ? (
        <p className="text-xs text-amber-900">
          This paragraph has tests of its own. It must already be recorded as a
          decision on the request, where they are checked.
        </p>
      ) : null}
      {reason?.needs === 'member_state' ? (
        <>
          <label className="block space-y-1">
            <Label text="Member State provision" />
            <input
              name="memberStateProvision"
              required
              className={inputClass}
            />
          </label>
          <label className="block space-y-1">
            <Label text="Its test, in words" />
            <input
              name="memberStateTest"
              required
              className={inputClass}
            />
          </label>
        </>
      ) : null}
      {reason?.exemption ? (
        <>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="withholdReason"
              checked={withhold}
              onChange={(e) => setWithhold(e.target.checked)}
              className="mt-1 accent-brand"
            />
            <span>
              Telling the requester this reason would itself undermine its
              purpose, so leave it out of the marker and the schedule
            </span>
          </label>
          {withhold ? (
            <label className="block space-y-1">
              <Label text="Why telling them would undermine it" />
              <textarea
                name="reasonWithheld"
                rows={2}
                required
                className={inputClass}
              />
            </label>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function AddForm({
  action,
  selection,
  reasons,
  parties,
  opinions,
  suggestion,
  onDone
}: {
  action: Action;
  selection: { start: number; end: number };
  reasons: WorkbenchReason[];
  parties: Array<{ id: string; label: string }>;
  opinions: Array<{ id: string; label: string }>;
  /** The suggestion this takes up, if it takes one up. */
  suggestion?: WorkbenchSuggestion;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<'redact' | 'mention'>(
    suggestion?.mode ?? 'redact'
  );
  const { result, pending, formProps } = useRefusableAction<EditResult>(
    async (prev, data) => {
      const out = await action(prev, data);
      if (out?.ok) onDone();
      return out;
    }
  );
  return (
    <form
      {...formProps}
      className="space-y-3"
    >
      <input
        type="hidden"
        name="start"
        value={selection.start}
      />
      <input
        type="hidden"
        name="end"
        value={selection.end}
      />
      {suggestion ? (
        <input
          type="hidden"
          name="suggestionId"
          value={suggestion.id}
        />
      ) : null}
      <fieldset className="space-y-1 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="mode"
            value="redact"
            checked={mode === 'redact'}
            onChange={() => setMode('redact')}
            className="accent-brand"
          />
          Redact it, citing a reason
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="mode"
            value="mention"
            checked={mode === 'mention'}
            onChange={() => setMode('mention')}
            className="accent-brand"
          />
          It identifies a third party
        </label>
      </fieldset>
      {mode === 'redact' ? (
        <>
          <ReasonFields
            reasons={reasons}
            opinions={opinions}
            initial={
              suggestion?.mode === 'redact' ? suggestion.reasonKey : null
            }
          />
          <label className="block space-y-1">
            <Label
              text="Why"
              hint="Required, in your own words: the decision has to be explainable to the requester or the regulator."
            />
            <textarea
              name="rationale"
              rows={3}
              required
              className={inputClass}
            />
          </label>
        </>
      ) : (
        <>
          <label className="block space-y-1">
            <Label
              text="Who it identifies"
              hint="Add people in the third parties panel. Would the requester know who this is from what remains?"
            />
            <select
              name="thirdPartyId"
              required
              defaultValue={suggestion?.thirdPartyId ?? ''}
              className={inputClass}
            >
              <option value="">Choose the person</option>
              {parties.map((p) => (
                <option
                  key={p.id}
                  value={p.id}
                >
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="special"
              defaultChecked={suggestion?.special ?? false}
              className="mt-1 accent-brand"
            />
            <span>
              Special category or criminal offence data about them (shown to the
              approver in full)
            </span>
          </label>
        </>
      )}
      <Result result={result} />
      <Submit pending={pending}>
        {mode === 'redact' ? 'Redact' : 'Mark the mention'}
      </Submit>
    </form>
  );
}

function RejectForm({ action }: { action: Action }) {
  const { result, pending, formProps } = useRefusableAction<EditResult>(action);
  return (
    <form
      {...formProps}
      className="space-y-2 border-t border-line pt-3"
    >
      <label className="block space-y-1">
        <Label
          text="Not to be redacted: why"
          hint="Kept with the suggestion, under your name. The approver of the disclosure sees it."
        />
        <textarea
          name="rationale"
          rows={2}
          required
          className={inputClass}
        />
      </label>
      <Result result={result} />
      <Submit pending={pending}>Reject the suggestion</Submit>
    </form>
  );
}

/** A suggestion: what proposed it and why, and taking it up or rejecting it. */
function SuggestionPanel({
  suggestion,
  text,
  selection,
  editable,
  addAction,
  rejectAction,
  reasons,
  parties,
  opinions,
  onClose
}: {
  suggestion: WorkbenchSuggestion;
  text: string;
  selection: { start: number; end: number } | null;
  editable: boolean;
  addAction: Action;
  rejectAction: Action;
  reasons: WorkbenchReason[];
  parties: Array<{ id: string; label: string }>;
  opinions: Array<{ id: string; label: string }>;
  onClose: () => void;
}) {
  const span = selection ?? { start: suggestion.start, end: suggestion.end };
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Suggested</h2>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-ink-soft hover:text-brand"
        >
          Close
        </button>
      </div>
      <blockquote className="max-h-24 overflow-y-auto border-l-2 border-line pl-2 text-sm">
        {text.slice(span.start, span.end)}
      </blockquote>
      <p className="text-xs text-ink-soft">
        {suggestion.source}
        {suggestion.person ? ` · ${suggestion.person}` : ''}
        {suggestion.reason ? ` · points to ${suggestion.reason}` : ''}
      </p>
      {suggestion.modelReason ? (
        <p className="rounded border border-line bg-ground px-2 py-1.5 text-xs">
          <span className="text-ink-soft">The model&apos;s words: </span>
          {suggestion.modelReason}
        </p>
      ) : null}
      {selection ? (
        <p className="text-xs text-ink-soft">
          Taking up the text selected now instead of what was suggested.
        </p>
      ) : (
        <p className="text-xs text-ink-soft">
          To take up a different span, select it in the record while this is
          open.
        </p>
      )}
      {editable ? (
        <>
          <AddForm
            key={`${suggestion.id}-${span.start}-${span.end}`}
            action={addAction}
            selection={span}
            reasons={reasons}
            parties={parties}
            opinions={opinions}
            suggestion={suggestion}
            onDone={onClose}
          />
          <RejectForm
            key={`reject-${suggestion.id}`}
            action={rejectAction}
          />
        </>
      ) : null}
    </div>
  );
}

function DecideForm({
  action,
  item,
  selection,
  reasons,
  opinions
}: {
  action: Action;
  item: WorkbenchItem;
  selection: { start: number; end: number } | null;
  reasons: WorkbenchReason[];
  opinions: Array<{ id: string; label: string }>;
}) {
  const [outcome, setOutcome] = useState<'redact' | 'disclose' | 'changed'>(
    'disclose'
  );
  const { result, pending, formProps } = useRefusableAction<EditResult>(action);
  return (
    <form
      {...formProps}
      className="space-y-3 border-t border-line pt-3"
    >
      <fieldset className="space-y-1 text-sm">
        <legend className="text-xs font-medium uppercase tracking-wider text-ink-soft">
          Decide again
        </legend>
        {(
          [
            ['disclose', 'Disclose it after all'],
            ['changed', 'Change the span or the reason'],
            ['redact', 'Keep it redacted, as decided']
          ] as const
        ).map(([value, label]) => (
          <label
            key={value}
            className="flex items-center gap-2"
          >
            <input
              type="radio"
              name="outcome"
              value={value}
              checked={outcome === value}
              onChange={() => setOutcome(value)}
              className="accent-brand"
            />
            {label}
          </label>
        ))}
      </fieldset>
      {outcome === 'changed' ? (
        <>
          <ReasonFields
            reasons={reasons}
            opinions={opinions}
            initial={item.reasonKey}
          />
          {selection ? (
            <>
              <input
                type="hidden"
                name="start"
                value={selection.start}
              />
              <input
                type="hidden"
                name="end"
                value={selection.end}
              />
              <p className="text-xs text-ink-soft">
                The new span is the text selected now ({selection.start}-
                {selection.end}).
              </p>
            </>
          ) : (
            <p className="text-xs text-ink-soft">
              To change the span, select the new text in the record while this
              redaction is open.
            </p>
          )}
        </>
      ) : null}
      {outcome === 'redact' && item.reasonKey ? (
        <input
          type="hidden"
          name="reason"
          value={item.reasonKey}
        />
      ) : null}
      <label className="block space-y-1">
        <Label
          text="Why"
          hint={
            outcome === 'redact'
              ? 'Optional when keeping it as decided.'
              : 'Required: this departs from what was decided before.'
          }
        />
        <textarea
          name="rationale"
          rows={2}
          required={outcome !== 'redact'}
          className={inputClass}
        />
      </label>
      <Result result={result} />
      <Submit pending={pending}>Record the decision</Submit>
    </form>
  );
}

/**
 * A record's full text, with every redaction marked, and a panel to redact
 * what is selected or decide again on what is marked.
 *
 * Positions are worked out from the pieces the text is rendered as, each
 * carrying where it starts, so what is stored is exactly what was selected.
 */
export function Workbench({
  text,
  segments,
  items,
  suggestions,
  reasons,
  parties,
  opinions,
  editable,
  addAction,
  decideAction,
  rejectAction
}: {
  text: string;
  segments: Array<{ start: number; end: number; ids: string[] }>;
  items: WorkbenchItem[];
  suggestions: WorkbenchSuggestion[];
  reasons: WorkbenchReason[];
  parties: Array<{ id: string; label: string }>;
  opinions: Array<{ id: string; label: string }>;
  editable: boolean;
  addAction: Action;
  decideAction: (
    redactionId: string,
    prev: EditResult,
    formData: FormData
  ) => Promise<EditResult>;
  rejectAction: (
    suggestionId: string,
    prev: EditResult,
    formData: FormData
  ) => Promise<EditResult>;
}) {
  const body = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<{
    start: number;
    end: number;
  } | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const byId = new Map(items.map((i) => [i.id, i]));
  const suggestionById = new Map(suggestions.map((s) => [s.id, s]));
  const item = chosen ? (byId.get(chosen) ?? null) : null;
  const suggestion = chosen ? (suggestionById.get(chosen) ?? null) : null;

  function readSelection() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
    const range = sel.getRangeAt(0);
    if (!body.current?.contains(range.commonAncestorContainer)) return false;
    const start = offsetOf(range.startContainer, range.startOffset);
    const end = offsetOf(range.endContainer, range.endOffset);
    if (start === null || end === null || end <= start) return false;
    setSelection({ start, end });
    return true;
  }

  function stateOf(ids: string[]) {
    const mine = ids.map((id) => byId.get(id)!).filter(Boolean);
    if (mine.some((i) => i.state === 'pending')) return 'pending' as const;
    if (mine.some((i) => i.state === 'redact')) return 'redact' as const;
    if (mine.length) return 'disclose' as const;
    return ids.some((id) => suggestionById.has(id))
      ? ('suggested' as const)
      : null;
  }

  /** A click opens what is decided before what is only suggested. */
  const firstOf = (ids: string[]) => ids.find((id) => byId.has(id)) ?? ids[0];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div
        ref={body}
        onMouseUp={() => {
          if (readSelection()) return;
        }}
        onKeyUp={() => readSelection()}
        className="max-h-[75vh] overflow-y-auto whitespace-pre-wrap break-words rounded border border-line bg-surface p-5 font-mono text-[13px] leading-relaxed"
      >
        {segments.map((s) => {
          const state = stateOf(s.ids);
          return (
            <span
              key={s.start}
              data-start={s.start}
              data-end={s.end}
              onClick={
                s.ids.length
                  ? () => {
                      const sel = window.getSelection();
                      if (sel && !sel.isCollapsed) return;
                      setChosen(firstOf(s.ids));
                    }
                  : undefined
              }
              className={
                state
                  ? `cursor-pointer rounded-sm ${state === 'suggested' ? SUGGESTED_CLASS : STATE_CLASS[state]} ${
                      s.ids.includes(chosen ?? '')
                        ? 'outline outline-2 outline-brand'
                        : ''
                    }`
                  : undefined
              }
            >
              {text.slice(s.start, s.end)}
            </span>
          );
        })}
      </div>

      <aside className="space-y-4 self-start rounded border border-line bg-surface p-4 lg:sticky lg:top-4">
        {suggestion ? (
          <SuggestionPanel
            suggestion={suggestion}
            text={text}
            selection={selection}
            editable={editable}
            addAction={addAction}
            rejectAction={rejectAction.bind(null, suggestion.id)}
            reasons={reasons}
            parties={parties}
            opinions={opinions}
            onClose={() => {
              setChosen(null);
              setSelection(null);
              window.getSelection()?.removeAllRanges();
            }}
          />
        ) : null}

        {selection && editable && !suggestion ? (
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold">Selected</h2>
              <button
                type="button"
                onClick={() => setSelection(null)}
                className="text-xs text-ink-soft hover:text-brand"
              >
                Clear
              </button>
            </div>
            <blockquote className="max-h-24 overflow-y-auto border-l-2 border-line pl-2 text-sm">
              {text.slice(selection.start, selection.end)}
            </blockquote>
            {item && item.mention === null ? null : (
              <AddForm
                key={`${selection.start}-${selection.end}`}
                action={addAction}
                selection={selection}
                reasons={reasons}
                parties={parties}
                opinions={opinions}
                onDone={() => {
                  setSelection(null);
                  window.getSelection()?.removeAllRanges();
                }}
              />
            )}
          </div>
        ) : null}

        {item ? (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold">
                {STATE_LABEL[item.state]}
              </h2>
              <button
                type="button"
                onClick={() => setChosen(null)}
                className="text-xs text-ink-soft hover:text-brand"
              >
                Close
              </button>
            </div>
            <blockquote className="border-l-2 border-line pl-2 text-sm">
              {text.slice(item.start, item.end)}
            </blockquote>
            {item.mention ? (
              <p className="text-xs text-ink-soft">
                A mention of {item.mention}
                {item.special ? ', with special category data' : ''}. It follows
                the decision about them: confirm it below the record.
              </p>
            ) : item.reason ? (
              <p className="text-xs text-ink-soft">{item.reason}</p>
            ) : null}
            <ol className="space-y-1 text-xs">
              {item.decisions.map((d, i) => (
                <li
                  key={i}
                  className="text-ink-soft"
                >
                  <span className="font-medium text-ink">{d.outcome}</span>
                  {d.reason ? ` - ${d.reason}` : ''}
                  {d.rationale ? `: ${d.rationale}` : ''} · {d.by} · {d.at}
                </li>
              ))}
            </ol>
            {editable && !item.mention ? (
              <DecideForm
                key={item.id}
                action={decideAction.bind(null, item.id)}
                item={item}
                selection={selection}
                reasons={reasons}
                opinions={opinions}
              />
            ) : null}
          </div>
        ) : null}

        {!selection && !item && !suggestion ? (
          <p className="text-sm text-ink-soft">
            {editable
              ? 'Select text in the record to redact it or mark a mention of a third party. Click something marked to see why, and to decide again.'
              : 'Click something marked to see why.'}
          </p>
        ) : null}

        {suggestions.length && !suggestion ? (
          // Listed as well as highlighted: a suggestion inside something
          // already marked cannot be clicked in the text, and every one must
          // be decided before the record can be attested.
          <div className="space-y-1 border-t border-line pt-3">
            <h3 className="text-xs font-semibold text-ink-soft">
              To decide ({suggestions.length})
            </h3>
            <ul className="max-h-48 space-y-1 overflow-y-auto text-xs">
              {suggestions.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelection(null);
                      setChosen(g.id);
                    }}
                    className="w-full truncate rounded px-1 text-left hover:bg-ground"
                  >
                    <span className={`rounded-sm px-1 ${SUGGESTED_CLASS}`}>
                      {text.slice(g.start, g.end)}
                    </span>{' '}
                    <span className="text-ink-soft">{g.source}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <ul className="space-y-1 border-t border-line pt-3 text-xs text-ink-soft">
          <li>
            <span className="rounded-sm bg-neutral-800 px-1 text-white">
              Redacted
            </span>{' '}
            replaced by a marker in the disclosure
          </li>
          <li>
            <span className="rounded-sm bg-amber-200 px-1">Waiting</span> not
            yet decided
          </li>
          {suggestions.length ? (
            <li>
              <span className={`rounded-sm px-1 ${SUGGESTED_CLASS}`}>
                Suggested
              </span>{' '}
              proposed by a reading; nothing happens until you take it up or
              reject it
            </li>
          ) : null}
          <li>
            <span className="underline decoration-emerald-700 decoration-2">
              Disclosed
            </span>{' '}
            reviewed and kept
          </li>
        </ul>
      </aside>
    </div>
  );
}
