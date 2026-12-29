import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { and, eq } from 'drizzle-orm';

import { db, sql as pg } from '@/db/client';
import {
  auditEvents,
  entities,
  frameworkProfileItems,
  organisations,
  riskAppetites,
  risks
} from '@/db/schema';
import {
  categoryLabel,
  sourceOfSuggestion,
  treatmentsFor
} from '@/lib/ai-frameworks';
import { NIST_EDITIONS } from '@/lib/ai-frameworks/nist-editions';
import { ACCURACY_CATEGORY } from '@/lib/ai-frameworks/nist-si-pack';
import { verifyAuditChain } from '@/lib/audit';
import { mayChooseNistEdition, type AppRole } from '@/lib/rbac';
import { aiFrameworkPackOf, nistEditionOf } from '@/services/ai-framework';
import {
  FrameworkSwitchRefused,
  previewAiFrameworkSwitch,
  switchAiFramework
} from '@/services/ai-framework-switch';
import {
  aiProfileExport,
  exportNistProfile,
  nistProfile,
  nistProfileTally,
  ProfileRefused,
  setProfileItem,
  setTargetsForLevel
} from '@/services/ai-profile';
import {
  NistEditionRefused,
  previewNistEdition,
  setNistEdition
} from '@/services/nist-edition';
import {
  AppetiteRefused,
  decideAppetite,
  proposeAppetite
} from '@/services/risk-policy';
import { createRisk } from '@/services/risks';

const SYSTEM = {
  actorKind: 'system' as const,
  actorUserId: null,
  actorLabel: 'edition test'
};
const DRAFT = 'si_rmf_2_0_draft' as const;
const V1 = 'ai_rmf_1_0' as const;

after(() => pg.end());

async function organisation(
  values: Partial<typeof organisations.$inferInsert> = {}
) {
  const [org] = await db
    .insert(organisations)
    .values({
      name: 'Edition Org',
      slug: `edition-${crypto.randomUUID().slice(0, 8)}`,
      aiFramework: 'nist_ai_rmf',
      ...values
    })
    .returning();
  const [entity] = await db
    .insert(entities)
    .values({ organisationId: org.id, name: 'Main', isDefault: true })
    .returning();
  const set = (
    edition: string,
    code: string,
    current: string | null,
    target: string | null = null,
    notes: string | null = null
  ) =>
    setProfileItem({
      organisationId: org.id,
      edition,
      code,
      current,
      target,
      notes,
      actor: SYSTEM
    });
  const move = (to: string) =>
    setNistEdition({ organisationId: org.id, to, actor: SYSTEM });
  const row = async (code: string) =>
    (await nistProfile(org.id)).rows.find((r) => r.id === code)!;
  return { org, entity, set, move, row };
}

const v1Rows = (organisationId: string) =>
  db
    .select()
    .from(frameworkProfileItems)
    .where(
      and(
        eq(frameworkProfileItems.organisationId, organisationId),
        eq(frameworkProfileItems.framework, 'nist_ai_rmf')
      )
    )
    .orderBy(frameworkProfileItems.code);

