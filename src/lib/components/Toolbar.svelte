<script lang="ts">
  import { LayoutGrid, List, ArrowDown, ArrowUp, X } from '@lucide/svelte';
  import { store, type SortKey } from '../store.svelte';

  let { searchInput = $bindable() }: { searchInput?: HTMLInputElement } = $props();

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

<div class="sticky top-0 z-20 -mx-1 bg-zinc-950 px-1 pt-1 pb-3">
  <div class="flex items-center gap-2">
    <div class="relative min-w-0 flex-1">
      <input
        bind:this={searchInput}
        bind:value={store.query}
        type="text"
        spellcheck="false"
        autocomplete="off"
        placeholder="Search files  ( / )"
        class="field w-full pr-8"
        onkeydown={(e) => {
          if (e.key === 'Escape') {
            if (store.query) store.query = '';
            else searchInput?.blur();
          }
        }}
      />
      {#if store.query}
        <button
          type="button"
          onclick={() => {
            store.query = '';
            searchInput?.focus();
          }}
          class="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded text-zinc-500 hover:text-zinc-200"
          title="Clear search"
        >
          <X class="size-3.5" />
        </button>
      {/if}
    </div>

    <select value={store.sortKey} onchange={(e) => store.setSort(e.currentTarget.value as SortKey)} class="field" title="Sort by">
      {#each sortOptions as o (o.key)}
        <option value={o.key}>{o.label}</option>
      {/each}
    </select>
    <button
      type="button"
      onclick={() => (store.sortDir = store.sortDir === 1 ? -1 : 1)}
      class="btn px-2"
      title={store.sortDir === 1 ? 'Ascending' : 'Descending'}
    >
      {#if store.sortDir === 1}<ArrowUp class="size-4" />{:else}<ArrowDown class="size-4" />{/if}
    </button>
    <div class="seg">
      <button type="button" onclick={() => (store.view = 'grid')} class="seg-btn px-2 {store.view === 'grid' ? 'seg-on' : ''}" title="Grid view">
        <LayoutGrid class="size-4" />
      </button>
      <button type="button" onclick={() => (store.view = 'list')} class="seg-btn px-2 {store.view === 'list' ? 'seg-on' : ''}" title="List view">
        <List class="size-4" />
      </button>
    </div>
  </div>

  <div class="mt-3 flex items-center gap-3 text-sm">
    <nav class="flex min-w-0 flex-1 items-center gap-1">
      <button type="button" onclick={() => (store.folder = '')} class="shrink-0 {crumbs.length ? 'text-zinc-500 hover:text-zinc-200' : 'text-zinc-200'}">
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
      <span class="label ml-2 shrink-0 tabular-nums" data-testid="count">
        {store.results.length.toLocaleString()}
        {store.results.length === 1 ? 'item' : 'items'}
      </span>
    </nav>
    {#if store.view === 'grid'}
      <label class="label hidden items-center gap-2 md:flex">
        Size
        <input type="range" min="112" max="320" step="8" bind:value={store.thumbSize} class="w-24 accent-zinc-400" />
      </label>
    {/if}
  </div>
</div>
