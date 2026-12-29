/**
 * The two Starter steps that used to be one: the check of which laws already
 * apply (S2), and the AI use policy everybody confirms (S3).
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { and, eq, sql } from 'drizzle-orm';

import { db, sql as pg, withOrganisation } from '@/db/client';
import {
  assessmentAnswers,
  assessments,
  auditEvents,
  documents,
  entities,
  memberships,
  organisations,
  policies,
  policyAcknowledgements,
  policyVersions,
  roleAssignments,
  users
} from '@/db/schema';
import { contentMatchesType } from '@/lib/documents/content-check';
import { textFrom } from '@/lib/documents/text';
import { AI_LITERACY_NOTE } from '@/lib/guidance/steps';
import type { AppRole, Grant } from '@/lib/rbac';
import { LEGAL_REFERENCES } from '@/lib/templates/library';
import {
  AI_OBLIGATIONS,
  OBLIGATIONS_WHERE
} from '@/lib/templates/library/ai-obligations';
import {
  evaluate,
  type Answers,
  type AnswerValue
} from '@/lib/templates/logic';
import {
  obligationsCheck,
  ObligationsRefused,
  startObligationsCheck
} from '@/services/ai-obligations';
import { saveAnswers } from '@/services/assessments';
import { attachDocument } from '@/services/documents';
import { guidanceFor, type GuidanceViewer } from '@/services/guidance';
import {
  acknowledgePolicy,
  aiUsePolicyGaps,
  createPolicy,
  decideVersion,
  draftVersion,
  isTextToFollow,
  policiesToConfirm,
  policyBriefings,
  PolicyRefused,
  submitVersion,
  updateDraft,
  updatePolicy,
  withdrawPolicy
} from '@/services/policies';
import {
  approvalsFor,
  decideApproval,
  submitForApproval
} from '@/services/workflow';

after(() => pg.end());

type Law = { law?: 'uk' | 'eu' | 'uk_eu'; applies?: boolean };

/** A Starter organisation under neither law unless told otherwise. */
async function world({ law = 'uk', applies = false }: Law = {}) {
  const [org] = await db
    .insert(organisations)
    .values({
      name: 'Obligations',
      slug: `obligations-${crypto.randomUUID().slice(0, 8)}`,
      aiCompetenceLevel: 'starter'
    })
    .returning();
  const [entity] = await db
    .insert(entities)
    .values({
      organisationId: org.id,
      name: 'Main',
      isDefault: true,
      dataProtectionLaw: law,
      dataProtectionLawApplies: applies
    })
    .returning();
  const lead = await person(org.id, 'ai_governance_lead');
  const approver = await person(org.id, 'approver');
  return { org, entity, lead, approver };
}
type World = Awaited<ReturnType<typeof world>>;

async function person(
  organisationId: string,
  role: AppRole,
  entityId: string | null = null
) {
  const [user] = await db
    .insert(users)
    .values({ email: `${role}-${crypto.randomUUID().slice(0, 8)}@example.com` })
    .returning();
  const [membership] = await db
    .insert(memberships)
    .values({ organisationId, userId: user.id })
    .returning();
  await db.insert(roleAssignments).values({
    membershipId: membership.id,
    role,
    scope: entityId ? 'entity' : 'organisation',
    entityId
  });
  return {
    id: user.id,
    membershipId: membership.id,
    actor: {
      actorKind: 'user' as const,
      actorUserId: user.id,
      actorLabel: user.email
    }
  };
}

const start = (w: World, mayInstall = true) =>
  startObligationsCheck({
    organisationId: w.org.id,
    entityId: w.entity.id,
    ownerId: w.lead.id,
    mayInstall,
    actor: w.lead.actor
  });

const step = async (w: World, id: string, viewer?: GuidanceViewer) => {
  const guidance = await guidanceFor({
    organisationId: w.org.id,
    chosen: null,
    viewer
  });
  const found = guidance.steps.find((s) => s.id === id);
  assert.ok(found, `${id} is in the guide`);
  return found;
};

/** Somebody holding one role, over one entity or the whole organisation. */
const viewing = (
  role: AppRole,
  {
    entityId,
    userId = crypto.randomUUID()
  }: Partial<Record<'entityId' | 'userId', string>> = {}
): GuidanceViewer => ({
  userId,
  grants: [
    (entityId
      ? { role, scope: 'entity', entityId }
      : { role, scope: 'organisation' }) as Grant
  ]
});

