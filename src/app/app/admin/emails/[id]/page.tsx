import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { NotPermitted } from '@/components/NotPermitted';
import { emailKindLabel } from '@/lib/email/log';
import { can } from '@/lib/rbac';
import { getActiveSession, visibleEntityIds } from '@/lib/session';
import { emailMessageFor } from '@/services/email-log';

import { StatusBadge, when } from '../EmailStatus';

export default async function EmailMessagePage({
  params
}: {
  params: Promise<{ id: string }>;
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

  const { id } = await params;
  // An email about an entity the viewer does not own is not found, exactly
  // as one that does not exist, so a guessed id says nothing.
  const message = await emailMessageFor(
    active.membership.organisationId,
    visibleEntityIds(active, 'email.read'),
    id
  );
  if (!message) notFound();

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-6 py-12">
      <header className="space-y-2 border-b border-line pb-6">
        <Link
          href="/app/admin/emails"
          className="text-xs text-ink-soft hover:text-brand"
        >
          ← Emails sent
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          {message.subject}
        </h1>
        <p className="text-sm text-ink-soft">
          {emailKindLabel(message.kind)} ·{' '}
          {message.entityName ?? 'The whole organisation'}
        </p>
      </header>

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-ink-soft">To</dt>
        <dd>{message.recipients.join(', ')}</dd>
        <dt className="text-ink-soft">Sent</dt>
        <dd className="font-mono text-xs leading-5">
          {when(message.createdAt)}
        </dd>
        <dt className="text-ink-soft">Outcome</dt>
        <dd className="space-y-1">
          <StatusBadge status={message.status} />
          {message.failure ? (
            <span className="block text-xs text-ink-soft">
              The mail service said: {message.failure}
            </span>
          ) : null}
        </dd>
        {message.providerMessageId ? (
          <>
            <dt className="text-ink-soft">Message id</dt>
            <dd className="font-mono text-xs leading-5">
              {message.providerMessageId}
            </dd>
          </>
        ) : null}
      </dl>

      <section
        aria-label="What the email said"
        className="space-y-2"
      >
        <h2 className="text-sm font-semibold">What it said</h2>
        {/* Plain text, as it was sent: shown as text, never as markup. */}
        <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded border border-line bg-surface p-4 font-sans text-sm">
          {message.body}
        </pre>
      </section>
    </main>
  );
}
