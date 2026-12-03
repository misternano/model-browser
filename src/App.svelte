<script lang="ts">
  import { X } from '@lucide/svelte';
  import { store } from './lib/store.svelte';
  import { builder } from './lib/builder/builder.svelte';
  import { drag, droppedEntryId, endEntryDrag, isEntryDrag } from './lib/dnd.svelte';
  import DropZone from './lib/components/DropZone.svelte';
  import Header from './lib/components/Header.svelte';
  import Sidebar from './lib/components/Sidebar.svelte';
  import Toolbar from './lib/components/Toolbar.svelte';
  import FileGrid from './lib/components/FileGrid.svelte';
  import PreviewModal from './lib/components/PreviewModal.svelte';
  import BuilderView from './lib/builder/BuilderView.svelte';

  let searchInput = $state<HTMLInputElement>();
  let resultsTop = $state<HTMLDivElement>();
  let zipDragDepth = $state(0);
  let overBuilderDrop = $state(false);

  function onkeydown(e: KeyboardEvent) {
    if (!store.archive || store.selected || builder.open) return;
    const typing = (e.target as HTMLElement).closest('input, textarea, select');
    if ((e.key === '/' && !typing) || (e.key === 'k' && (e.metaKey || e.ctrlKey))) {
      e.preventDefault();
      searchInput?.focus();
      searchInput?.select();
    }
  }

  const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');

  // When the results change while scrolled down, jump back to the top of them
  $effect(() => {
    void store.results;
    if (!resultsTop) return;
    const y = resultsTop.getBoundingClientRect().top + window.scrollY - 120;
    if (window.scrollY > y) window.scrollTo({ top: Math.max(0, y) });
  });

  // The page scrolls as a whole; freeze it behind the preview and builder
  $effect(() => {
    document.documentElement.style.overflow = store.selected || builder.open ? 'hidden' : '';
  });

  function addDroppedToBuilder(e: DragEvent) {
    e.preventDefault();
    overBuilderDrop = false;
    const id = droppedEntryId(e);
    const entry = id === null ? null : store.archive?.entries[id];
    endEntryDrag();
    if (!entry || !store.archive) return;
    builder.add(store.archive, entry);
    builder.open = true;
  }
</script>

<svelte:window
  {onkeydown}
  ondragenter={(e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    zipDragDepth++;
  }}
  ondragover={(e) => hasFiles(e) && e.preventDefault()}
  ondragleave={(e) => {
    if (hasFiles(e)) zipDragDepth = Math.max(0, zipDragDepth - 1);
  }}
  ondrop={(e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    zipDragDepth = 0;
    const file = e.dataTransfer?.files?.[0];
    if (file && store.archive) store.open(file);
  }}
/>

{#if !store.archive}
  <main class="h-full overflow-y-auto">
    <DropZone />
  </main>
{:else}
  <div class="page py-10">
    <Header />

    {#if store.error}
      <div class="error-box mt-6 flex items-center gap-2">
        <span class="flex-1">{store.error}</span>
        <button type="button" onclick={() => (store.error = null)} class="text-red-400 hover:text-red-200" title="Dismiss"><X class="size-4" /></button>
      </div>
    {/if}

    <div class="mt-8 grid items-start gap-8 md:grid-cols-[13rem_minmax(0,1fr)]">
      <aside class="hidden md:sticky md:top-4 md:block md:max-h-[calc(100vh-2rem)] md:overflow-y-auto md:pb-4">
        <Sidebar />
      </aside>
      <main class="min-w-0">
        <Toolbar bind:searchInput />
        <div bind:this={resultsTop}></div>
        <FileGrid />
      </main>
    </div>
  </div>

  {#if drag.entry && !builder.open}
    <div class="fixed inset-x-0 bottom-6 z-30 px-6">
      <div
        role="region"
        aria-label="Add to builder"
        ondragover={(e) => {
          if (!isEntryDrag(e)) return;
          e.preventDefault();
          overBuilderDrop = true;
        }}
        ondragleave={() => (overBuilderDrop = false)}
        ondrop={addDroppedToBuilder}
        class="drop-box mx-auto max-w-xl bg-zinc-950 px-6 py-8 text-center {overBuilderDrop ? 'drop-box-active' : ''}"
      >
        <span class="text-zinc-200">Drop here to add {drag.entry.name} to the builder</span>
      </div>
    </div>
  {/if}

  {#if store.loading}
    <div class="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/90 px-6">
      <div class="drop-box w-full max-w-xl px-6 py-12 text-center text-zinc-300">Reading {store.loading}…</div>
    </div>
  {/if}

  {#if zipDragDepth > 0}
    <div class="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-zinc-950/90 px-6">
      <div class="drop-box drop-box-active w-full max-w-xl px-6 py-12 text-center">
        <span class="text-zinc-200">Drop the .zip</span><span class="text-zinc-500"> to open it instead</span>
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
