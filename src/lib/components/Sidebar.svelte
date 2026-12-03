<script lang="ts">
  import { Files, HardDrive, X } from '@lucide/svelte';
  import { store } from '../store.svelte';
  import { KIND_META, KIND_ORDER } from '../kinds';
  import FolderTree from './FolderTree.svelte';

  const archive = $derived(store.archive!);
  const total = $derived(store.searched.list.length);
  let showAllExts = $state(false);
  const exts = $derived(showAllExts ? store.extCounts : store.extCounts.slice(0, 14));
</script>

<aside class="flex h-full w-64 shrink-0 flex-col overflow-hidden border-r border-white/5 bg-zinc-950">
  <div class="flex-1 overflow-y-auto px-2 py-3">
    <!-- Types -->
    <section class="mb-5">
      <h3 class="mb-1.5 flex items-center justify-between px-2 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
        Type
        {#if store.kinds.size}
          <button type="button" class="text-[11px] font-medium tracking-normal text-violet-300 normal-case hover:text-violet-200" onclick={() => store.kinds.clear()}>
            Reset
          </button>
        {/if}
      </h3>
      <button
        type="button"
        onclick={() => store.kinds.clear()}
        class="flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-[13px] transition {store.kinds.size === 0
          ? 'bg-white/[0.06] text-white'
          : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'}"
      >
        <Files class="size-4 text-zinc-400" />
        All files
        <span class="ml-auto text-[11px] text-zinc-500 tabular-nums">{total.toLocaleString()}</span>
      </button>
      {#each KIND_ORDER as kind (kind)}
        {@const meta = KIND_META[kind]}
        {@const count = store.kindCounts[kind]}
        {@const active = store.kinds.has(kind)}
        {#if count > 0 || active}
          <button
            type="button"
            onclick={(e) => store.toggleKind(kind, !(e.metaKey || e.ctrlKey || e.shiftKey))}
            title="Click to show only {meta.plural.toLowerCase()} · ⌘/Ctrl/Shift-click to combine"
            class="flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-[13px] transition {active
              ? `${meta.bg} text-white`
              : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'}"
          >
            <meta.icon class="size-4 {meta.text}" />
            {meta.plural}
            <span class="ml-auto text-[11px] tabular-nums {active ? meta.text : 'text-zinc-500'}">{count.toLocaleString()}</span>
          </button>
        {/if}
      {/each}
    </section>

    <!-- Extensions -->
    {#if store.extCounts.length > 1 || store.exts.size}
      <section class="mb-5">
        <h3 class="mb-2 flex items-center justify-between px-2 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
          Extension
          {#if store.exts.size}
            <button type="button" class="text-[11px] font-medium tracking-normal text-violet-300 normal-case hover:text-violet-200" onclick={() => store.exts.clear()}>
              Reset
            </button>
          {/if}
        </h3>
        <div class="flex flex-wrap gap-1.5 px-2">
          {#each exts as { ext, count, kind } (ext)}
            {@const active = store.exts.has(ext)}
            {@const meta = KIND_META[kind]}
            <button
              type="button"
              onclick={() => store.toggleExt(ext)}
              class="flex h-6 items-center gap-1.5 rounded-md border px-2 font-mono text-[11px] transition {active
                ? `border-transparent ${meta.bg} ${meta.text} ring-1 ${meta.ring}`
                : 'border-white/5 bg-white/[0.03] text-zinc-400 hover:border-white/10 hover:text-zinc-200'}"
            >
              <span class="size-1.5 rounded-full {meta.dot}"></span>
              {ext === '(none)' ? ext : `.${ext}`}
              <span class="text-zinc-500">{count}</span>
            </button>
          {/each}
          {#if store.extCounts.length > 14}
            <button
              type="button"
              onclick={() => (showAllExts = !showAllExts)}
              class="h-6 rounded-md px-2 text-[11px] text-zinc-500 hover:text-zinc-300"
            >
              {showAllExts ? 'Show less' : `+${store.extCounts.length - 14} more`}
            </button>
          {/if}
        </div>
      </section>
    {/if}

    <!-- Folders -->
    <section>
      <h3 class="mb-1.5 flex items-center justify-between px-2 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
        Folders
        {#if store.folder}
          <button type="button" class="text-[11px] font-medium tracking-normal text-violet-300 normal-case hover:text-violet-200" onclick={() => (store.folder = '')}>
            Reset
          </button>
        {/if}
      </h3>
      <button
        type="button"
        onclick={() => (store.folder = '')}
        class="flex h-7 w-full items-center gap-1.5 rounded-md px-2 text-[13px] transition {store.folder === ''
          ? 'bg-violet-500/15 text-violet-100'
          : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'}"
        title={archive.name}
      >
        <HardDrive class="size-3.5 shrink-0 {store.folder === '' ? 'text-violet-300' : 'text-zinc-500'}" />
        <span class="truncate">{archive.name}</span>
        <span class="ml-auto shrink-0 pl-2 text-[11px] text-zinc-600 tabular-nums">{archive.entries.length}</span>
      </button>
      <div class="mt-0.5">
        <FolderTree node={archive.tree} />
      </div>
    </section>
  </div>

  {#if store.hasFilters}
    <div class="border-t border-white/5 p-2">
      <button
        type="button"
        onclick={() => store.clearFilters()}
        class="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg text-xs font-medium text-zinc-400 transition hover:bg-white/5 hover:text-zinc-200"
      >
        <X class="size-3.5" /> Clear all filters
      </button>
    </div>
  {/if}
</aside>
