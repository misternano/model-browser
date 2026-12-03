<script lang="ts">
  import type { Archive, Entry } from '../archive';
  import { imageUrl, sourceSize } from '../image';
  import { HDR_IMAGE_EXTS } from '../kinds';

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
  let error = $state('');

  /** HDR images are tone mapped; exposure is in stops */
  const hdr = $derived(HDR_IMAGE_EXTS.has(entry.ext));
  let exposure = $state(0);
  /** The entry whose image has been shown (and fitted) already */
  let shownId = -1;

  $effect(() => {
    const e = entry;
    if (e.id !== shownId) {
      status = 'loading';
      src = null;
      ondimensions?.(null);
    }
    const ev = exposure;
    let cancelled = false;
    imageUrl(archive, e, ev).then(
      (url) => {
        if (!cancelled) src = url;
      },
      (err) => {
        if (cancelled) return;
        status = 'error';
        error = err instanceof Error ? err.message : '';
      },
    );
    return () => (cancelled = true);
  });

  function onload(e: Event) {
    const img = e.currentTarget as HTMLImageElement;
    natural = { width: img.naturalWidth, height: img.naturalHeight };
    status = 'ready';
    // Changing the exposure swaps the image; keep the zoom and position
    if (shownId === entry.id) return;
    shownId = entry.id;
    ondimensions?.(sourceSize(img.src) ?? natural);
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

  const bgClass = $derived(bg === 'checker' ? 'checkerboard' : 'bg-field');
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
    <p class="absolute inset-0 flex items-center justify-center text-sm text-faint">Loading…</p>
  {:else if status === 'error'}
    <div class="absolute inset-0 flex flex-col items-center justify-center p-8 text-center text-sm">
      <p class="font-semibold">This image couldn't be displayed.</p>
      {#if error}<p class="mt-1 max-w-md text-xs break-words text-faint">{error}</p>{/if}
    </div>
  {/if}

  <div
    class="overlay-bar absolute bottom-4 left-1/2 -translate-x-1/2"
    onpointerdown={(e) => e.stopPropagation()}
    ondblclick={(e) => e.stopPropagation()}
    role="toolbar"
    tabindex="-1"
  >
    {#snippet btn(label: string, onclick: () => void, active = false)}
      <button
        type="button"
        {onclick}
        class="seg-btn h-8 min-w-8 px-2 tabular-nums {active ? 'seg-on' : ''}"
      >
        {label}
      </button>
    {/snippet}
    {@render btn('−', () => zoomAt(1 / 1.25))}
    <span class="w-12 text-center text-[0.8125rem] text-muted tabular-nums">{Math.round(scale * 100)}%</span>
    {@render btn('+', () => zoomAt(1.25))}
    {@render btn('Fit', fit)}
    {@render btn('1:1', actual)}
    {@render btn('Transparency grid', () => (bg = bg === 'checker' ? 'dark' : 'checker'), bg === 'checker')}
    {#if hdr}
      <label class="flex items-center gap-2 pr-2 pl-2 text-[0.8125rem] text-muted" title="Exposure in stops (double-click to reset)">
        Exposure
        <input
          type="range"
          min="-6"
          max="6"
          step="0.25"
          bind:value={exposure}
          ondblclick={() => (exposure = 0)}
          class="w-28 accent-accent"
        />
        <span class="w-10 text-right tabular-nums">{exposure > 0 ? '+' : ''}{exposure.toFixed(2).replace(/\.?0+$/, '')}</span>
      </label>
    {/if}
  </div>
</div>
