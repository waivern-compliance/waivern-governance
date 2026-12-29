import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { and, eq } from 'drizzle-orm';

import { db, sql as pg } from '@/db/client';
import { auditEvents, memberships, organisations, users } from '@/db/schema';
import { ADVICE_PROMPTS, isImpactAssessment } from '@/lib/advisory';
import {
  advicePromptsHiddenFor,
  hideAdvicePrompts
} from '@/services/advice-prompts';

after(() => pg.end());

async function world() {
  const suffix = crypto.randomUUID().slice(0, 8);
  const [org] = await db
    .insert(organisations)
    .values({ name: 'Advice Org', slug: `advice-org-${suffix}` })
    .returning();
  const [user] = await db
    .insert(users)
    .values({ email: `advice-${suffix}@example.com`, name: 'Reader' })
    .returning();
  await db
    .insert(memberships)
    .values({ organisationId: org.id, userId: user.id });
  return { org, user };
}

describe('offers of paid advice', () => {
  it('say that it is paid for, and lean on no deadline or risk', () => {
    for (const text of Object.values(ADVICE_PROMPTS)) {
      assert.match(text, /paid/);
      assert.doesNotMatch(text, /risk|breach|deadline|fine|urgent|must/i);
    }
  });

  it('go beside data protection impact and transfer assessments only', () => {
    for (const kind of ['dpia', 'tra', 'tia'])
      assert.equal(isImpactAssessment(kind), true, kind);
    // A breach has 72 hours, which a booked session may not meet.
    for (const kind of ['breach', 'eia', 'ai_risk', 'screening'])
      assert.equal(isImpactAssessment(kind), false, kind);
  });

  it('are shown until somebody turns them down', async () => {
    const { org, user } = await world();
    assert.equal(await advicePromptsHiddenFor(user.id), false);
    await hideAdvicePrompts({
      organisationId: org.id,
      userId: user.id,
      actorLabel: user.email
    });
    assert.equal(await advicePromptsHiddenFor(user.id), true);
  });

  it('record being turned down once, however often it is asked', async () => {
    const { org, user } = await world();
    const hide = () =>
      hideAdvicePrompts({
        organisationId: org.id,
        userId: user.id,
        actorLabel: user.email
      });
    await Promise.all([hide(), hide()]);
    const events = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.organisationId, org.id),
          eq(auditEvents.subjectId, user.id)
        )
      );
    assert.deepEqual(
      events.map((e) => e.action),
      ['advice_prompts.hidden']
    );
    assert.equal(events[0].actorUserId, user.id);
  });
});
