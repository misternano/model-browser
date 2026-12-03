<script lang="ts">
  import { LoaderCircle, TriangleAlert } from '@lucide/svelte';
  import type { Entry } from '../archive';
  import { canPreview, KIND_META } from '../kinds';
  import { store } from '../store.svelte';
  import { imageUrl } from '../image';
  import { requestModelThumbnail, type ThumbnailRequest } from '../three/thumbnailer';
  import { visible } from '../visible';

  let { entry, compact = false }: { entry: Entry; compact?: boolean } = $props();

  let src = $state<string | null>(null);
  let status = $state<'idle' | 'loading' | 'done' | 'error'>('idle');
  let request: ThumbnailRequest | null = null;

  const meta = $derived(KIND_META[entry.kind]);
  const previewable = $derived(
    (entry.kind === 'image' || entry.kind === 'model') && canPreview(entry.kind, entry.ext),
  );

  // Reset when the entry changes (e.g. list re-sorted with keyed reuse)
  let lastId = -1;
  $effect(() => {
    if (entry.id !== lastId) {
      lastId = entry.id;
      request?.cancel();
      request = null;
      src = null;
      status = 'idle';
    }
  });

  function onVisible(isVisible: boolean) {
    const archive = store.archive;
    if (!archive || !previewable) return;
    if (isVisible && status === 'idle') {
      status = 'loading';
      const current = entry;
      let p: Promise<string>;
      if (current.kind === 'image') p = imageUrl(archive, current);
      else {
        request = requestModelThumbnail(archive, current);
        p = request.promise;
      }
      p.then(
        (url) => {
          if (current.id !== entry.id) return;
          src = url;
          status = 'done';
          request = null;
        },
        (err) => {
          if (current.id !== entry.id) return;
          request = null;
          if (err?.name === 'AbortError') status = 'idle';
          else {
            console.warn(`Thumbnail failed for ${current.path}`, err);
            status = 'error';
          }
        },
      );
    } else if (!isVisible && status === 'loading' && request) {
      // Scrolled away before rendering started: give the slot to visible items
      request.cancel();
    }
  }
</script>

<div use:visible={onVisible} class="relative flex h-full w-full items-center justify-center overflow-hidden">
  {#if src}
    <img
      {src}
      alt={entry.name}
      draggable="false"
      decoding="async"
      class="h-full w-full object-contain {entry.kind === 'image' ? (compact ? '' : 'p-2') : ''} {entry.kind === 'image' &&
      entry.size < 8192
        ? 'pixelated'
        : ''} transition-opacity duration-300 starting:opacity-0"
    />
  {:else if status === 'loading'}
    <div class="flex flex-col items-center gap-2 text-zinc-600">
      <meta.icon class={compact ? 'size-4' : 'size-8'} strokeWidth={1.25} />
      {#if !compact}<LoaderCircle class="size-3.5 animate-spin" />{/if}
    </div>
  {:else if status === 'error'}
    <div class="flex flex-col items-center gap-1.5 text-zinc-600" title="Preview failed">
      <meta.icon class={compact ? 'size-4' : 'size-8'} strokeWidth={1.25} />
      {#if !compact}<TriangleAlert class="size-3.5 text-amber-500/70" />{/if}
    </div>
  {:else}
    <div class="flex flex-col items-center gap-2 {meta.text} opacity-70">
      <meta.icon class={compact ? 'size-4' : 'size-10'} strokeWidth={1.25} />
      {#if !compact}
        <span class="font-mono text-[10px] tracking-wider text-zinc-500 uppercase">{entry.ext || 'file'}</span>
      {/if}
    </div>
  {/if}
</div>
