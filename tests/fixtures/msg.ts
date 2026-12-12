/**
 * Writers for test Outlook messages: a minimal Compound File Binary writer
 * ([MS-CFB], version 3, 512-byte sectors, with a mini stream) and, on top of
 * it, an [MS-OXMSG] message. Only what the reader needs, so tests can build
 * a message and then break it in exactly one place.
 */

export type CfbNode =
  { name: string; data: Buffer } | { name: string; children: CfbNode[] };

export type CfbLayout = {
  bytes: Buffer;
  /** The byte offset of sector `n`. */
  offsetOf: (n: number) => number;
  fatSectors: number[];
  dirStart: number;
  /** The directory entry index of each node, by path joined with "/". */
  entryOf: Map<string, number>;
  /** The first regular sector of each stream held outside the mini stream. */
  bigStart: Map<string, number>;
};

const SECTOR = 512;
const MINI = 64;
const ENDOFCHAIN = 0xfffffffe;
const FREESECT = 0xffffffff;
const FATSECT = 0xfffffffd;
const NOSTREAM = 0xffffffff;

type Flat = {
  name: string;
  path: string;
  type: 1 | 2 | 5;
  data?: Buffer;
  left: number;
  right: number;
  child: number;
  start: number;
  size: number;
};

const order = (a: string, b: string) =>
  a.length - b.length || (a.toUpperCase() < b.toUpperCase() ? -1 : 1);

