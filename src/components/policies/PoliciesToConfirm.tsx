import Link from 'next/link';

import { policiesToConfirm } from '@/services/policies';

/** On the home page: the policies this person still has to read and confirm. */
export async function PoliciesToConfirm({
  organisationId,
  userId
}: {
  organisationId: string;
  userId: string;
}) {
  const waiting = await policiesToConfirm(organisationId, userId);
  if (waiting.length === 0) return null;
  return (
    <ul className="space-y-2">
      {waiting.map((p) => (
        <li
          key={p.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded border border-amber-700/50 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <span>
            Read the {p.title} (version {p.version}) and confirm that you have.
          </span>
          <Link
            href={`/app/policies/${p.id}#briefing`}
            className="rounded border border-amber-700/50 bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-ground focus-visible:outline-2 focus-visible:outline-brand"
          >
            Read it
          </Link>
        </li>
      ))}
    </ul>
  );
}
