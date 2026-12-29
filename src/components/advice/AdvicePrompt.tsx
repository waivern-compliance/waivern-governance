import { ADVICE_PROMPTS, advisoryOffer } from '@/lib/advisory';
import type { ActiveSession } from '@/lib/session';
import { advicePromptsHiddenFor } from '@/services/advice-prompts';

import { DismissiblePrompt } from './DismissiblePrompt';

/**
 * An offer of paid advice beside a piece of work, where it is on sale and the
 * person has not turned it down.
 *
 * It takes the kind of work and nothing about it, so it cannot depend on what
 * was answered or found: a tool that flags a risk and then sells help with it
 * gives people a reason to doubt the flag. Not shown in a trial, where the
 * work is fictional.
 */
export async function AdvicePrompt({
  about,
  active
}: {
  about: keyof typeof ADVICE_PROMPTS;
  active: ActiveSession;
}) {
  if (!advisoryOffer() || active.membership.trial) return null;
  if (await advicePromptsHiddenFor(active.userId)) return null;
  return <DismissiblePrompt text={ADVICE_PROMPTS[about]} />;
}
