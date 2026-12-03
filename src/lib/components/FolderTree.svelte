<script lang="ts">
  import { ChevronRight, Folder, FolderOpen } from '@lucide/svelte';
  import type { FolderNode } from '../archive';
  import { store } from '../store.svelte';
  import Self from './FolderTree.svelte';

  let { node, depth = 0 }: { node: FolderNode; depth?: number } = $props();
</script>

{#each node.children as child (child.path)}
  {@const open = store.expanded.has(child.path)}
  {@const active = store.folder === child.path}
  <div>
    <div
      class="group flex h-7 items-center rounded-md pr-2 text-[13px] transition {active
        ? 'bg-violet-500/15 text-violet-100'
        : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'}"
      style="padding-left: {depth * 12 + 4}px"
    >
      <button
        type="button"
        class="flex size-5 shrink-0 items-center justify-center rounded text-zinc-500 hover:text-zinc-200 {child.children.length
          ? ''
          : 'invisible'}"
        onclick={() => store.toggleExpanded(child.path)}
        aria-label={open ? 'Collapse' : 'Expand'}
      >
        <ChevronRight class="size-3.5 transition-transform duration-150 {open ? 'rotate-90' : ''}" />
      </button>
      <button
        type="button"
        class="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        onclick={() => store.selectFolder(active ? '' : child.path)}
        ondblclick={() => store.toggleExpanded(child.path)}
        title={child.path}
      >
        {#if open && child.children.length}
          <FolderOpen class="size-3.5 shrink-0 {active ? 'text-violet-300' : 'text-zinc-500'}" />
        {:else}
          <Folder class="size-3.5 shrink-0 {active ? 'text-violet-300' : 'text-zinc-500'}" />
        {/if}
        <span class="truncate">{child.name}</span>
        <span class="ml-auto shrink-0 pl-2 text-[11px] tabular-nums {active ? 'text-violet-300/70' : 'text-zinc-600'}"
          >{child.totalCount}</span
        >
      </button>
    </div>
    {#if open && child.children.length}
      <Self node={child} depth={depth + 1} />
    {/if}
  </div>
{/each}
