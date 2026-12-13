import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { and, eq } from 'drizzle-orm';

import { db, sql as pg } from '@/db/client';
import {
  auditEvents,
  dataSubjectRequestDecisions,
  dataSubjectRequests,
  dataSubjectRequestScope,
  documents,
  dsrDisclosures,
  dsrReadRuns,
  dsrRecords,
  dsrSuggestionDecisions,
  dsrSuggestions,
  dsrThirdParties,
  entities,
  memberships,
  organisations,
  processingActivities,
  tasks,
  users
} from '@/db/schema';
import { textFrom } from '@/lib/documents/text';
import { applyCuts, marker, merged } from '@/lib/dsar/apply';
import { checkOutput, leaks } from '@/lib/dsar/leak-check';
import { coveringLetter, scheduleText } from '@/lib/dsar/letter';
import {
  encodable,
  fromWinAnsiRead,
  wrap,
  writePdf
} from '@/lib/dsar/pdf-writer';
import { reviewItems } from '@/lib/dsar/review';
import { drawSample, sampleSize } from '@/lib/dsar/sample';
import { supplementaryText, TO_COMPLETE } from '@/lib/dsar/supplementary';
import {
  recordRequest,
  respondToRequest
} from '@/services/data-subject-requests';
import { suggestionAcceptance, takenShare } from '@/services/dsar-acceptance';
import {
  approveDisclosure,
  checkDisclosureItem,
  disclosureFor,
  disclosureReview,
  inDisclosureUnderReview,
  releaseDisclosure,
  returnDisclosure,
  setDisclosureSignOff,
  submitDisclosure
} from '@/services/dsar-disclosure';
import { exemptionLog } from '@/services/dsar-exemption-log';
import { proposeAcrossRecords } from '@/services/dsar-propagate';
import { rejectSuggestion, suggestionsFor } from '@/services/dsar-read';
import {
  addRecord,
  addRecordOutput,
  attestRecord,
  checkRecordByEye,
  disposeRecord,
  recordOpened
} from '@/services/dsar-records';
import {
  addMention,
  addRedaction,
  confirmMentions,
  decideRedaction
} from '@/services/dsar-redactions';
import { addThirdParty, decideThirdParty } from '@/services/dsar-third-parties';
import { exportExemptionLog } from '@/services/exports';

const LETTER = `Dear Alex Example,

Following the complaint from your neighbour, Mrs Priya Shah of 14 Elm Road, our housing officer Tom Reed visited on 3 May 2026.
Our solicitor advised that the claim against you is weak and that we should settle for up to £2,000 – “quickly”.

Yours sincerely,
Jane Doe, Tenancy Manager`;

describe('the PDF writer', () => {
  it('writes text the platform reads back as it was written', () => {
    const pdf = writePdf({ title: 'Record 1', blocks: [{ text: LETTER }] });
    assert.equal(pdf.subarray(0, 8).toString('latin1'), '%PDF-1.4');
    const read = textFrom('application/pdf', pdf, { whole: true });
    assert.ok(read.ok);
    const text = fromWinAnsiRead(read.text);
    for (const line of LETTER.split('\n').filter(Boolean))
      for (const word of line.split(' '))
        assert.ok(text.includes(word), `missing ${word}`);
    assert.ok(text.includes('£2,000 – “quickly”'));
  });

  it('escapes what would end a string, and gives the same bytes for the same text', () => {
    const text = 'A (bracketed) back\\slash and ) a stray one';
    const pdf = writePdf({ title: 'T', blocks: [{ text }] });
    const read = textFrom('application/pdf', pdf, { whole: true });
    assert.ok(read.ok && read.text.includes(text));
    assert.deepEqual(pdf, writePdf({ title: 'T', blocks: [{ text }] }));
  });

  it('breaks long lines at spaces, and words longer than a line where it must', () => {
    const lines = wrap(`${'word '.repeat(30)}${'x'.repeat(100)}`, 20);
    assert.ok(lines.every((l) => l.length <= 20));
    assert.equal(lines.join('').replace(/ /g, '').length, 30 * 4 + 100);
  });

  it('says which text it cannot encode, rather than dropping characters', () => {
    assert.equal(encodable('Café – “quoted” £5 €3'), true);
    assert.equal(encodable('Zoë Ł'), false);
    assert.equal(encodable('日本'), false);
  });
});

describe('applying redactions', () => {
  it('replaces each span with a marker, without keeping its length', () => {
    const start = LETTER.indexOf('Mrs Priya Shah');
    const end = start + 'Mrs Priya Shah of 14 Elm Road'.length;
    const out = applyCuts(LETTER, [{ start, end, label: null }]);
    assert.ok(out.text.includes('your neighbour, [redacted], our'));
    assert.deepEqual(out.removed, ['Mrs Priya Shah of 14 Elm Road']);
  });

  it('merges overlapping spans, naming the reason only where they agree', () => {
    assert.deepEqual(
      merged([
        { start: 5, end: 10, label: 'A' },
        { start: 8, end: 12, label: 'A' },
        { start: 20, end: 25, label: 'A' },
        { start: 24, end: 30, label: 'B' }
      ]),
      [
        { start: 5, end: 12, label: 'A' },
        { start: 20, end: 30, label: null }
      ]
    );
    assert.equal(
      marker('DPA 2018 Sch. 2 para 19'),
      '[redacted - DPA 2018 Sch. 2 para 19]'
    );
    assert.equal(marker(null), '[redacted]');
  });
});

