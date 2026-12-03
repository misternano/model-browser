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
  <h3 class="mb-1 flex items-center justify-between px-2 text-xs font-medium text-zinc-500">
    {label}
    {#if active}
      <button type="button" class="text-zinc-400 hover:text-zinc-100" onclick={reset}>Reset</button>
    {/if}
  </h3>
{/snippet}

{#snippet item(label: string, count: number, active: boolean, onclick: (e: MouseEvent) => void, title = '')}
  <button
    type="button"
    {onclick}
    {title}
    class="flex h-7 w-full items-center rounded px-2 text-sm {active
      ? 'bg-zinc-800 text-zinc-100'
      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'}"
  >
    {label}
    <span class="ml-auto text-xs text-zinc-500 tabular-nums">{count.toLocaleString()}</span>
  </button>
{/snippet}

<aside class="flex h-full w-60 shrink-0 flex-col border-r border-zinc-800">
  <div class="flex-1 overflow-y-auto px-2 py-3">
    <section class="mb-5">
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
      <section class="mb-5">
        {@render heading('Extension', store.exts.size > 0, () => store.exts.clear())}
        <div class="flex flex-wrap gap-1 px-2">
          {#each exts as { ext, count } (ext)}
            <button
              type="button"
              onclick={() => store.toggleExt(ext)}
              class="h-6 rounded border px-1.5 font-mono text-xs {store.exts.has(ext)
                ? 'border-zinc-500 bg-zinc-800 text-zinc-100'
                : 'border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'}"
            >
              {ext === '(none)' ? ext : `.${ext}`} <span class="text-zinc-500">{count}</span>
            </button>
          {/each}
          {#if store.extCounts.length > 14}
            <button type="button" onclick={() => (showAllExts = !showAllExts)} class="h-6 px-1.5 text-xs text-zinc-500 hover:text-zinc-300">
              {showAllExts ? 'Less' : `+${store.extCounts.length - 14} more`}
            </button>
          {/if}
        </div>
      </section>
    {/if}

    <section>
      {@render heading('Folders', !!store.folder, () => (store.folder = ''))}
      {@render item(archive.name, archive.entries.length, store.folder === '', () => (store.folder = ''))}
      <FolderTree node={archive.tree} />
    </section>
  </div>

  {#if store.hasFilters}
    <button
      type="button"
      onclick={() => store.clearFilters()}
      class="h-9 border-t border-zinc-800 text-xs text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
    >
      Clear all filters
    </button>
  {/if}
</aside>