const secondEntity = async (w: World) =>
  (
    await db
      .insert(entities)
      .values({
        organisationId: w.org.id,
        name: 'Subsidiary',
        dataProtectionLawApplies: false
      })
      .returning()
  )[0];

/** Every question asked for these answers. */
const asked = (answers: Answers) =>
  new Set(evaluate(AI_OBLIGATIONS.schema, answers).visibleOrder);
const questions = AI_OBLIGATIONS.schema.sections.flatMap((s) => s.questions);

/** Answers that finish the check, with nothing left to do. */
function complete(where: string[]) {
  const answers: Record<string, AnswerValue> = {
    [OBLIGATIONS_WHERE]: where,
    us_states: 'California and New York',
    decision_areas: ['none']
  };
  for (const key of asked(answers)) {
    const q = questions.find((x) => x.key === key)!;
    if (!(key in answers) && q.type === 'single_select')
      answers[key] = 'in_hand';
  }
  if (!where.includes('us')) delete answers.us_states;
  return answers;
}

async function approvedCheck(w: World, where: string[]) {
  const id = await start(w);
  await saveAnswers({
    assessmentId: id,
    organisationId: w.org.id,
    answers: complete(where),
    actor: w.lead.actor
  });
  await submitForApproval({
    assessmentId: id,
    organisationId: w.org.id,
    actor: w.lead.actor
  });
  const [gate] = await withOrganisation(w.org.id, () => approvalsFor(id));
  const reviewer = await person(w.org.id, 'ai_governance');
  await decideApproval({
    approvalId: gate.id,
    organisationId: w.org.id,
    decision: 'approved',
    rationale: 'Read with our lawyer.',
    callerRoles: ['ai_governance'],
    actor: reviewer.actor
  });
  return { id, reviewer };
}

