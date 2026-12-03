<script lang="ts">
  import { Boxes, Search, X, FolderOpen, PanelLeft, FileArchive } from '@lucide/svelte';
  import { store } from '../store.svelte';
  import { formatBytes } from '../archive';

  let { searchInput = $bindable() }: { searchInput?: HTMLInputElement } = $props();
  let fileInput: HTMLInputElement;
</script>

<header class="flex h-14 shrink-0 items-center gap-3 border-b border-white/5 bg-zinc-950/80 px-3 backdrop-blur-xl">
  <button
    type="button"
    onclick={() => (store.sidebar = !store.sidebar)}
    class="flex size-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/5 hover:text-zinc-100"
    title="Toggle sidebar"
  >
    <PanelLeft class="size-4.5" />
  </button>

  <div class="flex items-center gap-2.5 pr-2">
    <div class="flex size-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 shadow shadow-violet-900/40">
      <Boxes class="size-4 text-white" />
    </div>
    <span class="hidden text-sm font-semibold tracking-tight text-white md:inline">Model Browser</span>
  </div>

  {#if store.archive}
    <div
      class="hidden min-w-0 items-center gap-2 rounded-lg border border-white/5 bg-white/[0.03] py-1 pr-1 pl-2.5 text-xs lg:flex"
      title={store.archive.name}
    >
      <FileArchive class="size-3.5 shrink-0 text-zinc-500" />
      <span class="max-w-[220px] truncate font-medium text-zinc-300">{store.archive.name}</span>
      <span class="shrink-0 text-zinc-600">·</span>
      <span class="shrink-0 text-zinc-500">{store.archive.entries.length.toLocaleString()} files</span>
      <span class="shrink-0 text-zinc-600">·</span>
      <span class="shrink-0 text-zinc-500">{formatBytes(store.archive.size)}</span>
      <button
        type="button"
        onclick={() => store.close()}
        class="ml-0.5 flex size-5 items-center justify-center rounded text-zinc-500 transition hover:bg-white/10 hover:text-zinc-200"
        title="Close archive"
      >
        <X class="size-3.5" />
      </button>
    </div>
  {/if}

  <div class="mx-auto w-full max-w-xl">
    <label
      class="group relative flex h-9 items-center rounded-xl border border-white/10 bg-zinc-900/80 transition focus-within:border-violet-500/60 focus-within:bg-zinc-900 focus-within:ring-4 focus-within:ring-violet-500/10 hover:border-white/15"
    >
      <Search class="pointer-events-none absolute left-3 size-4 text-zinc-500 group-focus-within:text-violet-300" />
      <input
        bind:this={searchInput}
        bind:value={store.query}
        type="text"
        spellcheck="false"
        autocomplete="off"
        placeholder="Fuzzy search files…"
        class="h-full w-full bg-transparent pr-16 pl-9 text-sm text-zinc-100 placeholder-zinc-500 outline-none"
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
          class="absolute right-2 flex size-6 items-center justify-center rounded-md text-zinc-500 hover:bg-white/10 hover:text-zinc-200"
          title="Clear search"
        >
          <X class="size-3.5" />
        </button>
      {:else}
        <kbd
          class="pointer-events-none absolute right-2.5 hidden rounded border border-white/10 bg-white/5 px-1.5 font-mono text-[10px] text-zinc-500 sm:block"
          >/</kbd
        >
      {/if}
    </label>
  </div>

  <button
    type="button"
    onclick={() => fileInput.click()}
    class="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
  >
    <FolderOpen class="size-3.5" />
    <span class="hidden sm:inline">Open zip</span>
  </button>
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