describe('the leak check', () => {
  it('finds a passage whatever its case, spacing or line break', () => {
    assert.equal(leaks('Visited by PRIYA   SHAH today', ['Priya Shah']), 1);
    assert.equal(leaks('visited by Pri-\nya Shah', ['Priya Shah']), 1);
    assert.equal(
      leaks('The claim against you is\nweak and', [
        'claim against you is weak'
      ]),
      1
    );
    assert.equal(leaks('it’s Tom’s', ["it's Tom's"]), 1);
  });

  it('does not count a short passage found inside a longer word', () => {
    assert.equal(leaks('See you tomorrow', ['Tom']), 0);
    assert.equal(leaks('Ask Tom, then', ['Tom']), 1);
  });

  it('passes a generated PDF with the passages removed, and fails one without', () => {
    const start = LETTER.indexOf('Mrs Priya Shah');
    const cut = { start, end: start + 14, label: null };
    const applied = applyCuts(LETTER, [cut]);
    const clean = writePdf({ title: 'R', blocks: [{ text: applied.text }] });
    assert.equal(
      checkOutput('application/pdf', clean, applied.removed).status,
      'passed'
    );
    const leaky = writePdf({ title: 'R', blocks: [{ text: LETTER }] });
    const result = checkOutput('application/pdf', leaky, applied.removed);
    assert.equal(result.status, 'failed');
    assert.equal(result.status === 'failed' && result.hits, 1);
  });

  it('cannot pass what it cannot read', () => {
    const png = Buffer.from('89504e470d0a1a0a', 'hex');
    assert.equal(checkOutput('image/png', png, ['x']).status, 'unreadable');
  });
});

describe('the sample', () => {
  it('takes a tenth, at least ten and at most fifty, and no more than there are', () => {
    assert.equal(sampleSize(0), 0);
    assert.equal(sampleSize(4), 4);
    assert.equal(sampleSize(60), 10);
    assert.equal(sampleSize(210), 21);
    assert.equal(sampleSize(2000), 50);
  });

  it('draws the same sample from the same seed, and another from another', () => {
    const pool = Array.from({ length: 300 }, (_, i) => ({
      id: `id-${String(i).padStart(3, '0')}`
    }));
    const a = drawSample('seed-1', pool).map((p) => p.id);
    assert.equal(a.length, 30);
    assert.deepEqual(
      a,
      drawSample('seed-1', [...pool].reverse()).map((p) => p.id)
    );
    assert.notDeepEqual(
      a,
      drawSample('seed-2', pool).map((p) => p.id)
    );
    assert.equal(new Set(a).size, 30);
  });
});

describe('what the approver sees', () => {
  const record = (id: string, disposition: string, by = 'u1') => ({
    id,
    disposition,
    disposedBy: by,
    checkedByEye: false
  });
  const redaction = (
    id: string,
    over: Partial<Parameters<typeof reviewItems>[0]['redactions'][number]> = {}
  ) => ({
    id,
    recordId: 'r1',
    state: 'redact' as const,
    origin: 'manual' as const,
    category: 'exemption' as const,
    thirdPartyId: null,
    changed: false,
    decidedBy: 'u1',
    schedule3: false,
    ...over
  });

  it('shows changed, special category, Schedule 3 and withheld in full, and samples the rest', () => {
    const out = reviewItems({
      seed: 's',
      approverUserId: 'approver',
      records: [
        record('r1', 'release'),
        record('r2', 'withhold'),
        { ...record('r3', 'release'), checkedByEye: true }
      ],
      redactions: [
        redaction('a', { changed: true }),
        redaction('b', { category: 'third_party_special', thirdPartyId: 't' }),
        redaction('c', { schedule3: true }),
        redaction('d'),
        redaction('e', { state: 'pending' }),
        redaction('f', { recordId: 'r2' })
      ]
    });
    assert.deepEqual(out.full.map((i) => `${i.id}:${i.why}`).sort(), [
      'a:changed',
      'b:special',
      'c:schedule3',
      'r2:withheld',
      'r3:checked_by_eye'
    ]);
    assert.deepEqual(out.sample.map((i) => i.id).sort(), ['d', 'r1']);
  });

  it("leaves the approver's own decisions out of the sample, and counts them", () => {
    const out = reviewItems({
      seed: 's',
      approverUserId: 'approver',
      records: [record('r1', 'release', 'approver')],
      redactions: [redaction('d', { decidedBy: 'approver' }), redaction('g')]
    });
    assert.deepEqual(
      out.sample.map((i) => i.id),
      ['g']
    );
    assert.equal(out.decisions, 3);
    assert.equal(out.theirs, 2);
  });

  it("samples the approver's own decisions where the handler signs off alone", () => {
    const out = reviewItems({
      seed: 's',
      approverUserId: 'approver',
      includeOwn: true,
      records: [record('r1', 'release', 'approver')],
      redactions: [redaction('d', { decidedBy: 'approver' }), redaction('g')]
    });
    assert.deepEqual(out.sample.map((i) => i.id).sort(), ['d', 'g', 'r1']);
    assert.equal(out.pool, 3);
    assert.equal(out.theirs, 2);
  });

  it('shows rejected suggestions about somebody else in full, and samples the rest', () => {
    const rejected = (
      id: string,
      category: 'third_party' | 'third_party_special' | 'exemption',
      recordId = 'r1'
    ) => ({ id, recordId, category, rejectedBy: 'u1' });
    const out = reviewItems({
      seed: 's',
      approverUserId: 'approver',
      records: [record('r1', 'release', 'approver'), record('r2', 'withhold')],
      redactions: [],
      rejected: [
        rejected('s1', 'third_party'),
        rejected('s2', 'third_party_special'),
        rejected('s3', 'exemption'),
        rejected('s4', 'third_party', 'r2')
      ]
    });
    assert.deepEqual(
      out.full
        .filter((i) => i.kind === 'suggestion')
        .map((i) => `${i.id}:${i.why}`),
      ['s1:against_suggestion', 's2:against_suggestion']
    );
    assert.deepEqual(
      out.sample.map((i) => i.id),
      ['s3']
    );
    assert.equal(out.decisions, 5);
  });
});

