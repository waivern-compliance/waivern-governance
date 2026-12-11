import assert from 'node:assert/strict';
import { createServer, type AddressInfo } from 'node:net';
import { after, describe, it } from 'node:test';
import { and, eq, inArray } from 'drizzle-orm';

import { db, sql as pg } from '@/db/client';
import {
  auditEvents,
  documents,
  dsrRecords,
  entities,
  organisations
} from '@/db/schema';
import { recordRequest } from '@/services/data-subject-requests';
import { addRecord, recordsFor } from '@/services/dsar-records';

import { EICAR, fakeClamd } from './fixtures/fake-clamd';
import { writeMsg } from './fixtures/msg';

/**
 * Emails as records for a subject access request (issue #117, decision 6):
 * each attachment a record of its own, scanned and read; a mailbox split
 * into its messages; a whole Outlook data file refused.
 */

const SYSTEM = {
  actorKind: 'system' as const,
  actorUserId: null,
  actorLabel: 'email records test'
};

after(() => pg.end());

async function world() {
  const [org] = await db
    .insert(organisations)
    .values({
      name: 'Email records',
      slug: `email-records-${crypto.randomUUID().slice(0, 8)}`
    })
    .returning();
  const [entity] = await db
    .insert(entities)
    .values({ organisationId: org.id, name: 'The Council', isDefault: true })
    .returning();
  const request = await recordRequest({
    organisationId: org.id,
    entityId: entity.id,
    rights: ['access'],
    channel: 'email',
    receivedAt: new Date(),
    description: 'Everything you hold about me',
    requesterName: 'Ms Jones',
    actor: SYSTEM
  });
  const add = (filename: string, contentType: string, content: Buffer) =>
    addRecord({
      organisationId: org.id,
      requestId: request.id,
      filename,
      contentType,
      content,
      actor: SYSTEM
    });
  return { org, request, add };
}

const crlf = (lines: string[]) => Buffer.from(lines.join('\r\n'), 'latin1');
const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64');

const NOTE =
  'File note: Mr Patel telephoned about the fence at number 4 on 3 May.\n';

function email(
  subject: string,
  attachments: Array<{ name: string; type: string; content: Buffer | string }>
) {
  return crlf([
    'From: Jane Jones <jane@example.org>',
    'To: Housing <housing@example.gov.uk>',
    'Cc: =?UTF-8?Q?Ren=C3=A9e_Dupont?= <renee@example.org>',
    'Date: Tue, 3 May 2026 10:15:00 +0100',
    `Subject: ${subject}`,
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary=b',
    '',
    '--b',
    'Content-Type: text/plain; charset=utf-8',
    '',
    'Please see the attached about my neighbour, Mr Patel.',
    ...attachments.flatMap((a) => [
      '--b',
      `Content-Type: ${a.type}; name="${a.name}"`,
      'Content-Disposition: attachment',
      'Content-Transfer-Encoding: base64',
      '',
      b64(a.content)
    ]),
    '--b--',
    ''
  ]);
}

async function auditOf(organisationId: string, action: string) {
  return db
    .select()
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.organisationId, organisationId),
        eq(auditEvents.action, action)
      )
    );
}

/** Point the service at a scanner for the length of `work`, as CLAMAV_HOST would. */
async function withScanner<T>(port: number, work: () => Promise<T>) {
  process.env.CLAMAV_HOST = '127.0.0.1';
  process.env.CLAMAV_PORT = String(port);
  try {
    return await work();
  } finally {
    delete process.env.CLAMAV_HOST;
    delete process.env.CLAMAV_PORT;
  }
}

