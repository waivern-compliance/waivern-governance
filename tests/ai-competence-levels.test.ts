import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { and, eq } from 'drizzle-orm';

import { db, sql as pg } from '@/db/client';
import {
  aiUseCases,
  auditEvents,
  entities,
  frameworkProfileItems,
  organisations,
  templates
} from '@/db/schema';
import { CONTROLS, controlsAt } from '@/lib/ai-frameworks/levels/controls';
import {
  coverageAt,
  coverageOf,
  DEFERRED,
  LEVEL_CROSSWALK
} from '@/lib/ai-frameworks/levels/coverage';
import {
  effectiveLevel,
  triageTierOf
} from '@/lib/ai-frameworks/levels/levels';
import {
  metTriggers,
  TRIGGERS,
  type SystemFacts
} from '@/lib/ai-frameworks/levels/triggers';
import { nistSubcategory } from '@/lib/ai-frameworks/nist-ai-rmf';
import { AI_MAINTAIN, AI_SETUP } from '@/lib/guidance/steps';
import {
  AI_ASSESSMENT_NAMES,
  hiddenBecause,
  LEGAL_REFERENCES,
  SYSTEM_TEMPLATES,
  type TemplateRelevance
} from '@/lib/templates/library';
import { aiTriage } from '@/lib/templates/library/ai-levels';
import { evaluate } from '@/lib/templates/logic';
import { templateDefinition } from '@/lib/templates/schema';
import { score } from '@/lib/templates/scoring';
import {
  CompetenceRefused,
  confirmCompetenceLevel,
  previewCompetenceLevel,
  setCompetenceLevel,
  setEscalationDeclarations,
  setSystemLevel
} from '@/services/ai-competence';
import { competenceLevelOf } from '@/services/ai-framework';
import {
  nistProfile,
  ProfileRefused,
  setTargetsForLevel
} from '@/services/ai-profile';
import {
  createUseCase,
  gapsFor,
  systemFactsFor,
  type AssessedFacts
} from '@/services/ai-register';
import { guidanceFor } from '@/services/guidance';

const SYSTEM = {
  actorKind: 'system' as const,
  actorUserId: null,
  actorLabel: 'competence level test'
};

after(() => pg.end());

describe('what each level claims against the NIST AI RMF', () => {
  it('matches the design: Starter 27 (13 fully, 14 partly), Basic 42, Professional 72', () => {
    const count = (level: 'starter' | 'basic' | 'professional') => {
      const all = coverageAt(level);
      return {
        full: all.filter((c) => c.coverage === 'full').length,
        partial: all.filter((c) => c.coverage === 'partial').length
      };
    };
    assert.deepEqual(count('starter'), { full: 13, partial: 14 });
    assert.deepEqual(count('basic'), { full: 42, partial: 0 });
    assert.deepEqual(count('professional'), { full: 72, partial: 0 });
  });

  it('puts every subcategory in exactly one of the crosswalk or the deferred list', () => {
    const mapped = Object.keys(LEVEL_CROSSWALK);
    const deferred = Object.keys(DEFERRED);
    assert.equal(mapped.length, 42);
    assert.equal(deferred.length, 30);
    assert.deepEqual(
      mapped.filter((id) => deferred.includes(id)),
      []
    );
    for (const id of [...mapped, ...deferred])
      assert.ok(nistSubcategory(id), `${id} is a NIST subcategory`);
  });

  it('names a trigger that brings each deferred subcategory into scope', () => {
    const known = new Set(TRIGGERS.map((t) => t.id));
    for (const [id, d] of Object.entries(DEFERRED)) {
      assert.ok(d.triggers.length > 0, id);
      for (const t of d.triggers) assert.ok(known.has(t), `${id}: ${t}`);
      assert.equal(coverageOf(id, 'basic').coverage, 'deferred');
    }
  });

  it("marks what Basic adds as coming later at Starter, with Basic's controls", () => {
    const c = coverageOf('GOVERN 1.7', 'starter');
    assert.equal(c.coverage, 'later');
    assert.deepEqual(c.controls, ['B10']);
  });

  it('asks ten controls at Starter and twenty at Basic', () => {
    assert.equal(controlsAt('starter').length, 10);
    assert.equal(controlsAt('basic').length, 20);
    assert.equal(controlsAt('professional').length, 0);
    assert.equal(new Set(CONTROLS.map((c) => c.id)).size, 20);
  });
});

