import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { and, eq } from 'drizzle-orm';

import { db, sql as pg } from '@/db/client';
import {
  auditEvents,
  dpas,
  entities,
  organisations,
  suppliers,
  tasks
} from '@/db/schema';
import { termsCover } from '@/lib/assistant/terms';
import {
  providerFor,
  providerSummary,
  saveProvider
} from '@/services/assistant';
import {
  confirmProviderTerms,
  providerTermsSummary,
  TermsRefused
} from '@/services/assistant-terms';
import { sweepOrganisation } from '@/services/sweep';

const ACTOR = {
  actorKind: 'system' as const,
  actorUserId: null,
  actorLabel: 'assistant-terms.test'
};
const ENDPOINT = 'https://models.example.test/v1/messages';

after(async () => {
  await pg.end();
});

async function scratch() {
  const s = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  const [org] = await db
    .insert(organisations)
    .values({ name: `Terms ${s}`, slug: `terms-${s}` })
    .returning();
  await db
    .insert(entities)
    .values({ organisationId: org.id, name: 'Main', isDefault: true });
  const [supplier] = await db
    .insert(suppliers)
    .values({
      organisationId: org.id,
      name: `Model vendor ${s}`,
      canonicalKey: `model-vendor-${s}`
    })
    .returning();
  const [dpa] = await db
    .insert(dpas)
    .values({
      organisationId: org.id,
      supplierId: supplier.id,
      title: 'Data processing agreement',
      signedAt: new Date('2026-01-01')
    })
    .returning();
  return { org, supplier, dpa };
}

async function configure(
  organisationId: string,
  surfaces: Array<'help' | 'dsar_redaction'>,
  model = 'model-a'
) {
  return saveProvider({
    organisationId,
    kind: 'anthropic',
    baseUrl: ENDPOINT,
    model,
    surfaces,
    apiKey: 'not-a-real-key',
    isActive: true,
    actor: ACTOR
  });
}

const supplierTerms = (supplierId: string, dpaId: string) => ({
  hosting: 'supplier',
  supplierId,
  dpaId,
  retentionPeriod: '30 days for abuse monitoring',
  noTraining: true,
  processingLocation: 'uk',
  processingPlace: 'UK South'
});

