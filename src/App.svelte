<script lang="ts">
  import { X } from '@lucide/svelte';
  import { store } from './lib/store.svelte';
  import DropZone from './lib/components/DropZone.svelte';
  import Header from './lib/components/Header.svelte';
  import Sidebar from './lib/components/Sidebar.svelte';
  import Toolbar from './lib/components/Toolbar.svelte';
  import FileGrid from './lib/components/FileGrid.svelte';
  import PreviewModal from './lib/components/PreviewModal.svelte';
  import BuilderView from './lib/builder/BuilderView.svelte';
  import { builder } from './lib/builder/builder.svelte';

  let searchInput = $state<HTMLInputElement>();
  let dragDepth = $state(0);
  let scroller = $state<HTMLDivElement>();

  function onkeydown(e: KeyboardEvent) {
    if (!store.archive || store.selected || builder.open) return;
    const typing = (e.target as HTMLElement).closest('input, textarea, select');
    if ((e.key === '/' && !typing) || (e.key === 'k' && (e.metaKey || e.ctrlKey))) {
      e.preventDefault();
      searchInput?.focus();
      searchInput?.select();
    }
  }

  const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files');

  // Scroll back to top when the result set changes
  $effect(() => {
    void store.results;
    scroller?.scrollTo({ top: 0 });
  });
</script>

<svelte:window
  {onkeydown}
  ondragenter={(e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
  }}
  ondragover={(e) => hasFiles(e) && e.preventDefault()}
  ondragleave={(e) => {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
  }}
  ondrop={(e) => {
    e.preventDefault();
    dragDepth = 0;
    const file = e.dataTransfer?.files?.[0];
    if (file && store.archive) store.open(file);
  }}
/>

{#if !store.archive}
  <main class="h-full overflow-y-auto">
    <DropZone />
  </main>
{:else}
  <div class="flex h-full flex-col">
    <Header bind:searchInput />
    <div class="flex min-h-0 flex-1">
      {#if store.sidebar}
        <div class="hidden md:block">
          <Sidebar />
        </div>
      {/if}
      <main class="flex min-w-0 flex-1 flex-col">
        <Toolbar />
        {#if store.error}
          <div class="mx-4 mt-3 flex items-center gap-2 rounded-md border border-red-900 bg-red-950/50 px-3 py-2 text-sm text-red-300">
            <span class="flex-1">{store.error}</span>
            <button type="button" onclick={() => (store.error = null)} class="text-red-400 hover:text-red-200" title="Dismiss"><X class="size-4" /></button>
          </div>
        {/if}
        <div bind:this={scroller} class="relative min-h-0 flex-1 overflow-y-auto">
          <FileGrid />
        </div>
      </main>
    </div>
  </div>

  {#if store.loading}
    <div class="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/80">
      <p class="text-sm text-zinc-300">Reading {store.loading}…</p>
    </div>
  {/if}

  {#if dragDepth > 0}
    <div class="pointer-events-none fixed inset-0 z-[70] p-3">
      <div class="flex h-full w-full items-center justify-center rounded-lg border border-dashed border-zinc-500 bg-zinc-950/90">
        <p class="text-sm text-zinc-200">Drop to open this zip</p>
      </div>
    </div>
  {/if}
{/if}

{#if builder.open && store.archive}
  <BuilderView />
{/if}

{#if store.selected && store.archive}
  <PreviewModal />
{/if}
