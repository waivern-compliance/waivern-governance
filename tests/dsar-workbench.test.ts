import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { and, eq } from 'drizzle-orm';

import { db, sql as pg } from '@/db/client';
import {
  auditEvents,
  documents,
  dsrRecords,
  entities,
  organisations,
  users
} from '@/db/schema';
import { reasonsFor, thirdPartyReason } from '@/lib/dsar/reasons';
import { segments, stateOf, trimSpan } from '@/lib/dsar/spans';
import {
  recordRequest,
  recordRequestDecision
} from '@/services/data-subject-requests';
import {
  addRecord,
  attestRecord,
  disposeRecord,
  loadRecord,
  opensFor,
  recordOpened,
  recordsFor,
  unreadableCounts
} from '@/services/dsar-records';
import {
  addMention,
  addRedaction,
  confirmMentions,
  decideRedaction
} from '@/services/dsar-redactions';
import {
  addThirdParty,
  decideThirdParty,
  thirdPartiesFor
} from '@/services/dsar-third-parties';

const SYSTEM = {
  actorKind: 'system' as const,
  actorUserId: null,
  actorLabel: 'workbench test'
};
const DAY = 86_400_000;
const LETTER =
  'Dear Ms Jones,\nYour neighbour Mr Patel reported the noise on 3 May.\nOur solicitor advised that the claim is weak.\n';

after(() => pg.end());

async function world(
  opts: {
    jurisdiction?: 'uk' | 'eu' | 'uk_eu';
    foi?: boolean;
  } = {}
) {
  const [org] = await db
    .insert(organisations)
    .values({
      name: 'Workbench',
      slug: `workbench-${crypto.randomUUID().slice(0, 8)}`
    })
    .returning();
  const [entity] = await db
    .insert(entities)
    .values({
      organisationId: org.id,
      name: 'The Council',
      isDefault: true,
      dataProtectionLaw: opts.jurisdiction ?? 'uk',
      publicAuthority: Boolean(opts.foi),
      foiAct: opts.foi ? 'foia' : null
    })
    .returning();
  const request = await recordRequest({
    organisationId: org.id,
    entityId: entity.id,
    rights: ['access'],
    jurisdiction: opts.jurisdiction ?? 'uk',
    channel: 'email',
    receivedAt: new Date(Date.now() - 2 * DAY),
    description: 'Everything you hold about me',
    requesterName: 'Ms Jones',
    actor: SYSTEM
  });
  const {
    records: [record]
  } = await addRecord({
    organisationId: org.id,
    requestId: request.id,
    filename: 'letter.txt',
    contentType: 'text/plain',
    content: Buffer.from(LETTER),
    actor: SYSTEM
  });
  return { org, entity, request, record };
}

const span = (needle: string) => {
  const start = LETTER.indexOf(needle);
  return { start, end: start + needle.length };
};

describe('the reason list', () => {
  it('offers the UK exemptions and not the requester’s data under the UK GDPR', () => {
    const keys = reasonsFor({ regime: 'gdpr', jurisdiction: 'uk' }).map(
      (r) => r.key
    );
    assert.ok(keys.includes('exemption:sch2_p19'));
    assert.ok(keys.includes('exemption:sch4_p3'));
    assert.ok(keys.includes('not_requester'));
    assert.ok(!keys.includes('art15_4'));
    assert.equal(
      thirdPartyReason({ regime: 'gdpr', jurisdiction: 'uk' }).provision,
      'DPA 2018 Sch. 2 para 16'
    );
  });

  it('offers the generic EU list for EU and dual requests, and the Part 3 restrictions for Part 3', () => {
    for (const jurisdiction of ['eu', 'uk_eu'] as const)
      assert.deepEqual(
        reasonsFor({ regime: 'gdpr', jurisdiction }).map((r) => r.key),
        ['art15_4', 'member_state', 'not_requester']
      );
    const part3 = reasonsFor({ regime: 'dpa_part3', jurisdiction: 'uk' });
    assert.ok(part3.some((r) => r.key === 'p3:s45a'));
    assert.ok(part3.every((r) => !r.key.startsWith('exemption:')));
  });
});

