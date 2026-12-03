/**
 * A minimal, lazy zip reader that works directly on a File/Blob.
 *
 * Unlike libraries that load the whole archive into an ArrayBuffer (which
 * browsers refuse to do for multi-gigabyte files), this only reads the
 * central directory up front, and slices out individual entries on demand.
 * Stored entries are zero-copy Blob slices; deflated entries are inflated
 * with the native DecompressionStream. ZIP64 archives (> 4 GB, > 65535
 * entries) are supported.
 */

export interface ZipEntry {
  /** Path inside the archive, as stored */
  name: string;
  dir: boolean;
  method: number;
  encrypted: boolean;
  compressedSize: number;
  size: number;
  date: Date;
  /** Offset of the entry's local file header */
  offset: number;
}

const SIG_EOCD = 0x06054b50;
const SIG_ZIP64_LOCATOR = 0x07064b50;
const SIG_ZIP64_EOCD = 0x06064b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;

const utf8 = new TextDecoder('utf-8', { fatal: true });
const utf8Loose = new TextDecoder('utf-8');
const latin1 = new TextDecoder('latin1');

async function read(blob: Blob, start: number, end: number): Promise<DataView> {
  const buf = await blob.slice(start, end).arrayBuffer();
  return new DataView(buf);
}

function u64(view: DataView, offset: number): number {
  return Number(view.getBigUint64(offset, true));
}

function decodeName(bytes: Uint8Array, utf8Flag: boolean): string {
  if (utf8Flag) return utf8Loose.decode(bytes);
  // No UTF-8 flag: most modern tools still write UTF-8, older ones use a
  // legacy code page. Try strict UTF-8 first, fall back to latin1.
  try {
    return utf8.decode(bytes);
  } catch {
    return latin1.decode(bytes);
  }
}

function dosDate(date: number, time: number): Date {
  const d = new Date(
    ((date >> 9) & 0x7f) + 1980,
    ((date >> 5) & 0x0f) - 1,
    date & 0x1f,
    (time >> 11) & 0x1f,
    (time >> 5) & 0x3f,
    (time & 0x1f) * 2,
  );
  return isNaN(d.getTime()) ? new Date(0) : d;
}

export class ZipReader {
  readonly entries: ZipEntry[];
  private constructor(
    private blob: Blob,
    entries: ZipEntry[],
  ) {
    this.entries = entries;
  }

  static async open(blob: Blob): Promise<ZipReader> {
    const size = blob.size;
    if (size < 22) throw new Error('Not a zip file (too small).');

    // The end-of-central-directory record sits in the last 22 bytes, plus up
    // to 64 KB of archive comment.
    const tailStart = Math.max(0, size - (22 + 0xffff));
    const tail = await read(blob, tailStart, size);
    let eocd = -1;
    for (let i = tail.byteLength - 22; i >= 0; i--) {
      if (tail.getUint32(i, true) === SIG_EOCD) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error('Not a zip file (no end of central directory found).');

    let count = tail.getUint16(eocd + 10, true);
    let cdSize = tail.getUint32(eocd + 12, true);
    let cdOffset = tail.getUint32(eocd + 16, true);

    // ZIP64: a locator sits immediately before the EOCD record.
    const locator = eocd - 20;
    if (locator >= 0 && tail.getUint32(locator, true) === SIG_ZIP64_LOCATOR) {
      const z64Offset = u64(tail, locator + 8);
      const z64 = await read(blob, z64Offset, z64Offset + 56);
      if (z64.getUint32(0, true) !== SIG_ZIP64_EOCD) throw new Error('Corrupt ZIP64 archive.');
      count = u64(z64, 32);
      cdSize = u64(z64, 40);
      cdOffset = u64(z64, 48);
    }

    if (cdOffset + cdSize > size) {
      throw new Error('The zip appears to be truncated or split into multiple parts.');
    }

    const cd = await read(blob, cdOffset, cdOffset + cdSize);
    const bytes = new Uint8Array(cd.buffer, cd.byteOffset, cd.byteLength);
    const entries: ZipEntry[] = [];
    let p = 0;
    for (let i = 0; i < count && p + 46 <= cd.byteLength; i++) {
      if (cd.getUint32(p, true) !== SIG_CENTRAL) throw new Error('Corrupt zip central directory.');
      const flags = cd.getUint16(p + 8, true);
      const method = cd.getUint16(p + 10, true);
      const time = cd.getUint16(p + 12, true);
      const date = cd.getUint16(p + 14, true);
      let compressedSize = cd.getUint32(p + 20, true);
      let uncompressedSize = cd.getUint32(p + 24, true);
      const nameLen = cd.getUint16(p + 28, true);
      const extraLen = cd.getUint16(p + 30, true);
      const commentLen = cd.getUint16(p + 32, true);
      const externalAttrs = cd.getUint32(p + 38, true);
      let offset = cd.getUint32(p + 42, true);

      let name = decodeName(bytes.subarray(p + 46, p + 46 + nameLen), (flags & 0x800) !== 0);

      // Extra fields: ZIP64 sizes/offset, Info-ZIP unicode path
      let e = p + 46 + nameLen;
      const extraEnd = e + extraLen;
      while (e + 4 <= extraEnd) {
        const id = cd.getUint16(e, true);
        const len = cd.getUint16(e + 2, true);
        let q = e + 4;
        if (id === 0x0001) {
          if (uncompressedSize === 0xffffffff && q + 8 <= e + 4 + len) {
            uncompressedSize = u64(cd, q);
            q += 8;
          }
          if (compressedSize === 0xffffffff && q + 8 <= e + 4 + len) {
            compressedSize = u64(cd, q);
            q += 8;
          }
          if (offset === 0xffffffff && q + 8 <= e + 4 + len) {
            offset = u64(cd, q);
            q += 8;
          }
        } else if (id === 0x7075 && len > 5) {
          name = utf8Loose.decode(bytes.subarray(e + 9, e + 4 + len));
        }
        e += 4 + len;
      }

      name = name.replace(/\\/g, '/');
      const dir = name.endsWith('/') || (externalAttrs & 0x10) !== 0;
      entries.push({
        name,
        dir,
        method,
        encrypted: (flags & 0x1) !== 0,
        compressedSize,
        size: uncompressedSize,
        date: dosDate(date, time),
        offset,
      });
      p = extraEnd + commentLen;
    }

    return new ZipReader(blob, entries);
  }

  /** Extract one entry as a Blob. */
  async extract(entry: ZipEntry, type = ''): Promise<Blob> {
    if (entry.encrypted) throw new Error('This file is password-protected.');
    const header = await read(this.blob, entry.offset, entry.offset + 30);
    if (header.getUint32(0, true) !== SIG_LOCAL) throw new Error('Corrupt zip entry.');
    const start = entry.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
    const raw = this.blob.slice(start, start + entry.compressedSize);

    switch (entry.method) {
      case 0: // stored
        return new Blob([raw], { type });
      case 8: {
        // deflate
        const stream = raw.stream().pipeThrough(new DecompressionStream('deflate-raw'));
        const blob = await new Response(stream).blob();
        return type ? new Blob([blob], { type }) : blob;
      }
      default:
        throw new Error(`Unsupported compression method (${METHODS[entry.method] ?? entry.method}).`);
    }
  }
}

const METHODS: Record<number, string> = {
  1: 'Shrink',
  6: 'Implode',
  9: 'Deflate64',
  12: 'BZIP2',
  14: 'LZMA',
  93: 'Zstandard',
  95: 'XZ',
  98: 'PPMd',
};
