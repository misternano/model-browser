<script lang="ts">
  import { store } from '../store.svelte';
  import { canPreview } from '../kinds';
  import { fuzzyMatch, prepareQuery } from '../fuzzy';
  import Thumbnail from '../components/Thumbnail.svelte';
  import Highlight from '../components/Highlight.svelte';
  import { builder } from './builder.svelte';

  let query = $state('');

  const models = $derived(store.archive?.entries.filter((e) => e.kind === 'model' && canPreview(e.kind, e.ext)) ?? []);

  const results = $derived.by(() => {
    const tokens = prepareQuery(query);
    if (!tokens.length) return models.slice(0, 300).map((entry) => ({ entry, positions: undefined as number[] | undefined }));
    return models
      .map((entry) => ({ entry, m: fuzzyMatch(tokens, entry.path, entry.lower, entry.nameStart) }))
      .filter((r) => r.m)
      .sort((a, b) => b.m!.score - a.m!.score)
      .slice(0, 300)
      .map((r) => ({ entry: r.entry, positions: r.m!.positions }));
  });

  /** Which part new models get attached to; defaults to the base */
  let targetId = $state<number | null>(null);
  const tree = $derived.by(() => {
    void builder.version;
    return builder.tree();
  });
  const target = $derived.by(() => {
    void builder.version;
    return builder.part(targetId) ?? builder.base;
  });
</script>

<div class="flex h-full flex-col">
  <div class="border-b border-zinc-800 p-2">
    <input
      bind:value={query}
      type="text"
      spellcheck="false"
      placeholder="Search models"
      class="h-7 w-full rounded border border-zinc-800 bg-zinc-900 px-2 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-zinc-600"
    />
    {#if target}
      <label class="mt-1.5 flex items-center gap-2 text-xs text-zinc-500">
        <span class="shrink-0">Attach to</span>
        <select
          value={target.id}
          onchange={(e) => (targetId = +e.currentTarget.value)}
          class="h-6 min-w-0 flex-1 rounded border border-zinc-800 bg-zinc-900 px-1 text-xs text-zinc-200 outline-none"
        >
          {#each tree as { part, depth } (part.id)}
            <option value={part.id}>{'\u00a0\u00a0'.repeat(depth)}{part.entry.name}</option>
          {/each}
        </select>
      </label>
    {:else}
      <p class="mt-1.5 px-0.5 text-xs text-zinc-500">Click a model to use it as the base.</p>
    {/if}
  </div>
  <div class="flex-1 overflow-y-auto p-1">
    {#each results as { entry, positions } (entry.id)}
      <button
        type="button"
        disabled={builder.busy > 0}
        onclick={() => store.archive && builder.add(store.archive, entry, target?.id ?? null)}
        class="flex w-full items-center gap-2 rounded px-1.5 py-1 text-left hover:bg-zinc-900 disabled:opacity-50"
        title={entry.path}
      >
        <span class="size-9 shrink-0 overflow-hidden rounded bg-zinc-900"><Thumbnail {entry} compact /></span>
        <span class="min-w-0">
          <span class="block truncate text-sm text-zinc-200"><Highlight text={entry.name} {positions} offset={entry.nameStart} /></span>
          <span class="block truncate text-xs text-zinc-500">{entry.dir || '/'}</span>
        </span>
      </button>
    {:else}
      <p class="p-2 text-sm text-zinc-500">No models found.</p>
    {/each}
  </div>
</div>
