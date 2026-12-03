<script lang="ts">
  import { ChevronRight, LayoutGrid, List, ArrowDownWideNarrow, ArrowUpNarrowWide, HardDrive, ChevronDown } from '@lucide/svelte';
  import { store, type SortKey } from '../store.svelte';

  const crumbs = $derived.by(() => {
    if (!store.folder) return [];
    const parts = store.folder.split('/');
    return parts.map((name, i) => ({ name, path: parts.slice(0, i + 1).join('/') }));
  });

  const sortOptions: { key: SortKey; label: string }[] = $derived([
    { key: 'relevance', label: store.query.trim() ? 'Relevance' : 'Path' },
    { key: 'name', label: 'Name' },
    { key: 'type', label: 'Type' },
    { key: 'size', label: 'Size' },
    { key: 'date', label: 'Modified' },
  ]);
</script>

<div class="flex h-12 shrink-0 items-center gap-3 border-b border-white/5 px-4">
  <nav class="flex min-w-0 flex-1 items-center gap-1 text-sm">
    <button
      type="button"
      onclick={() => (store.folder = '')}
      class="flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-1 transition {crumbs.length
        ? 'text-zinc-500 hover:bg-white/5 hover:text-zinc-200'
        : 'font-medium text-zinc-100'}"
    >
      <HardDrive class="size-3.5" />
      <span class="hidden sm:inline">All</span>
    </button>
    {#each crumbs as crumb, i (crumb.path)}
      <ChevronRight class="size-3.5 shrink-0 text-zinc-600" />
      <button
        type="button"
        onclick={() => store.selectFolder(crumb.path)}
        class="truncate rounded-md px-1.5 py-1 transition {i === crumbs.length - 1
          ? 'font-medium text-zinc-100'
          : 'text-zinc-500 hover:bg-white/5 hover:text-zinc-200'}"
      >
        {crumb.name}
      </button>
    {/each}
    <span class="ml-2 shrink-0 text-xs text-zinc-500 tabular-nums">
      {store.results.length.toLocaleString()}
      {store.results.length === 1 ? 'item' : 'items'}
    </span>
  </nav>

  {#if store.view === 'grid'}
    <label class="hidden items-center gap-2 text-zinc-500 md:flex" title="Thumbnail size">
      <LayoutGrid class="size-3.5" />
      <input
        type="range"
        min="112"
        max="320"
        step="8"
        bind:value={store.thumbSize}
        class="h-1 w-24 cursor-pointer appearance-none rounded-full bg-zinc-800 accent-violet-400"
      />
    </label>
  {/if}

  <div class="flex items-center gap-1">
    <div class="relative">
      <select
        value={store.sortKey}
        onchange={(e) => store.setSort(e.currentTarget.value as SortKey)}
        class="h-8 cursor-pointer appearance-none rounded-lg border border-white/10 bg-zinc-900 pr-7 pl-2.5 text-xs text-zinc-300 transition outline-none hover:border-white/15 focus:border-violet-500/50"
        title="Sort by"
      >
        {#each sortOptions as o (o.key)}
          <option value={o.key}>{o.label}</option>
        {/each}
      </select>
      <ChevronDown class="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-zinc-500" />
    </div>
    <button
      type="button"
      onclick={() => (store.sortDir = store.sortDir === 1 ? -1 : 1)}
      class="flex size-8 items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-zinc-400 transition hover:border-white/15 hover:text-zinc-200"
      title={store.sortDir === 1 ? 'Ascending' : 'Descending'}
    >
      {#if store.sortDir === 1}
        <ArrowUpNarrowWide class="size-3.5" />
      {:else}
        <ArrowDownWideNarrow class="size-3.5" />
      {/if}
    </button>
  </div>

  <div class="flex items-center rounded-lg border border-white/10 bg-zinc-900 p-0.5">
    <button
      type="button"
      onclick={() => (store.view = 'grid')}
      class="flex size-7 items-center justify-center rounded-md transition {store.view === 'grid'
        ? 'bg-white/10 text-white'
        : 'text-zinc-500 hover:text-zinc-200'}"
      title="Grid view"
    >
      <LayoutGrid class="size-3.5" />
    </button>
    <button
      type="button"
      onclick={() => (store.view = 'list')}
      class="flex size-7 items-center justify-center rounded-md transition {store.view === 'list'
        ? 'bg-white/10 text-white'
        : 'text-zinc-500 hover:text-zinc-200'}"
      title="List view"
    >
      <List class="size-3.5" />
    </button>
  </div>
</div>
