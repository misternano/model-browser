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

{#snippet iconButton(title: string, onclick: () => void, Icon: any)}
  <button type="button" {onclick} {title} class="flex size-7 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100">
    <Icon class="size-4" />
  </button>
{/snippet}

{#snippet row(label: string, value: string | number)}
  <div class="flex justify-between gap-4 py-1 text-sm">
    <dt class="text-zinc-500">{label}</dt>
    <dd class="truncate text-right text-zinc-200 tabular-nums">{value}</dd>
  </div>
{/snippet}

<div class="fixed inset-0 z-50 flex bg-black/70 p-2 sm:p-4">
  <button type="button" class="absolute inset-0 cursor-default" onclick={() => store.closePreview()} aria-label="Close preview"></button>

  <div class="relative flex flex-1 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950">
    <div class="flex min-w-0 flex-1 flex-col">
      <div class="flex h-10 shrink-0 items-center gap-2 border-b border-zinc-800 pr-2 pl-4">
        <p class="min-w-0 flex-1 truncate text-sm text-zinc-100">{entry.name}</p>
        <span class="text-xs text-zinc-500 tabular-nums">{index + 1} / {store.results.length}</span>
        {@render iconButton('Previous (←)', () => store.step(-1), ChevronLeft)}
        {@render iconButton('Next (→)', () => store.step(1), ChevronRight)}
        {@render iconButton('Close (Esc)', () => store.closePreview(), X)}
      </div>

      <div class="relative min-h-0 flex-1">
        {#if !canPreview(entry.kind, entry.ext)}
          <div class="flex h-full flex-col items-center justify-center gap-3 text-sm text-zinc-500">
            No preview for {entry.ext ? `.${entry.ext}` : 'this'} files.
            <button type="button" onclick={download} class="rounded-md border border-zinc-700 px-3 py-1.5 text-zinc-200 hover:bg-zinc-800">
              Download
            </button>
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
    </div>

    <aside class="hidden w-72 shrink-0 flex-col overflow-y-auto border-l border-zinc-800 lg:flex">
      <div class="border-b border-zinc-800 p-4">
        <h2 class="text-sm font-medium break-words text-zinc-100">{entry.name}</h2>
        {#if entry.dir}
          <button
            type="button"
            onclick={() => {
              store.selectFolder(entry.dir);
              store.closePreview();
            }}
            class="mt-1 text-left text-xs break-all text-zinc-500 hover:text-zinc-200"
            title="Show this folder"
          >
            {entry.dir}
          </button>
        {/if}
        <div class="mt-3 flex gap-2">
          <button type="button" onclick={download} class="h-7 flex-1 rounded-md bg-zinc-100 text-xs font-medium text-zinc-900 hover:bg-white">
            Download
          </button>
          <button type="button" onclick={copyPath} class="h-7 flex-1 rounded-md border border-zinc-700 text-xs text-zinc-200 hover:bg-zinc-800">
            {copied ? 'Copied' : 'Copy path'}
          </button>
        </div>
        {#if entry.kind === 'model' && canPreview(entry.kind, entry.ext)}
          <button
            type="button"
            onclick={() => {
              builder.add(archive, entry);
              builder.open = true;
              store.closePreview();
            }}
            class="mt-2 h-7 w-full rounded-md border border-zinc-700 text-xs text-zinc-200 hover:bg-zinc-800"
          >
            {builder.parts.length ? 'Add to builder' : 'Open in builder'}
          </button>
        {/if}
      </div>

      <dl class="border-b border-zinc-800 p-4">
        {@render row('Type', `${KIND_META[entry.kind].label}${entry.ext ? ` (.${entry.ext})` : ''}`)}
        {@render row('Size', formatBytes(entry.size))}
        {@render row('Modified', entry.date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }))}
        {#if dims}{@render row('Dimensions', `${dims.width} × ${dims.height}`)}{/if}
      </dl>

      {#if entry.kind === 'model' && stats}
        <dl class="border-b border-zinc-800 p-4">
          {@render row('Triangles', fmt(stats.triangles))}
          {@render row('Vertices', fmt(stats.vertices))}
          {@render row('Meshes', fmt(stats.meshes))}
          {@render row('Materials', fmt(stats.materials))}
          {@render row('Textures', fmt(stats.textures))}
          {#if stats.bones}{@render row('Bones', fmt(stats.bones))}{/if}
          {@render row('Animations', fmt(clipCount))}
          {@render row('Bounds', `${fmtDim(stats.size.x)} × ${fmtDim(stats.size.y)} × ${fmtDim(stats.size.z)}`)}
        </dl>
      {/if}

      {#if siblings.length}
        <div class="p-4">
          <h3 class="mb-1 text-xs font-medium text-zinc-500">Related files</h3>
          {#each siblings as s (s.id)}
            <button type="button" onclick={() => store.openPreview(s)} class="block w-full truncate py-0.5 text-left text-sm text-zinc-300 hover:text-zinc-100" title={s.path}>
              {s.name}
            </button>
          {/each}
        </div>
      {/if}
    </aside>
  </div>
</div>
