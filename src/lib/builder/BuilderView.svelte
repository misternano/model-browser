<script lang="ts">
  import { X } from '@lucide/svelte';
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

  async function exportGLB() {
    exporting = true;
    builder.error = null;
    try {
      const name = builder.base?.entry.stem ?? 'build';
      await builder.exportGLB(`${name}-build.glb`);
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

<div class="fixed inset-0 z-40 flex flex-col bg-zinc-950">
  <div class="flex h-10 shrink-0 items-center gap-3 border-b border-zinc-800 px-3 text-sm">
    <span class="text-zinc-100">Builder</span>

    <div class="flex items-center rounded-md border border-zinc-800">
      {#each modes as m (m.mode)}
        <button
          type="button"
          onclick={() => (builder.mode = m.mode)}
          title="{m.label} ({m.key})"
          class="h-7 px-2.5 text-xs {builder.mode === m.mode ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'}"
        >
          {m.label}
        </button>
      {/each}
    </div>
    <button type="button" onclick={() => viewport?.frameAll()} title="Frame all (F)" class="h-7 rounded-md px-2 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200">
      Frame
    </button>

    {#if builder.busy}<span class="text-xs text-zinc-500">Loading…</span>{/if}
    {#if builder.error}
      <span class="min-w-0 truncate text-xs text-red-400" title={builder.error}>{builder.error}</span>
    {/if}

    <div class="ml-auto flex items-center gap-1">
      <button
        type="button"
        onclick={exportGLB}
        disabled={!builder.parts.length || exporting}
        class="h-7 rounded-md bg-zinc-100 px-2.5 text-xs font-medium text-zinc-900 hover:bg-white disabled:opacity-40"
      >
        {exporting ? 'Exporting…' : 'Export .glb'}
      </button>
      <button
        type="button"
        onclick={() => builder.clear()}
        disabled={!builder.parts.length}
        class="h-7 rounded-md px-2.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-40"
      >
        Clear
      </button>
      <button
        type="button"
        onclick={() => (builder.open = false)}
        title="Close builder (Esc)"
        class="flex size-7 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
      >
        <X class="size-4" />
      </button>
    </div>
  </div>

  <div class="flex min-h-0 flex-1">
    <aside class="w-72 shrink-0 border-r border-zinc-800">
      <PartPanel />
    </aside>
    <main class="min-w-0 flex-1">
      <BuilderViewport bind:this={viewport} />
    </main>
    <aside class="w-72 shrink-0 border-l border-zinc-800">
      {#if store.archive}<ModelPicker />{/if}
    </aside>
  </div>

  <p class="shrink-0 border-t border-zinc-800 px-3 py-1.5 text-xs text-zinc-500">
    Click a part to select it · W/E/R move/rotate/scale · F frame · Delete removes · Attached parts follow their bone when the parent animates
  </p>
</div>
