import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { and, eq } from 'drizzle-orm';

import { db, sql as pg } from '@/db/client';
import { auditEvents, dsrRecords, entities, organisations } from '@/db/schema';
import { normalise, occurrences, proposals } from '@/lib/dsar/propagate';
import { recordRequest } from '@/services/data-subject-requests';
import { disclosureFor } from '@/services/dsar-disclosure';
import {
  carriedFrom,
  propagationFor,
  proposeAcrossRecords
} from '@/services/dsar-propagate';
import { rejectSuggestion, suggestionsFor } from '@/services/dsar-read';
import {
  addRecord,
  attestRecord,
  disposeRecord
} from '@/services/dsar-records';
import { addMention, addRedaction } from '@/services/dsar-redactions';
import { addThirdParty, decideThirdParty } from '@/services/dsar-third-parties';

const SYSTEM_ACTOR = {
  actorKind: 'system' as const,
  actorUserId: null,
  actorLabel: 'propagation test'
};
const DAY = 86_400_000;

after(async () => {
  await pg.end();
});

describe('finding decided text again', () => {
  it('ignores quoting marks, line breaks and capitals, and maps back to the words as they stand', () => {
    const original =
      'Thanks.\n\n> On Monday Mr Raj\n> Patel said the\n> NOISE was bad.\n';
    const found = occurrences(normalise(original), original, 'Mr Raj Patel');
    assert.equal(found.length, 1);
    assert.equal(
      original.slice(found[0].start, found[0].end),
      'Mr Raj\n> Patel'
    );
    const noise = occurrences(normalise(original), original, 'the noise');
    assert.equal(original.slice(noise[0].start, noise[0].end), 'the\n> NOISE');
  });

  it('matches whole words only, and nothing too short to be sure of', () => {
    const original = 'Annual report by Ann. Annabel was there. Ann';
    const found = occurrences(normalise(original), original, 'Ann');
    assert.deepEqual(
      found.map((f) => original.slice(f.start, f.end)),
      ['Ann', 'Ann']
    );
    assert.deepEqual(occurrences(normalise(original), original, 'An'), []);
  });

  it('proposes mentions as the person, skips what is decided or withheld, and flags what was redacted', () => {
    const a = 'Mr Patel called. Mr Patel again.';
    const b = 'Quoting: Mr Patel called. Also Ms Shah.';
    const c = 'Withheld note about Mr Patel.';
    const found = proposals({
      records: [
        { id: 'a', text: a, disposition: 'release' },
        { id: 'b', text: b, disposition: 'undecided' },
        { id: 'c', text: c, disposition: 'withhold' }
      ],
      sources: [
        {
          redactionId: 'r1',
          recordId: 'a',
          span: { start: 0, end: 8 },
          state: 'redact',
          thirdPartyId: null
        },
        {
          redactionId: 'm1',
          recordId: 'a',
          span: { start: 0, end: 8 },
          state: 'pending',
          thirdPartyId: 'patel'
        },
        // Disclosed text is not carried, unless it is a mention.
        {
          redactionId: 'r2',
          recordId: 'b',
          span: { start: 31, end: 38 },
          state: 'disclose',
          thirdPartyId: null
        }
      ],
      covered: new Map([['a', [{ start: 0, end: 8 }]]])
    });
    assert.deepEqual(
      found.map((p) => [
        p.recordId,
        p.start,
        p.sourceRedactionId,
        p.thirdPartyId,
        p.redacted
      ]),
      [
        ['a', 17, 'm1', 'patel', true],
        ['b', 9, 'm1', 'patel', true]
      ]
    );
  });
});

async function world() {
  const [org] = await db
    .insert(organisations)
    .values({
      name: 'Propagation',
      slug: `propagation-${crypto.randomUUID().slice(0, 8)}`
    })
    .returning();
  const [entity] = await db
    .insert(entities)
    .values({
      organisationId: org.id,
      name: 'The Council',
      isDefault: true,
      dataProtectionLaw: 'uk'
    })
    .returning();
  const request = await recordRequest({
    organisationId: org.id,
    entityId: entity.id,
    rights: ['access'],
    jurisdiction: 'uk',
    channel: 'email',
    receivedAt: new Date(Date.now() - 2 * DAY),
    description: 'Everything you hold about me',
    requesterName: 'Jane Jones',
    requesterContact: 'jane.jones@example.test',
    actor: SYSTEM_ACTOR
  });
  const add = async (filename: string, text: string) =>
    (
      await addRecord({
        organisationId: org.id,
        requestId: request.id,
        filename,
        contentType: 'text/plain',
        content: Buffer.from(text),
        actor: SYSTEM_ACTOR
      })
    ).records[0];
  const first = await add(
    'first.txt',
    'From: housing\nMr Patel at number 12 complained about Jane Jones.\nOur solicitor advised that the claim is weak.\n'
  );
  const reply = await add(
    'reply.txt',
    'Thanks, noted.\n\n> Mr Patel at number 12 complained about\n> Jane Jones.\n> Our solicitor advised that the claim\n> is weak.\n'
  );
  return { org, entity, request, first, reply };
}

const span = (text: string, needle: string) => {
  const start = text.indexOf(needle);
  return { start, end: start + needle.length };
};

