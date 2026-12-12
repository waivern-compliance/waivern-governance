import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { contentMatchesType } from '@/lib/documents/content-check';
import { CfbError, readCfb } from '@/lib/documents/email/cfb';
import {
  decodeEncodedWords,
  decodeQuotedPrintable,
  headerParameters
} from '@/lib/documents/email/charset';
import { isMbox, splitMbox } from '@/lib/documents/email/mbox';
import { EmailUnreadable } from '@/lib/documents/email/message';
import { parseEmail } from '@/lib/documents/email/mime';
import { isMsg, readMsg } from '@/lib/documents/email/msg';
import { emailText, textFrom } from '@/lib/documents/text';

import { writeCfb, writeMsg } from './fixtures/msg';

const crlf = (lines: string[]) => Buffer.from(lines.join('\r\n'), 'latin1');

const SIMPLE = crlf([
  'Received: from mail.example.com by mx.example.org',
  'From: =?UTF-8?B?Sm9zw6kgR2FyY8OtYQ==?= <jose@example.com>',
  'To: "Smith, Jane" <jane@example.org>,',
  '  Bob Jones <bob@example.org>',
  'Cc: =?iso-8859-1?Q?Ren=E9e_Dupont?= <renee@example.org>',
  'Date: Tue, 3 May 2026 10:15:00 +0100',
  'Subject: =?UTF-8?Q?Noise_from_next_door_=E2=80=93?=',
  ' =?UTF-8?Q?_again?=',
  'Content-Type: text/plain; charset=windows-1252',
  'Content-Transfer-Encoding: quoted-printable',
  '',
  'Dear Jane,=0D',
  'The neighbour at number 4 caf=E9 complained again on 3 May. This line is lo=',
  'ng and soft-wrapped.',
  ''
]);