describe("Starter's triage", () => {
  // Appendix B: Q1 yes, or Q3 yes with output affecting people, is Tier 3;
  // else Q2 or Q4 yes is Tier 2; else Tier 1.
  const expected = (
    q1: string,
    q2: string,
    q3: string,
    q4: string
  ): 1 | 2 | 3 =>
    q1 === 'yes' || q3 === 'yes_affects_people'
      ? 3
      : q2 === 'yes' || q4 === 'yes'
        ? 2
        : 1;

  for (const framework of ['uk_dsit', 'nist_ai_rmf'] as const) {
    it(`reproduces the design's rule for every answer under ${framework}`, () => {
      const def = aiTriage(framework);
      for (const q1 of ['yes', 'no'])
        for (const q2 of ['yes', 'no'])
          for (const q3 of ['no', 'yes_internal', 'yes_affects_people'])
            for (const q4 of ['yes', 'no']) {
              const answers = {
                use_case_name: 'x',
                purpose: 'x',
                consequential_area: q1,
                triage_data: q2,
                unreviewed_output: q3,
                reliance: q4,
                benefit: 'x',
                go_decision: 'proceed'
              };
              const result = score(
                def.scoring,
                def.schema,
                answers,
                evaluate(def.schema, answers)
              );
              assert.ok(result.scored, `${q1} ${q2} ${q3} ${q4}`);
              assert.equal(
                triageTierOf(result.band.tier),
                expected(q1, q2, q3, q4),
                `${q1} ${q2} ${q3} ${q4}`
              );
            }
    });
  }
});

describe('the templates of each level', () => {
  const levelled = SYSTEM_TEMPLATES.filter(
    (t) => t.competenceLevel && t.competenceLevel !== 'professional'
  );

  it('are valid definitions citing only references the library holds', () => {
    const codes = new Set(LEGAL_REFERENCES.map((r) => r.code));
    assert.equal(levelled.length, 6);
    for (const t of levelled) {
      templateDefinition.parse(t.definition);
      for (const q of t.definition.schema.sections.flatMap((s) => s.questions))
        for (const ref of q.legalRefs)
          assert.ok(codes.has(ref), `${t.name}: ${ref}`);
    }
  });

  it('offer each framework a template at every level', () => {
    for (const names of Object.values(AI_ASSESSMENT_NAMES))
      for (const name of Object.values(names))
        assert.ok(
          SYSTEM_TEMPLATES.some((t) => t.name === name),
          name
        );
  });

  it("hide another level's templates by default, not this level's", () => {
    const audience: TemplateRelevance = {
      aiFramework: 'nist_ai_rmf',
      competenceLevel: 'starter',
      competenceLevels: ['starter'],
      competentAuthority: false,
      irishProvider: false,
      cyberEssentials: false,
      privacy: true,
      ukLaw: true,
      euLaw: false
    };
    const named = (name: string) =>
      SYSTEM_TEMPLATES.find((t) => t.name === name)!;
    assert.equal(
      hiddenBecause(named(AI_ASSESSMENT_NAMES.nist_ai_rmf.starter), audience),
      null
    );
    assert.equal(
      hiddenBecause(named(AI_ASSESSMENT_NAMES.nist_ai_rmf.basic), audience),
      'level'
    );
    assert.equal(
      hiddenBecause(
        named(AI_ASSESSMENT_NAMES.nist_ai_rmf.professional),
        audience
      ),
      'level'
    );
  });
});

describe('a system above its organisation', () => {
  it('is governed at the higher of the two, never lower', () => {
    assert.equal(effectiveLevel('starter', 'basic'), 'basic');
    assert.equal(effectiveLevel('basic', 'starter'), 'basic');
    assert.equal(effectiveLevel('basic', null), 'basic');
  });
});