describe('the letter and the schedule', () => {
  const base = {
    requesterName: 'Alex Example',
    reference: 'DSR-2026-0001',
    receivedAt: new Date('2026-11-02T10:00:00Z'),
    entityName: 'Example Council',
    complainTo: 'the Information Commissioner',
    given: 2,
    withheld: 1,
    passages: 3,
    automated: [] as string[]
  };

  it('tells a UK requester they may complain to the organisation, the regulator and the courts', () => {
    const letter = coveringLetter({
      ...base,
      regime: 'gdpr',
      jurisdiction: 'uk'
    });
    assert.match(letter, /s\.164A/);
    assert.match(letter, /the Information Commissioner/);
    assert.match(letter, /Article 12\(4\)/);
    assert.match(letter, /2 November 2026/);
  });

  it('gives Part 3 its own rights', () => {
    const letter = coveringLetter({
      ...base,
      regime: 'dpa_part3',
      jurisdiction: 'uk'
    });
    assert.match(letter, /s\.51/);
    assert.match(letter, /s\.167/);
    assert.doesNotMatch(letter, /164A/);
  });

  it('encloses the supplementary information, and leaves automated decisions for a person to explain', () => {
    const plain = coveringLetter({
      ...base,
      regime: 'gdpr',
      jurisdiction: 'uk'
    });
    assert.match(plain, /how we use your personal data/);
    assert.ok(!plain.includes(TO_COMPLETE));
    const adm = coveringLetter({
      ...base,
      regime: 'gdpr',
      jurisdiction: 'uk',
      automated: ['Credit scoring']
    });
    assert.match(
      adm,
      /Credit scoring involves decisions made about you by automated means/
    );
    assert.ok(adm.includes(TO_COMPLETE));
  });

  it('sets out each activity where the data was found, with transfers and its rights', () => {
    const text = supplementaryText({
      reference: 'DSR-2026-0001',
      entityName: 'Example Council',
      regime: 'gdpr',
      jurisdiction: 'uk',
      complainTo: 'the Information Commissioner',
      activities: [
        {
          name: 'Council tax',
          purposes: ['Collecting council tax', 'Collecting council tax'],
          dataCategories: ['Contact details', 'Bank details'],
          recipients: [],
          retention: '',
          transfers: [{ country: 'India', mechanism: 'the UK IDTA' }],
          automatedDecisions: true
        }
      ]
    });
    assert.equal(text.match(/Collecting council tax/g)?.length, 1);
    assert.match(text, /Bank details/);
    assert.match(text, /Nobody outside our organisation/);
    assert.match(text, /How long we keep it: Not recorded/);
    assert.match(
      text,
      /Sent outside the UK:\n  - India, protected by the UK IDTA/
    );
    assert.match(text, /automated means: yes/);
    assert.match(text, /complain to the Information Commissioner/);
    assert.match(
      supplementaryText({
        reference: 'x',
        entityName: 'y',
        regime: 'gdpr',
        jurisdiction: 'uk',
        complainTo: 'z',
        activities: []
      }),
      /did not find your personal data in any of the activities/
    );
  });

  it('says records were reformatted, and leaves out a provision it must not give', () => {
    const text = scheduleText({
      reference: 'DSR-2026-0001',
      entityName: 'Example Council',
      records: [
        {
          number: 1,
          source: 'Housing case files',
          addedAt: new Date('2026-12-01T00:00:00Z'),
          outcome: {
            kind: 'redacted',
            passages: 2,
            provisions: ['DPA 2018 Sch. 2 para 16']
          },
          asText: false,
          checkedByEye: false,
          manual: false
        },
        {
          number: 2,
          source: null,
          addedAt: new Date('2026-12-01T00:00:00Z'),
          outcome: { kind: 'withheld', provision: null },
          asText: false,
          checkedByEye: false,
          manual: false
        }
      ]
    });
    assert.match(text, /reformatted/);
    assert.match(text, /Record 1 - found in Housing case files/);
    assert.match(text, /relying on DPA 2018 Sch\. 2 para 16/);
    assert.match(text, /Record 2.*\n {2}Not given\./);
  });
});

/* ------------------------------------------------- against the database */

after(() => pg.end());

const DAY = 86_400_000;
const TEXT =
  'Dear Ms Jones,\nYour neighbour Mr Patel reported the noise on 3 May.\nOur solicitor advised that the claim is weak.\nWe will write again soon.\n';
const at = (needle: string) => {
  const start = TEXT.indexOf(needle);
  return { start, end: start + needle.length };
};

async function person(label: string) {
  const [user] = await db
    .insert(users)
    .values({
      email: `${label}-${crypto.randomUUID().slice(0, 8)}@example.com`
    })
    .returning();
  return {
    user,
    actor: {
      actorKind: 'user' as const,
      actorUserId: user.id,
      actorLabel: user.email
    }
  };
}

