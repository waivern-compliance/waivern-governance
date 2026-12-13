import Link from 'next/link';
import { redirect } from 'next/navigation';

import { HelpLink } from '@/components/help/HelpLink';
import { NotPermitted } from '@/components/NotPermitted';
import { consentWords } from '@/lib/dsar/exemption-log';
import { can } from '@/lib/rbac';
import { getActiveSession, visibleEntityIds } from '@/lib/session';
import { exemptionLog } from '@/services/dsar-exemption-log';

import { stamp } from '../fields';

/**
 * The exemption log: every provision relied on in a released subject access
 * disclosure, for the organisation's own oversight and for the regulator.
 */
export default async function ExemptionLogPage() {
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');
  if (!can(active.membership.grants, 'dsr.handle')) {
    return (
      <NotPermitted
        what="The exemption log for subject access requests"
        organisationName={active.membership.organisationName}
      />
    );
  }
  const rows = await exemptionLog(
    active.membership.organisationId,
    visibleEntityIds(active, 'dsr.handle')
  );
  const releases = new Set(rows.map((r) => `${r.requestId}:${r.version}`)).size;

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-6 py-12">
      <header className="space-y-2 border-b border-line pb-6">
        <Link
          href="/app/requests"
          className="text-xs text-ink-soft hover:text-brand"
        >
          ← Data subject requests
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Exemption log</h1>
        <p className="max-w-prose text-sm text-ink-soft">
          Every provision relied on to leave something out of a released subject
          access disclosure: how much, about how many other people, who decided,
          who approved, and why. It is built from the decisions the approver
          approved, so it cannot disagree with them, and it never holds what was
          redacted. Leaving out information that is not the requester&apos;s is
          not an exemption, and is not listed.
        </p>
        <p className="text-xs text-ink-soft">
          {rows.length} {rows.length === 1 ? 'provision' : 'provisions'} relied
          on across {releases} released{' '}
          {releases === 1 ? 'disclosure' : 'disclosures'} ·{' '}
          <Link
            href="/app/exports"
            className="text-brand underline"
          >
            Download it from Exports
          </Link>
        </p>
        <HelpLink topic="subject-access-exemption-log" />
      </header>

      {rows.length === 0 ? (
        <p className="text-sm text-ink-soft">
          Nothing yet. A disclosure appears here once it has been approved and
          released.
        </p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded border border-line bg-surface">
          {rows.map((r) => (
            <li
              key={`${r.requestId}:${r.version}:${r.reasonKey}`}
              className="space-y-1 px-4 py-3 text-sm"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span>
                  <Link
                    href={`/app/requests/${r.requestId}`}
                    className="font-medium text-brand hover:underline"
                  >
                    {r.reference}
                  </Link>{' '}
                  · {r.provision}
                </span>
                <span className="text-xs text-ink-soft">
                  {r.entityName} · released {stamp(r.releasedAt)} · version{' '}
                  {r.version}
                </span>
              </div>
              <p className="text-xs text-ink-soft">{r.label}</p>
              <p className="text-xs">
                {r.passages} {r.passages === 1 ? 'passage' : 'passages'} in{' '}
                {r.records} {r.records === 1 ? 'record' : 'records'}
                {r.withheld
                  ? `, ${r.withheld} ${r.withheld === 1 ? 'record' : 'records'} withheld entirely`
                  : ''}
                {r.thirdParties
                  ? ` · ${r.thirdParties} third ${r.thirdParties === 1 ? 'party' : 'parties'} (consent ${consentWords(r.consent)})`
                  : ''}
              </p>
              <p className="text-xs text-ink-soft">
                Decided by {r.decidedBy.join(', ') || 'unknown'} · approved by{' '}
                {r.approvedBy ?? 'unknown'}
                {r.selfApproved ? ' (the handler alone, no second person)' : ''}
                {r.notTold
                  ? ` · requester not told the reason for ${r.notTold}: ${r.notToldBecause.join('; ')}`
                  : ' · requester told the reason'}
              </p>
              {r.rationales.length ? (
                <ul className="list-disc pl-5 text-xs text-ink-soft">
                  {r.rationales.map((why) => (
                    <li key={why}>{why}</li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
