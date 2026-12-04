import Link from 'next/link';
import { redirect } from 'next/navigation';

import { inputClass } from '@/components/form-classes';
import { HelpLink } from '@/components/help/HelpLink';
import { NotPermitted } from '@/components/NotPermitted';
import { EMAIL_MESSAGE_STATUSES, type EmailMessageStatus } from '@/db/schema';
import { EMAIL_LOG_RETENTION_DAYS, emailKindLabel } from '@/lib/email/log';
import { can } from '@/lib/rbac';
import { getActiveSession, visibleEntityIds } from '@/lib/session';
import { EMAIL_LOG_PAGE, emailLog } from '@/services/email-log';
import { entitiesOf } from '@/services/entities';

import { Label } from '../../requests/fields';
import { STATUS_LABEL, StatusBadge, when } from './EmailStatus';

const STATUS_ORDER = ['sent', 'failed', 'sending'] as const;

const isStatus = (v: string | undefined): v is EmailMessageStatus =>
  (EMAIL_MESSAGE_STATUSES as readonly string[]).includes(v ?? '');

export default async function EmailLogPage({
  searchParams
}: {
  searchParams: Promise<{ entity?: string; status?: string }>;
}) {
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');
  if (!can(active.membership.grants, 'email.read')) {
    return (
      <NotPermitted
        what="Emails sent"
        organisationName={active.membership.organisationName}
      />
    );
  }

  const organisationId = active.membership.organisationId;
  const owned = visibleEntityIds(active, 'email.read');
  const params = await searchParams;
  const filter = {
    entity: params.entity || undefined,
    status: isStatus(params.status) ? params.status : undefined
  };
  const [messages, allEntities] = await Promise.all([
    emailLog(organisationId, owned, filter),
    entitiesOf(organisationId)
  ]);
  const entityChoices = allEntities.filter(
    (e) => owned === null || owned.includes(e.id)
  );

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-6 py-12">
      <header className="space-y-2 border-b border-line pb-6">
        <Link
          href="/app/admin"
          className="text-xs text-ink-soft hover:text-brand"
        >
          ← Settings
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Emails sent</h1>
        <p className="max-w-prose text-sm text-ink-soft">
          Every email {active.membership.organisationName}&apos;s people were
          sent from here about the legal entities you own, newest first. Each is
          kept for {EMAIL_LOG_RETENTION_DAYS} days, then deleted.
        </p>
      </header>

      <HelpLink topic="emails-sent" />

      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded border border-line bg-surface p-4"
        aria-label="Filter the emails"
      >
        <label className="block space-y-1">
          <Label text="About" />
          <select
            name="entity"
            defaultValue={filter.entity ?? ''}
            className={inputClass}
          >
            <option value="">Anything you own</option>
            {owned === null ? (
              <option value="organisation">The whole organisation</option>
            ) : null}
            {entityChoices.map((e) => (
              <option
                key={e.id}
                value={e.id}
              >
                {e.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <Label text="Outcome" />
          <select
            name="status"
            defaultValue={filter.status ?? ''}
            className={inputClass}
          >
            <option value="">Any</option>
            {STATUS_ORDER.map((s) => (
              <option
                key={s}
                value={s}
              >
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="rounded border border-line bg-surface px-4 py-2 text-sm hover:border-brand focus-visible:outline-2 focus-visible:outline-brand"
        >
          Filter
        </button>
      </form>

      {messages.length === 0 ? (
        <p className="text-sm text-ink-soft">
          No emails{filter.entity || filter.status ? ' match' : ' yet'}.
        </p>
      ) : (
        <div className="overflow-x-auto rounded border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wider text-ink-soft">
              <tr>
                <th className="px-4 py-2 font-medium">Sent</th>
                <th className="px-4 py-2 font-medium">Subject</th>
                <th className="px-4 py-2 font-medium">To</th>
                <th className="px-4 py-2 font-medium">About</th>
                <th className="px-4 py-2 font-medium">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {messages.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-xs">
                    {when(m.createdAt)}
                  </td>
                  <td className="px-4 py-2">
                    <Link
                      href={`/app/admin/emails/${m.id}`}
                      className="font-medium hover:text-brand"
                    >
                      {m.subject}
                    </Link>
                    <span className="block text-xs text-ink-soft">
                      {emailKindLabel(m.kind)}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-xs">
                    {m.recipients.join(', ')}
                  </td>
                  <td className="px-4 py-2 text-xs">
                    {m.entityName ?? 'The whole organisation'}
                  </td>
                  <td className="px-4 py-2">
                    <StatusBadge status={m.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {messages.length === EMAIL_LOG_PAGE ? (
        <p className="text-xs text-ink-soft">
          Showing the latest {EMAIL_LOG_PAGE}. Filter to see older ones.
        </p>
      ) : null}
    </main>
  );
}