/** A request with one record decided and attested by the handler, ready to submit. */
async function ready() {
  const [org] = await db
    .insert(organisations)
    .values({
      name: 'Disclosure',
      slug: `disclosure-${crypto.randomUUID().slice(0, 8)}`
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
  const handler = await person('handler');
  const approver = await person('approver');
  const request = await recordRequest({
    organisationId: org.id,
    entityId: entity.id,
    rights: ['access'],
    jurisdiction: 'uk',
    channel: 'email',
    receivedAt: new Date(Date.now() - 2 * DAY),
    description: 'Everything you hold about me',
    requesterName: 'Ms Jones',
    actor: handler.actor
  });
  const {
    records: [record]
  } = await addRecord({
    organisationId: org.id,
    requestId: request.id,
    filename: 'letter about Mr Patel.txt',
    contentType: 'text/plain',
    content: Buffer.from(TEXT),
    actor: handler.actor
  });
  await recordOpened({
    organisationId: org.id,
    requestId: request.id,
    subject: { kind: 'record', id: record.id },
    userId: handler.user.id,
    actor: handler.actor
  });
  const advice = await addRedaction({
    organisationId: org.id,
    recordId: record.id,
    ...at('Our solicitor advised that the claim is weak.'),
    reason: 'exemption:sch2_p19',
    rationale: 'Legal advice to the council, privileged.',
    actor: handler.actor
  });
  const neighbour = await addThirdParty({
    organisationId: org.id,
    requestId: request.id,
    label: 'Neighbour',
    actor: handler.actor
  });
  const mention = await addMention({
    organisationId: org.id,
    recordId: record.id,
    thirdPartyId: neighbour.id,
    ...at('Mr Patel'),
    special: false,
    actor: handler.actor
  });
  await decideThirdParty({
    organisationId: org.id,
    thirdPartyId: neighbour.id,
    capacity: 'private',
    para17: null,
    information: 'Reported a complaint',
    consent: 'refused',
    consentNote: null,
    decision: 'redact',
    rationale: 'Refused consent.',
    actor: handler.actor
  });
  await confirmMentions({
    organisationId: org.id,
    recordId: record.id,
    thirdPartyId: neighbour.id,
    redactionIds: [mention.id],
    actor: handler.actor
  });
  await disposeRecord({
    organisationId: org.id,
    recordId: record.id,
    disposition: 'release',
    actor: handler.actor
  });
  await attestRecord({
    organisationId: org.id,
    recordId: record.id,
    actor: handler.actor
  });
  const { letter } = await disclosureFor(org.id, request.id);
  return { org, entity, request, record, handler, approver, advice, letter };
}

async function checkEverything(
  w: Awaited<ReturnType<typeof ready>>,
  disclosureId: string
) {
  const review = await disclosureReview({
    organisationId: w.org.id,
    disclosureId,
    viewerUserId: w.approver.user.id
  });
  for (const item of [...review!.full, ...review!.sample])
    await checkDisclosureItem({
      organisationId: w.org.id,
      disclosureId,
      itemId: item.id,
      actor: w.approver.actor
    });
  return review!;
}

describe('submitting, approving and releasing a disclosure', () => {
  it('builds a pack that passes the leak check, and gives the approver a task', async () => {
    const w = await ready();
    assert.match(w.letter, /Dear Ms Jones/);
    const disclosure = await submitDisclosure({
      organisationId: w.org.id,
      requestId: w.request.id,
      letterText: w.letter,
      actor: w.handler.actor
    });
    assert.equal(disclosure.status, 'awaiting_approval');
    assert.equal(disclosure.version, 1);
    assert.ok(
      disclosure.leakCheck.outputs.every((o) => o.status === 'passed'),
      JSON.stringify(disclosure.leakCheck)
    );
    assert.deepEqual(disclosure.leakCheck.outputs.map((o) => o.name).sort(), [
      'covering-letter.pdf',
      'how-we-use-your-data.pdf',
      'records/record-01.pdf',
      'schedule.pdf'
    ]);
    const [pack] = await db
      .select()
      .from(documents)
      .where(eq(documents.id, disclosure.packDocumentId!));
    assert.equal(pack.contentType, 'application/zip');
    // The zip holds no trace of what was redacted, nor the record's filename.
    assert.ok(!pack.content.includes(Buffer.from('Patel')));
    const [task] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.subjectId, disclosure.id));
    assert.equal(task.type, 'dsr_disclosure_approval');
    assert.equal(task.assigneeRole, 'approver');
    assert.equal(
      await inDisclosureUnderReview(w.org.id, {
        subjectType: 'dsr_record',
        subjectId: w.record.id
      }),
      true
    );
  });

  it('refuses the submitter as approver, and an approval before every item is opened', async () => {
    const w = await ready();
    const disclosure = await submitDisclosure({
      organisationId: w.org.id,
      requestId: w.request.id,
      letterText: w.letter,
      actor: w.handler.actor
    });
    await assert.rejects(
      approveDisclosure({
        organisationId: w.org.id,
        disclosureId: disclosure.id,
        actor: w.handler.actor
      }),
      /somebody else must approve/
    );
    await assert.rejects(
      approveDisclosure({
        organisationId: w.org.id,
        disclosureId: disclosure.id,
        actor: w.approver.actor
      }),
      /not been opened yet/
    );
    const review = await checkEverything(w, disclosure.id);
    // Both redactions and the released record: a small pool, sampled whole.
    assert.equal(review.full.length, 0);
    assert.equal(review.sample.length, 3);
    assert.equal(review.theirs, 0);
    assert.equal(review.timings.length, 1);
    await approveDisclosure({
      organisationId: w.org.id,
      disclosureId: disclosure.id,
      note: 'Looked at all of it.',
      actor: w.approver.actor
    });
    const [after] = await db
      .select()
      .from(dsrDisclosures)
      .where(eq(dsrDisclosures.id, disclosure.id));
    assert.equal(after.status, 'approved');
    assert.equal(after.decidedBy, w.approver.user.id);
  });

  it('sets out the activities where the data was found, and holds the pack until automated decisions are explained', async () => {
    const w = await ready();
    const activity = async (
      name: string,
      status: 'found' | 'not_held',
      automatedDecisions: boolean
    ) => {
      const [a] = await db
        .insert(processingActivities)
        .values({
          organisationId: w.org.id,
          entityId: w.entity.id,
          reference: `ROPA-${crypto.randomUUID().slice(0, 6)}`,
          name,
          purposes: [`${name} purpose`],
          dataCategories: ['Contact details'],
          recipients: ['Debt collection agency'],
          retention: 'Six years after the account closes',
          automatedDecisions
        })
        .returning();
      await db.insert(dataSubjectRequestScope).values({
        organisationId: w.org.id,
        requestId: w.request.id,
        kind: 'activity',
        key: `activity:${a.id}`,
        processingActivityId: a.id,
        label: name,
        reason: 'customer',
        status
      });
    };
    await activity('Council tax', 'found', true);
    await activity('Parking permits', 'not_held', false);

    const { letter } = await disclosureFor(w.org.id, w.request.id);
    assert.match(letter, /Council tax involves decisions made about you/);
    await assert.rejects(
      submitDisclosure({
        organisationId: w.org.id,
        requestId: w.request.id,
        letterText: letter,
        actor: w.handler.actor
      }),
      /still has a passage to complete/
    );
    const finished = letter.replace(
      /\[To complete:[^\]]*\]/,
      'The band is set from the valuation list without anyone reviewing it.'
    );
    const disclosure = await submitDisclosure({
      organisationId: w.org.id,
      requestId: w.request.id,
      letterText: finished,
      actor: w.handler.actor
    });
    assert.ok(
      disclosure.leakCheck.outputs.some(
        (o) => o.name === 'how-we-use-your-data.pdf' && o.status === 'passed'
      )
    );
    assert.ok(disclosure.manifest.informationSha256);
  });

  it('releases: records the response and a decision for each provision relied on', async () => {
    const w = await ready();
    const disclosure = await submitDisclosure({
      organisationId: w.org.id,
      requestId: w.request.id,
      letterText: w.letter,
      actor: w.handler.actor
    });
    await checkEverything(w, disclosure.id);
    await approveDisclosure({
      organisationId: w.org.id,
      disclosureId: disclosure.id,
      actor: w.approver.actor
    });
    await releaseDisclosure({
      organisationId: w.org.id,
      disclosureId: disclosure.id,
      channel: 'email',
      actor: w.handler.actor
    });
    const [request] = await db
      .select()
      .from(dataSubjectRequests)
      .where(eq(dataSubjectRequests.id, w.request.id));
    assert.ok(request.respondedAt);
    assert.equal(request.status, 'responded');
    assert.equal(request.toldOfComplaintRight, true);
    const decisions = await db
      .select()
      .from(dataSubjectRequestDecisions)
      .where(eq(dataSubjectRequestDecisions.requestId, w.request.id));
    assert.deepEqual(
      decisions
        .filter((d) => d.kind === 'exemption')
        .map((d) => d.exemption)
        .sort(),
      ['sch2_p16', 'sch2_p19']
    );
    assert.ok(decisions.every((d) => d.outcome === 'partly'));

    // The exemption log: one row per provision, from what was approved,
    // with the third party's consent and never the redacted text.
    const log = await exemptionLog(w.org.id, null);
    assert.deepEqual(
      log.map((r) => [r.provision, r.passages, r.records, r.thirdParties]),
      [
        ['DPA 2018 Sch. 2 para 16', 1, 1, 1],
        ['DPA 2018 Sch. 2 para 19', 1, 1, 0]
      ]
    );
    const p16 = log[0];
    assert.deepEqual(p16.consent, { refused: 1 });
    assert.deepEqual(p16.rationales, ['Refused consent.']);
    assert.deepEqual(p16.decidedBy, [w.handler.actor.actorLabel]);
    assert.equal(log[1].approvedBy, w.approver.actor.actorLabel);
    assert.deepEqual(log[1].rationales, [
      'Legal advice to the council, privileged.'
    ]);
    assert.equal(log[1].notTold, 0);
    assert.ok(!JSON.stringify(log).includes('Patel'));
    assert.ok(!JSON.stringify(log).includes('solicitor advised'));
    assert.deepEqual(await exemptionLog(w.org.id, []), []);
    const csv = await exportExemptionLog(w.org.id, null);
    assert.equal(csv.rows.length, 2);
    assert.equal(csv.rows[0][11], '1 refused');

    // What changes after release does not rewrite what was relied on.
    await db
      .update(dsrThirdParties)
      .set({ consent: 'given', rationale: 'Consent given later.' })
      .where(eq(dsrThirdParties.requestId, w.request.id));
    await db
      .update(dsrRecords)
      .set({ dispositionRationale: 'Changed afterwards.' })
      .where(eq(dsrRecords.requestId, w.request.id));
    const later = await exemptionLog(w.org.id, null);
    assert.deepEqual(later[0].consent, { refused: 1 });
    assert.deepEqual(later[0].rationales, ['Refused consent.']);
    assert.deepEqual(
      later.map((r) => r.rationales),
      log.map((r) => r.rationales)
    );

    // Nothing redacted, nor the record's filename, reached the audit trail.
    const events = await db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.organisationId, w.org.id));
    const actions = new Set(events.map((e) => e.action));
    for (const a of [
      'dsr_disclosure.submitted',
      'dsr_disclosure.leak_checked',
      'dsr_disclosure.item_checked',
      'dsr_disclosure.approved',
      'dsr_disclosure.released'
    ])
      assert.ok(actions.has(a), a);
    const trail = JSON.stringify(events.map((e) => [e.before, e.after]));
    assert.ok(!trail.includes('Patel'));
    assert.ok(!trail.includes('solicitor'));
  });

  it('refuses a pack where a passage redacted in one record is left in another', async () => {
    const w = await ready();
    const {
      records: [second]
    } = await addRecord({
      organisationId: w.org.id,
      requestId: w.request.id,
      filename: 'note.txt',
      contentType: 'text/plain',
      content: Buffer.from(
        'File note: Mr Patel telephoned again about the noise from next door.\n'
      ),
      actor: w.handler.actor
    });
    await disposeRecord({
      organisationId: w.org.id,
      recordId: second.id,
      disposition: 'release',
      actor: w.handler.actor
    });
    await attestRecord({
      organisationId: w.org.id,
      recordId: second.id,
      actor: w.handler.actor
    });
    const submit = () =>
      submitDisclosure({
        organisationId: w.org.id,
        requestId: w.request.id,
        letterText: w.letter,
        actor: w.handler.actor
      });
    // Found before anything is built: it appears with nothing decided about it.
    await assert.rejects(submit(), /appears in 1 place elsewhere/);

    // Proposed there and rejected, the words are still in the pack, and the
    // leak check still refuses it.
    await proposeAcrossRecords({
      organisationId: w.org.id,
      requestId: w.request.id,
      actor: w.handler.actor
    });
    const [carried] = await suggestionsFor(db, [second.id]);
    assert.equal(carried.origin, 'propagated');
    await rejectSuggestion({
      organisationId: w.org.id,
      suggestionId: carried.id,
      rationale: 'Thought to be fine here.',
      actor: w.handler.actor
    });
    await attestRecord({
      organisationId: w.org.id,
      recordId: second.id,
      actor: w.handler.actor
    });
    await assert.rejects(
      submit(),
      /Record 2 \(note\.txt\) still holds 1 redacted passage/
    );
  });

  it('refuses a release dated before the approval, and a plain response while a disclosure is with its approver', async () => {
    const w = await ready();
    const disclosure = await submitDisclosure({
      organisationId: w.org.id,
      requestId: w.request.id,
      letterText: w.letter,
      actor: w.handler.actor
    });
    await assert.rejects(
      respondToRequest({
        organisationId: w.org.id,
        requestId: w.request.id,
        outcome: 'complied',
        channel: 'email',
        summary: 'Sent everything.',
        toldOfComplaintRight: true,
        actor: w.handler.actor
      }),
      /with its approver or approved/
    );
    await checkEverything(w, disclosure.id);
    await approveDisclosure({
      organisationId: w.org.id,
      disclosureId: disclosure.id,
      actor: w.approver.actor
    });
    await assert.rejects(
      releaseDisclosure({
        organisationId: w.org.id,
        disclosureId: disclosure.id,
        releasedAt: new Date(Date.now() - DAY),
        channel: 'email',
        actor: w.handler.actor
      }),
      /before the disclosure was approved/
    );
  });

  it('refuses a pack whose letter names someone redacted, and records the failed check', async () => {
    const w = await ready();
    await assert.rejects(
      submitDisclosure({
        organisationId: w.org.id,
        requestId: w.request.id,
        letterText: `${w.letter}\n\nWe have asked Mr Patel for his consent.`,
        actor: w.handler.actor
      }),
      /leak check failed: covering letter still holds 1 redacted passage/
    );
    const failed = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.organisationId, w.org.id),
          eq(auditEvents.action, 'dsr_disclosure.leak_checked')
        )
      );
    assert.equal(failed.length, 1);
    assert.equal((failed[0].after as { failed: number }).failed, 1);
    assert.equal(
      (await disclosureFor(w.org.id, w.request.id)).versions.length,
      0
    );
  });

  it('no longer holds an approval once a decision changes, and a return lets it be submitted again', async () => {
    const w = await ready();
    const first = await submitDisclosure({
      organisationId: w.org.id,
      requestId: w.request.id,
      letterText: w.letter,
      actor: w.handler.actor
    });
    await checkEverything(w, first.id);
    await decideRedaction({
      organisationId: w.org.id,
      redactionId: w.advice.id,
      outcome: 'disclose',
      rationale: 'The advice was later shared with them.',
      actor: w.handler.actor
    });
    await assert.rejects(
      approveDisclosure({
        organisationId: w.org.id,
        disclosureId: first.id,
        actor: w.approver.actor
      }),
      /changed since it was submitted/
    );
    await returnDisclosure({
      organisationId: w.org.id,
      disclosureId: first.id,
      reason: 'The advice decision changed.',
      actor: w.approver.actor
    });
    await attestRecord({
      organisationId: w.org.id,
      recordId: w.record.id,
      actor: w.handler.actor
    });
    const second = await submitDisclosure({
      organisationId: w.org.id,
      requestId: w.request.id,
      letterText: w.letter,
      actor: w.handler.actor
    });
    assert.equal(second.version, 2);
    assert.notEqual(second.sampleSeed, first.sampleSeed);
    const review = await disclosureReview({
      organisationId: w.org.id,
      disclosureId: second.id,
      viewerUserId: w.approver.user.id
    });
    // The changed decision is now shown in full.
    assert.deepEqual(
      review!.full.map((i) => [i.id, i.why]),
      [[w.advice.id, 'changed']]
    );
  });
});

