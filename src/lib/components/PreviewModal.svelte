<script lang="ts">
  import { X, ChevronLeft, ChevronRight } from '@lucide/svelte';
  import { store } from '../store.svelte';
  import { formatBytes } from '../archive';
  import { canPreview, KIND_META } from '../kinds';
  import type { ModelStats } from '../three/loadModel';
  import ModelViewer from './ModelViewer.svelte';
  import ImageViewer from './ImageViewer.svelte';
  import TextViewer from './TextViewer.svelte';
  import { builder } from '../builder/builder.svelte';

  const entry = $derived(store.selected!);
  const archive = $derived(store.archive!);
  const index = $derived(store.results.findIndex((e) => e.id === entry.id));

  let stats = $state<ModelStats | null>(null);
  let clipCount = $state(0);
  let dims = $state<{ width: number; height: number } | null>(null);
  let mediaUrl = $state<string | null>(null);
  let copied = $state(false);

  $effect(() => {
    const e = entry;
    dims = null;
    stats = null;
    mediaUrl = null;
    if (e.kind === 'audio' || e.kind === 'video') {
      archive.url(e).then((u) => {
        if (store.selected?.id === e.id) mediaUrl = u;
      });
    }
  });

  /** Other files in the same folder that share this file's name (e.g. textures next to a model) */
  const siblings = $derived.by(() => {
    const stem = entry.stem.toLowerCase();
    return archive.entries
      .filter(
        (e) =>
          e.id !== entry.id &&
          e.dir === entry.dir &&
          (e.stem.toLowerCase().startsWith(stem) || stem.startsWith(e.stem.toLowerCase())),
      )
      .slice(0, 12);
  });

  async function download() {
    const a = document.createElement('a');
    a.href = await archive.url(entry);
    a.download = entry.name;
    a.click();
  }

  async function copyPath() {
    await navigator.clipboard.writeText(entry.path);
    copied = true;
    setTimeout(() => (copied = false), 1200);
  }

  function onkeydown(e: KeyboardEvent) {
    if ((e.target as HTMLElement).closest('input, textarea, select')) return;
    if (e.key === 'Escape') store.closePreview();
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      store.step(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      store.step(-1);
    }
  }

  const fmt = (n: number) => n.toLocaleString();
  const fmtDim = (n: number) => (n >= 100 ? n.toFixed(0) : n >= 1 ? n.toFixed(2) : n.toPrecision(3));
</script>

<svelte:window {onkeydown} />

