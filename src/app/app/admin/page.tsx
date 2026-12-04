import Link from 'next/link';
import { redirect } from 'next/navigation';

import { NotPermitted } from '@/components/NotPermitted';
import { can, type Capability } from '@/lib/rbac';
import { getActiveSession } from '@/lib/session';
import { TRIAL_REFUSAL } from '@/lib/trial-rules';

const SETTINGS: Array<{
  href: string;
  title: string;
  detail: string;
  capability: Capability;
  /** A second capability it needs: what a trial is refused. */
  also?: Capability;
}> = [
  {
    href: '/app/admin/organisation',
    title: 'Organisation',
    detail:
      'What this organisation is called, and the legal entities within it. Owners add and rename entities here.',
    capability: 'org.manage'
  },
  {
    href: '/app/admin/people',
    title: 'People and access',
    detail:
      'Who may sign in, and as what. Grant a role, confine it to one entity, suspend or reinstate. Every change is audited.',
    capability: 'member.manage'
  },
  {
    href: '/app/admin/emails',
    title: 'Emails sent',
    detail:
      'Every email sent from here about the legal entities you own: to whom, what it said, and whether it reached the mail service.',
    capability: 'email.read'
  },
  {
    href: '/app/admin/ai-framework',
    title: 'AI governance framework',
    detail:
      'Whether AI risk follows the UK framework (DSIT and the AI Playbook) or NIST AI RMF: the categories risks are filed under, appetite, treatments and the AI risk template.',
    capability: 'workflow.configure'
  },
  {
    href: '/app/admin/imports',
    title: 'Import records',
    detail:
      'Bring records in from another platform, such as OneTrust or Vanta, or from a spreadsheet: match the columns, preview every row, then import. An import can be undone until its records are worked on.',
    capability: 'workflow.configure',
    also: 'file.upload'
  },
  {
    href: '/app/admin/assistant',
    title: 'Assistant',
    detail:
      'Point the platform at a model you control, and choose where it may appear. Off until you configure it.',
    capability: 'org.manage',
    also: 'contact.outside'
  }
];

export default async function AdminPage() {
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');

  const available = SETTINGS.filter(
    (s) =>
      can(active.membership.grants, s.capability) &&
      (!s.also || can(active.membership.grants, s.also))
  );
  if (available.length === 0) {
    return (
      <NotPermitted
        what="Settings"
        organisationName={active.membership.organisationName}
      />
    );
  }

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-6 py-12">
      <header className="space-y-2 border-b border-line pb-6">
        <Link
          href="/app"
          className="text-xs text-ink-soft hover:text-brand"
        >
          ← {active.membership.organisationName}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="max-w-prose text-sm text-ink-soft">
          How this organisation is set up. Only what your access lets you change
          is listed.
        </p>
      </header>

      <ul className="divide-y divide-line overflow-hidden rounded border border-line bg-surface">
        {available.map((s) => (
          <li key={s.href}>
            <Link
              href={s.href}
              className="block px-4 py-3.5 hover:bg-ground focus-visible:outline-2 focus-visible:outline-brand"
            >
              <p className="text-sm font-medium">{s.title}</p>
              <p className="mt-0.5 max-w-prose text-xs text-ink-soft">
                {s.detail}
              </p>
            </Link>
          </li>
        ))}
      </ul>

      {active.membership.trial ? (
        <p className="max-w-prose rounded border border-amber-700 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          People and access, imports and the assistant are not available during
          a trial. {TRIAL_REFUSAL['member.manage']}
        </p>
      ) : null}

      <p className="max-w-prose text-xs text-ink-soft">
        Assessment templates are configured under their own screen, since
        authoring a question set is closer to governance work than to
        administration.
      </p>
    </main>
  );
}