describe('spans', () => {
  it('trims a selection and cuts the text at every boundary', () => {
    assert.deepEqual(trimSpan('  ab  ', { start: 0, end: 6 }), {
      start: 2,
      end: 4
    });
    assert.deepEqual(
      segments(10, [
        { id: 'a', start: 2, end: 5 },
        { id: 'b', start: 4, end: 8 }
      ]).map((s) => [s.start, s.end, s.ids.join('')]),
      [
        [0, 2, ''],
        [2, 4, 'a'],
        [4, 5, 'ab'],
        [5, 8, 'b'],
        [8, 10, '']
      ]
    );
  });

  it('holds a mention pending until it is confirmed after the decision about the person', () => {
    const decided = new Date('2026-12-01T10:00:00Z');
    const mention = { start: 0, end: 3, thirdPartyId: 'p' };
    const confirm = {
      outcome: 'redact' as const,
      start: null,
      end: null,
      reason: 'exemption:sch2_p16',
      decidedAt: new Date('2026-12-01T11:00:00Z')
    };
    assert.equal(
      stateOf(mention, [confirm], { decision: 'redact', decidedAt: decided })
        .state,
      'redact'
    );
    assert.equal(
      stateOf(mention, [confirm], {
        decision: 'disclose',
        decidedAt: new Date('2026-12-01T12:00:00Z')
      }).state,
      'pending'
    );
  });

  it('keeps a changed span when a later decision changes only the reason', () => {
    const at = (h: number) => new Date(`2026-12-01T${10 + h}:00:00Z`);
    const redaction = { start: 0, end: 5, thirdPartyId: null };
    const state = stateOf(
      redaction,
      [
        {
          outcome: 'redact',
          start: null,
          end: null,
          reason: 'a',
          decidedAt: at(0)
        },
        {
          outcome: 'changed',
          start: 0,
          end: 20,
          reason: 'a',
          decidedAt: at(1)
        },
        {
          outcome: 'changed',
          start: null,
          end: null,
          reason: 'b',
          decidedAt: at(2)
        }
      ],
      null
    );
    assert.deepEqual(state, {
      state: 'redact',
      span: { start: 0, end: 20 },
      reason: 'b'
    });
  });
});

describe('records', () => {
  it('stores the original, reads its text and audits the upload by hash only', async () => {
    const { org, request, record } = await world();
    assert.equal(record.textStatus, 'read');
    assert.equal(record.extractedText, LETTER.trimEnd());
    const [doc] = await db
      .select()
      .from(documents)
      .where(eq(documents.id, record.documentId!));
    assert.equal(doc.subjectType, 'dsr_record');
    const [event] = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.organisationId, org.id),
          eq(auditEvents.action, 'dsr_record.added')
        )
      );
    assert.equal(event.subjectId, request.id);
    assert.ok(!JSON.stringify(event.after).includes('letter.txt'));
    const attached = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.organisationId, org.id),
          eq(auditEvents.action, 'document.attached')
        )
      );
    assert.ok(attached.length > 0);
    for (const e of attached)
      assert.ok(!JSON.stringify(e.after).includes('letter.txt'));
    await assert.rejects(
      addRecord({
        organisationId: org.id,
        requestId: request.id,
        filename: 'copy.txt',
        contentType: 'text/plain',
        content: Buffer.from(LETTER),
        actor: SYSTEM
      }),
      /same file as letter\.txt/
    );
  });

  it('keeps an unreadable record and counts it by reason', async () => {
    const { org, request } = await world();
    const {
      records: [scan]
    } = await addRecord({
      organisationId: org.id,
      requestId: request.id,
      filename: 'scan.png',
      contentType: 'image/png',
      content: Buffer.from(
        '89504e470d0a1a0a0000000d4948445200000001000000010806000000',
        'hex'
      ),
      actor: SYSTEM
    });
    assert.equal(scan.textStatus, 'unreadable');
    assert.match(scan.unreadableReason ?? '', /image/);
    const counts = await unreadableCounts(org.id);
    assert.equal(counts.length, 1);
    assert.equal(counts[0].count, 1);
    await assert.rejects(
      disposeRecord({
        organisationId: org.id,
        recordId: scan.id,
        disposition: 'release',
        actor: SYSTEM
      }),
      /could not be read/
    );
  });

  it('notes each open, the first and the later ones', async () => {
    const { org, request, record } = await world();
    const [user] = await db
      .insert(users)
      .values({ email: `opener-${crypto.randomUUID()}@example.com` })
      .returning();
    for (let i = 0; i < 2; i += 1)
      await recordOpened({
        organisationId: org.id,
        requestId: request.id,
        subject: { kind: 'record', id: record.id },
        userId: user.id,
        actor: SYSTEM
      });
    const [open] = await opensFor(org.id, request.id);
    assert.equal(open.opens, 2);
    const events = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.organisationId, org.id),
          eq(auditEvents.action, 'dsr_record.opened')
        )
      );
    assert.deepEqual(
      events.map((e) => (e.after as { first: boolean }).first).sort(),
      [false, true]
    );
  });
});

