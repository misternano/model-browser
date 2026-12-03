<script lang="ts">
  import { store } from '../store.svelte';
  import { formatBytes } from '../archive';
  import { builder } from '../builder/builder.svelte';

  let fileInput: HTMLInputElement;
  const archive = $derived(store.archive!);
</script>

<header class="flex flex-wrap items-end justify-between gap-4">
  <div class="min-w-0">
    <h1 class="page-title">Model Browser</h1>
    <p class="page-desc mt-1 truncate" title={archive.name}>
      {archive.name} · {archive.entries.length.toLocaleString()} files · {formatBytes(archive.size)}
    </p>
  </div>
  <div class="flex items-center gap-2">
    <button type="button" class="btn" onclick={() => (builder.open = true)}>
      Builder{builder.parts.length ? ` (${builder.parts.length})` : ''}
    </button>
    <button type="button" class="btn" onclick={() => fileInput.click()}>Open another zip</button>
    <button type="button" class="btn-quiet" onclick={() => store.close()}>Close</button>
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
</header>
