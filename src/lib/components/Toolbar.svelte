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

<div class="card sticky top-2 z-20 p-3 md:static">
  <div class="flex items-center gap-2">
    <div class="relative min-w-0 flex-1">
      <input
        bind:this={searchInput}
        bind:value={store.query}
        type="text"
        spellcheck="false"
        autocomplete="off"
        placeholder="Search files  ( / )"
        class="field w-full pr-9"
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
          class="icon-btn absolute top-1/2 right-1.5 size-7 -translate-y-1/2"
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
      class="btn px-3"
      title={store.sortDir === 1 ? 'Ascending' : 'Descending'}
    >
      {#if store.sortDir === 1}<ArrowUp class="size-4" />{:else}<ArrowDown class="size-4" />{/if}
    </button>
    <div class="seg">
      <button type="button" onclick={() => (store.view = 'grid')} class="seg-btn px-2.5 {store.view === 'grid' ? 'seg-on' : ''}" title="Grid view">
        <LayoutGrid class="size-4" />
      </button>
      <button type="button" onclick={() => (store.view = 'list')} class="seg-btn px-2.5 {store.view === 'list' ? 'seg-on' : ''}" title="List view">
        <List class="size-4" />
      </button>
    </div>
  </div>

  <div class="mt-3 flex items-center gap-3 px-1 text-[0.8125rem]">
    <nav class="flex min-w-0 flex-1 items-center gap-1">
      <button type="button" onclick={() => (store.folder = '')} class="shrink-0 {crumbs.length ? 'text-faint hover:text-fg' : 'font-medium text-fg'}">
        All files
      </button>
      {#each crumbs as crumb, i (crumb.path)}
        <span class="text-faint">/</span>
        <button
          type="button"
          onclick={() => store.selectFolder(crumb.path)}
          class="truncate {i === crumbs.length - 1 ? 'font-medium text-fg' : 'text-faint hover:text-fg'}"
        >
          {crumb.name}
        </button>
      {/each}
      <span class="hint ml-2 shrink-0 tabular-nums" data-testid="count">
        {store.results.length.toLocaleString()}
        {store.results.length === 1 ? 'item' : 'items'}
      </span>
    </nav>
    {#if store.view === 'grid'}
      <label class="label hidden items-center gap-2.5 md:flex">
        Size
        <input type="range" min="112" max="320" step="8" bind:value={store.thumbSize} class="w-24 accent-accent" />
      </label>
    {/if}
  </div>
</div>
