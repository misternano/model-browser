<script lang="ts">
  import { store } from '../store.svelte';
  import { canPreview } from '../kinds';
  import { fuzzyMatch, prepareQuery } from '../fuzzy';
  import Thumbnail from '../components/Thumbnail.svelte';
  import Highlight from '../components/Highlight.svelte';
  import { builder } from './builder.svelte';
  import { startEntryDrag, endEntryDrag } from '../dnd.svelte';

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
  <div class="space-y-1.5 pb-3">
    <input
      bind:value={query}
      type="text"
      spellcheck="false"
      placeholder="Search models"
      class="field w-full"
    />
    {#if target}
      <label class="flex items-center gap-1">
        <span class="label w-16 shrink-0">Attach to</span>
        <select
          value={target.id}
          onchange={(e) => (targetId = +e.currentTarget.value)}
          class="field field-sm min-w-0 flex-1"
        >
          {#each tree as { part, depth } (part.id)}
            <option value={part.id}>{'\u00a0\u00a0'.repeat(depth)}{part.entry.name}</option>
          {/each}
        </select>
      </label>
    {:else}
      <p class="label px-0.5">Click or drag a model to use it as the base.</p>
    {/if}
  </div>
  <div class="panel min-h-0 flex-1 overflow-y-auto p-1">
    {#each results as { entry, positions } (entry.id)}
      <button
        type="button"
        disabled={builder.busy > 0}
        onclick={() => store.archive && builder.add(store.archive, entry, target?.id ?? null)}
        draggable="true"
        ondragstart={(e) => startEntryDrag(e, entry)}
        ondragend={endEntryDrag}
        class="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-zinc-900 disabled:opacity-50"
        title={entry.path}
      >
        <span class="size-9 shrink-0 overflow-hidden rounded bg-zinc-900"><Thumbnail {entry} compact /></span>
        <span class="min-w-0">
          <span class="block truncate text-sm text-zinc-200"><Highlight text={entry.name} {positions} offset={entry.nameStart} /></span>
          <span class="label block truncate">{entry.dir || '/'}</span>
        </span>
      </button>
    {:else}
      <p class="p-2 text-sm text-zinc-500">No models found.</p>
    {/each}
  </div>
</div>
