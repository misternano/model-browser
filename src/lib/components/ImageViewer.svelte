<script lang="ts">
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
  let bg = $state<'checker' | 'dark'>('checker');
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

  const bgClass = $derived(bg === 'checker' ? 'checkerboard' : 'bg-zinc-950');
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
      class="absolute top-1/2 left-1/2 max-w-none origin-center {scale >= 4 ? 'pixelated' : ''} {status ===
      'ready'
        ? 'opacity-100'
        : 'opacity-0'}"
      style:width={natural.width ? `${natural.width}px` : undefined}
      style:transform="translate(calc(-50% + {x}px), calc(-50% + {y}px)) scale({scale})"
    />
  {/if}

  {#if status === 'loading'}
    <p class="absolute inset-0 flex items-center justify-center text-sm text-zinc-500">Loading…</p>
  {:else if status === 'error'}
    <p class="absolute inset-0 flex items-center justify-center text-sm text-zinc-400">This image couldn't be displayed.</p>
  {/if}

  <div
    class="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-md border border-zinc-800 bg-zinc-950 p-1"
    onpointerdown={(e) => e.stopPropagation()}
    ondblclick={(e) => e.stopPropagation()}
    role="toolbar"
    tabindex="-1"
  >
    {#snippet btn(label: string, onclick: () => void, active = false)}
      <button
        type="button"
        {onclick}
        class="h-7 min-w-7 rounded px-2 text-xs tabular-nums {active ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'}"
      >
        {label}
      </button>
    {/snippet}
    {@render btn('−', () => zoomAt(1 / 1.25))}
    <span class="w-12 text-center text-xs text-zinc-300 tabular-nums">{Math.round(scale * 100)}%</span>
    {@render btn('+', () => zoomAt(1.25))}
    {@render btn('Fit', fit)}
    {@render btn('1:1', actual)}
    {@render btn('Transparency grid', () => (bg = bg === 'checker' ? 'dark' : 'checker'), bg === 'checker')}
  </div>
</div>