describe('opting in to the SI RMF 2.0 draft', () => {
  it('is off until somebody switches it on', async () => {
    const { org } = await organisation();
    assert.equal(await nistEditionOf(org.id), V1);
    assert.equal((await nistProfile(org.id)).edition, V1);
  });

  it('keeps a status where the outcome means the same, and asks again where it does not', async () => {
    const { org, set, move, row } = await organisation();
    // MEASURE 2.4 is unchanged; MEASURE 2.11 asks for something different.
    await set(V1, 'MEASURE 2.4', 'achieved', 'achieved', 'Dashboards');
    await set(V1, 'MEASURE 2.11', 'achieved', 'achieved', 'Bias tests');

    const preview = await previewNistEdition(org.id, DRAFT);
    assert.deepEqual(preview.profile, {
      carried: 1,
      toConfirm: 1,
      underDraft: 0
    });
    await move(DRAFT);

    const same = await row('MEASURE 2.4');
    assert.equal(same.current, 'achieved');
    assert.equal(same.toConfirm, null);
    const changed = await row('MEASURE 2.11');
    assert.equal(changed.current, null, 'does not count yet');
    assert.equal(changed.toConfirm, 'achieved');
    assert.equal(changed.target, 'achieved', 'the target carries');
    assert.match(changed.text, /systematic error/);
    const { tally } = await nistProfile(org.id);
    assert.equal(tally.achieved, 1);
    assert.equal(tally.gaps, 1);
    const home = await nistProfileTally(org.id);
    assert.equal(
      home.functions.find((f) => f.fn === 'MEASURE')?.tally.achieved,
      1
    );
  });

  it('counts a changed outcome once it is confirmed, and records the text it was judged against', async () => {
    const { org, set, move, row } = await organisation();
    await set(V1, 'MANAGE 1.1', 'partial');
    await move(DRAFT);
    await set(DRAFT, 'MANAGE 1.1', 'partial');

    const confirmed = await row('MANAGE 1.1');
    assert.equal(confirmed.current, 'partial');
    assert.equal(confirmed.toConfirm, null);
    const [stored] = await db
      .select()
      .from(frameworkProfileItems)
      .where(
        and(
          eq(frameworkProfileItems.organisationId, org.id),
          eq(
            frameworkProfileItems.framework,
            NIST_EDITIONS[DRAFT].profileFramework
          )
        )
      );
    assert.equal(stored.edition, 'ipd-2026-12');
    const [event] = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.subjectId, stored.id));
    assert.deepEqual(event.metadata, {
      nistEdition: DRAFT,
      textEdition: 'ipd-2026-12',
      statusUnderAiRmf1: 'partial'
    });
  });

  it('does not take setting a target as confirming the status', async () => {
    const { org, set, move, row } = await organisation({
      aiCompetenceLevel: 'basic'
    });
    await set(V1, 'MAP 1.1', 'achieved', null, 'Written up');
    await set(V1, 'GOVERN 1.3', 'achieved', null, 'Agreed');
    await move(DRAFT);
    await setTargetsForLevel({ organisationId: org.id, actor: SYSTEM });

    const changed = await row('MAP 1.1');
    assert.equal(changed.target, 'achieved');
    assert.equal(changed.current, null);
    assert.equal(changed.toConfirm, 'achieved');
    const same = await row('GOVERN 1.3');
    assert.equal(same.current, 'achieved', 'an unchanged status still stands');
    assert.equal(same.notes, 'Agreed');
    assert.equal(
      (await row('MAP 1.5')).target,
      'partial',
      'the draft asks for more than Basic does'
    );
  });
});

describe('a target set under the draft', () => {
  it('does not freeze the status 1.0 holds, by hand or for the level', async () => {
    const { org, set, move, row } = await organisation({
      aiCompetenceLevel: 'basic'
    });
    await set(V1, 'MEASURE 2.4', 'partial', null, 'First look');
    await move(DRAFT);
    await set(DRAFT, 'MEASURE 2.4', 'partial', 'achieved', 'First look');
    await setTargetsForLevel({ organisationId: org.id, actor: SYSTEM });
    assert.equal((await row('GOVERN 1.3')).target, 'achieved');
    assert.equal(
      (await previewNistEdition(org.id, V1)).profile.underDraft,
      0,
      'nobody has judged anything against the draft'
    );

    await move(V1);
    await set(V1, 'GOVERN 1.3', 'achieved', null, 'Agreed');
    await set(V1, 'MEASURE 2.4', 'achieved', null, 'Second look');
    assert.equal((await previewNistEdition(org.id, DRAFT)).profile.carried, 2);
    await move(DRAFT);

    const levelled = await row('GOVERN 1.3');
    assert.equal(levelled.current, 'achieved');
    assert.equal(levelled.notes, 'Agreed');
    assert.equal(levelled.target, 'achieved');
    const byHand = await row('MEASURE 2.4');
    assert.equal(byHand.current, 'achieved');
    assert.equal(byHand.notes, 'Second look');
    assert.equal(byHand.target, 'achieved');
  });

  it('leaves a status judged as not assessed that way', async () => {
    const { set, move, row } = await organisation();
    await set(V1, 'MEASURE 2.4', 'achieved');
    await move(DRAFT);
    await set(DRAFT, 'MEASURE 2.4', null, 'achieved');
    assert.equal((await row('MEASURE 2.4')).current, null);
  });
});

