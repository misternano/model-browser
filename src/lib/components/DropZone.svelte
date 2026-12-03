<script lang="ts">
  import { Boxes, FileArchive, Upload, LoaderCircle, Box, Image, Search, FolderTree, TriangleAlert } from '@lucide/svelte';
  import { store } from '../store.svelte';

  let input: HTMLInputElement;
  let over = $state(false);

  function onChange(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (file) store.open(file);
    (e.currentTarget as HTMLInputElement).value = '';
  }

  const features = [
    { icon: Box, title: '3D previews', text: 'GLB, glTF, OBJ, FBX, STL, PLY, DAE, 3MF & USDZ' },
    { icon: Image, title: 'Image previews', text: 'PNG, JPG, WebP, GIF, SVG, TGA and more' },
    { icon: Search, title: 'Fuzzy search', text: 'Find any file by name or path instantly' },
    { icon: FolderTree, title: 'Folder tree', text: 'Browse and filter by folder and type' },
  ];
</script>

<div class="relative flex min-h-full items-center justify-center overflow-hidden px-6 py-16">
  <!-- ambient glow -->
  <div class="pointer-events-none absolute inset-0">
    <div class="absolute top-1/4 left-1/2 h-[520px] w-[820px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-600/15 blur-[120px]"></div>
    <div class="absolute right-[10%] bottom-0 h-[320px] w-[420px] rounded-full bg-sky-600/10 blur-[110px]"></div>
    <div
      class="absolute inset-0 opacity-[0.035]"
      style="background-image: radial-gradient(circle at 1px 1px, white 1px, transparent 0); background-size: 28px 28px;"
    ></div>
  </div>

  <div class="relative w-full max-w-2xl">
    <div class="mb-10 flex flex-col items-center text-center">
      <div class="mb-5 flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 shadow-lg shadow-violet-900/40 ring-1 ring-white/20">
        <Boxes class="size-7 text-white" />
      </div>
      <h1 class="text-3xl font-semibold tracking-tight text-white sm:text-4xl">Model Browser</h1>
      <p class="mt-3 max-w-md text-balance text-zinc-400">
        Drop in a zip of assets and browse every model, texture and file inside it — right in your browser. Nothing is uploaded.
      </p>
    </div>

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
      class="group relative flex w-full cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed px-8 py-16 transition-all duration-200 outline-none
        {over
        ? 'scale-[1.01] border-violet-400 bg-violet-500/10'
        : 'border-zinc-700/80 bg-zinc-900/50 hover:border-zinc-500 hover:bg-zinc-900/80 focus-visible:border-violet-400'}"
    >
      {#if store.loading}
        <LoaderCircle class="mb-4 size-10 animate-spin text-violet-400" />
        <p class="text-lg font-medium text-white">Reading archive…</p>
        <p class="mt-1 max-w-full truncate text-sm text-zinc-500">{store.loading}</p>
      {:else}
        <div
          class="mb-5 flex size-16 items-center justify-center rounded-2xl bg-zinc-800/80 ring-1 ring-white/5 transition-transform duration-200 group-hover:-translate-y-1 {over
            ? '-translate-y-1 bg-violet-500/20'
            : ''}"
        >
          {#if over}
            <FileArchive class="size-8 text-violet-300" />
          {:else}
            <Upload class="size-8 text-zinc-300" />
          {/if}
        </div>
        <p class="text-lg font-medium text-white">{over ? 'Release to open' : 'Drop a .zip file here'}</p>
        <p class="mt-1 text-sm text-zinc-500">
          or <span class="text-violet-300 underline-offset-4 group-hover:underline">browse your computer</span>
        </p>
      {/if}
    </button>
    <input bind:this={input} type="file" accept=".zip,application/zip,application/x-zip-compressed" class="hidden" onchange={onChange} />

    {#if store.error}
      <div class="mt-4 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
        <TriangleAlert class="mt-0.5 size-4 shrink-0 text-red-400" />
        <span>{store.error}</span>
      </div>
    {/if}

    <div class="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {#each features as f (f.title)}
        <div class="rounded-2xl border border-white/5 bg-zinc-900/40 p-4">
          <f.icon class="mb-2.5 size-4.5 text-violet-300" />
          <p class="text-sm font-medium text-zinc-200">{f.title}</p>
          <p class="mt-0.5 text-xs leading-relaxed text-zinc-500">{f.text}</p>
        </div>
      {/each}
    </div>
  </div>
</div>