describe('reading an email (MIME)', () => {
  it('reads the header fields that name people, decoding encoded words', () => {
    const email = parseEmail(SIMPLE);
    assert.equal(email.headers.from, 'José García <jose@example.com>');
    assert.equal(
      email.headers.to,
      '"Smith, Jane" <jane@example.org>, Bob Jones <bob@example.org>'
    );
    assert.equal(email.headers.cc, 'Renée Dupont <renee@example.org>');
    assert.equal(email.headers.date, 'Tue, 3 May 2026 10:15:00 +0100');
    assert.equal(email.headers.subject, 'Noise from next door – again');
  });

  it('decodes a quoted-printable body in its charset, joining soft line breaks', () => {
    const email = parseEmail(SIMPLE);
    assert.equal(email.body.length, 1);
    assert.match(email.body[0].text, /number 4 café complained/);
    assert.match(email.body[0].text, /is long and soft-wrapped/);
  });

  it('puts the header fields in the text to review, the same every time', () => {
    const text = emailText(parseEmail(SIMPLE));
    assert.match(text, /^From: José García <jose@example.com>\nTo: /);
    assert.match(text, /\nCc: Renée Dupont/);
    assert.match(text, /\nSubject: Noise from next door – again\n\nDear Jane/);
    assert.equal(emailText(parseEmail(SIMPLE)), text);
  });

  it('joins a multi-byte character split across two encoded words', () => {
    // "é" is C3 A9 in UTF-8; each byte in its own word.
    assert.equal(
      decodeEncodedWords('=?utf-8?Q?Ren=C3?= =?utf-8?Q?=A9e?= Dupont'),
      'Renée Dupont'
    );
    assert.equal(
      decodeEncodedWords('plain =?bogus?Q?x?= text'),
      'plain x text'
    );
  });

  it('reads 8-bit UTF-8 written straight into a header field', () => {
    const email = parseEmail(
      Buffer.concat([
        Buffer.from('From: '),
        Buffer.from('Zoë Brontë <zoe@example.com>', 'utf8'),
        Buffer.from('\r\nSubject: hi\r\n\r\nBody text that is long enough.\r\n')
      ])
    );
    assert.equal(email.headers.from, 'Zoë Brontë <zoe@example.com>');
  });

  it('prefers the plain version of a multipart/alternative and keeps the rest', () => {
    const email = parseEmail(
      crlf([
        'From: a@example.com',
        'Subject: Alternatives',
        'Content-Type: multipart/alternative; boundary="alt"',
        '',
        '--alt',
        'Content-Type: text/plain; charset=utf-8',
        '',
        'The plain version.',
        '--alt',
        'Content-Type: multipart/related; boundary=rel',
        '',
        '--rel',
        'Content-Type: text/html; charset=utf-8',
        '',
        '<p>The <b>HTML</b> version.</p>',
        '--rel',
        'Content-Type: image/png; name="logo.png"',
        'Content-Transfer-Encoding: base64',
        '',
        Buffer.from('89504e470d0a1a0a00', 'hex').toString('base64'),
        '--rel--',
        '--alt--',
        ''
      ])
    );
    assert.deepEqual(email.body, [{ html: false, text: 'The plain version.' }]);
    assert.deepEqual(
      email.attachments.map((a) => a.filename),
      ['logo.png']
    );
  });

  it('reads the HTML version when the plain one is empty', () => {
    const email = parseEmail(
      crlf([
        'From: a@example.com',
        'Subject: Empty plain',
        'Content-Type: multipart/alternative; boundary="alt"',
        '',
        '--alt',
        'Content-Type: text/plain; charset=utf-8',
        '',
        '  ',
        '--alt',
        'Content-Type: text/html; charset=utf-8',
        '',
        '<p>Only the HTML says it.</p>',
        '--alt--',
        ''
      ])
    );
    assert.deepEqual(email.body, [
      { html: true, text: '<p>Only the HTML says it.</p>' }
    ]);
  });

  it('decodes a filename written as raw UTF-8', () => {
    const email = parseEmail(
      Buffer.concat([
        Buffer.from(
          'From: a@example.com\r\nContent-Type: multipart/mixed; boundary=b\r\n\r\n--b\r\nContent-Type: text/plain\r\n\r\nSee attached.\r\n--b\r\nContent-Type: application/pdf\r\nContent-Disposition: attachment; filename="',
          'latin1'
        ),
        Buffer.from('résumé.pdf', 'utf8'),
        Buffer.from('"\r\n\r\n%PDF-1.4\r\n--b--\r\n', 'latin1')
      ])
    );
    assert.deepEqual(
      email.attachments.map((a) => a.filename),
      ['résumé.pdf']
    );
  });

  it('reads an HTML-only body as text', () => {
    const read = textFrom(
      'message/rfc822',
      crlf([
        'From: a@example.com',
        'Subject: HTML only',
        'Content-Type: text/html; charset=utf-8',
        'Content-Transfer-Encoding: base64',
        '',
        Buffer.from(
          '<html><style>p{color:red}</style><p>Mr Patel called about the fence.</p><p>Second paragraph.</p></html>'
        ).toString('base64'),
        ''
      ])
    );
    assert.ok(read.ok);
    assert.match(
      read.text,
      /Mr Patel called about the fence\.\nSecond paragraph\./
    );
    assert.doesNotMatch(read.text, /color:red|<p>/);
  });

  it('takes attachments out with their names, including RFC 2231 names', () => {
    const pdf = Buffer.from('%PDF-1.4 attached');
    const email = parseEmail(
      crlf([
        'From: a@example.com',
        'Subject: With attachments',
        'Content-Type: multipart/mixed; boundary=mix',
        '',
        'This is a multi-part message in MIME format.',
        '--mix',
        'Content-Type: text/plain',
        '',
        'See attached.',
        '--mix',
        'Content-Type: application/pdf',
        "Content-Disposition: attachment; filename*=UTF-8''Rapport%20s%C3%A9curit%C3%A9.pdf",
        'Content-Transfer-Encoding: base64',
        '',
        pdf.toString('base64'),
        '--mix',
        'Content-Type: text/plain; charset=utf-8',
        'Content-Disposition: attachment;',
        " filename*0*=utf-8''notes%20from%20;",
        ' filename*1="the visit.txt"',
        '',
        'Inline text that is an attachment.',
        '--mix',
        'Content-Type: message/rfc822',
        '',
        'From: inner@example.com',
        'Subject: The forwarded one',
        '',
        'The inner body.',
        '--mix--',
        'Epilogue, ignored.'
      ])
    );
    assert.deepEqual(email.body, [{ html: false, text: 'See attached.' }]);
    assert.deepEqual(
      email.attachments.map((a) => [
        a.filename,
        a.kind === 'file' ? a.contentType : a.kind
      ]),
      [
        ['Rapport sécurité.pdf', 'application/pdf'],
        ['notes from the visit.txt', 'text/plain'],
        ['The forwarded one.eml', 'message/rfc822']
      ]
    );
    const first = email.attachments[0];
    assert.ok(first.kind === 'file' && first.content.equals(pdf));
    const inner = email.attachments[2];
    assert.ok(inner.kind === 'file');
    assert.equal(parseEmail(inner.content).headers.from, 'inner@example.com');
    assert.match(
      emailText(email),
      /Attachments:\n- Rapport sécurité\.pdf\n- notes from the visit\.txt\n- The forwarded one\.eml$/
    );
  });

  it('still reads the parts of a multipart with no closing boundary', () => {
    const email = parseEmail(
      crlf([
        'From: a@example.com',
        'Content-Type: multipart/mixed; boundary=b',
        '',
        '--b',
        'Content-Type: text/plain',
        '',
        'First.',
        '--b',
        'Content-Type: text/plain',
        '',
        'Cut off here'
      ])
    );
    assert.deepEqual(
      email.body.map((b) => b.text),
      ['First.', 'Cut off here']
    );
  });

  it('notes a multipart with no boundary rather than guessing', () => {
    const email = parseEmail(
      crlf(['From: a@example.com', 'Content-Type: multipart/mixed', '', 'x'])
    );
    assert.deepEqual(email.body, []);
    assert.match(email.notes[0], /malformed/);
  });

  it('falls back sensibly on an unknown or wrong charset', () => {
    const email = parseEmail(
      Buffer.concat([
        Buffer.from(
          'From: a@example.com\r\nContent-Type: text/plain; charset=x-unknown\r\n\r\n'
        ),
        Buffer.from('caf\xe9', 'latin1')
      ])
    );
    assert.equal(email.body[0].text, 'café');
  });

  it('decodes quoted-printable and parameters to the letter', () => {
    assert.equal(decodeQuotedPrintable('a=3Db=\r\nc= d').toString(), 'a=bc= d');
    assert.equal(decodeQuotedPrintable('a_b', true).toString(), 'a b');
    const p = headerParameters(
      'Text/Plain; charset="utf-8"; name="a \\"b\\".txt"'
    );
    assert.equal(p.value, 'text/plain');
    assert.equal(p.params.get('charset'), 'utf-8');
    assert.equal(p.params.get('name'), 'a "b".txt');
  });
});