describe('where the handler signs off alone', () => {
  it('lets the handler approve their own disclosure, sampling their own decisions, and the log says so', async () => {
    const w = await ready();
    // The approval task is theirs, and a task goes only to a member.
    await db.insert(memberships).values({
      organisationId: w.org.id,
      userId: w.handler.user.id,
      isActive: true
    });
    await assert.rejects(
      setDisclosureSignOff({
        organisationId: w.org.id,
        requestId: w.request.id,
        signOff: 'handler',
        reason: '  ',
        actor: w.handler.actor
      }),
      /Say why/
    );
    await setDisclosureSignOff({
      organisationId: w.org.id,
      requestId: w.request.id,
      signOff: 'handler',
      reason: 'Nobody else works here.',
      actor: w.handler.actor
    });
    // They approve next, so one who may not approve cannot submit.
    await assert.rejects(
      submitDisclosure({
        organisationId: w.org.id,
        requestId: w.request.id,
        letterText: w.letter,
        actor: w.handler.actor
      }),
      /submitted by someone who may approve/
    );
    const [chosen] = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.organisationId, w.org.id),
          eq(auditEvents.action, 'dsr.sign_off_set')
        )
      );
    assert.deepEqual(chosen.after, {
      signOff: 'handler',
      reason: 'Nobody else works here.'
    });

    const disclosure = await submitDisclosure({
      organisationId: w.org.id,
      requestId: w.request.id,
      letterText: w.letter,
      submitterMayApprove: true,
      actor: w.handler.actor
    });
    const [task] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.subjectId, disclosure.id));
    assert.equal(task.assigneeUserId, w.handler.user.id);
    assert.equal(task.assigneeRole, null);

    // Every decision is the handler's, and all of them are sampled.
    const review = await disclosureReview({
      organisationId: w.org.id,
      disclosureId: disclosure.id,
      viewerUserId: w.handler.user.id
    });
    assert.equal(review!.sample.length, 3);
    assert.equal(review!.theirs, 3);
    await assert.rejects(
      approveDisclosure({
        organisationId: w.org.id,
        disclosureId: disclosure.id,
        actor: w.handler.actor
      }),
      /not been opened yet/
    );
    for (const item of [...review!.full, ...review!.sample])
      await checkDisclosureItem({
        organisationId: w.org.id,
        disclosureId: disclosure.id,
        itemId: item.id,
        actor: w.handler.actor
      });
    await approveDisclosure({
      organisationId: w.org.id,
      disclosureId: disclosure.id,
      actor: w.handler.actor
    });
    await releaseDisclosure({
      organisationId: w.org.id,
      disclosureId: disclosure.id,
      channel: 'email',
      actor: w.handler.actor
    });

    const log = await exemptionLog(w.org.id, null);
    assert.ok(log.length > 0);
    assert.ok(log.every((r) => r.selfApproved));
    const csv = await exportExemptionLog(w.org.id, null);
    const column = csv.columns.indexOf('Approved by a second person');
    assert.ok(csv.rows.every((r) => r[column] === 'no, by the handler alone'));
  });

  it('is a second person by default, and fixed once a disclosure is submitted', async () => {
    const w = await ready();
    assert.equal(w.request.disclosureSignOff, 'second_person');
    await assert.rejects(
      recordRequest({
        organisationId: w.org.id,
        entityId: w.entity.id,
        rights: ['access'],
        channel: 'email',
        receivedAt: new Date(),
        description: 'Everything',
        requesterName: 'Mr Brown',
        signOff: 'handler',
        actor: w.handler.actor
      }),
      /Say why/
    );
    await assert.rejects(
      setDisclosureSignOff({
        organisationId: w.org.id,
        requestId: w.request.id,
        signOff: 'second_person',
        reason: 'Nobody else works here.',
        actor: w.handler.actor
      }),
      /reason is given only where/
    );
    await submitDisclosure({
      organisationId: w.org.id,
      requestId: w.request.id,
      letterText: w.letter,
      actor: w.handler.actor
    });
    await assert.rejects(
      setDisclosureSignOff({
        organisationId: w.org.id,
        requestId: w.request.id,
        signOff: 'handler',
        reason: 'Nobody else works here.',
        actor: w.handler.actor
      }),
      /can no longer change/
    );
    // Nor directly: the database refuses it too.
    await assert.rejects(
      db
        .update(dataSubjectRequests)
        .set({ disclosureSignOff: 'handler', signOffReason: 'Bypassing.' })
        .where(eq(dataSubjectRequests.id, w.request.id))
    );
  });
});