describe('the questions of the obligations check', () => {
  const jurisdictions = (answers: Answers) => {
    const visible = asked(answers);
    const cited = questions
      .filter((q) => visible.has(q.key))
      .flatMap((q) => q.legalRefs);
    return new Set(
      cited.map(
        (code) => LEGAL_REFERENCES.find((r) => r.code === code)!.jurisdiction
      )
    );
  };
  const everything = { decision_areas: ['employment', 'credit'] };

  it('cites the law only of the places ticked', () => {
    for (const [where, only] of [
      ['uk', 'UK'],
      ['eu', 'EU'],
      ['us', 'US']
    ])
      assert.deepEqual(
        [...jurisdictions({ [OBLIGATIONS_WHERE]: [where], ...everything })],
        [only]
      );
    assert.deepEqual(
      [...jurisdictions({ [OBLIGATIONS_WHERE]: ['elsewhere'] })],
      []
    );
    assert.deepEqual([...jurisdictions({})], []);
  });

  it('asks which states only where there are people in the US', () => {
    assert.ok(asked({ [OBLIGATIONS_WHERE]: ['us'] }).has('us_states'));
    assert.ok(!asked({ [OBLIGATIONS_WHERE]: ['uk', 'eu'] }).has('us_states'));
  });

  it('names US law in no question asked of somebody without people there', () => {
    // A reference is gated by its question; words in a question that everybody
    // sees are not.
    const visible = asked({
      [OBLIGATIONS_WHERE]: ['uk', 'eu', 'elsewhere'],
      ...everything
    });
    for (const q of questions.filter((x) => visible.has(x.key)))
      assert.doesNotMatch(
        `${q.label} ${q.help ?? ''}`,
        /federal|FTC|Colorado|Illinois|California|New York/i,
        q.key
      );
  });

  it('says when every US reference was checked, and where', () => {
    const us = questions
      .flatMap((q) => q.legalRefs)
      .filter((code) => code.startsWith('us.'));
    assert.ok(us.length > 0);
    for (const code of us) {
      const ref = LEGAL_REFERENCES.find((r) => r.code === code)!;
      assert.match(ref.title, /\(checked \d+ \w+ \d{4}\)$/, code);
      assert.match(ref.url ?? '', /^https:\/\//, code);
    }
  });

  it('asks what needs doing once anything does', () => {
    const answers = complete(['us']);
    const required = (a: Answers) =>
      evaluate(AI_OBLIGATIONS.schema, a).questions.actions.required;
    assert.equal(required(answers), false);
    assert.equal(required({ ...answers, contracts: 'action' }), true);
    assert.equal(required({ ...answers, privacy_us: 'unsure' }), true);
  });
});

describe('starting the obligations check', () => {
  const where = async (assessmentId: string) =>
    (
      await db
        .select({ value: assessmentAnswers.value })
        .from(assessmentAnswers)
        .where(
          and(
            eq(assessmentAnswers.assessmentId, assessmentId),
            eq(assessmentAnswers.questionKey, OBLIGATIONS_WHERE)
          )
        )
    )[0]?.value;

  it('adds its template and approval route where they are missing', async () => {
    const w = await world();
    const id = await start(w);
    const [row] = await db
      .select()
      .from(assessments)
      .where(eq(assessments.id, id));
    assert.match(row.reference, /^AIO-/);
  });

  it('tells somebody who may not add them who can', async () => {
    const w = await world();
    await assert.rejects(start(w, false), ObligationsRefused);
    await start(w);
  });

  it('opens the one under way rather than starting another', async () => {
    const w = await world();
    const id = await start(w);
    assert.equal(await start(w, false), id);
  });

  it("starts with the countries of the entity's law ticked, and none for neither", async () => {
    assert.equal(await where(await start(await world())), undefined);
    assert.deepEqual(
      await where(await start(await world({ law: 'uk_eu', applies: true }))),
      ['uk', 'eu']
    );
    assert.deepEqual(
      await where(await start(await world({ law: 'eu', applies: true }))),
      ['eu']
    );
  });
});

describe('the obligations step', () => {
  it('offers to start one, then opens it', async () => {
    const w = await world();
    const before = await step(w, 'ai-obligations');
    assert.equal(before.done, false);
    assert.deepEqual(before.button, {
      label: 'Start the obligations check',
      start: 'ai-obligations'
    });
    const id = await start(w);
    const during = await step(w, 'ai-obligations');
    assert.equal(during.done, false);
    assert.deepEqual(during.button, {
      label: 'Open the obligations check',
      href: `/app/assessments/${id}`
    });
  });

  it('is done once approved, naming who reviewed it, for a year', async () => {
    const w = await world();
    const { id, reviewer } = await approvedCheck(w, ['us']);
    const done = await step(w, 'ai-obligations');
    assert.equal(done.done, true);
    assert.ok(done.measure.includes(reviewer.actor.actorLabel));

    await db
      .update(assessments)
      .set({ completedAt: sql`now() - interval '13 months'` })
      .where(eq(assessments.id, id));
    const lapsed = await step(w, 'ai-obligations');
    assert.equal(lapsed.done, false);
    assert.match(lapsed.measure, /over a year ago/);
    assert.ok('start' in lapsed.button, 'and another can be started');
  });
});

/** Put a version of the AI use policy in force, and return it. */
async function inForce(w: World, policyId: string, label: string) {
  const file = await attachDocument({
    organisationId: w.org.id,
    entityId: null,
    subjectType: 'policy',
    subjectId: policyId,
    filename: `ai-use-${label}.pdf`,
    contentType: 'application/pdf',
    content: Buffer.from(`%PDF-1.7\n${label}\n`),
    actor: w.lead.actor
  });
  const [draft] = await db
    .select()
    .from(policyVersions)
    .where(
      and(
        eq(policyVersions.policyId, policyId),
        eq(policyVersions.status, 'draft')
      )
    );
  const common = {
    versionId: draft.id,
    organisationId: w.org.id,
    actor: w.lead.actor
  };
  await updateDraft({ ...common, label, documentId: file.id });
  await submitVersion(common);
  await decideVersion({
    ...common,
    decision: 'approved',
    approvalReference: 'Directors, 1 December 2026',
    actor: w.approver.actor
  });
  return { versionId: draft.id, documentId: file.id };
}

const aiPolicy = (w: World, entityId: string | null = null) =>
  createPolicy({
    organisationId: w.org.id,
    entityId,
    title: 'AI use policy',
    kind: 'ai_use',
    ownerId: w.lead.id,
    actor: w.lead.actor
  });

const confirm = (
  w: World,
  policyId: string,
  versionId: string,
  who: World['lead']
) =>
  acknowledgePolicy({
    policyId,
    versionId,
    organisationId: w.org.id,
    userId: who.id,
    actor: who.actor
  });

describe('starting the AI use policy', () => {
  it('attaches a readable Word outline without choosing it as the text', async () => {
    const w = await world();
    const policy = await aiPolicy(w);
    const [file] = await db
      .select()
      .from(documents)
      .where(eq(documents.subjectId, policy.id));
    assert.ok(contentMatchesType(file.contentType, file.content));
    const read = textFrom(file.contentType, file.content);
    assert.ok(read.ok);
    for (const heading of ['Data rules', 'Prohibited uses', 'Disclosure'])
      assert.ok(read.text.includes(heading), heading);
    const [version] = await db
      .select()
      .from(policyVersions)
      .where(eq(policyVersions.policyId, policy.id));
    assert.equal(version.documentId, null);
    await assert.rejects(
      submitVersion({
        versionId: version.id,
        organisationId: w.org.id,
        actor: w.lead.actor
      }),
      PolicyRefused
    );
  });

  it('refuses a second for the same people until the first is withdrawn', async () => {
    const w = await world();
    const first = await aiPolicy(w);
    await assert.rejects(aiPolicy(w), /already the AI use policy/);
    const other = await createPolicy({
      organisationId: w.org.id,
      entityId: null,
      title: 'Another',
      actor: w.lead.actor
    });
    const mark = () =>
      updatePolicy({
        id: other.id,
        organisationId: w.org.id,
        title: 'Another',
        kind: 'ai_use',
        actor: w.lead.actor
      });
    await assert.rejects(mark(), /already the AI use policy/);
    await withdrawPolicy({
      policyId: first.id,
      organisationId: w.org.id,
      reason: 'Replaced',
      actor: w.lead.actor
    });
    assert.equal((await mark()).kind, 'ai_use');
  });
});

describe('confirming the AI use policy', () => {
  it('finishes the step only when everybody it covers has confirmed', async () => {
    const w = await world();
    assert.equal((await step(w, 'ai-policy')).measure, 'not started');
    const policy = await aiPolicy(w);
    assert.deepEqual((await step(w, 'ai-policy')).button, {
      label: 'Go to the AI use policy',
      href: `/app/policies/${policy.id}`
    });
    const { versionId } = await inForce(w, policy.id, '1.0');
    await confirm(w, policy.id, versionId, w.lead);
    const partly = await step(w, 'ai-policy');
    assert.equal(partly.done, false);
    assert.match(partly.measure, /1 of 2 people confirmed/);
    await confirm(w, policy.id, versionId, w.approver);
    assert.equal((await step(w, 'ai-policy')).done, true);
  });

  it('does not count any other policy', async () => {
    const w = await world();
    const policy = await createPolicy({
      organisationId: w.org.id,
      entityId: null,
      title: 'Travel policy',
      actor: w.lead.actor
    });
    const { versionId } = await inForce(w, policy.id, '1.0');
    const found = await step(w, 'ai-policy');
    assert.equal(found.done, false);
    assert.equal(found.measure, 'not started');
    await assert.rejects(
      confirm(w, policy.id, versionId, w.lead),
      PolicyRefused
    );
  });

  it('asks a joiner, and everybody again for a new version, but nobody suspended', async () => {
    const w = await world();
    const policy = await aiPolicy(w);
    const one = await inForce(w, policy.id, '1.0');
    await confirm(w, policy.id, one.versionId, w.lead);
    await confirm(w, policy.id, one.versionId, w.approver);
    assert.deepEqual(await policiesToConfirm(w.org.id, w.lead.id), []);

    const joiner = await person(w.org.id, 'contributor');
    assert.equal((await policiesToConfirm(w.org.id, joiner.id)).length, 1);
    assert.equal((await step(w, 'ai-policy')).done, false);
    await db
      .update(memberships)
      .set({ isActive: false })
      .where(eq(memberships.id, joiner.membershipId));
    assert.equal((await step(w, 'ai-policy')).done, true);

    await draftVersion({
      policyId: policy.id,
      organisationId: w.org.id,
      label: '2.0',
      actor: w.lead.actor
    });
    await inForce(w, policy.id, '2.0');
    const [waiting] = await policiesToConfirm(w.org.id, w.lead.id);
    assert.equal(waiting.version, '2.0');
    await assert.rejects(
      confirm(w, policy.id, one.versionId, w.lead),
      /has replaced the one you were reading/
    );
  });

  it('records a confirmation once, in the audit trail', async () => {
    const w = await world();
    const policy = await aiPolicy(w);
    const { versionId } = await inForce(w, policy.id, '1.0');
    await confirm(w, policy.id, versionId, w.lead);
    await confirm(w, policy.id, versionId, w.lead);
    const events = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.organisationId, w.org.id),
          eq(auditEvents.action, 'policy.acknowledged')
        )
      );
    assert.equal(events.length, 1);
  });

  it('covers only those with a role over the entity it is for', async () => {
    const w = await world();
    const [other] = await db
      .insert(entities)
      .values({
        organisationId: w.org.id,
        name: 'Subsidiary',
        dataProtectionLawApplies: false
      })
      .returning();
    const outside = await person(w.org.id, 'contributor', other.id);
    const inside = await person(w.org.id, 'contributor', w.entity.id);
    const policy = await aiPolicy(w, w.entity.id);
    const { versionId, documentId } = await inForce(w, policy.id, '1.0');
    const [briefing] = await policyBriefings(w.org.id);
    assert.deepEqual(
      briefing.covered.map((p) => p.id).sort(),
      [w.lead.id, w.approver.id, inside.id].sort()
    );
    await assert.rejects(
      confirm(w, policy.id, versionId, outside),
      /does not cover you/
    );
    assert.equal(await isTextToFollow(w.org.id, documentId, inside.id), true);
    assert.equal(await isTextToFollow(w.org.id, documentId, outside.id), false);
  });

  it('lets somebody covered read the text in force, and no other file of it', async () => {
    const w = await world();
    const reader = await person(w.org.id, 'contributor');
    const policy = await aiPolicy(w);
    const { documentId } = await inForce(w, policy.id, '1.0');
    const files = await db
      .select({ id: documents.id })
      .from(documents)
      .where(eq(documents.subjectId, policy.id));
    assert.equal(files.length, 2);
    for (const { id } of files)
      assert.equal(
        await isTextToFollow(w.org.id, id, reader.id),
        id === documentId
      );
  });

  it('is kept by the database as it was made', async () => {
    const w = await world();
    const policy = await aiPolicy(w);
    const { versionId } = await inForce(w, policy.id, '1.0');
    await confirm(w, policy.id, versionId, w.lead);
    const [made] = await db
      .select()
      .from(policyAcknowledgements)
      .where(eq(policyAcknowledgements.versionId, versionId));
    await assert.rejects(
      db
        .update(policyAcknowledgements)
        .set({ acknowledgedAt: new Date(0) })
        .where(eq(policyAcknowledgements.id, made.id))
    );
    // Deleting the account keeps the record and who it was.
    await db
      .update(policyAcknowledgements)
      .set({ userId: null })
      .where(eq(policyAcknowledgements.id, made.id));
    const [kept] = await db
      .select()
      .from(policyAcknowledgements)
      .where(eq(policyAcknowledgements.id, made.id));
    assert.equal(kept.userLabel, w.lead.actor.actorLabel);
  });
});

