<script lang="ts">
  import { store } from '../store.svelte';
  import { KIND_META, KIND_ORDER } from '../kinds';
  import FolderTree from './FolderTree.svelte';

  const archive = $derived(store.archive!);
  const total = $derived(store.searched.list.length);
  let showAllExts = $state(false);
  const exts = $derived(showAllExts ? store.extCounts : store.extCounts.slice(0, 14));
</script>

{#snippet heading(label: string, active: boolean, reset: () => void)}
  <h3 class="label mb-1.5 flex h-6 items-center justify-between px-2">
    {label}
    {#if active}
      <button type="button" class="text-[0.75rem] font-normal tracking-normal text-faint normal-case hover:text-fg" onclick={reset}>Reset</button>
    {/if}
  </h3>
{/snippet}

{#snippet item(label: string, count: number, active: boolean, onclick: (e: MouseEvent) => void, title = '')}
  <button
    type="button"
    {onclick}
    {title}
    class="row {active ? 'row-on' : ''}"
  >
    <span class="truncate">{label}</span>
    <span class="hint ml-auto pl-2 tabular-nums">{count.toLocaleString()}</span>
  </button>
{/snippet}

<div class="space-y-5 p-1">
  <section>
    {@render heading('Type', store.kinds.size > 0, () => store.kinds.clear())}
    {@render item('All files', total, store.kinds.size === 0, () => store.kinds.clear())}
    {#each KIND_ORDER as kind (kind)}
      {@const count = store.kindCounts[kind]}
      {#if count > 0 || store.kinds.has(kind)}
        {@render item(
          KIND_META[kind].plural,
          count,
          store.kinds.has(kind),
          (e) => store.toggleKind(kind, !(e.metaKey || e.ctrlKey || e.shiftKey)),
          'Ctrl/⌘/Shift-click to select several',
        )}
      {/if}
    {/each}
  </section>

  {#if store.extCounts.length > 1 || store.exts.size}
    <section>
      {@render heading('Extension', store.exts.size > 0, () => store.exts.clear())}
      <div class="flex flex-wrap gap-1.5 px-2">
        {#each exts as { ext, count } (ext)}
          <button
            type="button"
            onclick={() => store.toggleExt(ext)}
            class="h-6 rounded-full border px-2 font-mono text-[0.6875rem] transition-colors duration-200 {store.exts.has(ext)
              ? 'border-accent text-accent'
              : 'border-line-strong text-muted hover:border-white/30 hover:text-fg'}"
          >
            {ext === '(none)' ? ext : `.${ext}`} <span class="opacity-60">{count}</span>
          </button>
        {/each}
        {#if store.extCounts.length > 14}
          <button type="button" onclick={() => (showAllExts = !showAllExts)} class="text-btn h-6 py-0 text-xs">
            {showAllExts ? 'Less' : `+${store.extCounts.length - 14} more`}
          </button>
        {/if}
      </div>
    </section>
  {/if}

  <section>
    {@render heading('Folders', !!store.folder, () => (store.folder = ''))}
    {@render item('All folders', archive.entries.length, store.folder === '', () => (store.folder = ''))}
    <FolderTree node={archive.tree} />
  </section>

  {#if store.hasFilters}
    <button type="button" onclick={() => store.clearFilters()} class="btn btn-sm w-full">Clear all filters</button>
  {/if}
</div>
