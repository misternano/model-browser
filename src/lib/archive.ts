import { ZipReader, type ZipEntry } from './zip';
import { kindOf, MIME, type Kind } from './kinds';

export interface Entry {
  id: number;
  /** Full path inside the archive, always using "/" */
  path: string;
  /** Lower-cased path, for searching */
  lower: string;
  /** Index in `path` where the file name starts */
  nameStart: number;
  /** File name incl. extension */
  name: string;
  /** Name without extension */
  stem: string;
  /** Parent directory path ('' for root) */
  dir: string;
  /** Lower-case extension without dot ('' if none) */
  ext: string;
  kind: Kind;
  size: number;
  date: Date;
}

export interface FolderNode {
  name: string;
  path: string;
  children: FolderNode[];
  /** Number of files directly inside this folder */
  fileCount: number;
  /** Number of files in this folder and all descendants */
  totalCount: number;
}

const IGNORED = [/(^|\/)__MACOSX\//, /(^|\/)\.DS_Store$/, /(^|\/)Thumbs\.db$/i, /(^|\/)desktop\.ini$/i];

export class Archive {
  readonly name: string;
  readonly size: number;
  readonly entries: Entry[];
  readonly byPath = new Map<string, Entry>();
  readonly byLowerPath = new Map<string, Entry>();
  readonly byBaseName = new Map<string, Entry[]>();
  readonly tree: FolderNode;

  private zip: ZipReader;
  /** Raw zip records, indexed by Entry.id */
  private records: ZipEntry[] = [];
  private blobCache = new Map<number, Promise<Blob>>();
  private urlCache = new Map<number, string>();

  private constructor(name: string, size: number, zip: ZipReader) {
    this.name = name;
    this.size = size;
    this.zip = zip;

    const entries: Entry[] = [];
    let id = 0;
    for (const file of zip.entries) {
      if (file.dir) continue;
      const path = file.name.replace(/^\/+/, '');
      if (IGNORED.some((re) => re.test(path))) continue;
      const slash = path.lastIndexOf('/');
      const name = path.slice(slash + 1);
      if (!name) continue;
      const dir = slash >= 0 ? path.slice(0, slash) : '';
      const dot = name.lastIndexOf('.');
      const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
      const stem = dot > 0 ? name.slice(0, dot) : name;
      this.records.push(file);
      entries.push({
        id: id++,
        path,
        lower: path.toLowerCase(),
        nameStart: slash + 1,
        name,
        stem,
        dir,
        ext,
        kind: kindOf(ext, stem),
        size: file.size,
        date: file.date,
      });
    }

    this.entries = entries;
    for (const e of entries) {
      this.byPath.set(e.path, e);
      this.byLowerPath.set(e.path.toLowerCase(), e);
      const base = e.name.toLowerCase();
      const list = this.byBaseName.get(base);
      if (list) list.push(e);
      else this.byBaseName.set(base, [e]);
    }
    this.tree = buildTree(entries);
  }

  static async open(file: File | Blob, name = (file as File).name ?? 'archive.zip'): Promise<Archive> {
    const zip = await ZipReader.open(file);
    return new Archive(name, file.size, zip);
  }

  blob(entry: Entry): Promise<Blob> {
    let p = this.blobCache.get(entry.id);
    if (!p) {
      const record = this.records[entry.id];
      if (!record) return Promise.reject(new Error(`Missing file ${entry.path}`));
      p = this.zip.extract(record, MIME[entry.ext] ?? 'application/octet-stream');
      this.blobCache.set(entry.id, p);
      // Don't cache failures
      p.catch(() => this.blobCache.delete(entry.id));
    }
    return p;
  }

  async arrayBuffer(entry: Entry): Promise<ArrayBuffer> {
    return (await this.blob(entry)).arrayBuffer();
  }

  async text(entry: Entry): Promise<string> {
    return (await this.blob(entry)).text();
  }

  async url(entry: Entry): Promise<string> {
    const cached = this.urlCache.get(entry.id);
    if (cached) return cached;
    const blob = await this.blob(entry);
    const existing = this.urlCache.get(entry.id);
    if (existing) return existing;
    const url = URL.createObjectURL(blob);
    this.urlCache.set(entry.id, url);
    return url;
  }

  /**
   * Resolve a reference (e.g. a texture path found inside a model file) relative
   * to `fromDir`. Falls back to case-insensitive and base-name matching, since
   * asset packs frequently contain absolute paths from the author's machine.
   */
  resolve(ref: string, fromDir: string): Entry | undefined {
    let clean = ref.replace(/\\/g, '/').trim();
    try {
      clean = decodeURIComponent(clean);
    } catch {
      /* keep as-is */
    }
    clean = clean.replace(/^\.\//, '');
    if (!clean || /^(data|blob|https?):/i.test(clean)) return undefined;

    const joined = normalizePath(fromDir ? `${fromDir}/${clean}` : clean);
    const exact = this.byPath.get(joined) ?? this.byLowerPath.get(joined.toLowerCase());
    if (exact) return exact;

    const direct = this.byPath.get(normalizePath(clean)) ?? this.byLowerPath.get(normalizePath(clean).toLowerCase());
    if (direct) return direct;

    const base = clean.slice(clean.lastIndexOf('/') + 1).toLowerCase();
    const candidates = this.byBaseName.get(base);
    if (!candidates?.length) return undefined;
    if (candidates.length === 1) return candidates[0];
    // Prefer the candidate whose directory shares the longest prefix with fromDir
    let best = candidates[0];
    let bestScore = -1;
    for (const c of candidates) {
      const score = commonPrefix(c.dir, fromDir);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  dispose() {
    for (const url of this.urlCache.values()) URL.revokeObjectURL(url);
    this.urlCache.clear();
    this.blobCache.clear();
  }
}

function commonPrefix(a: string, b: string) {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  return i;
}

export function normalizePath(p: string): string {
  const out: string[] = [];
  for (const part of p.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

function buildTree(entries: Entry[]): FolderNode {
  const root: FolderNode = { name: '', path: '', children: [], fileCount: 0, totalCount: 0 };
  const nodes = new Map<string, FolderNode>([['', root]]);

  const ensure = (path: string): FolderNode => {
    const existing = nodes.get(path);
    if (existing) return existing;
    const slash = path.lastIndexOf('/');
    const parent = ensure(slash >= 0 ? path.slice(0, slash) : '');
    const node: FolderNode = { name: path.slice(slash + 1), path, children: [], fileCount: 0, totalCount: 0 };
    parent.children.push(node);
    nodes.set(path, node);
    return node;
  };

  for (const e of entries) {
    const node = ensure(e.dir);
    node.fileCount++;
    // bump totals up the chain
    let p: string | null = e.dir;
    while (p !== null) {
      nodes.get(p)!.totalCount++;
      if (p === '') p = null;
      else {
        const s = p.lastIndexOf('/');
        p = s >= 0 ? p.slice(0, s) : '';
      }
    }
  }

  const sort = (n: FolderNode) => {
    n.children.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    n.children.forEach(sort);
  };
  sort(root);

  // Collapse a single wrapping top-level folder isn't done on purpose: the
  // tree mirrors the archive exactly.
  return root;
}

export function formatBytes(n: number): string {
  if (!n) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const v = n / 1024 ** i;
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}
