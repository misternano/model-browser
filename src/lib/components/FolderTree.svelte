<script lang="ts">
  import { ChevronRight } from '@lucide/svelte';
  import type { FolderNode } from '../archive';
  import { store } from '../store.svelte';
  import Self from './FolderTree.svelte';

  let { node, depth = 0 }: { node: FolderNode; depth?: number } = $props();
</script>

{#each node.children as child (child.path)}
  {@const open = store.expanded.has(child.path)}
  {@const active = store.folder === child.path}
  <div
    class="flex h-7 items-center rounded pr-2 text-sm {active ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'}"
    style="padding-left: {depth * 12}px"
  >
    <button
      type="button"
      class="flex size-6 shrink-0 items-center justify-center text-zinc-500 hover:text-zinc-200 {child.children.length ? '' : 'invisible'}"
      onclick={() => store.toggleExpanded(child.path)}
      aria-label={open ? 'Collapse' : 'Expand'}
    >
      <ChevronRight class="size-3.5 {open ? 'rotate-90' : ''}" />
    </button>
    <button
      type="button"
      class="flex min-w-0 flex-1 items-center text-left"
      onclick={() => store.selectFolder(active ? '' : child.path)}
      title={child.path}
    >
      <span class="truncate">{child.name}</span>
      <span class="ml-auto shrink-0 pl-2 text-xs text-zinc-500 tabular-nums">{child.totalCount}</span>
    </button>
  </div>
  {#if open && child.children.length}
    <Self node={child} depth={depth + 1} />
  {/if}
{/each}
