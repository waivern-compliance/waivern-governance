import { eq } from 'drizzle-orm';

import { db, withOrganisation } from '@/db/client';
import { users } from '@/db/schema';
import { appendAuditEvent } from '@/lib/audit';

/** Whether somebody has asked not to be shown offers of paid advice. */
export async function advicePromptsHiddenFor(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ hiddenAt: users.advicePromptsHiddenAt })
    .from(users)
    .where(eq(users.id, userId));
  return Boolean(row?.hiddenAt);
}

/**
 * Stop offering somebody paid advice beside their work.
 *
 * The person's own choice and nobody else's, so it needs no capability. It is
 * written in the organisation they were working in when they made it, with its
 * audit event in the same transaction. Asking twice, from two open pages,
 * records it once.
 */
export async function hideAdvicePrompts(input: {
  organisationId: string;
  userId: string;
  actorLabel: string;
}) {
  await withOrganisation(input.organisationId, () =>
    db.transaction(async (tx) => {
      const [before] = await tx
        .select({ hiddenAt: users.advicePromptsHiddenAt })
        .from(users)
        .where(eq(users.id, input.userId))
        .for('update');
      if (!before) throw new Error('No such person');
      if (before.hiddenAt) return;
      await tx
        .update(users)
        .set({ advicePromptsHiddenAt: new Date() })
        .where(eq(users.id, input.userId));
      await appendAuditEvent(tx, {
        organisationId: input.organisationId,
        actorKind: 'user',
        actorUserId: input.userId,
        actorLabel: input.actorLabel,
        action: 'advice_prompts.hidden',
        subjectType: 'user',
        subjectId: input.userId,
        before: { hidden: false },
        after: { hidden: true }
      });
    })
  );
}
