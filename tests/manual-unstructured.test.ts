import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { eq } from 'drizzle-orm';

import { db, sql as pg } from '@/db/client';
import { entities, organisations } from '@/db/schema';
import {
  cleanExemption,
  EXEMPTION_KEYS,
  exemptionProvision,
  EXEMPTIONS
} from '@/lib/dpa2018/exemptions';
import {
  appropriateMaximum,
  cleanManualUnstructured,
  ManualUnstructuredRefused
} from '@/lib/dpa2018/manual-unstructured';
import {
  recordRequest,
  recordRequestDecision,
  RequestRefused
} from '@/services/data-subject-requests';

const SYSTEM = {
  actorKind: 'system' as const,
  actorUserId: null,
  actorLabel: 's.24 test'
};
const DAY = 86_400_000;
const FOI = { foiAuthority: true, ukGdpr: true };

after(() => pg.end());

describe('Schedule 4', () => {
  it('lists paragraphs 2 to 6, each reaching the right of access only', () => {
    const keys = EXEMPTION_KEYS.filter((k) => k.startsWith('sch4_'));
    assert.deepEqual(keys, [
      'sch4_p2',
      'sch4_p3',
      'sch4_p4',
      'sch4_p5',
      'sch4_p6'
    ]);
    for (const k of keys)
      assert.deepEqual([...EXEMPTIONS[k].rights], ['access']);
    assert.equal(exemptionProvision('sch4_p3'), 'DPA 2018 Sch. 4 para 3');
  });

  it('refuses a Schedule 4 paragraph for a right other than access', () => {
    assert.throws(
      () =>
        cleanExemption({
          exemption: 'sch4_p4',
          right: 'erasure',
          requestRights: ['erasure'],
          detail: {},
          opinions: new Map(),
          reliedOn: new Date()
        }),
      /does not restrict/
    );
  });
});

describe('s.24(5)-(6)', () => {
  it('uses the FOIA cost regulations, whichever Act the authority answers under', () => {
    assert.deepEqual(appropriateMaximum(false), {
      pounds: 450,
      hourlyRate: 25
    });
    assert.deepEqual(appropriateMaximum(true), { pounds: 600, hourlyRate: 25 });
  });

  it('is only for an FOI public authority, under the UK GDPR', () => {
    assert.throws(
      () =>
        cleanManualUnstructured(
          { condition: 'no_description', confirmsHeld: true },
          { foiAuthority: false, ukGdpr: true }
        ),
      /FOI public authorities only/
    );
    assert.throws(
      () =>
        cleanManualUnstructured(
          { condition: 'no_description', confirmsHeld: true },
          { foiAuthority: true, ukGdpr: false }
        ),
      ManualUnstructuredRefused
    );
  });

  it('does not require confirming the data is held where the request does not describe it', () => {
    assert.deepEqual(
      cleanManualUnstructured(
        { condition: 'no_description', confirmsHeld: false },
        FOI
      ),
      { condition: 'no_description', confirmsHeld: false }
    );
    assert.deepEqual(
      cleanManualUnstructured(
        { condition: 'no_description', confirmsHeld: true, hours: 99 },
        FOI
      ),
      { condition: 'no_description', confirmsHeld: true }
    );
  });

  it('records the estimate as hours, rate and total, and refuses one within the maximum', () => {
    assert.throws(
      () =>
        cleanManualUnstructured(
          { condition: 'cost', hours: 18, confirmsHeld: true },
          FOI
        ),
      /£450, within the appropriate maximum of £450/
    );
    assert.deepEqual(
      cleanManualUnstructured(
        { condition: 'cost', hours: '18.5', confirmsHeld: true },
        FOI
      ),
      {
        condition: 'cost',
        hours: 18.5,
        hourlyRate: 25,
        total: 462.5,
        appropriateMaximum: 450,
        centralGovernment: false,
        confirmsHeld: true,
        confirmationCostReason: null
      }
    );
    assert.throws(
      () =>
        cleanManualUnstructured(
          { condition: 'cost', hours: 30, hourlyRate: 40, confirmsHeld: true },
          FOI
        ),
      /£25 an hour/
    );
  });

  it('refuses to drop the duty to confirm without saying why confirming alone costs more', () => {
    assert.throws(
      () =>
        cleanManualUnstructured(
          { condition: 'cost', hours: 30, confirmsHeld: false },
          FOI
        ),
      /s\.24\(6\)/
    );
    const kept = cleanManualUnstructured(
      {
        condition: 'cost',
        hours: 30,
        confirmsHeld: false,
        confirmationCostReason: 'Forty boxes, unindexed, would have to be read'
      },
      FOI
    );
    assert.equal(kept.confirmsHeld, false);
    assert.match(kept.confirmationCostReason ?? '', /Forty boxes/);
  });
});

async function world(foi: boolean) {
  const [org] = await db
    .insert(organisations)
    .values({
      name: 'Section 24',
      slug: `s24-${crypto.randomUUID().slice(0, 8)}`
    })
    .returning();
  const [entity] = await db
    .insert(entities)
    .values({
      organisationId: org.id,
      name: 'The Council',
      isDefault: true,
      publicAuthority: foi,
      foiAct: foi ? 'foia' : null
    })
    .returning();
  const request = await recordRequest({
    organisationId: org.id,
    entityId: entity.id,
    rights: ['access'],
    channel: 'email',
    receivedAt: new Date(Date.now() - 2 * DAY),
    description: 'Everything you hold about me, including the paper files',
    requesterName: 'A resident',
    actor: SYSTEM
  });
  return { org, entity, request };
}

describe('a s.24 decision on a request', () => {
  it('records the estimate and cites the condition relied on', async () => {
    const { org, request } = await world(true);
    const row = await recordRequestDecision({
      organisationId: org.id,
      requestId: request.id,
      kind: 'manual_unstructured',
      outcome: 'partly',
      detail: { condition: 'cost', hours: 24, confirmsHeld: true },
      rationale: 'Twelve archive boxes in the old depot, unindexed.',
      actor: SYSTEM
    });
    assert.equal(row.statutoryBasis, 'DPA 2018 s.24(5)(b)');
    assert.equal((row.detail as { total: number }).total, 600);
  });

  it('is refused for an entity no FOI Act applies to', async () => {
    const { org, entity, request } = await world(false);
    await assert.rejects(
      recordRequestDecision({
        organisationId: org.id,
        requestId: request.id,
        kind: 'manual_unstructured',
        outcome: 'partly',
        detail: { condition: 'no_description', confirmsHeld: true },
        rationale: 'Paper files',
        actor: SYSTEM
      }),
      (e: unknown) =>
        e instanceof RequestRefused && /FOI public authorities/.test(e.message)
    );
    // Made an FOI authority, the same decision is accepted.
    await db
      .update(entities)
      .set({ foiAct: 'foisa', publicAuthority: true })
      .where(eq(entities.id, entity.id));
    const row = await recordRequestDecision({
      organisationId: org.id,
      requestId: request.id,
      kind: 'manual_unstructured',
      outcome: 'partly',
      detail: { condition: 'no_description', confirmsHeld: true },
      rationale: 'Paper files, not described',
      actor: SYSTEM
    });
    assert.equal(row.statutoryBasis, 'DPA 2018 s.24(5)(a)');
  });
});
