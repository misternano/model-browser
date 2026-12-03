<script lang="ts">
  import { LoaderCircle, WrapText } from '@lucide/svelte';
  import type { Archive, Entry } from '../archive';

  let { archive, entry }: { archive: Archive; entry: Entry } = $props();

  const LIMIT = 512 * 1024;
  let text = $state<string | null>(null);
  let truncated = $state(false);
  let wrap = $state(true);

  $effect(() => {
    const e = entry;
    text = null;
    let cancelled = false;
    archive.blob(e).then(async (blob) => {
      const slice = blob.size > LIMIT ? blob.slice(0, LIMIT) : blob;
      let t = await slice.text();
      if (e.ext === 'json' && blob.size <= LIMIT) {
        try {
          t = JSON.stringify(JSON.parse(t), null, 2);
        } catch {
          /* show raw */
        }
      }
      if (cancelled) return;
      truncated = blob.size > LIMIT;
      text = t;
    });
    return () => (cancelled = true);
  });

  const lines = $derived(text?.split('\n') ?? []);
</script>

<div class="relative h-full w-full overflow-auto bg-zinc-950">
  {#if text === null}
    <div class="flex h-full items-center justify-center"><LoaderCircle class="size-6 animate-spin text-zinc-500" /></div>
  {:else}
    <button
      type="button"
      onclick={() => (wrap = !wrap)}
      class="sticky top-3 left-full z-10 mr-3 flex size-8 items-center justify-center rounded-lg border border-white/10 bg-zinc-900/90 backdrop-blur transition {wrap
        ? 'text-violet-300'
        : 'text-zinc-500 hover:text-zinc-200'}"
      title="Toggle line wrap"
    >
      <WrapText class="size-4" />
    </button>
    <table class="-mt-8 w-full font-mono text-[12.5px] leading-relaxed">
      <tbody>
        {#each lines as line, i (i)}
          <tr class="hover:bg-white/[0.02]">
            <td class="w-px py-0 pr-4 pl-5 text-right align-top text-zinc-600 select-none">{i + 1}</td>
            <td class="py-0 pr-6 text-zinc-300 {wrap ? 'break-all whitespace-pre-wrap' : 'whitespace-pre'}">{line || ' '}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if truncated}
      <p class="px-5 py-4 text-xs text-zinc-500">File truncated — showing the first 512 KB.</p>
    {/if}
  {/if}
</div>