describe('escalation triggers', () => {
  const system = (over: Partial<SystemFacts>): SystemFacts => ({
    id: crypto.randomUUID(),
    entityId: crypto.randomUUID(),
    reference: 'AI-1',
    name: 'x',
    level: 'starter',
    tier: 1,
    consequential: false,
    affectedGroups: [],
    euLaw: false,
    provenance: 'third_party_api',
    systemType: 'generative',
    humanOversight: null,
    consequence: null,
    biasAuditRequired: null,
    retired: false,
    ...over
  });
  const org = {
    level: 'starter' as const,
    declarations: {},
    harmfulIncident: false
  };
  const ids = (met: ReturnType<typeof metTriggers>) =>
    met.map((m) => m.trigger.id);

  it('calls for Basic at three Tier 2 systems, and not at two', () => {
    const two = [system({ tier: 2 }), system({ tier: 2 })];
    assert.ok(!ids(metTriggers(org, two)).includes('three_tier2'));
    assert.ok(
      ids(metTriggers(org, [...two, system({ tier: 2 })])).includes(
        'three_tier2'
      )
    );
  });

  it('stops calling for Basic for a Tier 3 system once it is raised', () => {
    assert.deepEqual(ids(metTriggers(org, [system({ tier: 3 })])), [
      'tier3_system'
    ]);
    assert.deepEqual(
      ids(metTriggers(org, [system({ tier: 3, level: 'basic' })])),
      []
    );
  });

  it('reads AI used on job applicants as employment use', () => {
    assert.ok(
      ids(
        metTriggers(org, [system({ affectedGroups: ['applicants'] })])
      ).includes('employment_use')
    );
  });

  it("takes the organisation's own declarations, and only above its level", () => {
    assert.deepEqual(
      ids(
        metTriggers({ ...org, declarations: { evidence_requested: true } }, [])
      ),
      ['evidence_requested']
    );
    assert.deepEqual(
      ids(
        metTriggers(
          {
            ...org,
            level: 'basic',
            declarations: { evidence_requested: true }
          },
          []
        )
      ),
      []
    );
  });

  it('ignores retired systems', () => {
    assert.deepEqual(
      ids(metTriggers(org, [system({ tier: 3, retired: true })])),
      []
    );
  });
});

