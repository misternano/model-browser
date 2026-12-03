<script lang="ts">
  import { ChevronUp } from '@lucide/svelte';
  import { store, type SortKey } from '../store.svelte';
  import { formatBytes } from '../archive';
  import { KIND_META } from '../kinds';
  import { visible } from '../visible';
  import Thumbnail from './Thumbnail.svelte';
  import Highlight from './Highlight.svelte';

  const PAGE = 240;
  let limit = $state(PAGE);

  // Start from the top of the list whenever the result set changes
  $effect(() => {
    void store.results;
    limit = PAGE;
  });

  const shown = $derived(store.results.slice(0, limit));
</script>

{#if store.results.length === 0}
  <div class="p-10 text-center text-sm text-zinc-500">
    No matching files.
    {#if store.hasFilters}
      <button type="button" onclick={() => store.clearFilters()} class="text-zinc-300 underline hover:text-zinc-100">Clear filters</button>
    {/if}
  </div>
{:else if store.view === 'grid'}
  <div class="grid gap-2 p-3" style="grid-template-columns: repeat(auto-fill, minmax({store.thumbSize}px, 1fr));">
    {#each shown as entry (entry.id)}
      {@const pos = store.positions?.get(entry.id)}
      <button
        type="button"
        onclick={() => store.openPreview(entry)}
        class="flex min-w-0 flex-col overflow-hidden rounded-md border border-zinc-800 text-left hover:border-zinc-600 focus-visible:border-zinc-400 focus-visible:outline-none"
        style="content-visibility: auto; contain-intrinsic-size: auto {store.thumbSize + 50}px;"
        title={entry.path}
      >
        <div class="aspect-square w-full bg-zinc-900 {entry.kind === 'image' ? 'checkerboard' : ''}">
          <Thumbnail {entry} />
        </div>
        <div class="min-w-0 px-2 py-1.5">
          <p class="truncate text-sm text-zinc-200">
            <Highlight text={entry.name} positions={pos} offset={entry.nameStart} />
          </p>
          <p class="truncate text-xs text-zinc-500">
            {formatBytes(entry.size)}{#if entry.dir && entry.dir !== store.folder}{' · '}<Highlight text={entry.dir} positions={pos} />{/if}
          </p>
        </div>
      </button>
    {/each}
  </div>
  {#if limit < store.results.length}
    {#key limit}<div use:visible={(v) => v && (limit += PAGE)} class="h-10"></div>{/key}
  {/if}
{:else}
  <div class="px-2 pb-2">
    <div class="sticky top-0 z-10 grid grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_80px_80px] gap-3 border-b border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-500">
      {#snippet col(key: SortKey, label: string, right = false)}
        <button
          type="button"
          class="flex items-center gap-1 hover:text-zinc-300 {right ? 'justify-end' : ''} {store.sortKey === key ? 'text-zinc-200' : ''}"
          onclick={() => store.setSort(key)}
        >
          {label}
          {#if store.sortKey === key}
            <ChevronUp class="size-3 {store.sortDir === -1 ? 'rotate-180' : ''}" />
          {/if}
        </button>
      {/snippet}
      {@render col('name', 'Name')}
      <span>Folder</span>
      {@render col('type', 'Type')}
      {@render col('size', 'Size', true)}
    </div>
    {#each shown as entry (entry.id)}
      {@const pos = store.positions?.get(entry.id)}
      <button
        type="button"
        onclick={() => store.openPreview(entry)}
        class="grid w-full grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_80px_80px] items-center gap-3 rounded px-3 py-1 text-left text-sm hover:bg-zinc-900 focus-visible:bg-zinc-900 focus-visible:outline-none"
        style="content-visibility: auto; contain-intrinsic-size: auto 36px;"
        title={entry.path}
      >
        <span class="flex min-w-0 items-center gap-2.5">
          <span class="size-7 shrink-0 overflow-hidden rounded bg-zinc-900 {entry.kind === 'image' ? 'checkerboard' : ''}">
            <Thumbnail {entry} compact />
          </span>
          <span class="truncate text-zinc-200"><Highlight text={entry.name} positions={pos} offset={entry.nameStart} /></span>
        </span>
        <span class="truncate text-zinc-500">
          {#if entry.dir}<Highlight text={entry.dir} positions={pos} />{:else}—{/if}
        </span>
        <span class="text-xs text-zinc-400">{entry.ext ? `.${entry.ext}` : KIND_META[entry.kind].label}</span>
        <span class="text-right text-xs text-zinc-500 tabular-nums">{formatBytes(entry.size)}</span>
      </button>
    {/each}
    {#if limit < store.results.length}
      {#key limit}<div use:visible={(v) => v && (limit += PAGE)} class="h-10"></div>{/key}
    {/if}
  </div>
{/if}