describe('the terms for reading subject access records', () => {
  it('refuses switching reading on before the terms are confirmed', async () => {
    const { org } = await scratch();
    await configure(org.id, ['help']);
    await assert.rejects(
      configure(org.id, ['help', 'dsar_redaction']),
      /Confirm the provider's terms/
    );
  });

  it('lets reading be switched on once the terms are confirmed', async () => {
    const { org, supplier, dpa } = await scratch();
    await configure(org.id, ['help']);
    await confirmProviderTerms({
      organisationId: org.id,
      terms: supplierTerms(supplier.id, dpa.id),
      actor: ACTOR
    });
    await configure(org.id, ['help', 'dsar_redaction']);

    const configured = await providerFor(org.id);
    assert.deepEqual(configured?.surfaces, ['help', 'dsar_redaction']);
    const [event] = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.organisationId, org.id),
          eq(auditEvents.action, 'model_provider.terms_confirmed')
        )
      );
    assert.equal(
      (event.after as { retentionPeriod: string }).retentionPeriod,
      '30 days for abuse monitoring'
    );
  });

  it('switches reading off when the agreement it relied on lapses', async () => {
    const { org, supplier, dpa } = await scratch();
    await configure(org.id, ['help']);
    await confirmProviderTerms({
      organisationId: org.id,
      terms: supplierTerms(supplier.id, dpa.id),
      actor: ACTOR
    });
    await configure(org.id, ['help', 'dsar_redaction']);
    await db
      .update(dpas)
      .set({ expiresAt: new Date(Date.now() - 86_400_000) })
      .where(eq(dpas.id, dpa.id));

    assert.deepEqual((await providerFor(org.id))?.surfaces, ['help']);
    const summary = await providerTermsSummary(org.id);
    assert.equal(summary?.covers, true);
    assert.match(summary?.lapsed ?? '', /expired/);
  });

  it('switches reading off when the model changes', async () => {
    const { org, supplier, dpa } = await scratch();
    await configure(org.id, ['help']);
    await confirmProviderTerms({
      organisationId: org.id,
      terms: supplierTerms(supplier.id, dpa.id),
      actor: ACTOR
    });
    await configure(org.id, ['help', 'dsar_redaction']);

    const saved = await configure(
      org.id,
      ['help', 'dsar_redaction'],
      'model-b'
    );
    assert.equal(saved.readingSwitchedOff, true);
    assert.deepEqual((await providerSummary(org.id))?.surfaces, ['help']);
    assert.equal((await providerTermsSummary(org.id))?.covers, false);
  });

  it('does not let a model read records under terms for another model', async () => {
    assert.equal(
      termsCover(
        { baseUrl: ENDPOINT, model: 'model-a' },
        { baseUrl: ENDPOINT, model: 'model-b' }
      ),
      false
    );
    assert.equal(
      termsCover(
        { baseUrl: ENDPOINT, model: 'model-a' },
        { baseUrl: 'https://elsewhere.example.test/v1', model: 'model-a' }
      ),
      false
    );
  });

  it('refuses a provider that trains on what it is sent', async () => {
    const { org, supplier, dpa } = await scratch();
    await configure(org.id, ['help']);
    await assert.rejects(
      confirmProviderTerms({
        organisationId: org.id,
        terms: { ...supplierTerms(supplier.id, dpa.id), noTraining: false },
        actor: ACTOR
      }),
      /does not train/
    );
  });

  it('refuses a supplier that is not a processor', async () => {
    const { org, supplier, dpa } = await scratch();
    await db
      .update(suppliers)
      .set({ role: 'controller' })
      .where(eq(suppliers.id, supplier.id));
    await configure(org.id, ['help']);
    await assert.rejects(
      confirmProviderTerms({
        organisationId: org.id,
        terms: supplierTerms(supplier.id, dpa.id),
        actor: ACTOR
      }),
      /not recorded as a processor/
    );
  });

  it('refuses processing outside the UK without a transfer mechanism', async () => {
    const { org, supplier, dpa } = await scratch();
    await configure(org.id, ['help']);
    await assert.rejects(
      confirmProviderTerms({
        organisationId: org.id,
        terms: {
          ...supplierTerms(supplier.id, dpa.id),
          processingLocation: 'outside_uk',
          processingPlace: 'United States'
        },
        actor: ACTOR
      }),
      TermsRefused
    );
  });

  it('refuses an agreement with no signature recorded', async () => {
    const { org, supplier, dpa } = await scratch();
    await db.update(dpas).set({ signedAt: null }).where(eq(dpas.id, dpa.id));
    await configure(org.id, ['help']);
    await assert.rejects(
      confirmProviderTerms({
        organisationId: org.id,
        terms: supplierTerms(supplier.id, dpa.id),
        actor: ACTOR
      }),
      /no signature/
    );
  });

  it("refuses another organisation's supplier", async () => {
    const mine = await scratch();
    const theirs = await scratch();
    await configure(mine.org.id, ['help']);
    await assert.rejects(
      confirmProviderTerms({
        organisationId: mine.org.id,
        terms: supplierTerms(theirs.supplier.id, theirs.dpa.id),
        actor: ACTOR
      }),
      /No such supplier/
    );
  });

  it("accepts the organisation's own infrastructure without a supplier", async () => {
    const { org } = await scratch();
    await configure(org.id, ['help']);
    await confirmProviderTerms({
      organisationId: org.id,
      terms: {
        hosting: 'own_infrastructure',
        retentionPeriod: 'none',
        noTraining: true,
        processingLocation: 'uk',
        processingPlace: 'Our data centre, Leeds'
      },
      actor: ACTOR
    });
    const summary = await providerTermsSummary(org.id);
    assert.equal(summary?.hosting, 'own_infrastructure');
    assert.equal(summary?.covers, true);
  });

  it('raises a review a year after the terms were confirmed', async () => {
    const { org, supplier, dpa } = await scratch();
    await configure(org.id, ['help']);
    const terms = await confirmProviderTerms({
      organisationId: org.id,
      terms: supplierTerms(supplier.id, dpa.id),
      actor: ACTOR
    });
    await configure(org.id, ['help', 'dsar_redaction']);

    assert.equal(
      (await sweepOrganisation(org.id)).providerTermsReviewsRaised,
      0
    );

    // Confirmations are append-only for the application; the owner may age one.
    await pg`update model_provider_terms set confirmed_at = now() - interval '366 days' where id = ${terms.id}`;
    assert.equal(
      (await sweepOrganisation(org.id)).providerTermsReviewsRaised,
      1
    );
    const raised = await db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.organisationId, org.id),
          eq(tasks.idempotencyKey, `provider-terms-review:${terms.id}`)
        )
      );
    assert.equal(raised.length, 1);
  });
});