describe('the AI literacy note', () => {
  it('shows on the policy step only with people in the EU', async () => {
    const eu = await world();
    await approvedCheck(eu, ['eu']);
    assert.equal((await step(eu, 'ai-policy')).note, AI_LITERACY_NOTE);
    const us = await world();
    await approvedCheck(us, ['us']);
    assert.equal((await obligationsCheck(us.org.id)).inEu, false);
    assert.equal((await step(us, 'ai-policy')).note, undefined);
  });
});

describe('one AI use policy for the same people', () => {
  it('refuses one for an entity beside one for every entity, either way round', async () => {
    const wide = await world();
    await aiPolicy(wide);
    await assert.rejects(
      aiPolicy(wide, wide.entity.id),
      /already the AI use policy/
    );
    const narrow = await world();
    await aiPolicy(narrow, narrow.entity.id);
    await assert.rejects(aiPolicy(narrow), /already the AI use policy/);
  });

  it('allows one for each entity, and offers only the entities without', async () => {
    const w = await world();
    const other = await secondEntity(w);
    const before = await aiUsePolicyGaps(w.org.id);
    assert.equal(before.everyEntity, true);
    assert.equal(before.entities.length, 2);
    await aiPolicy(w, w.entity.id);
    assert.deepEqual(await aiUsePolicyGaps(w.org.id), {
      everyEntity: false,
      entities: [{ id: other.id, name: other.name }]
    });
    await aiPolicy(w, other.id);
    assert.deepEqual((await aiUsePolicyGaps(w.org.id)).entities, []);
  });
});

