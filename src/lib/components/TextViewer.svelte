<script lang="ts">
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

<div class="relative h-full w-full overflow-auto">
  {#if text === null}
    <p class="p-5 text-sm text-zinc-500">Loading…</p>
  {:else}
    <button
      type="button"
      onclick={() => (wrap = !wrap)}
      class="btn btn-sm sticky top-3 left-full z-10 mr-3 bg-zinc-950 {wrap ? 'border-zinc-400 text-zinc-100' : ''}"
    >
      Wrap
    </button>
    <table class="-mt-7 w-full pt-3 font-mono text-xs leading-relaxed">
      <tbody>
        {#each lines as line, i (i)}
          <tr>
            <td class="w-px py-0 pr-4 pl-4 text-right align-top text-zinc-600 select-none">{i + 1}</td>
            <td class="py-0 pr-6 text-zinc-300 {wrap ? 'break-all whitespace-pre-wrap' : 'whitespace-pre'}">{line || ' '}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if truncated}
      <p class="px-4 py-3 text-xs text-zinc-500">Showing the first 512 KB.</p>
    {/if}
  {/if}
</div>