describe('register flags by level', () => {
  const aSystem = (
    over: Partial<typeof aiUseCases.$inferSelect> = {}
  ): typeof aiUseCases.$inferSelect =>
    ({
      id: crypto.randomUUID(),
      reference: 'AI-2026-001',
      name: 'Drafting assistant',
      lifecycleStage: 'production',
      provenance: 'third_party_api',
      systemType: 'generative',
      deploymentPattern: null,
      ownerId: crypto.randomUUID(),
      supplierId: null,
      affectedGroups: [],
      outputReviewer: null,
      switchOffMethod: null,
      competenceLevel: null,
      nextReviewAt: null,
      importBatchId: null,
      importConfirmedAt: null,
      transparencyScope: null,
      automatedDecisions: null,
      admSafeguards: {},
      ...over
    }) as typeof aiUseCases.$inferSelect;
  const assessed = (tier: string): AssessedFacts => ({
    reference: 'ASM-1',
    approvedAt: new Date(),
    tier,
    band: tier,
    consequence: null,
    humanOversight: null,
    monitoring: null,
    biasConsidered: null,
    contestability: null
  });
  const flags = (
    level: 'starter' | 'basic' | 'professional',
    tier: string,
    over: Partial<typeof aiUseCases.$inferSelect> = {}
  ) =>
    gapsFor(aSystem(over), assessed(tier), {
      level,
      laws: null,
      trainedOwners: new Set(),
      assurance: null,
      assessedSuppliers: new Set()
    });

  it('asks a Tier 2 system at Starter for a reviewer and a switch-off, and a Tier 1 system for neither', () => {
    const tier2 = flags('starter', 'medium');
    assert.ok(tier2.includes('no_output_reviewer'));
    assert.ok(tier2.includes('no_switch_off'));
    const tier1 = flags('starter', 'low');
    assert.ok(!tier1.includes('no_output_reviewer'));
    assert.ok(!tier1.includes('supplier_unrecorded'));
  });

  it('flags a Tier 3 system at Starter as not to be deployed, until it is raised', () => {
    assert.ok(flags('starter', 'high').includes('tier3_at_starter'));
    assert.ok(!flags('basic', 'high').includes('tier3_at_starter'));
  });

  it('leaves training to Basic, and testing and monitoring to the levels that ask', () => {
    const starter = flags('starter', 'medium');
    assert.ok(!starter.includes('owner_not_trained'));
    assert.ok(!starter.includes('live_without_monitoring'));
    assert.ok(!starter.includes('never_tested'));
    const basic = flags('basic', 'medium');
    assert.ok(basic.includes('owner_not_trained'));
    assert.ok(!basic.includes('never_tested'));
    const professional = flags('professional', 'medium');
    assert.ok(professional.includes('never_tested'));
    assert.ok(!professional.includes('no_output_reviewer'));
  });

  it('flags a system that meets a trigger above its level', () => {
    assert.ok(
      flags('starter', 'low', { affectedGroups: ['applicants'] }).includes(
        'escalation_due'
      )
    );
    assert.ok(
      !flags('basic', 'low', { affectedGroups: ['applicants'] }).includes(
        'escalation_due'
      )
    );
  });

  it("reads a tool built here on a supplier's model as not building a model", () => {
    const builds = (over: Partial<typeof aiUseCases.$inferSelect>) =>
      metTriggers(
        { level: 'starter', declarations: {}, harmfulIncident: false },
        [
          systemFactsFor(
            aSystem({ provenance: 'built_in_house', ...over }),
            null,
            'starter',
            null
          )
        ]
      ).some((m) => m.trigger.id === 'builds_models');
    assert.equal(builds({ deploymentPattern: 'public_api' }), false);
    assert.equal(builds({ deploymentPattern: 'embedded' }), false);
    // Hosting it ourselves says nothing about whose model it is.
    assert.equal(builds({ deploymentPattern: 'privately_hosted' }), true);
    assert.equal(builds({ deploymentPattern: 'local' }), true);
    assert.equal(builds({ deploymentPattern: null }), true);
    assert.equal(
      builds({
        provenance: 'third_party_api',
        deploymentPattern: 'trained_here'
      }),
      true
    );
  });
});

describe('the guide by level', () => {
  it('gives Starter the triage and Professional the full assessment', () => {
    const at = (id: string) =>
      [...AI_SETUP, ...AI_MAINTAIN].find((s) => s.id === id)!;
    assert.deepEqual(at('ai-triage').levels, ['starter']);
    assert.ok(!at('ai-assessments').levels?.includes('starter'));
    assert.ok(!at('ai-appetite').levels?.includes('starter'));
    assert.deepEqual(at('ai-testing').levels, ['professional']);
  });
});

async function world() {
  const [org] = await db
    .insert(organisations)
    .values({
      name: 'Levels Org',
      slug: `levels-${crypto.randomUUID().slice(0, 8)}`,
      aiFramework: 'nist_ai_rmf'
    })
    .returning();
  // Under neither data protection law, so the guide is the AI programme's.
  const [entity] = await db
    .insert(entities)
    .values({
      organisationId: org.id,
      name: 'Main',
      isDefault: true,
      dataProtectionLawApplies: false
    })
    .returning();
  const system = await createUseCase({
    organisationId: org.id,
    entityId: entity.id,
    name: 'Shortlisting helper',
    purpose: 'Ranks job applications',
    systemType: 'predictive',
    provenance: 'third_party_api',
    affectedGroups: ['applicants'],
    actor: SYSTEM
  });
  return { org, entity, system };
}

const actions = async (organisationId: string, action: string) =>
  db
    .select()
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.organisationId, organisationId),
        eq(auditEvents.action, action)
      )
    );

