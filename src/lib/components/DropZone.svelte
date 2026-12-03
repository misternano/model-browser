<script lang="ts">
  import { store } from '../store.svelte';

  let input: HTMLInputElement;
  let over = $state(false);
</script>

<div class="mx-auto flex min-h-full max-w-xl flex-col justify-center px-6 py-16">
  <h1 class="page-title">Model Browser</h1>
  <p class="page-desc mt-1">Open a .zip to browse the models, images and other files inside it. Files stay on your computer.</p>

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
    class="drop-box mt-6 w-full px-6 py-12 text-center {over ? 'drop-box-active' : 'hover:border-zinc-500'}"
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
    <p class="error-box mt-4">{store.error}</p>
  {/if}

  <p class="note mt-6">
    Previews: GLB, glTF, OBJ, FBX, STL, PLY, DAE, 3MF, USDZ, common image formats (incl. TGA), text, audio and video.
  </p>
</div>