describe('an MBOX mailbox', () => {
  const mbox = Buffer.from(
    [
      'From jane@example.org Tue May  3 10:15:00 2026',
      'From: jane@example.org',
      'Subject: One',
      '',
      'First message.',
      '>From the start of a line, escaped.',
      '>>From twice escaped.',
      '',
      'From bob@example.org Wed May  4 09:00:00 2026',
      'From: bob@example.org',
      'Subject: Two',
      '',
      'Second message.',
      ''
    ].join('\n'),
    'latin1'
  );

  it('is recognised by its separator line and header fields', () => {
    assert.ok(isMbox(mbox));
    assert.ok(contentMatchesType('application/mbox', mbox));
    assert.ok(!isMbox(Buffer.from('From: a@example.com\n\nbody')));
  });

  it('splits into one message per separator, unescaping From lines', () => {
    const messages = splitMbox(mbox).map((m) => m.toString('latin1'));
    assert.equal(messages.length, 2);
    assert.equal(
      messages[0],
      'From: jane@example.org\nSubject: One\n\nFirst message.\nFrom the start of a line, escaped.\n>From twice escaped.\n'
    );
    assert.equal(
      messages[1],
      'From: bob@example.org\nSubject: Two\n\nSecond message.\n'
    );
  });

  it('splits a mailbox written with CRLF line ends', () => {
    const messages = splitMbox(
      Buffer.from(mbox.toString('latin1').replace(/\n/g, '\r\n'), 'latin1')
    );
    assert.equal(messages.length, 2);
    assert.equal(parseEmail(messages[1]).headers.subject, 'Two');
    assert.ok(messages[0].toString('latin1').endsWith('escaped.\r\n'));
  });
});