describe('how suggestions are taken up', () => {
  it('counts taken and rejected by source and prompt version, for the entities handled', async () => {
    const w = await ready();
    const suggest = async (promptVersion: string, text: string) => {
      const [run] = await db
        .insert(dsrReadRuns)
        .values({
          organisationId: w.org.id,
          requestId: w.request.id,
          recordId: w.record.id,
          textSha256: w.record.textSha256!,
          model: 'test-model',
          promptVersion,
          requestedByLabel: w.handler.actor.actorLabel
        })
        .returning();
      const [suggestion] = await db
        .insert(dsrSuggestions)
        .values({
          organisationId: w.org.id,
          requestId: w.request.id,
          recordId: w.record.id,
          runId: run.id,
          origin: 'model',
          category: 'third_party',
          ...at(text),
          quotedText: text,
          quotedSha256: 'x',
          modelReason: 'Could identify someone.'
        })
        .returning();
      return suggestion;
    };
    const a = await suggest('v1', '3 May');
    await suggest('v1', 'Mr Patel');
    const b = await suggest('v2', '3 May');
    await rejectSuggestion({
      organisationId: w.org.id,
      suggestionId: a.id,
      rationale: 'The requester knows the date.',
      actor: w.handler.actor
    });
    await db.insert(dsrSuggestionDecisions).values({
      organisationId: w.org.id,
      suggestionId: b.id,
      outcome: 'taken',
      redactionId: w.advice.id,
      decidedByLabel: w.handler.actor.actorLabel
    });

    const rows = await suggestionAcceptance(w.org.id, null);
    assert.deepEqual(
      rows.map((r) => [r.promptVersion, r.suggested, r.taken, r.rejected]),
      [
        ['v2', 1, 1, 0],
        ['v1', 2, 0, 1]
      ]
    );
    assert.equal(takenShare(rows[1]), 0);
    assert.equal(takenShare({ taken: 0, rejected: 0 }), null);
    assert.deepEqual(await suggestionAcceptance(w.org.id, []), []);
    assert.equal(
      (await suggestionAcceptance(w.org.id, [crypto.randomUUID()])).length,
      0
    );
  });
});

