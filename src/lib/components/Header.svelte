<script lang="ts">
  import { store } from '../store.svelte';
  import { formatBytes } from '../archive';
  import { builder } from '../builder/builder.svelte';

  let fileInput: HTMLInputElement;
  const archive = $derived(store.archive!);
</script>

<header class="-mb-1 flex h-12 items-center justify-between gap-4 border-b border-line">
  <span class="brand">model browser</span>
  <button type="button" class="text-btn" onclick={() => store.close()}>Close archive</button>
</header>

<section class="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
  <div class="min-w-0">
    <p class="eyebrow mb-1">Archive</p>
    <h1 class="title-lg truncate pb-0.5" title={archive.name}>{archive.name}</h1>
    <p class="meta mt-1">{archive.entries.length.toLocaleString()} files · {formatBytes(archive.size)}</p>
  </div>
  <div class="flex items-center gap-2">
    <button type="button" class="btn" onclick={() => fileInput.click()}>Open another zip</button>
    <button type="button" class="btn btn-accent" onclick={() => (builder.open = true)}>
      Builder{builder.parts.length ? ` (${builder.parts.length})` : ''}
    </button>
  </div>
  <input
    bind:this={fileInput}
    type="file"
    accept=".zip,application/zip,application/x-zip-compressed"
    class="hidden"
    onchange={(e) => {
      const f = e.currentTarget.files?.[0];
      if (f) store.open(f);
      e.currentTarget.value = '';
    }}
  />
</section>