describe('changing level', () => {
  it('starts every organisation at GRC Professional', async () => {
    const { org } = await world();
    assert.equal(await competenceLevelOf(org.id), 'professional');
  });

  it("records the change, installs the level's templates and keeps the register", async () => {
    const { org, system } = await world();
    const preview = await previewCompetenceLevel(org.id, 'starter');
    assert.deepEqual(preview.scope, { from: 72, to: 27 });

    const done = await setCompetenceLevel({
      organisationId: org.id,
      to: 'starter',
      actor: SYSTEM
    });
    assert.equal(done.from, 'professional');
    assert.ok(done.installed.includes(AI_ASSESSMENT_NAMES.nist_ai_rmf.starter));
    assert.equal(await competenceLevelOf(org.id), 'starter');

    const [event] = await actions(
      org.id,
      'organisation.ai_competence_level_set'
    );
    assert.deepEqual(event.before, { aiCompetenceLevel: 'professional' });
    assert.deepEqual(event.after, { aiCompetenceLevel: 'starter' });

    const held = await db
      .select({ name: templates.name })
      .from(templates)
      .where(eq(templates.organisationId, org.id));
    assert.ok(
      held.some((t) => t.name === AI_ASSESSMENT_NAMES.nist_ai_rmf.starter)
    );
    const [kept] = await db
      .select()
      .from(aiUseCases)
      .where(eq(aiUseCases.id, system.id));
    assert.deepEqual(kept.affectedGroups, ['applicants']);
  });

  it('refuses to move to the level it is at', async () => {
    const { org } = await world();
    await assert.rejects(
      setCompetenceLevel({
        organisationId: org.id,
        to: 'professional',
        actor: SYSTEM
      }),
      CompetenceRefused
    );
  });

  it('guides a Starter organisation through the triage, not the full assessment', async () => {
    const { org } = await world();
    await setCompetenceLevel({
      organisationId: org.id,
      to: 'starter',
      actor: SYSTEM
    });
    const guide = await guidanceFor({
      organisationId: org.id,
      chosen: 'setup'
    });
    assert.equal(guide.programme, 'ai');
    const ids = guide.steps.map((s) => s.id);
    assert.ok(ids.includes('ai-triage'));
    assert.ok(ids.includes('ai-level'));
    assert.ok(!ids.includes('ai-assessments'));
    assert.ok(!ids.includes('ai-appetite'));
    // Its shortlisting helper affects job applicants, which calls for Basic,
    // but the level is chosen: the trigger is counted, not held against it.
    const step = guide.steps.find((s) => s.id === 'ai-level');
    assert.equal(step?.done, true);
    assert.match(step?.measure ?? '', /1 trigger calling for more/);
  });
  it('asks for a level until one is chosen, and takes keeping GRC Professional as a choice', async () => {
    const { org } = await world();
    const levelStep = async () =>
      (
        await guidanceFor({ organisationId: org.id, chosen: 'setup' })
      ).steps.find((s) => s.id === 'ai-level');
    assert.equal((await levelStep())?.done, false);

    // Declaring triggers is not choosing a level.
    await setEscalationDeclarations({
      organisationId: org.id,
      declared: ['sells_ai'],
      actor: SYSTEM
    });
    assert.equal((await levelStep())?.done, false);

    const keep = () =>
      confirmCompetenceLevel({
        organisationId: org.id,
        level: 'professional',
        actor: SYSTEM
      });
    assert.equal(await keep(), 'professional');
    assert.equal((await levelStep())?.done, true);
    assert.equal(await competenceLevelOf(org.id), 'professional');
    // Pressed again with nothing changed: the decision already stands.
    await keep();
    const events = await actions(
      org.id,
      'organisation.ai_competence_level_confirmed'
    );
    assert.equal(events.length, 1);
  });

  it('refuses to keep a level the organisation has moved from since', async () => {
    const { org } = await world();
    await setCompetenceLevel({
      organisationId: org.id,
      to: 'starter',
      actor: SYSTEM
    });
    await assert.rejects(
      confirmCompetenceLevel({
        organisationId: org.id,
        level: 'professional',
        actor: SYSTEM
      }),
      CompetenceRefused
    );
    assert.equal(
      (await actions(org.id, 'organisation.ai_competence_level_confirmed'))
        .length,
      0
    );
  });

  it('counts a chosen level as done while showing the triggers calling for more', async () => {
    const { org, system } = await world();
    await setCompetenceLevel({
      organisationId: org.id,
      to: 'starter',
      actor: SYSTEM
    });
    // The hiring trigger is answered by raising the system that meets it.
    await setSystemLevel({
      organisationId: org.id,
      useCaseId: system.id,
      to: 'basic',
      actor: SYSTEM
    });
    const levelStep = async () =>
      (
        await guidanceFor({ organisationId: org.id, chosen: 'setup' })
      ).steps.find((s) => s.id === 'ai-level');
    assert.equal((await levelStep())?.done, true);

    await setEscalationDeclarations({
      organisationId: org.id,
      declared: ['sells_ai'],
      actor: SYSTEM
    });
    const step = await levelStep();
    assert.equal(step?.done, true);
    assert.match(step?.measure ?? '', /1 trigger calling for more/);
  });
});