describe('an email as a record', () => {
  it('reads its header fields and body, and makes each attachment a record of its own', async () => {
    const { org, request, add } = await world();
    const { records, skipped } = await add(
      'complaint.eml',
      'message/rfc822',
      email('The fence', [
        { name: 'note.txt', type: 'text/plain', content: NOTE },
        {
          name: 'archive.zip',
          type: 'application/zip',
          content: 'PK\u0003\u0004 not kept'
        }
      ])
    );
    assert.deepEqual(skipped, []);
    assert.equal(records.length, 3);
    const [parent, note, zip] = records;
    assert.equal(parent.parentRecordId, null);
    assert.equal(parent.contentType, 'message/rfc822');
    assert.equal(parent.textStatus, 'read');
    assert.match(
      parent.extractedText ?? '',
      /^From: Jane Jones <jane@example.org>\nTo: Housing <housing@example.gov.uk>\nCc: Renée Dupont <renee@example.org>\nDate: Tue, 3 May 2026 10:15:00 \+0100\nSubject: The fence\n\nPlease see the attached about my neighbour, Mr Patel\.\n\nAttachments:\n- note\.txt\n- archive\.zip$/
    );

    assert.equal(note.parentRecordId, parent.id);
    assert.equal(note.filename, 'note.txt');
    assert.equal(note.textStatus, 'read');
    assert.equal(note.extractedText, NOTE.trim());
    assert.ok(note.documentId, 'the attachment is stored as a document');
    const [stored] = await db
      .select()
      .from(documents)
      .where(eq(documents.id, note.documentId!));
    assert.equal(stored.content.toString(), NOTE);
    assert.equal(stored.subjectType, 'dsr_record');
    assert.equal(stored.subjectId, note.id);

    // A type the platform does not keep is listed, not stored.
    assert.equal(zip.parentRecordId, parent.id);
    assert.equal(zip.textStatus, 'unreadable');
    assert.equal(zip.documentId, null);
    assert.match(
      zip.unreadableReason ?? '',
      /not accepted.*It is in the original email/
    );

    const added = await auditOf(org.id, 'dsr_record.added');
    assert.equal(added.length, 3);
    const byRecord = new Map(
      added.map((e) => [(e.after as { record: string }).record, e.after])
    );
    assert.equal(
      (byRecord.get(note.id) as { parent: string }).parent,
      parent.id
    );
    assert.equal(
      (byRecord.get(parent.id) as { parent: string | null }).parent,
      null
    );
    for (const e of added)
      assert.ok(!JSON.stringify(e.after).includes('note.txt'));
    const unreadable = await auditOf(org.id, 'dsr_record.unreadable');
    assert.deepEqual(
      unreadable.map((e) => (e.after as { record: string }).record),
      [zip.id]
    );

    const listed = await recordsFor(org.id, request.id);
    assert.equal(listed.length, 3);
  });

  it('does not add an attachment already on the request again, and says so', async () => {
    const { add } = await world();
    await add('note.txt', 'text/plain', Buffer.from(NOTE));
    const { records, skipped } = await add(
      'complaint.eml',
      'message/rfc822',
      email('Again', [{ name: 'copy.txt', type: 'text/plain', content: NOTE }])
    );
    assert.equal(records.length, 1);
    assert.deepEqual(skipped, [
      'copy.txt is the same file as note.txt, already on this request, so it was not added again.'
    ]);
  });

  it('takes the type from the name when the browser does not say', async () => {
    const { add } = await world();
    const { records } = await add(
      'complaint.eml',
      'application/octet-stream',
      email('Untyped', [])
    );
    assert.equal(records[0].contentType, 'message/rfc822');
    assert.equal(records[0].textStatus, 'read');
  });

  it('refuses a file named .eml that is not an email', async () => {
    const { add } = await world();
    await assert.rejects(
      add('complaint.eml', '', Buffer.from('MZ\0\0 an executable')),
      /Its contents are not/
    );
  });
});