export function writeCfb(children: CfbNode[]): CfbLayout {
  const flat: Flat[] = [
    {
      name: 'Root Entry',
      path: '',
      type: 5,
      left: NOSTREAM,
      right: NOSTREAM,
      child: NOSTREAM,
      start: ENDOFCHAIN,
      size: 0
    }
  ];
  const add = (nodes: CfbNode[], parent: number, prefix: string) => {
    const sorted = [...nodes].sort((a, b) => order(a.name, b.name));
    const ids = sorted.map((node) => {
      const id = flat.length;
      flat.push({
        name: node.name,
        path: prefix + node.name,
        type: 'data' in node ? 2 : 1,
        data: 'data' in node ? node.data : undefined,
        left: NOSTREAM,
        right: NOSTREAM,
        child: NOSTREAM,
        start: ENDOFCHAIN,
        size: 'data' in node ? node.data.length : 0
      });
      return id;
    });
    // A degenerate tree: each sibling to the right of the one before.
    ids.forEach((id, i) => {
      if (i + 1 < ids.length) flat[id].right = ids[i + 1];
    });
    if (ids.length) flat[parent].child = ids[0];
    sorted.forEach((node, i) => {
      if ('children' in node)
        add(node.children, ids[i], `${prefix}${node.name}/`);
    });
  };
  add(children, 0, '');

  // Small streams into the mini stream.
  const miniFat: number[] = [];
  const miniParts: Buffer[] = [];
  for (const e of flat) {
    if (e.type !== 2 || !e.data || e.data.length >= 4096 || e.data.length === 0)
      continue;
    const count = Math.ceil(e.data.length / MINI);
    e.start = miniFat.length;
    for (let i = 0; i < count; i++)
      miniFat.push(i + 1 < count ? miniFat.length + 1 : ENDOFCHAIN);
    const padded = Buffer.alloc(count * MINI);
    e.data.copy(padded);
    miniParts.push(padded);
  }
  const miniStream = Buffer.concat(miniParts);

  const dirSectors = Math.ceil((flat.length * 128) / SECTOR);
  const miniFatSectors = Math.ceil((miniFat.length * 4) / SECTOR);
  const miniStreamSectors = Math.ceil(miniStream.length / SECTOR);
  const big = flat.filter(
    (e) => e.type === 2 && e.data && e.data.length >= 4096
  );
  const bigSectors = big.reduce(
    (n, e) => n + Math.ceil(e.data!.length / SECTOR),
    0
  );
  const rest = dirSectors + miniFatSectors + miniStreamSectors + bigSectors;
  let fatCount = 1;
  while (fatCount + rest > fatCount * (SECTOR / 4)) fatCount++;

  const fat: number[] = [];
  const run = (length: number) => {
    const start = fat.length;
    for (let i = 0; i < length; i++)
      fat.push(i + 1 < length ? fat.length + 1 : ENDOFCHAIN);
    return length ? start : ENDOFCHAIN;
  };
  for (let i = 0; i < fatCount; i++) fat.push(FATSECT);
  const dirStart = run(dirSectors);
  const miniFatStart = run(miniFatSectors);
  flat[0].start = run(miniStreamSectors);
  flat[0].size = miniStream.length;
  const bigStart = new Map<string, number>();
  for (const e of big) {
    e.start = run(Math.ceil(e.data!.length / SECTOR));
    bigStart.set(e.path, e.start);
  }
  const totalSectors = fat.length;
  while (fat.length % (SECTOR / 4)) fat.push(FREESECT);

  const out = Buffer.alloc(SECTOR * (1 + totalSectors));
  const offsetOf = (n: number) => (n + 1) * SECTOR;
  // Header.
  Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).copy(out, 0);
  out.writeUInt16LE(0x3e, 0x18);
  out.writeUInt16LE(3, 0x1a);
  out.writeUInt16LE(0xfffe, 0x1c);
  out.writeUInt16LE(9, 0x1e);
  out.writeUInt16LE(6, 0x20);
  out.writeUInt32LE(fatCount, 0x2c);
  out.writeUInt32LE(dirStart, 0x30);
  out.writeUInt32LE(4096, 0x38);
  out.writeUInt32LE(miniFatSectors ? miniFatStart : ENDOFCHAIN, 0x3c);
  out.writeUInt32LE(miniFatSectors, 0x40);
  out.writeUInt32LE(ENDOFCHAIN, 0x44);
  out.writeUInt32LE(0, 0x48);
  for (let i = 0; i < 109; i++)
    out.writeUInt32LE(i < fatCount ? i : FREESECT, 0x4c + i * 4);
  // FAT.
  fat.forEach((v, i) => out.writeUInt32LE(v, offsetOf(0) + i * 4));
  // Directory.
  const dir = Buffer.alloc(dirSectors * SECTOR);
  flat.forEach((e, i) => {
    const at = i * 128;
    const name = Buffer.from(`${e.name}\0`, 'utf16le');
    name.copy(dir, at);
    dir.writeUInt16LE(name.length, at + 64);
    dir[at + 66] = e.type;
    dir[at + 67] = 1;
    dir.writeUInt32LE(e.left, at + 68);
    dir.writeUInt32LE(e.right, at + 72);
    dir.writeUInt32LE(e.child, at + 76);
    dir.writeUInt32LE(e.start, at + 116);
    dir.writeUInt32LE(e.size, at + 120);
  });
  for (let i = flat.length; i < dirSectors * 4; i++) {
    dir.writeUInt32LE(NOSTREAM, i * 128 + 68);
    dir.writeUInt32LE(NOSTREAM, i * 128 + 72);
    dir.writeUInt32LE(NOSTREAM, i * 128 + 76);
  }
  dir.copy(out, offsetOf(dirStart));
  if (miniFatSectors) {
    const table = Buffer.alloc(miniFatSectors * SECTOR, 0xff);
    miniFat.forEach((v, i) => table.writeUInt32LE(v, i * 4));
    table.copy(out, offsetOf(miniFatStart));
  }
  if (miniStreamSectors) miniStream.copy(out, offsetOf(flat[0].start));
  for (const e of big) e.data!.copy(out, offsetOf(e.start));

  return {
    bytes: out,
    offsetOf,
    fatSectors: [...Array(fatCount).keys()],
    dirStart,
    entryOf: new Map(flat.map((e, i) => [e.path, i])),
    bigStart
  };
}

/* ------------------------------------------------------------ messages */

export type MsgAttachment =
  | { filename: string; data: Buffer; mime?: string }
  | { filename: string; message: MsgSpec }
  | { filename: string; method: number };

export type MsgSpec = {
  subject?: string;
  body?: string;
  html?: string;
  rtfOnly?: boolean;
  senderName?: string;
  senderSmtp?: string;
  transportHeaders?: string;
  recipients?: Array<{ name: string; smtp?: string; type?: 1 | 2 | 3 }>;
  submitTime?: Date;
  /** Write strings as 8-bit in this code page, rather than as Unicode. */
  codepage?: 1252;
  attachments?: MsgAttachment[];
};

