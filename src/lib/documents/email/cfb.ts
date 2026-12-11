/**
 * The Compound File Binary container ([MS-CFB]) that holds an Outlook .msg:
 * a small file system of storages and streams inside one file.
 *
 * Read in-house, as PDFs and Office files are, and only as far as finding
 * streams by name and reading their bytes. Every pointer in the file is
 * somebody else's claim, so each is checked before it is followed: sectors
 * past the end, chains that loop or run into special values, directory
 * entries that point back at themselves, and sizes larger than the file are
 * all refused with `CfbError` rather than read.
 */

export class CfbError extends Error {}

export type CfbStorage = {
  name: string;
  storages: Map<string, CfbStorage>;
  streams: Map<string, () => Buffer>;
};

const SIGNATURE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const MAXREGSECT = 0xfffffffa;
const ENDOFCHAIN = 0xfffffffe;
const FREESECT = 0xffffffff;
const NOSTREAM = 0xffffffff;
const MINI_SECTOR = 64;
const MINI_CUTOFF = 4096;
const ENTRY = 128;
/** Storages inside storages, as deep as a message nests. */
const MAX_DEPTH = 32;

export function isCfb(bytes: Buffer): boolean {
  return bytes.length >= 512 && bytes.subarray(0, 8).equals(SIGNATURE);
}

type Entry = {
  name: string;
  type: number;
  left: number;
  right: number;
  child: number;
  start: number;
  size: number;
};