describe('opting out again', () => {
  it('leaves the 1.0 profile exactly as it was, and keeps the work done under the draft', async () => {
    const { org, set, move, row } = await organisation();
    await set(V1, 'MEASURE 2.4', 'achieved', 'achieved');
    await set(V1, 'MEASURE 2.11', 'partial', 'achieved', 'Bias tests');
    const before = await v1Rows(org.id);

    await move(DRAFT);
    await set(DRAFT, 'MEASURE 2.4', 'not_started', 'achieved');
    await set(DRAFT, 'MEASURE 2.11', 'achieved', 'achieved');
    assert.equal((await previewNistEdition(org.id, V1)).profile.underDraft, 2);
    await move(V1);

    assert.deepEqual(await v1Rows(org.id), before);
    assert.equal((await row('MEASURE 2.4')).current, 'achieved');
    assert.equal((await row('MEASURE 2.11')).current, 'partial');

    await move(DRAFT);
    assert.equal((await row('MEASURE 2.4')).current, 'not_started');
    assert.equal((await row('MEASURE 2.11')).current, 'achieved');
    assert.equal((await verifyAuditChain(org.id)).ok, true);
  });

  it('refuses a status saved from a page showing the other edition', async () => {
    const { set, move } = await organisation();
    await move(DRAFT);
    await assert.rejects(set(V1, 'MAP 1.1', 'achieved'), ProfileRefused);
    await move(V1);
    await assert.rejects(set(DRAFT, 'MAP 1.1', 'achieved'), ProfileRefused);
  });
});

describe('what leaves Govern', () => {
  it('names the draft in the spreadsheet, and exports 1.0 when that is on screen', async () => {
    const { org, set, move } = await organisation();
    await set(V1, 'MEASURE 2.11', 'achieved');
    await move(DRAFT);
    const input = {
      organisationId: org.id,
      organisationName: org.name,
      actor: SYSTEM
    };
    const draft = await exportNistProfile(input);
    assert.match(draft.filename, /nist-si-rmf-2-draft-profile/);
    assert.match(draft.body, /Initial Public Draft/);
    assert.match(draft.body, /AI RMF 1\.0 status to confirm/);
    const v1 = await exportNistProfile({ ...input, edition: V1 });
    assert.match(v1.filename, /nist-ai-rmf-profile/);
    assert.doesNotMatch(v1.body, /Initial Public Draft|\bSI\b/);
  });

  it('keeps the Integration API on 1.0', async () => {
    const { org, set, move } = await organisation();
    await set(V1, 'MEASURE 2.11', 'achieved');
    await move(DRAFT);
    const out = await aiProfileExport({
      organisationId: org.id,
      actor: SYSTEM
    });
    assert.equal(out.framework.edition, '1.0');
    const row = out.subcategories.find((s) => s.id === 'MEASURE 2.11')!;
    assert.equal(row.current, 'achieved');
    assert.match(row.outcome, /Fairness and bias/);
  });
});

describe('the draft and the framework', () => {
  it('needs NIST AI RMF', async () => {
    const { org, move } = await organisation({ aiFramework: 'uk_dsit' });
    await assert.rejects(move(DRAFT), NistEditionRefused);
    await assert.rejects(
      db
        .update(organisations)
        .set({ nistEdition: DRAFT })
        .where(eq(organisations.id, org.id)),
      'the database refuses it too'
    );
  });

  it('holds a move to the UK framework until it is switched off', async () => {
    const { org, move } = await organisation();
    await move(DRAFT);
    const toUk = {
      organisationId: org.id,
      to: 'uk_dsit',
      actor: SYSTEM
    };
    assert.match(
      (await previewAiFrameworkSwitch(org.id, 'uk_dsit')).refusal ?? '',
      /switch them off/
    );
    await assert.rejects(switchAiFramework(toUk), FrameworkSwitchRefused);
    assert.equal(await nistEditionOf(org.id), DRAFT);
    await move(V1);
    await switchAiFramework(toUk);
  });

  it('refuses to switch on what is on, and records each switch', async () => {
    const { org, move } = await organisation();
    await move(DRAFT);
    await assert.rejects(move(DRAFT), NistEditionRefused);
    await assert.rejects(move('ai_rmf_9'), NistEditionRefused);
    const events = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.organisationId, org.id),
          eq(auditEvents.action, 'organisation.nist_edition_set')
        )
      );
    assert.equal(events.length, 1);
    assert.deepEqual(events[0].after, { nistEdition: DRAFT });
  });
});

