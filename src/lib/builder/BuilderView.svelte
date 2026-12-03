<script lang="ts">
  import { builder, type GizmoMode } from './builder.svelte';
  import { store } from '../store.svelte';
  import BuilderViewport from './BuilderViewport.svelte';
  import PartPanel from './PartPanel.svelte';
  import ModelPicker from './ModelPicker.svelte';

  let viewport = $state<ReturnType<typeof BuilderViewport>>();
  let exporting = $state(false);

  const modes: { mode: GizmoMode; label: string; key: string }[] = [
    { mode: 'translate', label: 'Move', key: 'W' },
    { mode: 'rotate', label: 'Rotate', key: 'E' },
    { mode: 'scale', label: 'Scale', key: 'R' },
  ];

  const description = $derived.by(() => {
    void builder.version;
    const base = builder.base;
    if (!base) return 'Pick or drop a base model to start, then add parts to it.';
    const n = builder.parts.length - 1;
    return `${n} part${n === 1 ? '' : 's'} attached`;
  });

  async function exportGLB() {
    exporting = true;
    builder.error = null;
    try {
      await builder.exportGLB(`${builder.base?.entry.stem ?? 'build'}-build.glb`);
    } catch (e) {
      console.error(e);
      builder.error = `Export failed: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      exporting = false;
    }
  }

  function onkeydown(e: KeyboardEvent) {
    if ((e.target as HTMLElement).closest('input, textarea, select')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'w') builder.mode = 'translate';
    else if (k === 'e') builder.mode = 'rotate';
    else if (k === 'r') builder.mode = 'scale';
    else if (k === 'f') viewport?.frameAll();
    else if ((e.key === 'Delete' || e.key === 'Backspace') && builder.selectedId !== null) builder.removeWithConfirm(builder.selectedId);
    else if (e.key === 'Escape') {
      if (builder.selectedId !== null) builder.selectedId = null;
      else builder.open = false;
    } else return;
    e.preventDefault();
  }
</script>

<svelte:window {onkeydown} />

<div class="fixed inset-0 z-40 overflow-y-auto">
  <div class="page flex h-full min-h-[36rem] flex-col gap-5 pb-5">
    <header class="-mb-1 flex h-12 items-center justify-between gap-4 border-b border-line">
      <span class="brand">model browser</span>
      <button type="button" class="text-btn" onclick={() => (builder.open = false)} title="Esc">Back to files</button>
    </header>

    <section class="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div class="min-w-0">
        <p class="eyebrow mb-1">Builder</p>
        <h1 class="title-lg truncate pb-0.5">{builder.base?.entry.name ?? 'New build'}</h1>
        <p class="meta mt-1 truncate">{description}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <div class="seg seg-sm">
          {#each modes as m (m.mode)}
            <button
              type="button"
              onclick={() => (builder.mode = m.mode)}
              title="{m.label} ({m.key})"
              class="seg-btn {builder.mode === m.mode ? 'seg-on' : ''}"
            >
              {m.label}
            </button>
          {/each}
        </div>
        <button type="button" class="btn btn-sm" onclick={() => viewport?.frameAll()} title="Frame all (F)">Frame</button>
        <button type="button" class="text-btn" onclick={() => builder.clear()} disabled={!builder.parts.length}>Clear</button>
        <button type="button" class="btn btn-sm btn-accent" onclick={exportGLB} disabled={!builder.parts.length || exporting}>
          {exporting ? 'Exporting…' : 'Export .glb'}
        </button>
      </div>
    </section>

    {#if builder.error}
      <p class="error-box -mt-2">{builder.error}</p>
    {/if}

    <div class="grid min-h-0 flex-1 grid-cols-[17rem_minmax(0,1fr)_17rem] gap-5">
      <aside class="card min-h-0 overflow-y-auto p-3">
        <PartPanel />
      </aside>
      <main class="min-h-0 min-w-0">
        <BuilderViewport bind:this={viewport} />
      </main>
      <aside class="card min-h-0 p-3">
        {#if store.archive}<ModelPicker />{/if}
      </aside>
    </div>

    <footer class="-mt-1 text-xs text-faint">
      Click a part to select it · drag a model onto a part to attach it to the nearest bone · W/E/R move, rotate, scale · F frames ·
      Delete removes{builder.busy ? ' · Loading…' : ''}
    </footer>
  </div>
</div>