export function readCfb(bytes: Buffer): CfbStorage {
  if (!isCfb(bytes)) throw new CfbError('It is not a compound file.');
  const major = bytes.readUInt16LE(0x1a);
  const shift = bytes.readUInt16LE(0x1e);
  if (
    bytes.readUInt16LE(0x1c) !== 0xfffe ||
    !((major === 3 && shift === 9) || (major === 4 && shift === 12)) ||
    bytes.readUInt16LE(0x20) !== 6
  )
    throw new CfbError('Its header is not one this reader knows.');
  const size = 1 << shift;
  const sectorCount = Math.ceil((bytes.length - size) / size);
  if (sectorCount <= 0) throw new CfbError('It holds no sectors.');

  const sector = (n: number) => {
    if (n > MAXREGSECT || n >= sectorCount)
      throw new CfbError('It points to a sector beyond the end of the file.');
    return bytes.subarray((n + 1) * size, (n + 2) * size);
  };

  // The FAT is found through the DIFAT: 109 entries in the header, then a
  // chain of DIFAT sectors, each ending with the next one's number.
  const fatCount = bytes.readUInt32LE(0x2c);
  if (fatCount > sectorCount)
    throw new CfbError('It claims more allocation sectors than it has.');
  const difat: number[] = [];
  for (let i = 0; i < 109; i++) difat.push(bytes.readUInt32LE(0x4c + i * 4));
  let next = bytes.readUInt32LE(0x44);
  const difatSeen = new Set<number>();
  while (
    next !== ENDOFCHAIN &&
    next !== FREESECT &&
    difat.length < fatCount + 109
  ) {
    if (difatSeen.has(next)) throw new CfbError('Its sector chain loops.');
    difatSeen.add(next);
    const s = sector(next);
    for (let i = 0; i < size / 4 - 1; i++) difat.push(s.readUInt32LE(i * 4));
    next = s.readUInt32LE(size - 4);
  }
  const fatSectors = difat.filter((n) => n !== FREESECT).slice(0, fatCount);
  if (fatSectors.length < fatCount)
    throw new CfbError('Its allocation table is incomplete.');
  const fat: number[] = [];
  for (const n of fatSectors) {
    const s = sector(n);
    for (let i = 0; i < size / 4; i++) fat.push(s.readUInt32LE(i * 4));
  }

  const chain = (start: number, table: number[], limit: number) => {
    const out: number[] = [];
    const seen = new Set<number>();
    for (let s = start; s !== ENDOFCHAIN; s = table[s]) {
      if (s > MAXREGSECT || s >= table.length || s >= limit)
        throw new CfbError('It has a broken sector chain.');
      if (seen.has(s)) throw new CfbError('Its sector chain loops.');
      seen.add(s);
      out.push(s);
    }
    return out;
  };
  const regular = (start: number, length?: number) => {
    const sectors = chain(start, fat, sectorCount).map(sector);
    const data = Buffer.concat(sectors);
    if (length !== undefined && data.length < length)
      throw new CfbError('A stream is longer than the sectors that hold it.');
    return length === undefined ? data : data.subarray(0, length);
  };

  const directory = regular(bytes.readUInt32LE(0x30));
  const entries: Entry[] = [];
  for (let at = 0; at + ENTRY <= directory.length; at += ENTRY) {
    const e = directory.subarray(at, at + ENTRY);
    const nameLength = Math.min(e.readUInt16LE(64), 64);
    const high = major === 4 ? e.readUInt32LE(124) : 0;
    entries.push({
      name: e.subarray(0, Math.max(0, nameLength - 2)).toString('utf16le'),
      type: e[66],
      left: e.readUInt32LE(68),
      right: e.readUInt32LE(72),
      child: e.readUInt32LE(76),
      start: e.readUInt32LE(116),
      size: high > 0 ? Number.MAX_SAFE_INTEGER : e.readUInt32LE(120)
    });
  }
  const root = entries[0];
  if (!root || root.type !== 5) throw new CfbError('It has no root storage.');
  for (const e of entries)
    if ((e.type === 2 || e.type === 5) && e.size > bytes.length)
      throw new CfbError('A stream claims to be larger than the file.');

  // Small streams live in the mini stream, the root's own data, in 64-byte
  // sectors with their own allocation table.
  let mini: { stream: Buffer; fat: number[] } | null = null;
  const miniStream = () => {
    if (mini) return mini;
    const miniFat: number[] = [];
    const first = bytes.readUInt32LE(0x3c);
    if (first !== ENDOFCHAIN && bytes.readUInt32LE(0x40) > 0) {
      const table = regular(first);
      for (let i = 0; i + 4 <= table.length; i += 4)
        miniFat.push(table.readUInt32LE(i));
    }
    mini = {
      stream:
        root.start === ENDOFCHAIN
          ? Buffer.alloc(0)
          : regular(root.start, root.size),
      fat: miniFat
    };
    return mini;
  };
  const read = (e: Entry) => () => {
    if (e.size === 0) return Buffer.alloc(0);
    if (e.size >= MINI_CUTOFF) return regular(e.start, e.size);
    const { stream, fat: miniFat } = miniStream();
    const sectors = chain(
      e.start,
      miniFat,
      Math.floor(stream.length / MINI_SECTOR)
    ).map((n) => stream.subarray(n * MINI_SECTOR, (n + 1) * MINI_SECTOR));
    const data = Buffer.concat(sectors);
    if (data.length < e.size)
      throw new CfbError('A stream is longer than the sectors that hold it.');
    return data.subarray(0, e.size);
  };

  // Each storage's children form a tree through left, right and child. Every
  // entry belongs to one place, so meeting one twice means the file loops.
  const placed = new Set<number>([0]);
  const storage = (e: Entry, depth: number): CfbStorage => {
    if (depth > MAX_DEPTH) throw new CfbError('Its storages nest too deeply.');
    const out: CfbStorage = {
      name: e.name,
      storages: new Map(),
      streams: new Map()
    };
    const stack = e.child === NOSTREAM ? [] : [e.child];
    while (stack.length) {
      const id = stack.pop()!;
      if (id >= entries.length)
        throw new CfbError('Its directory points beyond its end.');
      if (placed.has(id)) throw new CfbError('Its directory loops.');
      placed.add(id);
      const child = entries[id];
      if (child.left !== NOSTREAM) stack.push(child.left);
      if (child.right !== NOSTREAM) stack.push(child.right);
      const key = child.name.toUpperCase();
      if (child.type === 1) out.storages.set(key, storage(child, depth + 1));
      else if (child.type === 2) out.streams.set(key, read(child));
    }
    return out;
  };
  return storage(root, 0);
}