describe('what each level claims under the draft', () => {
  const claims = (level: 'starter' | 'basic') => {
    const { subcategories, coverageOf } = NIST_EDITIONS[DRAFT];
    const all = subcategories.map(
      (s) => coverageOf(`${s.fn} ${s.category}.${s.n}`, level).coverage
    );
    return {
      full: all.filter((c) => c === 'full').length,
      partial: all.filter((c) => c === 'partial').length
    };
  };

  it('is the same scope as under 1.0, with more of it only partly', () => {
    assert.deepEqual(claims('starter'), { full: 10, partial: 17 });
    assert.deepEqual(claims('basic'), { full: 37, partial: 5 });
  });
});

describe('who may switch it', () => {
  const wide = (role: AppRole) => [{ role, scope: 'organisation' as const }];

  it('is an owner or an AI governance lead, across the organisation, and nobody else', () => {
    assert.equal(mayChooseNistEdition(wide('owner')), true);
    assert.equal(mayChooseNistEdition(wide('ai_governance_lead')), true);
    for (const role of [
      'privacy_admin',
      'ai_governance',
      'privacy_analyst',
      'approver',
      'contributor',
      'auditor'
    ] as const)
      assert.equal(mayChooseNistEdition(wide(role)), false, role);
    assert.equal(
      mayChooseNistEdition([
        { role: 'owner', scope: 'entity', entityId: crypto.randomUUID() }
      ]),
      false,
      'an owner confined to one entity'
    );
  });
});