describe('rejected suggestions', () => {
  it('are shown to the approver in full when about somebody else, and must be opened', async () => {
    const w = await ready();
    // A reading's suggestion, inserted as it stands: no model is needed to
    // show what the approver sees once it is rejected.
    const [run] = await db
      .insert(dsrReadRuns)
      .values({
        organisationId: w.org.id,
        requestId: w.request.id,
        recordId: w.record.id,
        textSha256: w.record.textSha256!,
        requestedByLabel: w.handler.actor.actorLabel
      })
      .returning();
    const [suggestion] = await db
      .insert(dsrSuggestions)
      .values({
        organisationId: w.org.id,
        requestId: w.request.id,
        recordId: w.record.id,
        runId: run.id,
        origin: 'model',
        category: 'third_party',
        ...at('3 May'),
        quotedText: '3 May',
        quotedSha256: 'x',
        modelReason: 'The date could identify who reported the noise.'
      })
      .returning();
    await rejectSuggestion({
      organisationId: w.org.id,
      suggestionId: suggestion.id,
      rationale: 'The requester already knows the date of the visit.',
      actor: w.handler.actor
    });
    const disclosure = await submitDisclosure({
      organisationId: w.org.id,
      requestId: w.request.id,
      letterText: w.letter,
      actor: w.handler.actor
    });
    const review = await disclosureReview({
      organisationId: w.org.id,
      disclosureId: disclosure.id,
      viewerUserId: w.approver.user.id
    });
    const item = review!.full.find((i) => i.id === suggestion.id);
    assert.ok(item, 'the rejected suggestion is in the set shown in full');
    assert.equal(item.why, 'against_suggestion');
    assert.equal(item.suggestion?.passage, '3 May');
    assert.equal(
      item.suggestion?.rationale,
      'The requester already knows the date of the visit.'
    );
    assert.equal(
      item.suggestion?.modelReason,
      'The date could identify who reported the noise.'
    );
    await checkDisclosureItem({
      organisationId: w.org.id,
      disclosureId: disclosure.id,
      itemId: suggestion.id,
      actor: w.approver.actor
    });
    const after = await disclosureReview({
      organisationId: w.org.id,
      disclosureId: disclosure.id,
      viewerUserId: w.approver.user.id
    });
    assert.equal(
      after!.full.find((i) => i.id === suggestion.id)?.checked,
      true
    );
  });

  it('are not shown as disclosed when a redaction removes them anyway', async () => {
    const w = await ready();
    const [run] = await db
      .insert(dsrReadRuns)
      .values({
        organisationId: w.org.id,
        requestId: w.request.id,
        recordId: w.record.id,
        textSha256: w.record.textSha256!,
        requestedByLabel: w.handler.actor.actorLabel
      })
      .returning();
    // Inside the solicitor's advice, which ready() redacts.
    const [suggestion] = await db
      .insert(dsrSuggestions)
      .values({
        organisationId: w.org.id,
        requestId: w.request.id,
        recordId: w.record.id,
        runId: run.id,
        origin: 'model',
        category: 'third_party',
        ...at('solicitor'),
        quotedText: 'solicitor',
        quotedSha256: 'x'
      })
      .returning();
    await rejectSuggestion({
      organisationId: w.org.id,
      suggestionId: suggestion.id,
      rationale: 'Redacted with the advice.',
      actor: w.handler.actor
    });
    const disclosure = await submitDisclosure({
      organisationId: w.org.id,
      requestId: w.request.id,
      letterText: w.letter,
      actor: w.handler.actor
    });
    const review = await disclosureReview({
      organisationId: w.org.id,
      disclosureId: disclosure.id,
      viewerUserId: w.approver.user.id
    });
    assert.ok(
      ![...review!.full, ...review!.sample].some((i) => i.id === suggestion.id)
    );
  });
});

