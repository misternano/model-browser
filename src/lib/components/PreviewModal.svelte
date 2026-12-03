<script lang="ts">
  import {
    X,
    ChevronLeft,
    ChevronRight,
    Download,
    Copy,
    Check,
    FolderOpen,
    Music,
    Film,
    FileQuestion,
  } from '@lucide/svelte';
  import { fade, fly } from 'svelte/transition';
  import { store } from '../store.svelte';
  import { formatBytes, type Entry } from '../archive';
  import { canPreview, KIND_META } from '../kinds';
  import type { ModelStats } from '../three/loadModel';
  import ModelViewer from './ModelViewer.svelte';
  import ImageViewer from './ImageViewer.svelte';
  import TextViewer from './TextViewer.svelte';
  import Thumbnail from './Thumbnail.svelte';

  const entry = $derived(store.selected!);
  const archive = $derived(store.archive!);
  const meta = $derived(KIND_META[entry.kind]);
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
      .filter((e) => e.id !== entry.id && e.dir === entry.dir && (e.stem.toLowerCase().startsWith(stem) || stem.startsWith(e.stem.toLowerCase())))
      .slice(0, 12);
  });

  async function download() {
    const url = await archive.url(entry);
    const a = document.createElement('a');
    a.href = url;
    a.download = entry.name;
    a.click();
  }

  async function copyPath() {
    await navigator.clipboard.writeText(entry.path);
    copied = true;
    setTimeout(() => (copied = false), 1200);
  }

  function onkeydown(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, select')) return;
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

<div class="fixed inset-0 z-50 flex" transition:fade={{ duration: 120 }}>
  <button
    type="button"
    class="absolute inset-0 cursor-default bg-black/70 backdrop-blur-sm"
    onclick={() => store.closePreview()}
    aria-label="Close preview"
  ></button>

  <div
    class="relative m-2 flex flex-1 overflow-hidden rounded-2xl border border-white/10 bg-zinc-950 shadow-2xl shadow-black sm:m-4"
    transition:fly={{ y: 12, duration: 160 }}
  >
    <!-- Main preview -->
    <div class="flex min-w-0 flex-1 flex-col">
      <div class="flex h-12 shrink-0 items-center gap-3 border-b border-white/5 px-3">
        <span class="flex size-7 shrink-0 items-center justify-center rounded-lg {meta.bg}">
          <meta.icon class="size-4 {meta.text}" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium text-white">{entry.name}</p>
        </div>
        <span class="hidden shrink-0 text-xs text-zinc-500 tabular-nums sm:inline">
          {index + 1} / {store.results.length}
        </span>
        <div class="flex items-center gap-0.5">
          <button
            type="button"
            onclick={() => store.step(-1)}
            class="flex size-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/10 hover:text-white"
            title="Previous (←)"
          >
            <ChevronLeft class="size-4.5" />
          </button>
          <button
            type="button"
            onclick={() => store.step(1)}
            class="flex size-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/10 hover:text-white"
            title="Next (→)"
          >
            <ChevronRight class="size-4.5" />
          </button>
          <div class="mx-1 h-5 w-px bg-white/10"></div>
          <button
            type="button"
            onclick={() => store.closePreview()}
            class="flex size-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/10 hover:text-white"
            title="Close (Esc)"
          >
            <X class="size-4.5" />
          </button>
        </div>
      </div>

      <div class="relative min-h-0 flex-1">
        {#if !canPreview(entry.kind, entry.ext)}
          <div class="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
            <div class="flex size-16 items-center justify-center rounded-2xl {meta.bg}">
              <FileQuestion class="size-8 {meta.text}" />
            </div>
            <div>
              <p class="font-medium text-zinc-200">No preview available</p>
              <p class="mt-1 text-sm text-zinc-500">
                {entry.ext ? `.${entry.ext} files` : 'This file'} can't be previewed in the browser.
              </p>
            </div>
            <button
              type="button"
              onclick={download}
              class="mt-1 flex items-center gap-1.5 rounded-lg bg-violet-500 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-400"
            >
              <Download class="size-3.5" /> Download file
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
          <div class="flex h-full flex-col items-center justify-center gap-6 bg-[radial-gradient(ellipse_at_center,_#27272a_0%,_#09090b_70%)] p-8">
            <div class="flex size-28 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-400/30 to-orange-600/20 ring-1 ring-amber-400/20">
              <Music class="size-12 text-amber-300" />
            </div>
            <p class="max-w-md truncate text-lg font-medium text-zinc-100">{entry.stem}</p>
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
            {:else}
              <Film class="size-10 text-zinc-700" />
            {/if}
          </div>
        {/if}
      </div>
    </div>

    <!-- Details -->
    <aside class="hidden w-80 shrink-0 flex-col overflow-y-auto border-l border-white/5 bg-zinc-950 lg:flex">
      <div class="border-b border-white/5 p-5">
        <span
          class="mb-3 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium {meta.bg} {meta.text} ring-1 {meta.ring}"
        >
          <meta.icon class="size-3" />
          {meta.label}{entry.ext ? ` · .${entry.ext}` : ''}
        </span>
        <h2 class="text-base font-semibold break-words text-white">{entry.name}</h2>
        {#if entry.dir}
          <button
            type="button"
            onclick={() => {
              store.selectFolder(entry.dir);
              store.closePreview();
            }}
            class="mt-1.5 flex max-w-full items-center gap-1.5 text-left text-xs text-zinc-500 transition hover:text-violet-300"
            title="Show this folder"
          >
            <FolderOpen class="size-3.5 shrink-0" />
            <span class="break-all">{entry.dir}</span>
          </button>
        {/if}
        <div class="mt-4 flex gap-2">
          <button
            type="button"
            onclick={download}
            class="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-violet-500 text-xs font-medium text-white transition hover:bg-violet-400"
          >
            <Download class="size-3.5" /> Download
          </button>
          <button
            type="button"
            onclick={copyPath}
            class="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
          >
            {#if copied}<Check class="size-3.5 text-emerald-400" /> Copied{:else}<Copy class="size-3.5" /> Copy path{/if}
          </button>
        </div>
      </div>

      {#snippet row(label: string, value: string | number)}
        <div class="flex items-baseline justify-between gap-4 py-1.5 text-[13px]">
          <dt class="text-zinc-500">{label}</dt>
          <dd class="truncate text-right text-zinc-200 tabular-nums">{value}</dd>
        </div>
      {/snippet}

      <div class="border-b border-white/5 p-5">
        <h3 class="mb-2 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">File</h3>
        <dl>
          {@render row('Size', formatBytes(entry.size))}
          {#if entry.size >= 1024}{@render row('Bytes', fmt(entry.size))}{/if}
          {@render row('Modified', entry.date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }))}
          {#if dims}
            {@render row('Dimensions', `${dims.width} × ${dims.height}`)}
            {@render row('Megapixels', ((dims.width * dims.height) / 1e6).toFixed(2))}
          {/if}
        </dl>
      </div>

      {#if entry.kind === 'model' && stats}
        <div class="border-b border-white/5 p-5">
          <h3 class="mb-2 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">Geometry</h3>
          <div class="mb-3 grid grid-cols-2 gap-2">
            <div class="rounded-lg bg-white/[0.03] p-2.5 ring-1 ring-white/5">
              <p class="text-[11px] text-zinc-500">Triangles</p>
              <p class="text-lg font-semibold text-white tabular-nums">{fmt(stats.triangles)}</p>
            </div>
            <div class="rounded-lg bg-white/[0.03] p-2.5 ring-1 ring-white/5">
              <p class="text-[11px] text-zinc-500">Vertices</p>
              <p class="text-lg font-semibold text-white tabular-nums">{fmt(stats.vertices)}</p>
            </div>
          </div>
          <dl>
            {@render row('Meshes', fmt(stats.meshes))}
            {@render row('Materials', fmt(stats.materials))}
            {@render row('Textures', fmt(stats.textures))}
            {#if stats.bones}{@render row('Bones', fmt(stats.bones))}{/if}
            {@render row('Animations', fmt(clipCount))}
            {@render row('Bounds', `${fmtDim(stats.size.x)} × ${fmtDim(stats.size.y)} × ${fmtDim(stats.size.z)}`)}
          </dl>
        </div>
      {/if}

      {#if siblings.length}
        <div class="p-5">
          <h3 class="mb-2 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">Related files</h3>
          <div class="grid grid-cols-3 gap-2">
            {#each siblings as s (s.id)}
              {@render sibling(s)}
            {/each}
          </div>
        </div>
      {/if}

      {#snippet sibling(s: Entry)}
        <button
          type="button"
          onclick={() => store.openPreview(s)}
          class="group flex min-w-0 flex-col overflow-hidden rounded-lg border border-white/5 bg-zinc-900 text-left transition hover:border-white/15"
          title={s.name}
        >
          <span class="aspect-square w-full {s.kind === 'image' ? 'checkerboard' : ''}">
            <Thumbnail entry={s} compact />
          </span>
          <span class="truncate px-1.5 py-1 text-[10px] text-zinc-400 group-hover:text-zinc-200">{s.name}</span>
        </button>
      {/snippet}
    </aside>
  </div>
</div>