describe('raising one system', () => {
  it('raises it above the organisation and records it against the system', async () => {
    const { org, system } = await world();
    await setCompetenceLevel({
      organisationId: org.id,
      to: 'starter',
      actor: SYSTEM
    });
    await setSystemLevel({
      organisationId: org.id,
      useCaseId: system.id,
      to: 'basic',
      actor: SYSTEM
    });
    const [row] = await db
      .select({ level: aiUseCases.competenceLevel })
      .from(aiUseCases)
      .where(eq(aiUseCases.id, system.id));
    assert.equal(row.level, 'basic');
    const [event] = await actions(org.id, 'ai_use_case.competence_level_set');
    assert.equal(event.subjectId, system.id);
    assert.deepEqual(event.after, { competenceLevel: 'basic' });
  });

  it('refuses to hold a system at or below its organisation', async () => {
    const { org, system } = await world();
    await setCompetenceLevel({
      organisationId: org.id,
      to: 'basic',
      actor: SYSTEM
    });
    for (const to of ['starter', 'basic'])
      await assert.rejects(
        setSystemLevel({
          organisationId: org.id,
          useCaseId: system.id,
          to,
          actor: SYSTEM
        }),
        CompetenceRefused
      );
  });
});

describe('declarations', () => {
  it('records only what changed', async () => {
    const { org } = await world();
    await setEscalationDeclarations({
      organisationId: org.id,
      declared: ['sells_ai'],
      actor: SYSTEM
    });
    const again = await setEscalationDeclarations({
      organisationId: org.id,
      declared: ['sells_ai'],
      actor: SYSTEM
    });
    assert.equal(again.changed, false);
    const events = await actions(org.id, 'organisation.ai_escalation_declared');
    assert.equal(events.length, 1);
    assert.deepEqual(events[0].after, { sells_ai: true });
  });
});

describe('the profile at a level', () => {
  it("counts the level's scope, and sets its targets without touching one somebody set", async () => {
    const { org } = await world();
    await setCompetenceLevel({
      organisationId: org.id,
      to: 'starter',
      actor: SYSTEM
    });
    await db.insert(frameworkProfileItems).values({
      organisationId: org.id,
      framework: 'nist_ai_rmf',
      code: 'GOVERN 1.1',
      targetStatus: 'partial',
      updatedByLabel: 'someone'
    });

    const { set } = await setTargetsForLevel({
      organisationId: org.id,
      actor: SYSTEM
    });
    assert.equal(set, 26);

    const profile = await nistProfile(org.id);
    assert.equal(profile.scope.count, 27);
    assert.equal(profile.scope.partial, 14);
    const target = (id: string) =>
      profile.rows.find((r) => r.id === id)?.target;
    assert.equal(target('GOVERN 1.1'), 'partial');
    assert.equal(target('GOVERN 1.3'), 'partial');
    assert.equal(target('GOVERN 1.6'), 'achieved');
    assert.equal(target('GOVERN 1.7'), null);
    assert.equal(target('MEASURE 2.11'), null);
  });
  it('suggests no targets at GRC Professional, where nobody chose them', async () => {
    const { org } = await world();
    await assert.rejects(
      setTargetsForLevel({ organisationId: org.id, actor: SYSTEM }),
      ProfileRefused
    );
    const profile = await nistProfile(org.id);
    assert.equal(profile.tally.targetsSet, 0);
  });
});