describe('accuracy as a risk category', () => {
  const risk = (organisationId: string, entityId: string) =>
    createRisk({
      organisationId,
      entityId,
      title: 'Forecasts run low',
      description: 'Demand is underestimated at peak',
      category: ACCURACY_CATEGORY.value,
      likelihood: 2,
      impact: 2,
      actor: SYSTEM
    });
  const approve = (organisationId: string) =>
    db.insert(riskAppetites).values({
      organisationId,
      category: 'valid_reliable',
      level: 'cautious',
      toleratedTier: 'medium',
      statement: 'Some error is tolerable',
      status: 'approved',
      proposedByLabel: 'someone',
      decidedByLabel: 'board',
      decidedAt: new Date(),
      approvalReference: 'Board, minute 1'
    });
  const accuracyStatements = (organisationId: string) =>
    db
      .select()
      .from(riskAppetites)
      .where(
        and(
          eq(riskAppetites.organisationId, organisationId),
          eq(riskAppetites.category, ACCURACY_CATEGORY.value)
        )
      );
  const offers = async (organisationId: string) =>
    (await aiFrameworkPackOf(organisationId)).categories.some(
      (c) => c.value === ACCURACY_CATEGORY.value
    );

  it('is offered only while the draft is on, beside every category there was', async () => {
    const { org, move } = await organisation();
    const before = (await aiFrameworkPackOf(org.id)).categories;
    assert.equal(await offers(org.id), false);
    await move(DRAFT);
    const during = (await aiFrameworkPackOf(org.id)).categories;
    assert.equal(during.length, before.length + 1);
    for (const c of before) assert.ok(during.includes(c), c.value);
    await move(V1);
    assert.equal(await offers(org.id), false);
  });

  it('is proposed the appetite approved for Valid and reliable, once', async () => {
    const { org, move } = await organisation();
    await approve(org.id);
    await move(DRAFT);
    const [proposed] = await accuracyStatements(org.id);
    assert.equal(proposed.status, 'proposed');
    assert.equal(proposed.level, 'cautious');
    assert.match(
      proposed.statement,
      /from the appetite for Valid and reliable/
    );
    await move(V1);
    await move(DRAFT);
    assert.equal((await accuracyStatements(org.id)).length, 1);
  });

  const decide = (
    organisationId: string,
    appetiteId: string,
    decision: 'approved' | 'rejected'
  ) =>
    decideAppetite({
      organisationId,
      appetiteId,
      decision,
      approvalReference: 'Board, minute 2',
      rejectionReason: 'Too loose for forecasts',
      actor: SYSTEM
    });

  it('is not proposed again once rejected, until Valid and reliable is signed off anew', async () => {
    const { org, move } = await organisation();
    await approve(org.id);
    await move(DRAFT);
    const [first] = await accuracyStatements(org.id);
    await decide(org.id, first.id, 'rejected');
    await move(V1);
    assert.equal((await previewNistEdition(org.id, DRAFT)).appetite, null);
    await move(DRAFT);
    assert.equal((await accuracyStatements(org.id)).length, 1);

    const renewed = await proposeAppetite({
      organisationId: org.id,
      scope: 'valid_reliable',
      level: 'averse',
      toleratedTier: 'low',
      statement: 'Hardly any error is tolerable',
      actor: SYSTEM
    });
    await decide(org.id, renewed.id, 'approved');
    await move(V1);
    await move(DRAFT);
    const again = await accuracyStatements(org.id);
    assert.equal(again.length, 2);
    assert.ok(
      again.some((a) => a.status === 'proposed' && a.level === 'averse')
    );
  });

  it('can still be decided and replaced after opting out, but not started', async () => {
    const { org, move } = await organisation();
    const propose = () =>
      proposeAppetite({
        organisationId: org.id,
        scope: ACCURACY_CATEGORY.value,
        level: 'minimal',
        toleratedTier: 'low',
        statement: 'Small, measured errors only',
        actor: SYSTEM
      });
    await assert.rejects(propose(), AppetiteRefused);
    await approve(org.id);
    await move(DRAFT);
    const [waiting] = await accuracyStatements(org.id);
    await move(V1);
    await switchAiFramework({
      organisationId: org.id,
      to: 'uk_dsit',
      actor: SYSTEM
    });
    await assert.rejects(propose(), AppetiteRefused);
    await decide(org.id, waiting.id, 'approved');
    const replacement = await propose();
    await decide(org.id, replacement.id, 'approved');
    const statuses = (await accuracyStatements(org.id)).map((a) => a.status);
    assert.deepEqual(statuses.sort(), ['approved', 'superseded']);
  });

  it('leaves risks filed there in place on opting out, still named and with their treatments', async () => {
    const { org, entity, move } = await organisation();
    await move(DRAFT);
    const filed = await risk(org.id, entity.id);
    await move(V1);
    const [kept] = await db.select().from(risks).where(eq(risks.id, filed.id));
    assert.equal(kept.category, ACCURACY_CATEGORY.value);
    assert.equal(categoryLabel(kept.category), ACCURACY_CATEGORY.label);
    const { treatments, source } = treatmentsFor(
      kept.category,
      await aiFrameworkPackOf(org.id)
    );
    assert.ok(treatments.length > 0);
    assert.match(source.name, /SI RMF 2\.0 draft/);
    for (const t of treatments)
      assert.equal(sourceOfSuggestion(t.key), source, t.key);
  });

  it('is re-filed with technical robustness on a move to the UK framework', async () => {
    const { org, entity, move } = await organisation();
    await move(DRAFT);
    const filed = await risk(org.id, entity.id);
    await move(V1);
    await switchAiFramework({
      organisationId: org.id,
      to: 'uk_dsit',
      actor: SYSTEM
    });
    const [moved] = await db.select().from(risks).where(eq(risks.id, filed.id));
    assert.equal(moved.category, 'technical_robustness');
  });
});