describe('the workbench', () => {
  it('redacts a span with a reason and a rationale, and audits its hash and position, never the text', async () => {
    const { org, record } = await world();
    const advice = span('Our solicitor advised that the claim is weak.');
    await assert.rejects(
      addRedaction({
        organisationId: org.id,
        recordId: record.id,
        ...advice,
        reason: 'exemption:sch2_p19',
        rationale: ' ',
        actor: SYSTEM
      }),
      /Say why/
    );
    const redaction = await addRedaction({
      organisationId: org.id,
      recordId: record.id,
      ...advice,
      reason: 'exemption:sch2_p19',
      rationale: 'Legal advice to the council, privileged.',
      actor: SYSTEM
    });
    assert.equal(redaction.quotedText, LETTER.slice(advice.start, advice.end));
    const events = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.organisationId, org.id),
          eq(auditEvents.action, 'dsr_redaction.added')
        )
      );
    assert.equal(events.length, 1);
    assert.ok(!JSON.stringify(events[0].after).includes('solicitor'));
    const loaded = await loadRecord(org.id, record.id);
    assert.equal(loaded?.redactions[0].state, 'redact');
  });

  it('refuses a reason the request’s law does not offer, and Sch 3 para 5 without a current opinion', async () => {
    const { org, request, record } = await world({ jurisdiction: 'eu' });
    await assert.rejects(
      addRedaction({
        organisationId: org.id,
        recordId: record.id,
        ...span('3 May'),
        reason: 'exemption:sch2_p19',
        rationale: 'x',
        actor: SYSTEM
      }),
      /Choose the reason/
    );
    await assert.rejects(
      addRedaction({
        organisationId: org.id,
        recordId: record.id,
        ...span('3 May'),
        reason: 'member_state',
        rationale: 'x',
        actor: SYSTEM
      }),
      /Member State provision/
    );
    void request;

    const uk = await world();
    await assert.rejects(
      addRedaction({
        organisationId: uk.org.id,
        recordId: uk.record.id,
        ...span('3 May'),
        reason: 'exemption:sch3_p5',
        rationale: 'Distressing',
        actor: SYSTEM
      }),
      /health professional/
    );
    const opinion = await recordRequestDecision({
      organisationId: uk.org.id,
      requestId: uk.request.id,
      kind: 'health_opinion',
      detail: {
        professionalRole: 'GP',
        appropriate: 'responsible',
        givenOn: new Date(Date.now() - DAY).toISOString().slice(0, 10),
        testMet: true
      },
      rationale: 'Asked the GP',
      actor: SYSTEM
    });
    const ok = await addRedaction({
      organisationId: uk.org.id,
      recordId: uk.record.id,
      ...span('3 May'),
      reason: 'exemption:sch3_p5',
      detail: { opinionDecisionId: opinion.id },
      rationale: 'On the GP’s opinion',
      actor: SYSTEM
    });
    assert.ok(ok.id);
  });

  it('decides a person once and confirms each mention against it', async () => {
    const { org, request, record } = await world();
    const patel = await addThirdParty({
      organisationId: org.id,
      requestId: request.id,
      label: 'Neighbour',
      actor: SYSTEM
    });
    const mention = await addMention({
      organisationId: org.id,
      recordId: record.id,
      thirdPartyId: patel.id,
      ...span('Mr Patel'),
      special: false,
      actor: SYSTEM
    });
    await assert.rejects(
      confirmMentions({
        organisationId: org.id,
        recordId: record.id,
        thirdPartyId: patel.id,
        redactionIds: [mention.id],
        actor: SYSTEM
      }),
      /Decide about Neighbour first/
    );
    await decideThirdParty({
      organisationId: org.id,
      thirdPartyId: patel.id,
      capacity: 'private',
      para17: null,
      information: 'Reported a complaint about the requester',
      consent: 'refused',
      consentNote: 'Asked by letter on 1 December',
      decision: 'redact',
      rationale: 'Refused consent; source of a complaint (para 16(4)(a)).',
      actor: SYSTEM
    });
    await disposeRecord({
      organisationId: org.id,
      recordId: record.id,
      disposition: 'release',
      actor: SYSTEM
    });
    await assert.rejects(
      attestRecord({
        organisationId: org.id,
        recordId: record.id,
        actor: SYSTEM
      }),
      /1 redaction is still undecided/
    );
    await confirmMentions({
      organisationId: org.id,
      recordId: record.id,
      thirdPartyId: patel.id,
      redactionIds: [mention.id],
      actor: SYSTEM
    });
    await attestRecord({
      organisationId: org.id,
      recordId: record.id,
      actor: SYSTEM
    });
    let [summary] = await recordsFor(org.id, request.id);
    assert.equal(summary.redacted, 1);
    assert.ok(summary.attestedAt);

    // A changed decision about the person reopens every mention, and the
    // reviewer's statement with it.
    await decideThirdParty({
      organisationId: org.id,
      thirdPartyId: patel.id,
      capacity: 'private',
      para17: null,
      information: null,
      consent: 'given',
      consentNote: null,
      decision: 'disclose',
      rationale: 'Consented on 5 December.',
      actor: SYSTEM
    });
    [summary] = await recordsFor(org.id, request.id);
    assert.equal(summary.pending, 1);
    assert.equal(summary.attestedAt, null);
    const [party] = await thirdPartiesFor(org.id, request.id);
    assert.equal(party.toConfirm, 1);

    // Confirming twice decides once: a second decision would read as a change.
    const confirm = () =>
      confirmMentions({
        organisationId: org.id,
        recordId: record.id,
        thirdPartyId: patel.id,
        redactionIds: [mention.id],
        actor: SYSTEM
      });
    assert.equal(await confirm(), 1);
    assert.equal(await confirm(), 0);
    const loaded = await loadRecord(org.id, record.id);
    const confirmed = loaded!.redactions.find(
      (r) => r.redaction.id === mention.id
    )!;
    assert.equal(confirmed.state, 'disclose');
    assert.equal(confirmed.decisions.length, 2);
  });

  it('clears a statement that the output was checked by eye when the decision about a person changes', async () => {
    const { org, request, record } = await world();
    const person = await addThirdParty({
      organisationId: org.id,
      requestId: request.id,
      label: 'Neighbour',
      actor: SYSTEM
    });
    await addMention({
      organisationId: org.id,
      recordId: record.id,
      thirdPartyId: person.id,
      ...span('Mr Patel'),
      special: false,
      actor: SYSTEM
    });
    await db
      .update(dsrRecords)
      .set({
        checkedByEyeAt: new Date(),
        checkedByEyeByLabel: 'reviewer'
      })
      .where(eq(dsrRecords.id, record.id));
    await decideThirdParty({
      organisationId: org.id,
      thirdPartyId: person.id,
      capacity: 'private',
      para17: null,
      information: null,
      consent: 'refused',
      consentNote: null,
      decision: 'redact',
      rationale: 'Refused consent.',
      actor: SYSTEM
    });
    const [row] = await db
      .select()
      .from(dsrRecords)
      .where(eq(dsrRecords.id, record.id));
    assert.equal(row.checkedByEyeAt, null);
    assert.equal(row.checkedByEyeByLabel, null);
  });

  it('keeps every decision, needing reasons to disclose or change one', async () => {
    const { org, record } = await world();
    const r = await addRedaction({
      organisationId: org.id,
      recordId: record.id,
      ...span('3 May'),
      reason: 'not_requester',
      rationale: 'A date about the neighbour only',
      actor: SYSTEM
    });
    await assert.rejects(
      decideRedaction({
        organisationId: org.id,
        redactionId: r.id,
        outcome: 'disclose',
        actor: SYSTEM
      }),
      /disclosed after all/
    );
    await decideRedaction({
      organisationId: org.id,
      redactionId: r.id,
      outcome: 'disclose',
      rationale: 'It is the date of the complaint about her.',
      actor: SYSTEM
    });
    const loaded = await loadRecord(org.id, record.id);
    assert.equal(loaded?.redactions[0].decisions.length, 2);
    assert.equal(loaded?.redactions[0].state, 'disclose');

    // The third-party paragraph is decided once, about the person.
    await assert.rejects(
      decideRedaction({
        organisationId: org.id,
        redactionId: r.id,
        outcome: 'changed',
        reason: 'exemption:sch2_p16',
        rationale: 'It is about the neighbour.',
        actor: SYSTEM
      }),
      /add them to the third parties/
    );
  });

  it('withholds a whole record only with a provision and a reason, and s.24 only for an FOI authority with the decision recorded', async () => {
    const { org, request, record } = await world({ foi: true });
    await assert.rejects(
      disposeRecord({
        organisationId: org.id,
        recordId: record.id,
        disposition: 'withhold',
        rationale: 'Privileged',
        actor: SYSTEM
      }),
      /Choose the provision/
    );
    await disposeRecord({
      organisationId: org.id,
      recordId: record.id,
      disposition: 'withhold',
      reason: 'exemption:sch2_p19',
      rationale: 'Privileged advice in full',
      actor: SYSTEM
    });
    await assert.rejects(
      disposeRecord({
        organisationId: org.id,
        recordId: record.id,
        disposition: 'manual_unstructured',
        rationale: 'Paper file',
        actor: SYSTEM
      }),
      /Record the s\.24 decision/
    );
    await recordRequestDecision({
      organisationId: org.id,
      requestId: request.id,
      kind: 'manual_unstructured',
      outcome: 'partly',
      detail: { condition: 'no_description', confirmsHeld: true },
      rationale: 'Paper files not described',
      actor: SYSTEM
    });
    await disposeRecord({
      organisationId: org.id,
      recordId: record.id,
      disposition: 'manual_unstructured',
      rationale: 'Loose papers from the old office',
      actor: SYSTEM
    });
    const [row] = await db
      .select()
      .from(dsrRecords)
      .where(eq(dsrRecords.id, record.id));
    assert.equal(row.disposition, 'manual_unstructured');
  });
});