describe('records redacted outside the platform', () => {
  it('releases an unreadable record only as an upload, checked by eye, shown in full', async () => {
    const w = await ready();
    const {
      records: [scan]
    } = await addRecord({
      organisationId: w.org.id,
      requestId: w.request.id,
      filename: 'scan.png',
      contentType: 'image/png',
      content: Buffer.concat([
        Buffer.from('89504e470d0a1a0a', 'hex'),
        Buffer.alloc(64)
      ]),
      actor: w.handler.actor
    });
    await assert.rejects(
      disposeRecord({
        organisationId: w.org.id,
        recordId: scan.id,
        disposition: 'release',
        actor: w.handler.actor
      }),
      /upload the result first/
    );
    await assert.rejects(
      addRecordOutput({
        organisationId: w.org.id,
        recordId: scan.id,
        filename: 'scan.docx',
        contentType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        content: Buffer.from('x'),
        actor: w.handler.actor
      }),
      /PDF or a plain text file/
    );
    const output = await addRecordOutput({
      organisationId: w.org.id,
      recordId: scan.id,
      filename: 'scan-redacted.txt',
      contentType: 'text/plain',
      content: Buffer.from(
        'A note about the requester, transcribed and redacted.'
      ),
      actor: w.handler.actor
    });
    assert.equal(output.readable, true);
    await disposeRecord({
      organisationId: w.org.id,
      recordId: scan.id,
      disposition: 'release',
      actor: w.handler.actor
    });
    await attestRecord({
      organisationId: w.org.id,
      recordId: scan.id,
      actor: w.handler.actor
    });
    // The leak check has nothing to search for, so a person must compare it.
    await assert.rejects(
      submitDisclosure({
        organisationId: w.org.id,
        requestId: w.request.id,
        letterText: w.letter,
        actor: w.handler.actor
      }),
      /compare it with the original/
    );
    await checkRecordByEye({
      organisationId: w.org.id,
      recordId: scan.id,
      actor: w.handler.actor
    });
    const disclosure = await submitDisclosure({
      organisationId: w.org.id,
      requestId: w.request.id,
      letterText: w.letter,
      actor: w.handler.actor
    });
    assert.ok(
      disclosure.leakCheck.outputs.some(
        (o) => o.recordId === scan.id && o.status === 'checked_by_eye'
      )
    );
    const review = await disclosureReview({
      organisationId: w.org.id,
      disclosureId: disclosure.id,
      viewerUserId: w.approver.user.id
    });
    assert.ok(
      review!.full.some((i) => i.id === scan.id && i.why === 'checked_by_eye')
    );
  });
});