describe('scanning each attachment', () => {
  it('scans the email and every attachment', async () => {
    const { add } = await world();
    const clamd = await fakeClamd();
    try {
      const { records } = await withScanner(clamd.port, () =>
        add(
          'scanned.eml',
          'message/rfc822',
          email('Scanned', [
            { name: 'a.txt', type: 'text/plain', content: `${NOTE} a` },
            { name: 'b.txt', type: 'text/plain', content: `${NOTE} b` }
          ])
        )
      );
      assert.equal(clamd.scans, 3);
      const [parent] = await db
        .select()
        .from(documents)
        .where(eq(documents.id, records[1].documentId!));
      assert.equal(parent.scannerVersion, 'ClamAV 1.4.1/27450');
    } finally {
      await clamd.close();
    }
  });

  it('refuses the whole email when an attachment is infected, keeping nothing', async () => {
    // Encoded in the email, so the marker is seen only in the attachment.
    const { org, request, add } = await world();
    const clamd = await fakeClamd();
    try {
      await assert.rejects(
        withScanner(clamd.port, () =>
          add(
            'infected.eml',
            'message/rfc822',
            email('Infected', [
              { name: 'clean.txt', type: 'text/plain', content: NOTE },
              { name: 'eicar.txt', type: 'text/plain', content: EICAR }
            ])
          )
        ),
        /eicar\.txt, attached to it, was refused, so nothing from this file has been added\. The virus scanner found Eicar-Test-Signature/
      );
    } finally {
      await clamd.close();
    }
    assert.deepEqual(
      await db
        .select()
        .from(dsrRecords)
        .where(eq(dsrRecords.requestId, request.id)),
      []
    );
    const refused = await auditOf(org.id, 'document.refused_infected');
    assert.equal(refused.length, 1);
    assert.equal(refused[0].subjectId, request.id);
  });

  it('refuses rather than keeps unchecked when the scanner cannot be reached', async () => {
    const { request, add } = await world();
    const probe = createServer();
    await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
    const port = (probe.address() as AddressInfo).port;
    await new Promise<void>((resolve) => probe.close(() => resolve()));
    await assert.rejects(
      withScanner(port, () =>
        add('a.eml', 'message/rfc822', email('Unscanned', []))
      ),
      /could not be checked for viruses/
    );
    assert.deepEqual(
      await db
        .select()
        .from(dsrRecords)
        .where(eq(dsrRecords.requestId, request.id)),
      []
    );
  });
});

describe('a mailbox', () => {
  it('becomes one record per message, each with its attachments', async () => {
    const { add } = await world();
    const mbox = Buffer.from(
      [
        'From jane@example.org Tue May  3 10:15:00 2026',
        email('First', [
          { name: 'n.txt', type: 'text/plain', content: NOTE }
        ]).toString('latin1'),
        '',
        'From bob@example.org Wed May  4 09:00:00 2026',
        'From: Bob <bob@example.org>',
        'Subject: Second',
        '',
        'The second message, about the same neighbour and the fence.',
        '>From the escaped line.',
        ''
      ].join('\n'),
      'latin1'
    );
    const { records } = await add('Inbox.mbox', '', mbox);
    assert.deepEqual(
      records.map((r) => [r.filename, r.parentRecordId ? 'child' : 'top']),
      [
        ['Inbox 1.eml', 'top'],
        ['n.txt', 'child'],
        ['Inbox 2.eml', 'top']
      ]
    );
    assert.equal(records[1].parentRecordId, records[0].id);
    assert.match(
      records[2].extractedText ?? '',
      /^From: Bob <bob@example.org>\nSubject: Second/
    );
    assert.match(records[2].extractedText ?? '', /\nFrom the escaped line\.$/);

    // The same mailbox again adds nothing.
    await assert.rejects(
      add('Inbox.mbox', '', mbox),
      /same file as Inbox\.mbox|already on this request/
    );
  });

  it('refuses the whole mailbox when a message in it cannot be kept, rather than lose it', async () => {
    const { request, add } = await world();
    const mbox = Buffer.from(
      [
        'From jane@example.org Tue May  3 10:15:00 2026',
        'From: Jane <jane@example.org>',
        'Subject: Fine',
        '',
        'A message that is fine.',
        '',
        'From bob@example.org Wed May  4 09:00:00 2026',
        'X-Mailer: something odd',
        '',
        'A message with no header fields an email has.',
        ''
      ].join('\n'),
      'latin1'
    );
    await assert.rejects(
      add('Inbox.mbox', '', mbox),
      /Message 2 in this mailbox could not be taken out as an email/
    );
    assert.deepEqual(await recordsFor(request.organisationId, request.id), []);
  });

  it('adds an upload after every record already on the request', async () => {
    const { add } = await world();
    const { records } = await add(
      'first.eml',
      '',
      email('First', [{ name: 'n.txt', type: 'text/plain', content: NOTE }])
    );
    // As if the last upload's records ran ahead of the clock, as a large
    // mailbox's do.
    const ahead = new Date(Date.now() + 60_000);
    await db
      .update(dsrRecords)
      .set({ createdAt: ahead })
      .where(eq(dsrRecords.id, records[1].id));
    const { records: next } = await add(
      'later.txt',
      'text/plain',
      Buffer.from('A later file note about the fence.\n')
    );
    assert.ok(next[0].createdAt.getTime() > ahead.getTime());
  });
});

