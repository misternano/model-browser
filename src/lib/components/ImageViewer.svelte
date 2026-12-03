<script lang="ts">
  import { ZoomIn, ZoomOut, Maximize, Scan, LoaderCircle, TriangleAlert, Moon, Sun, Square } from '@lucide/svelte';
  import type { Archive, Entry } from '../archive';
  import { imageUrl } from '../image';

  let {
    archive,
    entry,
    ondimensions,
  }: { archive: Archive; entry: Entry; ondimensions?: (d: { width: number; height: number } | null) => void } = $props();

  let container: HTMLDivElement;
  let src = $state<string | null>(null);
  let status = $state<'loading' | 'ready' | 'error'>('loading');
  let natural = $state({ width: 0, height: 0 });
  let scale = $state(1);
  let x = $state(0);
  let y = $state(0);
  let fitScale = $state(1);
  let bg = $state<'checker' | 'dark' | 'light'>('checker');
  let dragging = $state(false);

  $effect(() => {
    const e = entry;
    status = 'loading';
    src = null;
    ondimensions?.(null);
    let cancelled = false;
    imageUrl(archive, e).then(
      (url) => {
        if (!cancelled) src = url;
      },
      () => {
        if (!cancelled) status = 'error';
      },
    );
    return () => (cancelled = true);
  });

  function onload(e: Event) {
    const img = e.currentTarget as HTMLImageElement;
    natural = { width: img.naturalWidth, height: img.naturalHeight };
    ondimensions?.(natural);
    status = 'ready';
    fit();
  }

  function computeFit() {
    if (!container || !natural.width) return 1;
    const pad = 48;
    const s = Math.min((container.clientWidth - pad) / natural.width, (container.clientHeight - pad) / natural.height);
    // Don't blow up tiny images beyond 8x when fitting
    return Math.min(s, 8);
  }

  function fit() {
    fitScale = computeFit();
    scale = fitScale;
    x = 0;
    y = 0;
  }

  function actual() {
    scale = 1;
    x = 0;
    y = 0;
  }

  function zoomAt(factor: number, cx = 0, cy = 0) {
    const next = Math.min(64, Math.max(0.02, scale * factor));
    const k = next / scale;
    // keep the point under the cursor fixed
    x = cx - (cx - x) * k;
    y = cy - (cy - y) * k;
    scale = next;
  }

  function onwheel(e: WheelEvent) {
    e.preventDefault();
    const rect = container.getBoundingClientRect();
    const cx = e.clientX - rect.left - rect.width / 2;
    const cy = e.clientY - rect.top - rect.height / 2;
    zoomAt(Math.exp(-e.deltaY * 0.0015), cx, cy);
  }

  let last = { x: 0, y: 0 };
  function onpointerdown(e: PointerEvent) {
    if (e.button !== 0) return;
    dragging = true;
    last = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function onpointermove(e: PointerEvent) {
    if (!dragging) return;
    x += e.clientX - last.x;
    y += e.clientY - last.y;
    last = { x: e.clientX, y: e.clientY };
  }
  function onpointerup() {
    dragging = false;
  }

  $effect(() => {
    if (!container) return;
    const ro = new ResizeObserver(() => {
      const wasFit = Math.abs(scale - fitScale) < 1e-6 && x === 0 && y === 0;
      fitScale = computeFit();
      if (wasFit) scale = fitScale;
    });
    ro.observe(container);
    return () => ro.disconnect();
  });

  const bgClass = $derived(bg === 'checker' ? 'checkerboard' : bg === 'dark' ? 'bg-zinc-950' : 'checkerboard-light');
</script>

<div
  bind:this={container}
  class="relative h-full w-full touch-none overflow-hidden select-none {bgClass} {dragging ? 'cursor-grabbing' : 'cursor-grab'}"
  {onwheel}
  {onpointerdown}
  {onpointermove}
  {onpointerup}
  ondblclick={() => (Math.abs(scale - fitScale) < 1e-6 ? actual() : fit())}
  role="img"
  aria-label={entry.name}
>
  {#if src}
    <img
      {src}
      alt={entry.name}
      {onload}
      onerror={() => (status = 'error')}
      draggable="false"
      class="absolute top-1/2 left-1/2 max-w-none origin-center shadow-2xl shadow-black/50 {scale >= 4 ? 'pixelated' : ''} {status ===
      'ready'
        ? 'opacity-100'
        : 'opacity-0'}"
      style:width={natural.width ? `${natural.width}px` : undefined}
      style:transform="translate(calc(-50% + {x}px), calc(-50% + {y}px)) scale({scale})"
    />
  {/if}

  {#if status === 'loading'}
    <div class="absolute inset-0 flex items-center justify-center">
      <LoaderCircle class="size-6 animate-spin text-zinc-500" />
    </div>
  {:else if status === 'error'}
    <div class="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
      <TriangleAlert class="size-6 text-amber-400" />
      <p class="text-sm text-zinc-300">This image couldn't be displayed</p>
    </div>
  {/if}

  <div
    class="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-xl border border-white/10 bg-zinc-950/80 p-1 shadow-xl backdrop-blur-xl"
    onpointerdown={(e) => e.stopPropagation()}
    ondblclick={(e) => e.stopPropagation()}
    role="toolbar"
    tabindex="-1"
  >
    {#snippet tool(active: boolean, title: string, onclick: () => void, Icon: any)}
      <button
        type="button"
        {onclick}
        {title}
        class="flex size-8 items-center justify-center rounded-lg transition {active
          ? 'bg-violet-500/20 text-violet-200'
          : 'text-zinc-400 hover:bg-white/10 hover:text-zinc-100'}"
      >
        <Icon class="size-4" />
      </button>
    {/snippet}
    {@render tool(false, 'Zoom out', () => zoomAt(1 / 1.25), ZoomOut)}
    <button
      type="button"
      onclick={actual}
      class="h-8 min-w-14 rounded-lg px-2 text-xs text-zinc-300 tabular-nums transition hover:bg-white/10"
      title="Actual size"
    >
      {Math.round(scale * 100)}%
    </button>
    {@render tool(false, 'Zoom in', () => zoomAt(1.25), ZoomIn)}
    {@render tool(false, 'Fit to screen', fit, Maximize)}
    {@render tool(false, 'Actual size (1:1)', actual, Scan)}
    <div class="mx-1 h-5 w-px bg-white/10"></div>
    {@render tool(bg === 'checker', 'Transparency grid', () => (bg = 'checker'), Square)}
    {@render tool(bg === 'dark', 'Dark background', () => (bg = 'dark'), Moon)}
    {@render tool(bg === 'light', 'Light background', () => (bg = 'light'), Sun)}
  </div>
</div>
