<script lang="ts">
  import { store } from '../store.svelte';

  let input: HTMLInputElement;
  let over = $state(false);
</script>

<div class="mx-auto flex min-h-full max-w-xl flex-col justify-center px-6 py-16">
  <h1 class="text-xl font-semibold text-zinc-100">Model Browser</h1>
  <p class="mt-1 text-sm text-zinc-400">
    Open a .zip to browse the models, images and other files inside it. Files stay on your computer.
  </p>

  <button
    type="button"
    onclick={() => input.click()}
    ondragenter={(e) => {
      e.preventDefault();
      over = true;
    }}
    ondragover={(e) => e.preventDefault()}
    ondragleave={() => (over = false)}
    ondrop={(e) => {
      e.preventDefault();
      over = false;
      const file = e.dataTransfer?.files?.[0];
      if (file) store.open(file);
    }}
    disabled={!!store.loading}
    class="mt-6 w-full rounded-lg border border-dashed px-6 py-12 text-center text-sm transition-colors {over
      ? 'border-zinc-400 bg-zinc-900'
      : 'border-zinc-700 hover:border-zinc-500'}"
  >
    {#if store.loading}
      <span class="text-zinc-300">Reading {store.loading}…</span>
    {:else}
      <span class="text-zinc-200">Drop a .zip here</span>
      <span class="text-zinc-500"> or click to choose a file</span>
    {/if}
  </button>
  <input
    bind:this={input}
    type="file"
    accept=".zip,application/zip,application/x-zip-compressed"
    class="hidden"
    onchange={(e) => {
      const file = e.currentTarget.files?.[0];
      if (file) store.open(file);
      e.currentTarget.value = '';
    }}
  />

  {#if store.error}
    <p class="mt-4 rounded-md border border-red-900 bg-red-950/50 px-3 py-2 text-sm text-red-300">{store.error}</p>
  {/if}

  <p class="mt-6 text-xs leading-relaxed text-zinc-500">
    Previews: GLB, glTF, OBJ, FBX, STL, PLY, DAE, 3MF, USDZ, common image formats (incl. TGA), text, audio and video.
  </p>
</div>
