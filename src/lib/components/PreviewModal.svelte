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
    const field = (e.target as HTMLElement).closest('input, textarea, select');
    // Sliders keep their arrow keys, but Escape still closes
    if (field && !(e.key === 'Escape' && (field as HTMLInputElement).type === 'range')) return;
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
  <div class="flex justify-between gap-4 border-t border-line py-2 text-[0.8125rem] first:border-t-0">
    <dt class="text-faint">{label}</dt>
    <dd class="truncate text-right tabular-nums">{value}</dd>
  </div>
{/snippet}

<div class="fixed inset-0 z-50 flex items-center justify-center bg-ink/85 p-4 sm:p-6">
  <button type="button" class="absolute inset-0 cursor-default" onclick={() => store.closePreview()} aria-label="Close preview"></button>

  <div class="card relative flex h-full max-h-[60rem] w-full max-w-7xl flex-col">
    <div class="flex flex-wrap items-end justify-between gap-4 px-6 pt-6">
      <div class="min-w-0">
        <p class="eyebrow">{KIND_META[entry.kind].label}{entry.ext ? ` · .${entry.ext}` : ''}</p>
        <h2 class="title-sm truncate">{entry.name}</h2>
        <p class="meta truncate">
          {#if entry.dir}
            <button
              type="button"
              class="hover:text-accent"
              title="Show this folder"
              onclick={() => {
                store.selectFolder(entry.dir);
                store.closePreview();
              }}>{entry.dir}</button
            > ·
          {/if}
          {formatBytes(entry.size)}
        </p>
      </div>
      <div class="flex items-center gap-2">
        {#if entry.kind === 'model' && canPreview(entry.kind, entry.ext)}
          <button
            type="button"
            class="btn btn-sm btn-accent"
            onclick={() => {
              builder.add(archive, entry);
              builder.open = true;
              store.closePreview();
            }}
          >
            {builder.parts.length ? 'Add to builder' : 'Open in builder'}
          </button>
        {/if}
        <button type="button" onclick={download} class="btn btn-sm">Download</button>
        <button type="button" onclick={copyPath} class="btn btn-sm">{copied ? 'Copied' : 'Copy path'}</button>
        <span class="hint ml-2 tabular-nums">{index + 1} / {store.results.length}</span>
        <button type="button" class="icon-btn" title="Previous (←)" onclick={() => store.step(-1)}><ChevronLeft class="size-4" /></button>
        <button type="button" class="icon-btn" title="Next (→)" onclick={() => store.step(1)}><ChevronRight class="size-4" /></button>
        <button type="button" class="icon-btn" title="Close (Esc)" onclick={() => store.closePreview()}><X class="size-4" /></button>
      </div>
    </div>

    <div class="flex min-h-0 flex-1 gap-6 p-6">
      <div class="relative min-w-0 flex-1 overflow-hidden rounded-lg border border-line bg-field">
        {#if !canPreview(entry.kind, entry.ext)}
          <div class="flex h-full items-center justify-center p-6">
            <div class="drop-box grid w-full max-w-xl place-items-center gap-1 px-5 py-11 text-center">
              <strong class="font-semibold">No preview for {entry.ext ? `.${entry.ext}` : 'this'} files</strong>
              <button type="button" onclick={download} class="text-[0.8125rem] text-faint hover:text-accent">Download it instead</button>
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
          <h3 class="label mb-1.5">File</h3>
          <dl class="rounded-lg border border-line bg-field px-3">
            {@render row('Modified', entry.date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }))}
            {@render row('Bytes', fmt(entry.size))}
            {#if dims}{@render row('Dimensions', `${dims.width} × ${dims.height}`)}{/if}
          </dl>
        </section>

        {#if entry.kind === 'model' && stats}
          <section>
            <h3 class="label mb-1.5">Geometry</h3>
            <dl class="rounded-lg border border-line bg-field px-3">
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
            <h3 class="label mb-1.5">Related files</h3>
            <div class="rounded-lg border border-line bg-field px-3 py-1">
            {#each siblings as s (s.id)}
              <button
                type="button"
                onclick={() => store.openPreview(s)}
                class="block w-full truncate py-1 text-left text-[0.8125rem] text-muted hover:text-accent"
                title={s.path}
              >
                {s.name}
              </button>
            {/each}
            </div>
          </section>
        {/if}
      </aside>
    </div>
  </div>
</div>
