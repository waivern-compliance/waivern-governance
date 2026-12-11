import { notFound, redirect } from 'next/navigation';

import { getActiveSession } from '@/lib/session';
import { disclosureEntityOf } from '@/services/dsar-disclosure';

/**
 * Where a disclosure's approval task points: tasks know the disclosure, and
 * the page lives under its request.
 */
export default async function DisclosureLink({
  params
}: {
  params: Promise<{ disclosureId: string }>;
}) {
  const { disclosureId } = await params;
  const active = await getActiveSession();
  if (!active) redirect('/sign-in');
  const found = await disclosureEntityOf(
    active.membership.organisationId,
    disclosureId
  );
  if (!found) notFound();
  redirect(`/app/requests/${found.requestId}/disclosure`);
}
