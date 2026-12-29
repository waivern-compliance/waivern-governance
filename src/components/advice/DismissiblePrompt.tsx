'use client';

import { startTransition, useState } from 'react';

import { hideAdvicePromptsAction } from '@/app/app/actions';
import { ADVISORY_HREF } from '@/lib/advisory';

/** One line, a link that leaves the work open, and a way to be rid of it. */
export function DismissiblePrompt({ text }: { text: string }) {
  const [hidden, setHidden] = useState(false);

  if (hidden)
    return (
      <p
        role="status"
        className="text-xs text-ink-soft"
      >
        You will not be shown these again.
      </p>
    );

  return (
    <aside
      aria-label="Paid advice from Waivern"
      className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded border border-line bg-surface px-4 py-2.5 text-sm print:hidden"
    >
      <p>
        {text}{' '}
        <a
          href={ADVISORY_HREF}
          target="_blank"
          rel="noopener"
          className="text-brand underline underline-offset-2 hover:opacity-80"
        >
          See prices<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </p>
      <button
        type="button"
        onClick={() => {
          setHidden(true);
          startTransition(async () => {
            // Not worth an error page: if the choice was not kept, the prompt
            // is simply there next time.
            try {
              await hideAdvicePromptsAction();
            } catch {}
          });
        }}
        className="text-xs text-ink-soft underline underline-offset-2 hover:text-brand"
      >
        Don&apos;t show these again
      </button>
    </aside>
  );
}
