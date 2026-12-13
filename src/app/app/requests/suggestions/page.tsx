import Link from 'next/link';
import { redirect } from 'next/navigation';

import { HelpLink } from '@/components/help/HelpLink';
import { NotPermitted } from '@/components/NotPermitted';
import { DSAR_PROMPT_VERSION } from '@/lib/dsar/prompt';
import { can } from '@/lib/rbac';
import { getActiveSession, visibleEntityIds } from '@/lib/session';
import {
  suggestionAcceptance,
  takenShare,
  type AcceptanceRow
} from '@/services/dsar-acceptance';

const ORIGIN: Record<AcceptanceRow['origin'], string> = {
  model: 'Read by a model',
  pattern: 'Found by pattern',
  propagated: 'Carried across records'
};

const CATEGORY: Record<string, string> = {
  third_party: 'Someone else',
  third_party_special: 'Someone else, special category',
  not_requester: 'Not the requester',
  exemption: 'Exemption'
};

const percent = (share: number | null) =>
  share === null ? '-' : `${Math.round(share * 100)}%`;

/** How often suggestions for subject access records are taken up, by source and prompt version. */
export default async function SuggestionAcceptancePage() {
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');
  if (!can(active.membership.grants, 'dsr.handle')) {
    return (
      <NotPermitted
        what="How suggestions for subject access records are taken up"
        organisationName={active.membership.organisationName}
      />
    );
  }
  const rows = await suggestionAcceptance(
    active.membership.organisationId,
    visibleEntityIds(active, 'dsr.handle')
  );
  const groups = [
    ...new Map(
      rows.map((r) => [
        `${r.origin}|${r.promptVersion}|${r.model}`,
        rows.filter(
          (x) =>
            x.origin === r.origin &&
            x.promptVersion === r.promptVersion &&
            x.model === r.model
        )
      ])
    ).values()
  ];

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-12">
      <header className="space-y-2 border-b border-line pb-6">
        <Link
          href="/app/requests"
          className="text-xs text-ink-soft hover:text-brand"
        >
          ← Data subject requests
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          How suggestions are taken up
        </h1>
        <p className="max-w-prose text-sm text-ink-soft">
          Of the suggestions made for subject access records, how many were
          taken up and how many rejected, by where they came from and, for a
          model, by the version of its instructions. A low share taken up means
          people spend their time rejecting; a change of version should not make
          it worse. Counts only: what was suggested stays on the record. The
          version in use now is {DSAR_PROMPT_VERSION}.
        </p>
        <HelpLink topic="subject-access-records" />
      </header>

      {groups.length === 0 ? (
        <p className="text-sm text-ink-soft">No suggestions yet.</p>
      ) : (
        groups.map((g) => {
          const first = g[0];
          const total = g.reduce(
            (t, r) => ({
              suggested: t.suggested + r.suggested,
              taken: t.taken + r.taken,
              rejected: t.rejected + r.rejected
            }),
            { suggested: 0, taken: 0, rejected: 0 }
          );
          return (
            <section
              key={`${first.origin}|${first.promptVersion}|${first.model}`}
              className="space-y-2"
            >
              <h2 className="font-medium">
                {ORIGIN[first.origin]}
                {first.promptVersion
                  ? ` · instructions ${first.promptVersion}`
                  : ''}
                {first.model ? ` · ${first.model}` : ''}
              </h2>
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-ink-soft">
                  <tr>
                    <th className="py-1 font-normal">What it was about</th>
                    <th className="py-1 text-right font-normal">Suggested</th>
                    <th className="py-1 text-right font-normal">Taken up</th>
                    <th className="py-1 text-right font-normal">Rejected</th>
                    <th className="py-1 text-right font-normal">
                      Share taken up
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[...g, { ...total, category: '' }].map((r) => (
                    <tr
                      key={r.category || 'all'}
                      className={r.category ? '' : 'font-medium'}
                    >
                      <td className="py-1">
                        {r.category
                          ? (CATEGORY[r.category] ?? r.category)
                          : 'All'}
                      </td>
                      <td className="py-1 text-right">{r.suggested}</td>
                      <td className="py-1 text-right">{r.taken}</td>
                      <td className="py-1 text-right">{r.rejected}</td>
                      <td className="py-1 text-right">
                        {percent(takenShare(r))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          );
        })
      )}
    </main>
  );
}