const hex = (n: number, width: number) =>
  n.toString(16).toUpperCase().padStart(width, '0');

function properties(
  headerSize: number,
  fixed: Array<{ id: number; type: number; value: Buffer }>,
  header?: Buffer
) {
  const head = header ?? Buffer.alloc(headerSize);
  const entries = fixed.map(({ id, type, value }) => {
    const e = Buffer.alloc(16);
    e.writeUInt16LE(type, 0);
    e.writeUInt16LE(id, 2);
    e.writeUInt32LE(6, 4);
    value.copy(e, 8);
    return e;
  });
  return {
    name: '__properties_version1.0',
    data: Buffer.concat([head, ...entries])
  };
}

const long = (n: number) => {
  const b = Buffer.alloc(8);
  b.writeInt32LE(n, 0);
  return b;
};

function filetime(date: Date) {
  const ticks = BigInt(date.getTime() + 11_644_473_600_000) * BigInt(10_000);
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(ticks, 0);
  return b;
}

function strings(
  values: Array<[number, string | undefined]>,
  codepage?: number
): CfbNode[] {
  return values.flatMap(([id, value]) =>
    value === undefined
      ? []
      : [
          codepage
            ? {
                name: `__substg1.0_${hex(id, 4)}001E`,
                data: Buffer.from(`${value}\0`, 'latin1')
              }
            : {
                name: `__substg1.0_${hex(id, 4)}001F`,
                data: Buffer.from(`${value}\0`, 'utf16le')
              }
        ]
  );
}

function messageNodes(spec: MsgSpec, top: boolean): CfbNode[] {
  const recipients = spec.recipients ?? [];
  const attachments = spec.attachments ?? [];
  const header = Buffer.alloc(top ? 32 : 24);
  header.writeUInt32LE(recipients.length, 8);
  header.writeUInt32LE(attachments.length, 12);
  header.writeUInt32LE(recipients.length, 16);
  header.writeUInt32LE(attachments.length, 20);
  const fixed = [
    ...(spec.submitTime
      ? [{ id: 0x0039, type: 0x0040, value: filetime(spec.submitTime) }]
      : []),
    ...(spec.codepage
      ? [{ id: 0x3fde, type: 0x0003, value: long(spec.codepage) }]
      : [])
  ];
  const nodes: CfbNode[] = [
    properties(top ? 32 : 24, fixed, header),
    ...strings(
      [
        [0x0037, spec.subject],
        [0x0c1a, spec.senderName],
        [0x5d01, spec.senderSmtp],
        [0x007d, spec.transportHeaders],
        [0x1000, spec.body]
      ],
      spec.codepage
    )
  ];
  if (spec.html !== undefined)
    nodes.push({
      name: '__substg1.0_10130102',
      data: Buffer.from(spec.html, 'utf8')
    });
  if (spec.rtfOnly)
    nodes.push({
      name: '__substg1.0_10090102',
      data: Buffer.from('LZFu-not-really', 'latin1')
    });
  recipients.forEach((r, i) => {
    nodes.push({
      name: `__recip_version1.0_#${hex(i, 8)}`,
      children: [
        properties(8, [{ id: 0x0c15, type: 0x0003, value: long(r.type ?? 1) }]),
        ...strings([
          [0x3001, r.name],
          [0x39fe, r.smtp]
        ])
      ]
    });
  });
  attachments.forEach((a, i) => {
    const method = 'message' in a ? 5 : 'data' in a ? 1 : a.method;
    const children: CfbNode[] = [
      properties(8, [{ id: 0x3705, type: 0x0003, value: long(method) }]),
      ...strings([
        [0x3707, a.filename],
        [0x370e, 'data' in a ? a.mime : undefined]
      ])
    ];
    if ('data' in a)
      children.push({ name: '__substg1.0_37010102', data: a.data });
    if ('message' in a)
      children.push({
        name: '__substg1.0_3701000D',
        children: messageNodes(a.message, false)
      });
    nodes.push({ name: `__attach_version1.0_#${hex(i, 8)}`, children });
  });
  return nodes;
}

export function writeMsg(spec: MsgSpec): CfbLayout {
  return writeCfb(messageNodes(spec, true));
}
