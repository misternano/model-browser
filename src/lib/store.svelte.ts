import { SvelteSet } from 'svelte/reactivity';
import { Archive, type Entry } from './archive';
import { fuzzyMatch, prepareQuery } from './fuzzy';
import { KIND_ORDER, type Kind } from './kinds';
import { clearThumbnailCache } from './three/thumbnailer';
import { clearDecodedImages } from './image';
import { builder } from './builder/builder.svelte';

export type SortKey = 'relevance' | 'name' | 'size' | 'type' | 'date';
export type ViewMode = 'grid' | 'list';

const PREFS_KEY = 'model-browser:prefs';

interface Prefs {
  view: ViewMode;
  thumbSize: number;
  sortKey: SortKey;
  sortDir: 1 | -1;
  sidebar: boolean;
}

function loadPrefs(): Partial<Prefs> {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}');
  } catch {
    return {};
  }
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

class Store {
  archive = $state.raw<Archive | null>(null);
  loading = $state<string | null>(null);
  error = $state<string | null>(null);

  query = $state('');
  kinds = new SvelteSet<Kind>();
  exts = new SvelteSet<string>();
  folder = $state('');
  expanded = new SvelteSet<string>();

  view = $state<ViewMode>('grid');
  thumbSize = $state(176);
  sortKey = $state<SortKey>('relevance');
  sortDir = $state<1 | -1>(1);
  sidebar = $state(true);

  selectedId = $state<number | null>(null);

  constructor() {
    const p = loadPrefs();
    if (p.view) this.view = p.view;
    if (p.thumbSize) this.thumbSize = p.thumbSize;
    if (p.sortKey) this.sortKey = p.sortKey;
    if (p.sortDir) this.sortDir = p.sortDir;
    if (typeof p.sidebar === 'boolean') this.sidebar = p.sidebar;

    $effect.root(() => {
      $effect(() => {
        const prefs: Prefs = {
          view: this.view,
          thumbSize: this.thumbSize,
          sortKey: this.sortKey,
          sortDir: this.sortDir,
          sidebar: this.sidebar,
        };
        localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
      });
    });
  }

  /** Entries in the selected folder (recursively) */
  inFolder = $derived.by(() => {
    const a = this.archive;
    if (!a) return [] as Entry[];
    const f = this.folder;
    if (!f) return a.entries;
    const prefix = f + '/';
    return a.entries.filter((e) => e.dir === f || e.dir.startsWith(prefix));
  });

  /** Fuzzy search results (before type filters) */
  searched = $derived.by(() => {
    const tokens = prepareQuery(this.query);
    const list = this.inFolder;
    if (!tokens.length) return { list, scores: null as Map<number, number> | null, positions: null as Map<number, number[]> | null };
    const scores = new Map<number, number>();
    const positions = new Map<number, number[]>();
    const out: Entry[] = [];
    for (const e of list) {
      const m = fuzzyMatch(tokens, e.path, e.lower, e.nameStart);
      if (!m) continue;
      scores.set(e.id, m.score);
      positions.set(e.id, m.positions);
      out.push(e);
    }
    return { list: out, scores, positions };
  });

  kindCounts = $derived.by(() => {
    const counts = Object.fromEntries(KIND_ORDER.map((k) => [k, 0])) as Record<Kind, number>;
    for (const e of this.searched.list) counts[e.kind]++;
    return counts;
  });

  /** Extension counts, respecting the kind filter */
  extCounts = $derived.by(() => {
    const counts = new Map<string, { count: number; kind: Kind }>();
    for (const e of this.searched.list) {
      if (this.kinds.size && !this.kinds.has(e.kind)) continue;
      const key = e.ext || '(none)';
      const c = counts.get(key);
      if (c) c.count++;
      else counts.set(key, { count: 1, kind: e.kind });
    }
    return [...counts.entries()]
      .map(([ext, v]) => ({ ext, ...v }))
      .sort((a, b) => b.count - a.count || a.ext.localeCompare(b.ext));
  });

