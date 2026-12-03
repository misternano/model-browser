<script lang="ts">
  import { highlightSegments } from '../fuzzy';

  let {
    text,
    positions,
    offset = 0,
  }: { text: string; positions?: number[] | null; offset?: number } = $props();

  const segments = $derived(highlightSegments(text, positions ?? undefined, offset));
</script>

{#each segments as seg, i (i)}{#if seg.hit}<mark class="bg-transparent font-semibold text-zinc-50">{seg.text}</mark>{:else}{seg.text}{/if}{/each}