describe('an Outlook message', () => {
  it('reads it, with a nested message and its attachment as records beneath it', async () => {
    const { add } = await world();
    const msg = writeMsg({
      subject: 'Fence',
      body: 'About Mr Patel and the fence at number 4, as discussed.',
      senderName: 'Jane Jones',
      senderSmtp: 'jane@example.org',
      recipients: [{ name: 'Housing', smtp: 'housing@example.gov.uk' }],
      attachments: [
        {
          filename: 'Earlier message',
          message: {
            subject: 'Earlier message',
            body: 'The earlier message, from Mr Patel, about the fence.',
            senderName: 'Mr Patel',
            attachments: [
              {
                filename: 'plan.txt',
                data: Buffer.from(NOTE),
                mime: 'text/plain'
              }
            ]
          }
        },
        { filename: 'on the shared drive', method: 4 }
      ]
    }).bytes;
    const { records } = await add('Fence.msg', '', msg);
    assert.equal(records.length, 3);
    const [outer, nested, plan] = records;
    assert.equal(outer.contentType, 'application/vnd.ms-outlook');
    assert.match(
      outer.extractedText ?? '',
      /^From: Jane Jones <jane@example.org>\nTo: Housing/
    );
    assert.match(
      outer.textNote ?? '',
      /on the shared drive could not be taken out of it: It is a link/
    );

    assert.equal(nested.parentRecordId, outer.id);
    assert.equal(nested.filename, 'Earlier message.txt');
    assert.equal(nested.contentType, 'text/plain');
    assert.match(
      nested.extractedText ?? '',
      /^From: Mr Patel\nSubject: Earlier message\n\nThe earlier message/
    );
    assert.match(nested.textNote ?? '', /attached inside an Outlook message/);
    assert.ok(nested.documentId);

    assert.equal(plan.parentRecordId, nested.id);
    assert.equal(plan.extractedText, NOTE.trim());
  });

  it('refuses a whole Outlook data file, saying how to export messages', async () => {
    const { request, add } = await world();
    const pst = Buffer.concat([Buffer.from('!BDN'), Buffer.alloc(512)]);
    for (const [name, type] of [
      ['mailbox.pst', 'application/vnd.ms-outlook-pst'],
      ['renamed.msg', 'application/vnd.ms-outlook'],
      ['offline.ost', '']
    ])
      await assert.rejects(
        add(name, type, name === 'offline.ost' ? Buffer.from('x') : pst),
        /Outlook data file \(\.pst or \.ost\).*Export the messages/
      );
    assert.deepEqual(
      await db
        .select()
        .from(dsrRecords)
        .where(eq(dsrRecords.requestId, request.id)),
      []
    );
  });
});

describe('attachments and tenancy', () => {
  it("cannot hang a record from another request's record", async () => {
    const a = await world();
    const b = await world();
    const { records } = await b.add('b.eml', 'message/rfc822', email('B', []));
    await assert.rejects(
      db.insert(dsrRecords).values({
        organisationId: a.org.id,
        requestId: a.request.id,
        parentRecordId: records[0].id,
        filename: 'x.txt',
        contentType: 'text/plain',
        byteSize: 1,
        sha256: 'x',
        textStatus: 'unreadable',
        createdByLabel: 'test'
      }),
      (e: Error & { cause?: { message?: string } }) =>
        /dsr_record_parent_record_id_same_request/.test(
          `${e.message} ${e.cause?.message ?? ''}`
        )
    );
    const mine = await db
      .select({ id: dsrRecords.id })
      .from(dsrRecords)
      .where(inArray(dsrRecords.requestId, [a.request.id]));
    assert.deepEqual(mine, []);
  });
});