  results = $derived.by(() => {
    const { list, scores } = this.searched;
    const kinds = this.kinds;
    const exts = this.exts;
    let out = list.filter(
      (e) => (!kinds.size || kinds.has(e.kind)) && (!exts.size || exts.has(e.ext || '(none)')),
    );
    const dir = this.sortDir;
    const byPath = (a: Entry, b: Entry) => collator.compare(a.path, b.path);
    let cmp: (a: Entry, b: Entry) => number;
    switch (this.sortKey) {
      case 'relevance':
        cmp = scores
          ? (a, b) => scores.get(b.id)! - scores.get(a.id)! || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || byPath(a, b)
          : byPath;
        break;
      case 'name':
        cmp = (a, b) => collator.compare(a.name, b.name) || byPath(a, b);
        break;
      case 'size':
        cmp = (a, b) => a.size - b.size || byPath(a, b);
        break;
      case 'type':
        cmp = (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.ext.localeCompare(b.ext) || collator.compare(a.name, b.name);
        break;
      case 'date':
        cmp = (a, b) => a.date.getTime() - b.date.getTime() || byPath(a, b);
        break;
    }
    out = out.slice().sort((a, b) => cmp(a, b) * dir);
    return out;
  });

  positions = $derived(this.searched.positions);

  selected = $derived.by(() => {
    const id = this.selectedId;
    if (id === null || !this.archive) return null;
    return this.archive.entries[id] ?? null;
  });

  get hasFilters() {
    return !!this.query || this.kinds.size > 0 || this.exts.size > 0 || !!this.folder;
  }

  async open(file: File) {
    if (!/\.zip$/i.test(file.name) && file.type !== 'application/zip' && file.type !== 'application/x-zip-compressed') {
      this.error = `"${file.name}" doesn't look like a .zip archive.`;
      return;
    }
    this.error = null;
    this.loading = file.name;
    try {
      const archive = await Archive.open(file, file.name);
      this.close();
      this.archive = archive;
      // Expand the first level of folders, and dive into a single wrapping folder
      const top = archive.tree.children;
      top.forEach((c) => this.expanded.add(c.path));
      if (top.length === 1 && archive.tree.fileCount === 0) top[0].children.forEach((c) => this.expanded.add(c.path));
      if (!archive.entries.length) this.error = 'This archive is empty.';
    } catch (e) {
      console.error(e);
      const msg =
        e instanceof DOMException && e.name === 'NotReadableError'
          ? 'The browser lost access to the file. Make sure it is fully downloaded/synced to this computer (not an online-only cloud file) and hasn\'t been moved, then try again.'
          : e instanceof Error
            ? e.message
            : String(e);
      this.error = `Couldn't read "${file.name}": ${msg}`;
    } finally {
      this.loading = null;
    }
  }

  close() {
    builder.clear();
    builder.open = false;
    this.archive?.dispose();
    clearThumbnailCache();
    clearDecodedImages();
    this.archive = null;
    this.selectedId = null;
    this.query = '';
    this.folder = '';
    this.kinds.clear();
    this.exts.clear();
    this.expanded.clear();
  }

  clearFilters() {
    this.query = '';
    this.kinds.clear();
    this.exts.clear();
    this.folder = '';
  }

  toggleKind(kind: Kind, exclusive = false) {
    if (exclusive) {
      const only = this.kinds.size === 1 && this.kinds.has(kind);
      this.kinds.clear();
      if (!only) this.kinds.add(kind);
    } else if (this.kinds.has(kind)) this.kinds.delete(kind);
    else this.kinds.add(kind);
    // Drop extension filters that no longer apply
    for (const ext of [...this.exts]) {
      if (!this.extCounts.some((c) => c.ext === ext)) this.exts.delete(ext);
    }
  }

  toggleExt(ext: string) {
    if (this.exts.has(ext)) this.exts.delete(ext);
    else this.exts.add(ext);
  }

  selectFolder(path: string) {
    this.folder = path;
    // Make sure the folder is visible in the tree
    const parts = path.split('/');
    for (let i = 1; i < parts.length; i++) this.expanded.add(parts.slice(0, i).join('/'));
  }

  toggleExpanded(path: string) {
    if (this.expanded.has(path)) this.expanded.delete(path);
    else this.expanded.add(path);
  }

  openPreview(entry: Entry) {
    this.selectedId = entry.id;
  }

  closePreview() {
    this.selectedId = null;
  }

  step(delta: number) {
    const list = this.results;
    if (!list.length || this.selectedId === null) return;
    const i = list.findIndex((e) => e.id === this.selectedId);
    const next = list[(i + delta + list.length) % list.length];
    this.selectedId = next.id;
  }

  setSort(key: SortKey) {
    if (this.sortKey === key) this.sortDir = this.sortDir === 1 ? -1 : 1;
    else {
      this.sortKey = key;
      this.sortDir = key === 'size' || key === 'date' ? -1 : 1;
    }
  }
}

export const store = new Store();
