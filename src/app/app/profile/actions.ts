'use server';

import { revalidatePath } from 'next/cache';

import { isAlertKind, type AlertKind } from '@/lib/email/alerts';
import { getActiveSession } from '@/lib/session';
import {
  setAlertChoices,
  setEmailNotifications
} from '@/services/member-email';

export type ProfileResult = { ok: boolean; message: string } | null;

/** A person turning their own alert and action emails on or off, and choosing which. */
export async function setEmailNotificationsAction(
  _prev: ProfileResult,
  formData: FormData
): Promise<ProfileResult> {
  const active = await getActiveSession();
  if (!active) return { ok: false, message: 'Sign in to change this.' };
  const on = formData.get('emailNotifications') === 'on';
  const chosen = new Set(
    formData
      .getAll('alert')
      .map(String)
      .filter((k): k is AlertKind => isAlertKind(k))
  );
  await setEmailNotifications(active.userId, on);
  await setAlertChoices(active.userId, chosen);
  revalidatePath('/app/profile');
  return {
    ok: true,
    message: on
      ? 'Alert and action emails are on, for the alerts ticked.'
      : 'Alert and action emails are off. Your choice of alerts is kept.'
  };
}