describe('carrying decisions across records', () => {
  it('proposes a person and a redacted passage where a reply quotes them, and holds the disclosure until each is decided', async () => {
    const { org, request, first, reply } = await world();
    const firstText = first.extractedText!;
    const party = await addThirdParty({
      organisationId: org.id,
      requestId: request.id,
      label: 'Neighbour',
      actor: SYSTEM_ACTOR
    });
    await decideThirdParty({
      organisationId: org.id,
      thirdPartyId: party.id,
      capacity: 'private',
      para17: null,
      information: 'A complaint',
      consent: 'refused',
      consentNote: null,
      decision: 'redact',
      rationale: 'Refused consent; a private complaint.',
      actor: SYSTEM_ACTOR
    });
    await addMention({
      organisationId: org.id,
      recordId: first.id,
      thirdPartyId: party.id,
      ...span(firstText, 'Mr Patel'),
      special: false,
      actor: SYSTEM_ACTOR
    });
    await addRedaction({
      organisationId: org.id,
      recordId: first.id,
      ...span(firstText, 'Our solicitor advised that the claim is weak.'),
      reason: 'exemption:sch2_p19',
      rationale: 'Legal advice.',
      actor: SYSTEM_ACTOR
    });

    const before = await propagationFor(org.id, request.id);
    assert.equal(before.toPropose, 2);
    assert.deepEqual(
      before.inconsistent.map((i) => [i.recordId, i.places]),
      [[reply.id, 1]]
    );

    // Released with the reply attested, the inconsistency still holds it.
    for (const r of [first, reply]) {
      await disposeRecord({
        organisationId: org.id,
        recordId: r.id,
        disposition: 'release',
        actor: SYSTEM_ACTOR
      });
    }
    const blocked = await disclosureFor(org.id, request.id);
    assert.ok(
      blocked.blockers.some((b) => /appears in 1 place elsewhere/.test(b)),
      blocked.blockers.join(' ')
    );

    await attestRecord({
      organisationId: org.id,
      recordId: reply.id,
      actor: SYSTEM_ACTOR
    });
    const { proposed, records } = await proposeAcrossRecords({
      organisationId: org.id,
      requestId: request.id,
      actor: SYSTEM_ACTOR
    });
    assert.deepEqual({ proposed, records }, { proposed: 2, records: 1 });

    const carried = await suggestionsFor(db, [reply.id]);
    const replyText = reply.extractedText!;
    const patel = carried.find((s) => s.thirdPartyId === party.id)!;
    assert.equal(patel.origin, 'propagated');
    assert.equal(replyText.slice(patel.start, patel.end), 'Mr Patel');
    assert.equal(patel.personLabel, 'Neighbour');
    const advice = carried.find((s) => !s.thirdPartyId)!;
    assert.equal(advice.proposedReason, 'exemption:sch2_p19');
    assert.equal(
      replyText.slice(advice.start, advice.end),
      'Our solicitor advised that the claim\n> is weak.'
    );
    const from = await carriedFrom(org.id, [patel.sourceRedactionId!]);
    assert.equal(from.get(patel.sourceRedactionId!)?.filename, 'first.txt');

    // Something is now undecided on the reply, so its attestation went.
    const [replyNow] = await db
      .select()
      .from(dsrRecords)
      .where(eq(dsrRecords.id, reply.id));
    assert.equal(replyNow.attestedAt, null);

    // Proposed now, so nothing is inconsistent, and asking again adds nothing.
    assert.deepEqual(
      (await propagationFor(org.id, request.id)).inconsistent,
      []
    );
    assert.equal(
      (
        await proposeAcrossRecords({
          organisationId: org.id,
          requestId: request.id,
          actor: SYSTEM_ACTOR
        })
      ).proposed,
      0
    );

    // Taken up as the same person's mention, and rejected with a reason: both stay decided.
    await addMention({
      organisationId: org.id,
      recordId: reply.id,
      thirdPartyId: party.id,
      start: patel.start,
      end: patel.end,
      special: false,
      suggestionId: patel.id,
      actor: SYSTEM_ACTOR
    });
    await rejectSuggestion({
      organisationId: org.id,
      suggestionId: advice.id,
      rationale:
        'Released to the requester already, in the reply they received.',
      actor: SYSTEM_ACTOR
    });
    assert.equal((await propagationFor(org.id, request.id)).toPropose, 0);

    const [event] = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.organisationId, org.id),
          eq(auditEvents.action, 'dsr_suggestion.propagated')
        )
      );
    assert.ok(!JSON.stringify(event.after).includes('Patel'));
    assert.ok(!JSON.stringify(event.after).includes('solicitor'));
  });

  it('looks for nothing in a record left out of the disclosure', async () => {
    const { org, request, first, reply } = await world();
    await addRedaction({
      organisationId: org.id,
      recordId: first.id,
      ...span(
        first.extractedText!,
        'Our solicitor advised that the claim is weak.'
      ),
      reason: 'exemption:sch2_p19',
      rationale: 'Legal advice.',
      actor: SYSTEM_ACTOR
    });
    assert.equal((await propagationFor(org.id, request.id)).toPropose, 1);
    await disposeRecord({
      organisationId: org.id,
      recordId: reply.id,
      disposition: 'not_requester',
      rationale: 'An internal acknowledgement, not about the requester.',
      actor: SYSTEM_ACTOR
    });
    assert.equal((await propagationFor(org.id, request.id)).toPropose, 0);
  });
});
