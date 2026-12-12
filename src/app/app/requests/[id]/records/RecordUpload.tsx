'use client';

import { useState, type FormEvent } from 'react';

import type { EditResult } from '@/lib/edit-result';

import { inputClass, Label } from '../../fields';

/**
 * Upload the records a search found, several at once.
 *
 * Each file goes to the server on its own, so one large file does not take
 * the others over the size limit with it, and each is reported as it lands:
 * read, unreadable with the reason, or refused.
 */
export function RecordUpload({
  action,
  scope
}: {
  action: (prev: EditResult, formData: FormData) => Promise<EditResult>;
  scope: Array<{ id: string; label: string }>;
}) {
  const [results, setResults] = useState<
    Array<{ ok: boolean; message: string }>
  >([]);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const files = data
      .getAll('files')
      .filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length === 0) {
      setResults([{ ok: false, message: 'Choose at least one file.' }]);
      return;
    }
    setPending(true);
    setResults([]);
    const done: Array<{ ok: boolean; message: string }> = [];
    for (const file of files) {
      const one = new FormData();
      one.set('file', file);
      one.set('scopeId', String(data.get('scopeId') ?? ''));
      try {
        const result = await action(null, one);
        done.push(
          result
            ? {
                ok: result.ok,
                message: result.ok
                  ? result.message
                  : `${file.name}: ${result.message}`
              }
            : { ok: false, message: `${file.name}: no answer from the server.` }
        );
      } catch {
        done.push({
          ok: false,
          message: `${file.name}: it could not be sent. It may be over the size limit.`
        });
      }
      setResults([...done]);
    }
    setPending(false);
    if (done.every((d) => d.ok)) form.reset();
  }

  return (
    <form
      onSubmit={onSubmit}
      method="post"
      className="space-y-3 rounded border border-line bg-surface p-5"
    >
      <h2 className="text-sm font-semibold">Add records</h2>
      <label className="block space-y-1">
        <Label
          text="Files"
          hint="PDF, Word (.docx), Excel (.xlsx), plain text, or emails (.eml, .msg or an MBOX mailbox), up to 10MB each."
        />
        <input
          type="file"
          name="files"
          multiple
          accept=".pdf,.docx,.xlsx,.txt,.csv,.eml,.msg,.mbox,application/pdf,text/plain,message/rfc822,application/vnd.ms-outlook,application/mbox"
          className={inputClass}
        />
      </label>
      {scope.length > 0 ? (
        <label className="block space-y-1">
          <Label
            text="Where they were found"
            hint="The place searched, from the request's scope."
          />
          <select
            name="scopeId"
            className={inputClass}
          >
            <option value="">Not said</option>
            {scope.map((s) => (
              <option
                key={s.id}
                value={s.id}
              >
                {s.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {results.length > 0 ? (
        <ul
          role="status"
          className="space-y-1 text-sm"
        >
          {results.map((r, i) => (
            <li
              key={i}
              className={r.ok ? 'text-emerald-800' : 'text-amber-900'}
            >
              {r.message}
            </li>
          ))}
        </ul>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-brand bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        {pending ? 'Adding…' : 'Add the records'}
      </button>
    </form>
  );
}
