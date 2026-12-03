<script lang="ts">
  import { ChevronUp } from '@lucide/svelte';
  import { store, type SortKey } from '../store.svelte';
  import { formatBytes } from '../archive';
  import { KIND_META, canPreview } from '../kinds';
  import { startEntryDrag, endEntryDrag } from '../dnd.svelte';
  import type { Entry } from '../archive';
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

  /** Models can be dragged into the builder */
  const draggable = (entry: Entry) => entry.kind === 'model' && canPreview(entry.kind, entry.ext);
</script>

{#if store.results.length === 0}
  <div class="drop-box grid place-items-center gap-1 px-5 py-11 text-center">
    <strong class="font-semibold">No matching files</strong>
    {#if store.hasFilters}
      <button type="button" onclick={() => store.clearFilters()} class="text-[0.8125rem] text-faint hover:text-accent">Clear filters</button>
    {:else}
      <span class="text-[0.8125rem] text-faint">Try a different search</span>
    {/if}
  </div>
{:else if store.view === 'grid'}
  <div class="grid gap-3" style="grid-template-columns: repeat(auto-fill, minmax({store.thumbSize}px, 1fr));">
    {#each shown as entry (entry.id)}
      {@const pos = store.positions?.get(entry.id)}
      <button
        type="button"
        onclick={() => store.openPreview(entry)}
        draggable={draggable(entry)}
        ondragstart={(e) => startEntryDrag(e, entry)}
        ondragend={endEntryDrag}
        class="card group flex min-w-0 flex-col overflow-hidden text-left transition-colors duration-200 ease-out hover:border-line-strong hover:bg-surface-2"
        style="content-visibility: auto; contain-intrinsic-size: auto {store.thumbSize + 50}px;"
        title={entry.path}
      >
        <div class="aspect-square w-full border-b border-line bg-field {entry.kind === 'image' ? 'checkerboard' : ''}">
          <Thumbnail {entry} />
        </div>
        <div class="min-w-0 px-3 py-2.5">
          <p class="truncate text-sm font-medium group-hover:text-accent">
            <Highlight text={entry.name} positions={pos} offset={entry.nameStart} />
          </p>
          <p class="hint mt-0.5 truncate tabular-nums">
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
  <div class="card overflow-hidden">
    <div class="grid grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_80px_80px] gap-3 border-b border-line px-4 py-2.5 text-xs font-medium tracking-[0.08em] text-muted uppercase">
      {#snippet col(key: SortKey, label: string, right = false)}
        <button
          type="button"
          class="flex items-center gap-1 uppercase hover:text-fg {right ? 'justify-end' : ''} {store.sortKey === key ? 'text-fg' : ''}"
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
        draggable={draggable(entry)}
        ondragstart={(e) => startEntryDrag(e, entry)}
        ondragend={endEntryDrag}
        class="grid w-full grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_80px_80px] items-center gap-3 border-t border-line px-4 py-2 text-left text-sm transition-colors duration-200 first-of-type:border-t-0 hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none"
        style="content-visibility: auto; contain-intrinsic-size: auto 45px;"
        title={entry.path}
      >
        <span class="flex min-w-0 items-center gap-2.5">
          <span class="size-7 shrink-0 overflow-hidden rounded-md bg-field {entry.kind === 'image' ? 'checkerboard' : ''}">
            <Thumbnail {entry} compact />
          </span>
          <span class="truncate"><Highlight text={entry.name} positions={pos} offset={entry.nameStart} /></span>
        </span>
        <span class="truncate text-[0.8125rem] text-faint">
          {#if entry.dir}<Highlight text={entry.dir} positions={pos} />{:else}—{/if}
        </span>
        <span class="font-mono text-xs text-muted">{entry.ext ? `.${entry.ext}` : KIND_META[entry.kind].label}</span>
        <span class="text-right text-xs text-faint tabular-nums">{formatBytes(entry.size)}</span>
      </button>
    {/each}
    {#if limit < store.results.length}
      {#key limit}<div use:visible={(v) => v && (limit += PAGE)} class="h-10"></div>{/key}
    {/if}
  </div>
{/if}
