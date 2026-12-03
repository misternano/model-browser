<script lang="ts">
  import { Search, X, PanelLeft } from '@lucide/svelte';
  import { store } from '../store.svelte';
  import { formatBytes } from '../archive';
  import { builder } from '../builder/builder.svelte';

  let { searchInput = $bindable() }: { searchInput?: HTMLInputElement } = $props();
  let fileInput: HTMLInputElement;
</script>

<header class="flex h-12 shrink-0 items-center gap-3 border-b border-zinc-800 px-3">
  <button
    type="button"
    onclick={() => (store.sidebar = !store.sidebar)}
    class="flex size-7 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
    title="Toggle sidebar"
  >
    <PanelLeft class="size-4" />
  </button>

  {#if store.archive}
    <div class="hidden min-w-0 items-center gap-2 text-sm lg:flex" title={store.archive.name}>
      <span class="max-w-[260px] truncate text-zinc-200">{store.archive.name}</span>
      <span class="shrink-0 text-xs text-zinc-500">
        {store.archive.entries.length.toLocaleString()} files · {formatBytes(store.archive.size)}
      </span>
    </div>
  {/if}

  <label class="relative mx-auto flex h-8 w-full max-w-lg items-center rounded-md border border-zinc-800 bg-zinc-900 focus-within:border-zinc-600">
    <Search class="pointer-events-none absolute left-2.5 size-4 text-zinc-500" />
    <input
      bind:this={searchInput}
      bind:value={store.query}
      type="text"
      spellcheck="false"
      autocomplete="off"
      placeholder="Search files  ( / )"
      class="h-full w-full bg-transparent pr-8 pl-8 text-sm text-zinc-100 placeholder-zinc-500 outline-none"
      onkeydown={(e) => {
        if (e.key === 'Escape') {
          if (store.query) store.query = '';
          else searchInput?.blur();
        }
      }}
    />
    {#if store.query}
      <button
        type="button"
        onclick={() => {
          store.query = '';
          searchInput?.focus();
        }}
        class="absolute right-1.5 flex size-5 items-center justify-center rounded text-zinc-500 hover:text-zinc-200"
        title="Clear search"
      >
        <X class="size-3.5" />
      </button>
    {/if}
  </label>

  <div class="flex shrink-0 items-center gap-1">
    <button
      type="button"
      onclick={() => (builder.open = true)}
      class="h-7 rounded-md border border-zinc-700 px-2.5 text-xs text-zinc-200 hover:bg-zinc-800"
    >
      Builder{builder.parts.length ? ` (${builder.parts.length})` : ''}
    </button>
    <button
      type="button"
      onclick={() => fileInput.click()}
      class="h-7 rounded-md border border-zinc-700 px-2.5 text-xs text-zinc-200 hover:bg-zinc-800"
    >
      Open zip
    </button>
    <button
      type="button"
      onclick={() => store.close()}
      class="h-7 rounded-md px-2.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
    >
      Close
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
</header>