describe('the compound file container', () => {
  const big = Buffer.alloc(9000, 'b');
  const layout = () =>
    writeCfb([
      { name: 'small', data: Buffer.from('a small stream') },
      { name: 'big', data: big },
      {
        name: 'store',
        children: [{ name: 'inner', data: Buffer.from('inside') }]
      }
    ]);
  const damaged = (
    patch: (bytes: Buffer, l: ReturnType<typeof layout>) => void
  ) => {
    const l = layout();
    const bytes = Buffer.from(l.bytes);
    patch(bytes, l);
    return bytes;
  };
  const refuses = (bytes: Buffer, message: RegExp) =>
    assert.throws(
      () => {
        const root = readCfb(bytes);
        for (const read of root.streams.values()) read();
        for (const s of root.storages.values())
          for (const read of s.streams.values()) read();
      },
      (e: Error) => e instanceof CfbError && message.test(e.message)
    );

  it('reads streams from the mini stream and from regular sectors, and storages', () => {
    const root = readCfb(layout().bytes);
    assert.equal(root.streams.get('SMALL')!().toString(), 'a small stream');
    assert.ok(root.streams.get('BIG')!().equals(big));
    assert.equal(
      root.storages.get('STORE')!.streams.get('INNER')!().toString(),
      'inside'
    );
  });

  it('refuses a file that is not a compound file, or a header it does not know', () => {
    refuses(Buffer.alloc(1024), /not a compound file/);
    refuses(
      damaged((b) => b.writeUInt16LE(10, 0x1e)),
      /header/
    );
  });

  it('refuses a file cut short, with sectors beyond its end', () => {
    const l = layout();
    refuses(
      l.bytes.subarray(0, l.offsetOf(l.bigStart.get('big')!) + 100),
      /beyond the end|longer than|larger than the file/
    );
  });

  it('refuses a sector chain that loops', () => {
    refuses(
      damaged((b, l) => {
        const first = l.bigStart.get('big')!;
        // Point the stream's third sector back at its first.
        b.writeUInt32LE(first, l.offsetOf(0) + (first + 2) * 4);
      }),
      /loops/
    );
  });

  it('refuses a chain that runs into a special value or off the table', () => {
    refuses(
      damaged((b, l) => {
        const first = l.bigStart.get('big')!;
        b.writeUInt32LE(0xfffffffd, l.offsetOf(0) + first * 4);
      }),
      /broken sector chain/
    );
    refuses(
      damaged((b, l) => b.writeUInt32LE(5000, l.offsetOf(0) + l.dirStart * 4)),
      /broken sector chain/
    );
  });

  it('refuses a directory whose entries point back at each other', () => {
    refuses(
      damaged((b, l) => {
        const store = l.entryOf.get('store')!;
        // The storage's right sibling is the root's first child again.
        b.writeUInt32LE(
          l.entryOf.get('big')!,
          l.offsetOf(l.dirStart) + store * 128 + 72
        );
      }),
      /loops/
    );
    refuses(
      damaged((b, l) => b.writeUInt32LE(900, l.offsetOf(l.dirStart) + 76)),
      /beyond its end/
    );
  });

  it('refuses a stream that claims to be larger than the file', () => {
    refuses(
      damaged((b, l) =>
        b.writeUInt32LE(
          50_000_000,
          l.offsetOf(l.dirStart) + l.entryOf.get('big')! * 128 + 120
        )
      ),
      /larger than the file/
    );
  });

  it('refuses a DIFAT chain that loops', () => {
    // Enough sectors that a FAT of 150 sectors is not refused out of hand.
    const l = writeCfb([{ name: 'huge', data: Buffer.alloc(200 * 512, 'h') }]);
    const bytes = Buffer.from(l.bytes);
    const at = l.bigStart.get('huge')!;
    bytes.writeUInt32LE(150, 0x2c);
    bytes.writeUInt32LE(at, 0x44);
    bytes.writeUInt32LE(1, 0x48);
    bytes.writeUInt32LE(at, l.offsetOf(at) + 508);
    refuses(bytes, /loops/);
  });
});

