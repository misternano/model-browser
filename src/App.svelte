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
  let scroller = $state<HTMLDivElement>();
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
    if (scroller && scroller.scrollTop > 0) scroller.scrollTop = 0;
  });

  // On small screens the page scrolls as a whole; freeze it behind the preview and builder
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
  <DropZone />
{:else}
  <!-- Hidden (but kept, so scroll and filters survive) while the builder is open -->
  <div class="page flex flex-col gap-8 py-8 sm:py-12 md:h-full {builder.open ? 'invisible' : ''}" inert={builder.open}>
    <Header />

    {#if store.error}
      <div class="error-box -mt-2 flex items-center gap-2">
        <span class="flex-1">{store.error}</span>
        <button type="button" onclick={() => (store.error = null)} class="icon-btn size-6 text-bad hover:text-fg" title="Dismiss"><X class="size-4" /></button>
      </div>
    {/if}

    <div class="grid gap-6 md:min-h-0 md:flex-1 md:grid-cols-[14rem_minmax(0,1fr)]">
      <aside class="card hidden min-h-0 overflow-y-auto p-2 md:block">
        <Sidebar />
      </aside>
      <main class="flex min-h-0 min-w-0 flex-col gap-4">
        <Toolbar bind:searchInput />
        <div bind:this={scroller} class="-m-1 min-h-0 flex-1 p-1 md:overflow-y-auto">
          <FileGrid />
        </div>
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
        class="drop-box mx-auto grid max-w-xl place-items-center gap-1 px-5 py-8 text-center {overBuilderDrop ? 'drop-box-active' : ''}"
      >
        <strong class="font-semibold">Drop to add to the builder</strong>
        <span class="text-[0.8125rem] text-faint">{drag.entry.name}</span>
      </div>
    </div>
  {/if}

  {#if store.loading}
    <div class="fixed inset-0 z-[60] flex items-center justify-center bg-ink/85 px-5">
      <div class="drop-box grid w-full max-w-xl place-items-center gap-1 px-5 py-11 text-center">
        <strong class="font-semibold">Reading {store.loading}…</strong>
        <span class="text-[0.8125rem] text-faint">Only the zip's index is read; files are extracted as you open them</span>
      </div>
    </div>
  {/if}

  {#if zipDragDepth > 0}
    <div class="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-ink/85 px-5">
      <div class="drop-box drop-box-active grid w-full max-w-xl place-items-center gap-1 px-5 py-11 text-center">
        <strong class="font-semibold">Drop the .zip to open it</strong>
        <span class="text-[0.8125rem] text-faint">It replaces {store.archive.name}</span>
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
