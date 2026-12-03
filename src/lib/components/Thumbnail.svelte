<script lang="ts">
  import { untrack } from 'svelte';
  import type { Entry } from '../archive';
  import { canPreview } from '../kinds';
  import { store } from '../store.svelte';
  import { imageUrl } from '../image';
  import { requestModelThumbnail, type ThumbnailRequest } from '../three/thumbnailer';
  import { visible } from '../visible';

  let { entry, compact = false }: { entry: Entry; compact?: boolean } = $props();

  let src = $state<string | null>(null);
  let status = $state<'idle' | 'loading' | 'done' | 'error'>('idle');
  let request: ThumbnailRequest | null = null;

  const previewable = $derived(
    (entry.kind === 'image' || entry.kind === 'model') && canPreview(entry.kind, entry.ext),
  );

  // Reset when the entry changes (e.g. list re-sorted with keyed reuse)
  // Compare the entry itself, not its id: ids restart at 0 in every archive
  let last: Entry | null = null;
  /** Whether the thumbnail is on screen (the observer only reports changes) */
  let onScreen = false;
  $effect(() => {
    if (entry !== last) {
      const changed = last !== null;
      last = entry;
      request?.cancel();
      request = null;
      src = null;
      status = 'idle';
      // Still on screen with a new file: load it now
      if (changed && onScreen) untrack(() => onVisible(true));
    }
  });

  function onVisible(isVisible: boolean) {
    onScreen = isVisible;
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
          if (current !== entry) return;
          src = url;
          status = 'done';
          request = null;
        },
        (err) => {
          if (current !== entry) return;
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

<div use:visible={onVisible} class="flex h-full w-full items-center justify-center overflow-hidden">
  {#if src}
    <img
      {src}
      alt={entry.name}
      draggable="false"
      decoding="async"
      class="h-full w-full object-contain {entry.kind === 'image' && !compact ? 'p-1.5' : ''} {entry.kind === 'image' && entry.size < 8192
        ? 'pixelated'
        : ''}"
    />
  {:else if !compact}
    <span class="font-mono text-xs text-faint uppercase">
      {status === 'loading' ? '…' : status === 'error' ? 'no preview' : entry.ext || 'file'}
    </span>
  {/if}
</div>
