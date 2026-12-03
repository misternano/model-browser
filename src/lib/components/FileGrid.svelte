<script lang="ts">
  import { SearchX, ChevronUp } from '@lucide/svelte';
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
  <div class="flex h-full flex-col items-center justify-center gap-3 p-10 text-center">
    <div class="flex size-14 items-center justify-center rounded-2xl bg-zinc-900 ring-1 ring-white/5">
      <SearchX class="size-6 text-zinc-500" />
    </div>
    <div>
      <p class="font-medium text-zinc-200">No matching files</p>
      <p class="mt-1 text-sm text-zinc-500">Try a different search or clear some filters.</p>
    </div>
    {#if store.hasFilters}
      <button
        type="button"
        onclick={() => store.clearFilters()}
        class="mt-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
      >
        Clear filters
      </button>
    {/if}
  </div>
{:else if store.view === 'grid'}
  <div class="grid gap-3 p-4" style="grid-template-columns: repeat(auto-fill, minmax({store.thumbSize}px, 1fr));">
    {#each shown as entry (entry.id)}
      {@const meta = KIND_META[entry.kind]}
      {@const pos = store.positions?.get(entry.id)}
      <button
        type="button"
        onclick={() => store.openPreview(entry)}
        class="group relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-white/[0.06] bg-zinc-900/60 text-left transition duration-150 outline-none hover:-translate-y-0.5 hover:border-white/15 hover:bg-zinc-900 hover:shadow-xl hover:shadow-black/40 focus-visible:border-violet-500/60 focus-visible:ring-2 focus-visible:ring-violet-500/30"
        style="content-visibility: auto; contain-intrinsic-size: auto {store.thumbSize + 60}px;"
        title={entry.path}
      >
        <div
          class="relative aspect-square w-full overflow-hidden bg-gradient-to-b from-zinc-800/40 to-zinc-900/40 {entry.kind === 'image'
            ? 'checkerboard'
            : ''}"
        >
          <div class="h-full w-full transition-transform duration-300 group-hover:scale-[1.04]">
            <Thumbnail {entry} />
          </div>
          <span
            class="absolute top-2 left-2 flex items-center gap-1 rounded-md bg-zinc-950/75 px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wide uppercase shadow-sm backdrop-blur-md {meta.text} ring-1 ring-white/10"
          >
            {entry.ext || meta.label}
          </span>
        </div>
        <div class="min-w-0 px-2.5 py-2">
          <p class="truncate text-[13px] font-medium text-zinc-200 group-hover:text-white">
            <Highlight text={entry.name} positions={pos} offset={entry.nameStart} />
          </p>
          <p class="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-zinc-500">
            <span class="shrink-0 tabular-nums">{formatBytes(entry.size)}</span>
            {#if entry.dir && entry.dir !== store.folder}
              <span class="text-zinc-700">·</span>
              <span class="truncate"><Highlight text={entry.dir} positions={pos} /></span>
            {/if}
          </p>
        </div>
      </button>
    {/each}
  </div>
  {#if limit < store.results.length}
    {#key limit}<div use:visible={(v) => v && (limit += PAGE)} class="h-10"></div>{/key}
  {/if}
{:else}
  <div class="p-2">
    <div class="sticky top-0 z-10 grid grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_90px_90px] gap-3 border-b border-white/5 bg-zinc-950/90 px-3 py-2 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase backdrop-blur">
      {#snippet col(key: SortKey, label: string, right = false)}
        <button
          type="button"
          class="flex items-center gap-1 uppercase transition hover:text-zinc-300 {right ? 'justify-end' : ''} {store.sortKey === key
            ? 'text-zinc-200'
            : ''}"
          onclick={() => store.setSort(key)}
        >
          {label}
          {#if store.sortKey === key}
            <ChevronUp class="size-3 transition-transform {store.sortDir === -1 ? 'rotate-180' : ''}" />
          {/if}
        </button>
      {/snippet}
      {@render col('name', 'Name')}
      <span>Folder</span>
      {@render col('type', 'Type')}
      {@render col('size', 'Size', true)}
    </div>
    {#each shown as entry (entry.id)}
      {@const meta = KIND_META[entry.kind]}
      {@const pos = store.positions?.get(entry.id)}
      <button
        type="button"
        onclick={() => store.openPreview(entry)}
        class="grid w-full grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_90px_90px] items-center gap-3 rounded-lg px-3 py-1.5 text-left text-[13px] transition outline-none hover:bg-white/[0.04] focus-visible:bg-violet-500/10"
        style="content-visibility: auto; contain-intrinsic-size: auto 44px;"
        title={entry.path}
      >
        <span class="flex min-w-0 items-center gap-3">
          <span
            class="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-zinc-900 ring-1 ring-white/5 {entry.kind ===
            'image'
              ? 'checkerboard'
              : ''}"
          >
            <Thumbnail {entry} compact />
          </span>
          <span class="truncate text-zinc-200"><Highlight text={entry.name} positions={pos} offset={entry.nameStart} /></span>
        </span>
        <span class="truncate text-zinc-500">
          {#if entry.dir}<Highlight text={entry.dir} positions={pos} />{:else}—{/if}
        </span>
        <span class="flex items-center gap-1.5 text-xs {meta.text}">
          <span class="size-1.5 rounded-full {meta.dot}"></span>
          <span class="font-mono uppercase">{entry.ext || meta.label}</span>
        </span>
        <span class="text-right text-xs text-zinc-500 tabular-nums">{formatBytes(entry.size)}</span>
      </button>
    {/each}
    {#if limit < store.results.length}
      {#key limit}<div use:visible={(v) => v && (limit += PAGE)} class="h-10"></div>{/key}
    {/if}
  </div>
{/if}