{#snippet row(label: string, value: string | number)}
  <div class="flex justify-between gap-4 py-1 text-sm">
    <dt class="text-zinc-500">{label}</dt>
    <dd class="truncate text-right text-zinc-200 tabular-nums">{value}</dd>
  </div>
{/snippet}

<div class="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/90 p-4 sm:p-6">
  <button type="button" class="absolute inset-0 cursor-default" onclick={() => store.closePreview()} aria-label="Close preview"></button>

  <div class="relative flex h-full max-h-[60rem] w-full max-w-7xl flex-col rounded-lg border border-zinc-800 bg-zinc-950">
    <div class="flex flex-wrap items-end justify-between gap-4 px-6 pt-6">
      <div class="min-w-0">
        <h2 class="page-title truncate">{entry.name}</h2>
        <p class="page-desc mt-1 truncate">
          {#if entry.dir}
            <button
              type="button"
              class="hover:text-zinc-100"
              title="Show this folder"
              onclick={() => {
                store.selectFolder(entry.dir);
                store.closePreview();
              }}>{entry.dir}</button
            > ·
          {/if}
          {KIND_META[entry.kind].label}{entry.ext ? ` (.${entry.ext})` : ''} · {formatBytes(entry.size)}
        </p>
      </div>
      <div class="flex items-center gap-2">
        {#if entry.kind === 'model' && canPreview(entry.kind, entry.ext)}
          <button
            type="button"
            class="btn"
            onclick={() => {
              builder.add(archive, entry);
              builder.open = true;
              store.closePreview();
            }}
          >
            {builder.parts.length ? 'Add to builder' : 'Open in builder'}
          </button>
        {/if}
        <button type="button" onclick={download} class="btn">Download</button>
        <button type="button" onclick={copyPath} class="btn">{copied ? 'Copied' : 'Copy path'}</button>
        <span class="label ml-2 tabular-nums">{index + 1} / {store.results.length}</span>
        <button type="button" class="btn-icon" title="Previous (←)" onclick={() => store.step(-1)}><ChevronLeft class="size-4" /></button>
        <button type="button" class="btn-icon" title="Next (→)" onclick={() => store.step(1)}><ChevronRight class="size-4" /></button>
        <button type="button" class="btn-icon" title="Close (Esc)" onclick={() => store.closePreview()}><X class="size-4" /></button>
      </div>
    </div>

    <div class="flex min-h-0 flex-1 gap-6 p-6">
      <div class="panel relative min-w-0 flex-1 overflow-hidden">
        {#if !canPreview(entry.kind, entry.ext)}
          <div class="flex h-full items-center justify-center p-6">
            <div class="drop-box w-full max-w-xl px-6 py-12 text-center">
              <span class="text-zinc-200">No preview for {entry.ext ? `.${entry.ext}` : 'this'} files</span>
              <span class="text-zinc-500"> · </span>
              <button type="button" onclick={download} class="text-zinc-400 hover:text-zinc-100">download it</button>
            </div>
          </div>
        {:else if entry.kind === 'model'}
          <ModelViewer
            {archive}
            {entry}
            onstats={(s, c) => {
              stats = s;
              clipCount = c;
            }}
          />
        {:else if entry.kind === 'image'}
          {#key entry.id}
            <ImageViewer {archive} {entry} ondimensions={(d) => (dims = d)} />
          {/key}
        {:else if entry.kind === 'text'}
          <TextViewer {archive} {entry} />
        {:else if entry.kind === 'audio'}
          <div class="flex h-full items-center justify-center p-8">
            {#if mediaUrl}
              {#key mediaUrl}
                <audio src={mediaUrl} controls autoplay class="w-full max-w-md"></audio>
              {/key}
            {/if}
          </div>
        {:else if entry.kind === 'video'}
          <div class="flex h-full items-center justify-center bg-black">
            {#if mediaUrl}
              {#key mediaUrl}
                <!-- svelte-ignore a11y_media_has_caption -->
                <video src={mediaUrl} controls autoplay class="max-h-full max-w-full"></video>
              {/key}
            {/if}
          </div>
        {/if}
      </div>

      <aside class="hidden w-64 shrink-0 space-y-6 overflow-y-auto lg:block">
        <section>
          <h3 class="label mb-1">File</h3>
          <dl>
            {@render row('Modified', entry.date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }))}
            {@render row('Bytes', fmt(entry.size))}
            {#if dims}{@render row('Dimensions', `${dims.width} × ${dims.height}`)}{/if}
          </dl>
        </section>

        {#if entry.kind === 'model' && stats}
          <section>
            <h3 class="label mb-1">Geometry</h3>
            <dl>
              {@render row('Triangles', fmt(stats.triangles))}
              {@render row('Vertices', fmt(stats.vertices))}
              {@render row('Meshes', fmt(stats.meshes))}
              {@render row('Materials', fmt(stats.materials))}
              {@render row('Textures', fmt(stats.textures))}
              {#if stats.bones}{@render row('Bones', fmt(stats.bones))}{/if}
              {@render row('Animations', fmt(clipCount))}
              {@render row('Bounds', `${fmtDim(stats.size.x)} × ${fmtDim(stats.size.y)} × ${fmtDim(stats.size.z)}`)}
            </dl>
          </section>
        {/if}

        {#if siblings.length}
          <section>
            <h3 class="label mb-1">Related files</h3>
            {#each siblings as s (s.id)}
              <button
                type="button"
                onclick={() => store.openPreview(s)}
                class="block w-full truncate py-1 text-left text-sm text-zinc-400 hover:text-zinc-100"
                title={s.path}
              >
                {s.name}
              </button>
            {/each}
          </section>
        {/if}
      </aside>
    </div>
  </div>
</div>