describe('who the policy step waits for', () => {
  it("never waits for a trial's simulated colleagues", async () => {
    const w = await world();
    const colleague = await person(w.org.id, 'approver');
    await db
      .update(users)
      .set({ simulated: true, email: `${colleague.id}@simulated.invalid` })
      .where(eq(users.id, colleague.id));
    const policy = await aiPolicy(w);
    const { versionId } = await inForce(w, policy.id, '1.0');
    await confirm(w, policy.id, versionId, w.lead);
    await confirm(w, policy.id, versionId, w.approver);
    assert.equal((await step(w, 'ai-policy')).done, true);
  });

  it('stays open while somebody has no AI use policy, and offers to start theirs', async () => {
    const w = await world();
    const other = await secondEntity(w);
    await person(w.org.id, 'contributor', other.id);
    const policy = await aiPolicy(w, w.entity.id);
    const { versionId } = await inForce(w, policy.id, '1.0');
    await confirm(w, policy.id, versionId, w.lead);
    await confirm(w, policy.id, versionId, w.approver);
    const found = await step(w, 'ai-policy');
    assert.equal(found.done, false);
    assert.match(
      found.measure,
      /2 of 2 people confirmed; 1 person not covered/
    );
    assert.equal(found.button.label, 'Start the AI use policy');
  });

  it('says when a policy brought in as in force has no version approved here', async () => {
    const w = await world();
    const [imported] = await db
      .insert(policies)
      .values({
        organisationId: w.org.id,
        reference: 'POL-IMPORTED',
        title: 'AI policy',
        kind: 'ai_use',
        status: 'in_force'
      })
      .returning();
    const found = await step(w, 'ai-policy');
    assert.equal(found.done, false);
    assert.match(found.measure, /no version of it is approved here/);
    assert.deepEqual(found.button, {
      label: 'Go to the AI use policy',
      href: `/app/policies/${imported.id}`
    });
  });
});