describe('an Outlook message (.msg)', () => {
  const when = new Date('2026-05-03T09:15:00Z');
  const message = () =>
    writeMsg({
      subject: 'Complaint about Mr Patel’s fence',
      body: 'Dear Ms Jones,\r\nMr Patel says the fence is his.\r\n',
      senderName: 'Jane Jones',
      senderSmtp: 'jane@example.org',
      recipients: [
        { name: 'Housing Team', smtp: 'housing@example.gov.uk' },
        { name: 'Ann Lee', smtp: 'ann@example.gov.uk', type: 2 },
        { name: 'Secret Watcher', smtp: 'watch@example.gov.uk', type: 3 }
      ],
      submitTime: when,
      attachments: [
        {
          filename: 'photo-notes.txt',
          data: Buffer.from('notes'),
          mime: 'text/plain'
        },
        {
          filename: 'Earlier message',
          message: {
            subject: 'Earlier message',
            body: 'The earlier message body.',
            senderName: 'Mr Patel',
            attachments: [
              { filename: 'plan.pdf', data: Buffer.from('%PDF-1.4 plan') }
            ]
          }
        },
        { filename: 'shared-drive-link', method: 4 }
      ]
    }).bytes;

  it('is recognised by its property stream, unlike any other compound file', () => {
    assert.ok(isMsg(message()));
    assert.ok(contentMatchesType('application/vnd.ms-outlook', message()));
    assert.ok(
      !isMsg(writeCfb([{ name: 'WordDocument', data: Buffer.from('x') }]).bytes)
    );
  });

  it('reads the sender, recipients by kind, date, subject and body', () => {
    const email = readMsg(message());
    assert.deepEqual(email.headers, {
      from: 'Jane Jones <jane@example.org>',
      to: 'Housing Team <housing@example.gov.uk>',
      cc: 'Ann Lee <ann@example.gov.uk>',
      bcc: 'Secret Watcher <watch@example.gov.uk>',
      date: when.toUTCString(),
      subject: 'Complaint about Mr Patel’s fence'
    });
    assert.deepEqual(email.body, [
      { html: false, text: 'Dear Ms Jones,\r\nMr Patel says the fence is his.' }
    ]);
  });

  it('takes out attachments, nested messages with their own, and says what it cannot', () => {
    const email = readMsg(message());
    assert.equal(email.attachments.length, 3);
    const [file, nested, link] = email.attachments;
    assert.ok(file.kind === 'file');
    assert.equal(file.filename, 'photo-notes.txt');
    assert.equal(file.contentType, 'text/plain');
    assert.equal(file.content.toString(), 'notes');
    assert.ok(nested.kind === 'message');
    assert.equal(nested.message.headers.from, 'Mr Patel');
    assert.equal(nested.message.body[0].text, 'The earlier message body.');
    assert.deepEqual(
      nested.message.attachments.map((a) => a.filename),
      ['plan.pdf']
    );
    assert.ok(link.kind === 'unreadable');
    assert.match(link.reason, /link to a file held elsewhere/);
  });

  it('reads 8-bit strings in the message code page', () => {
    const email = readMsg(
      writeMsg({
        subject: 'Café rendezvous',
        body: 'Renée wrote.',
        codepage: 1252
      }).bytes
    );
    assert.equal(email.headers.subject, 'Café rendezvous');
    assert.equal(email.body[0].text, 'Renée wrote.');
  });

  it('takes the date and missing names from the internet headers it kept', () => {
    const email = readMsg(
      writeMsg({
        subject: 'Kept headers',
        body: 'Body.',
        transportHeaders:
          'From: Jo Bloggs <jo@example.com>\r\nTo: Ann <ann@example.com>\r\nDate: Mon, 2 Mar 2026 08:00:00 +0000\r\n'
      }).bytes
    );
    assert.equal(email.headers.from, 'Jo Bloggs <jo@example.com>');
    assert.equal(email.headers.to, 'Ann <ann@example.com>');
    assert.equal(email.headers.date, 'Mon, 2 Mar 2026 08:00:00 +0000');
  });

  it('reads an HTML body, and notes a body held only as rich text', () => {
    const html = readMsg(
      writeMsg({ subject: 'x', html: '<p>Hello <b>there</b></p>' }).bytes
    );
    assert.deepEqual(html.body, [
      { html: true, text: '<p>Hello <b>there</b></p>' }
    ]);
    const rtf = readMsg(writeMsg({ subject: 'x', rtfOnly: true }).bytes);
    assert.deepEqual(rtf.body, []);
    assert.match(rtf.notes[0], /rich text, which is not read/);
  });

  it('refuses a damaged message with the reason, through the text reader too', () => {
    const l = writeMsg({ subject: 'x', body: 'y' });
    const bytes = Buffer.from(l.bytes);
    // The directory sector now points at itself, so its chain loops.
    bytes.writeUInt32LE(l.dirStart, l.offsetOf(0) + l.dirStart * 4);
    assert.throws(
      () => readMsg(bytes),
      (e: Error) =>
        e instanceof EmailUnreadable && /damaged.*loops/.test(e.message)
    );
    const read = textFrom('application/vnd.ms-outlook', bytes);
    assert.ok(!read.ok);
    assert.match(read.reason, /damaged/);
  });

  it('reads as one text with its header fields and attachment names', () => {
    const read = textFrom('application/vnd.ms-outlook', message());
    assert.ok(read.ok);
    assert.match(
      read.text,
      /^From: Jane Jones <jane@example.org>\nTo: Housing Team <housing@example.gov.uk>\nCc: Ann Lee <ann@example.gov.uk>\nBcc: Secret Watcher <watch@example.gov.uk>\nDate: .+\nSubject: Complaint about Mr Patel’s fence\n\nDear Ms Jones,\nMr Patel says the fence is his\.\n\nAttachments:\n- photo-notes\.txt\n- Earlier message\n- shared-drive-link$/
    );
  });
});

describe('the content check for emails', () => {
  it('accepts an email and refuses a binary file named .eml', () => {
    assert.ok(contentMatchesType('message/rfc822', SIMPLE));
    assert.ok(
      !contentMatchesType('message/rfc822', Buffer.from('MZ\0\0binary'))
    );
    assert.ok(
      !contentMatchesType(
        'message/rfc822',
        Buffer.from('just some text\nwith lines')
      )
    );
  });
});
