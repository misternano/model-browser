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
    return `${base.entry.name} with ${n} part${n === 1 ? '' : 's'} attached`;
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

<div class="fixed inset-0 z-40 overflow-y-auto bg-zinc-950">
  <div class="page flex h-full min-h-[40rem] flex-col py-10">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div class="min-w-0">
        <h1 class="page-title">Builder</h1>
        <p class="page-desc mt-1 truncate">{description}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <div class="seg">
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
        <button type="button" class="btn" onclick={() => viewport?.frameAll()} title="Frame all (F)">Frame</button>
        <button type="button" class="btn" onclick={exportGLB} disabled={!builder.parts.length || exporting}>
          {exporting ? 'Exporting…' : 'Export .glb'}
        </button>
        <button type="button" class="btn-quiet" onclick={() => builder.clear()} disabled={!builder.parts.length}>Clear</button>
        <button type="button" class="btn" onclick={() => (builder.open = false)} title="Esc">Back to files</button>
      </div>
    </header>

    {#if builder.error}
      <p class="error-box mt-6">{builder.error}</p>
    {/if}

    <div class="mt-8 grid min-h-0 flex-1 grid-cols-[15rem_minmax(0,1fr)_15rem] gap-6">
      <aside class="min-h-0 overflow-y-auto">
        <PartPanel />
      </aside>
      <main class="min-h-0 min-w-0">
        <BuilderViewport bind:this={viewport} />
      </main>
      <aside class="min-h-0">
        {#if store.archive}<ModelPicker />{/if}
      </aside>
    </div>

    <p class="note mt-6">
      Click a part to select it · drag a model onto a part to attach it to the nearest bone · W/E/R move, rotate, scale · F frames ·
      Delete removes{builder.busy ? ' · Loading…' : ''}
    </p>
  </div>
</div>