describe('what the two steps offer each person', () => {
  it('offers to start the policy only to somebody who may write one', async () => {
    const w = await world();
    for (const role of ['auditor', 'approver', 'contributor'] as const)
      assert.match(
        (await step(w, 'ai-policy', viewing(role))).ask ?? '',
        /cannot start this/,
        role
      );
    assert.equal(
      (await step(w, 'ai-policy', viewing('ai_governance_lead'))).ask,
      undefined
    );
    assert.equal(
      (
        await step(
          w,
          'ai-policy',
          viewing('ai_governance', { entityId: w.entity.id })
        )
      ).ask,
      undefined,
      'for their own entity'
    );
  });

  it('opens the policy to a contributor only once it asks them to confirm', async () => {
    const w = await world();
    const reader = await person(w.org.id, 'contributor');
    const viewer = viewing('contributor', { userId: reader.id });
    const policy = await aiPolicy(w);
    assert.match(
      (await step(w, 'ai-policy', viewer)).ask ?? '',
      /cannot open this/
    );
    assert.equal(
      (await step(w, 'ai-policy', viewing('auditor'))).ask,
      undefined
    );
    await inForce(w, policy.id, '1.0');
    assert.equal((await step(w, 'ai-policy', viewer)).ask, undefined);
  });

  it('offers to start the check only to somebody who may in its entity', async () => {
    const w = await world();
    const other = await secondEntity(w);
    const elsewhere = viewing('ai_governance', { entityId: other.id });
    const here = viewing('ai_governance', { entityId: w.entity.id });
    assert.match(
      (await step(w, 'ai-obligations', elsewhere)).ask ?? '',
      /cannot start this/
    );
    assert.equal((await step(w, 'ai-obligations', here)).ask, undefined);
    await start(w);
    assert.match(
      (await step(w, 'ai-obligations', elsewhere)).ask ?? '',
      /cannot open this/
    );
  });
});

describe('two people starting the check at once', () => {
  it('puts both on the same check, with one template and one route', async () => {
    const w = await world();
    const ids = await Promise.all([start(w), start(w), start(w)]);
    assert.equal(new Set(ids).size, 1);
    const count = await db.execute(sql`
      select (select count(*)::int from template where organisation_id = ${w.org.id} and kind = 'ai_obligations') as templates,
             (select count(*)::int from workflow_definition where organisation_id = ${w.org.id} and template_kind = 'ai_obligations') as routes,
             (select count(*)::int from assessment where organisation_id = ${w.org.id}) as checks`);
    assert.deepEqual({ ...count[0] }, { templates: 1, routes: 1, checks: 1 });
  });
});
