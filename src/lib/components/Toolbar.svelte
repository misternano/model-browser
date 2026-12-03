<script lang="ts">
  import { LayoutGrid, List, ArrowDown, ArrowUp } from '@lucide/svelte';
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

<div class="flex h-10 shrink-0 items-center gap-3 border-b border-zinc-800 px-4 text-sm">
  <nav class="flex min-w-0 flex-1 items-center gap-1">
    <button
      type="button"
      onclick={() => (store.folder = '')}
      class="shrink-0 {crumbs.length ? 'text-zinc-500 hover:text-zinc-200' : 'text-zinc-200'}"
    >
      All files
    </button>
    {#each crumbs as crumb, i (crumb.path)}
      <span class="text-zinc-600">/</span>
      <button
        type="button"
        onclick={() => store.selectFolder(crumb.path)}
        class="truncate {i === crumbs.length - 1 ? 'text-zinc-200' : 'text-zinc-500 hover:text-zinc-200'}"
      >
        {crumb.name}
      </button>
    {/each}
    <span class="ml-2 shrink-0 text-xs text-zinc-500 tabular-nums" data-testid="count">
      {store.results.length.toLocaleString()}
      {store.results.length === 1 ? 'item' : 'items'}
    </span>
  </nav>

  {#if store.view === 'grid'}
    <input
      type="range"
      min="112"
      max="320"
      step="8"
      bind:value={store.thumbSize}
      title="Thumbnail size"
      class="hidden w-24 accent-zinc-400 md:block"
    />
  {/if}

  <div class="flex items-center gap-1">
    <select
      value={store.sortKey}
      onchange={(e) => store.setSort(e.currentTarget.value as SortKey)}
      class="h-7 rounded-md border border-zinc-800 bg-zinc-900 px-1.5 text-xs text-zinc-300 outline-none"
      title="Sort by"
    >
      {#each sortOptions as o (o.key)}
        <option value={o.key}>{o.label}</option>
      {/each}
    </select>
    <button
      type="button"
      onclick={() => (store.sortDir = store.sortDir === 1 ? -1 : 1)}
      class="flex size-7 items-center justify-center rounded-md border border-zinc-800 text-zinc-400 hover:text-zinc-200"
      title={store.sortDir === 1 ? 'Ascending' : 'Descending'}
    >
      {#if store.sortDir === 1}<ArrowUp class="size-3.5" />{:else}<ArrowDown class="size-3.5" />{/if}
    </button>
  </div>

  <div class="flex items-center rounded-md border border-zinc-800">
    <button
      type="button"
      onclick={() => (store.view = 'grid')}
      class="flex size-7 items-center justify-center {store.view === 'grid' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-500 hover:text-zinc-200'}"
      title="Grid view"
    >
      <LayoutGrid class="size-3.5" />
    </button>
    <button
      type="button"
      onclick={() => (store.view = 'list')}
      class="flex size-7 items-center justify-center {store.view === 'list' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-500 hover:text-zinc-200'}"
      title="List view"
    >
      <List class="size-3.5" />
    </button>
  </div>
</div>
