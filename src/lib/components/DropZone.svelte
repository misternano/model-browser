<script lang="ts">
  import { Upload } from '@lucide/svelte';
  import { store } from '../store.svelte';

  let input: HTMLInputElement;
  let over = $state(false);

  function choose() {
    if (!store.loading) input.click();
  }
</script>

<main class="mx-auto flex min-h-full max-w-xl flex-col gap-10 px-5 py-8 sm:px-6 sm:py-12">
  <header class="flex items-center justify-between">
    <span class="brand">model browser</span>
  </header>

  <section class="grid gap-4">
    <div>
      <h1 class="title">Open a zip</h1>
      <p class="sub">Browse and preview the models, images and other files inside it. Nothing is uploaded; files stay on your computer.</p>
    </div>

    <div
      role="button"
      tabindex="0"
      aria-label="Choose a .zip to open"
      onclick={choose}
      onkeydown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          choose();
        }
      }}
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
      class="drop-box grid cursor-pointer place-items-center gap-1 px-5 py-11 text-center {over ? 'drop-box-active' : 'drop-box-hover'}"
    >
      <Upload class="mb-2 size-5 text-accent" />
      {#if store.loading}
        <strong class="font-semibold">Reading {store.loading}…</strong>
        <span class="text-[0.8125rem] text-faint">Only the zip's index is read up front</span>
      {:else}
        <strong class="font-semibold">Drop a .zip or click to browse</strong>
        <span class="text-[0.8125rem] text-faint">Any size, including multi-GB archives</span>
      {/if}
    </div>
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
      <p class="text-sm text-bad" role="alert">{store.error}</p>
    {/if}
  </section>

  <footer class="mt-auto text-xs text-faint">
    Previews GLB, glTF, OBJ, FBX, STL, PLY, DAE, 3MF, USD, VOX, 3DS, LWO, VRML, AMF, MD2, LDraw, Gaussian splats and BVH; images incl. TGA, TIFF, DDS, KTX2, HDR and EXR; text, audio and video.
  </footer>
</main>
