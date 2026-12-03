<script lang="ts">
  import * as THREE from 'three';
  import { store } from '../store.svelte';
  import { builder, type Part } from './builder.svelte';

  const tree = $derived.by(() => {
    void builder.version;
    return builder.tree();
  });

  const part = $derived.by(() => {
    void builder.version;
    return builder.selected;
  });

  /** Parts this part can be attached to (not itself or anything attached to it) */
  const parentOptions = $derived.by(() => {
    void builder.version;
    if (!part) return [];
    const blocked = builder.descendants(part.id);
    blocked.add(part.id);
    return tree.filter((t) => !blocked.has(t.part.id));
  });

  const parentPart = $derived(part ? builder.part(part.parentId) : null);
  const nodes = $derived.by(() => {
    void builder.version;
    return parentPart ? builder.nodesOf(parentPart) : [];
  });
  const nodeUuid = $derived.by(() => {
    void builder.version;
    return part ? builder.attachedNode(part) : null;
  });

  const transform = $derived.by(() => {
    void builder.version;
    if (!part) return null;
    const w = part.wrapper;
    const deg = THREE.MathUtils.radToDeg;
    return {
      position: [w.position.x, w.position.y, w.position.z],
      rotation: [deg(w.rotation.x), deg(w.rotation.y), deg(w.rotation.z)],
      scale: [w.scale.x, w.scale.y, w.scale.z],
    };
  });

  function setVec(p: Part, kind: 'position' | 'rotation' | 'scale', axis: 0 | 1 | 2, value: number) {
    if (!Number.isFinite(value)) return;
    const key = (['x', 'y', 'z'] as const)[axis];
    if (kind === 'rotation') p.wrapper.rotation[key] = THREE.MathUtils.degToRad(value);
    else p.wrapper[kind][key] = value;
    builder.touch();
  }

  function setUniformScale(p: Part, value: number) {
    if (!Number.isFinite(value) || value === 0) return;
    p.wrapper.scale.setScalar(value);
    builder.touch();
  }

  // `part` keeps the same object identity, so read mutable fields through `version`
  const anim = $derived.by(() => {
    void builder.version;
    return part ? { playing: part.playing, clipIndex: part.clipIndex } : null;
  });

  const round = (n: number) => +n.toFixed(3);
  const indent = (depth: number) => '  '.repeat(depth);
</script>

{#snippet vec(p: Part, label: string, kind: 'position' | 'rotation' | 'scale', values: number[])}
  <div class="flex items-center gap-1">
    <span class="w-14 shrink-0 text-xs text-zinc-500">{label}</span>
    {#each [0, 1, 2] as const as axis (axis)}
      <input
        type="number"
        step="any"
        value={round(values[axis])}
        title={['X', 'Y', 'Z'][axis]}
        onchange={(e) => setVec(p, kind, axis, e.currentTarget.valueAsNumber)}
        class="h-6 w-full min-w-0 rounded border border-zinc-800 bg-zinc-900 px-1 text-xs text-zinc-200 tabular-nums outline-none focus:border-zinc-600"
      />
    {/each}
  </div>
{/snippet}

<div class="flex h-full flex-col">
  <div class="max-h-[40%] shrink-0 overflow-y-auto border-b border-zinc-800 p-2">
    <h3 class="mb-1 px-1 text-xs font-medium text-zinc-500">Parts</h3>
    {#each tree as { part: p, depth } (p.id)}
      <button
        type="button"
        onclick={() => (builder.selectedId = p.id)}
        class="block w-full truncate rounded px-1 py-0.5 text-left text-sm {builder.selectedId === p.id
          ? 'bg-zinc-800 text-zinc-100'
          : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'}"
        style="padding-left: {depth * 12 + 4}px"
        title={p.entry.path}
      >
        {p.entry.name}{#if p.parentId === null}<span class="text-zinc-500">{' (base)'}</span>{/if}
      </button>
    {:else}
      <p class="px-1 text-sm text-zinc-500">Nothing yet.</p>
    {/each}
  </div>

  {#if part && transform}
    <div class="flex-1 space-y-4 overflow-y-auto p-3">
      <div>
        <p class="truncate text-sm text-zinc-100" title={part.entry.path}>{part.entry.name}</p>
        <p class="truncate text-xs text-zinc-500">{part.entry.dir || '/'}</p>
      </div>

      {#if part.parentId !== null}
        <div class="space-y-1.5">
          <label class="flex items-center gap-2 text-xs text-zinc-500">
            <span class="w-14 shrink-0">Attach to</span>
            <select
              value={part.parentId}
              onchange={(e) => builder.attach(part.id, +e.currentTarget.value, null)}
              class="h-6 min-w-0 flex-1 rounded border border-zinc-800 bg-zinc-900 px-1 text-xs text-zinc-200 outline-none"
            >
              {#each parentOptions as o (o.part.id)}
                <option value={o.part.id}>{indent(o.depth)}{o.part.entry.name}</option>
              {/each}
            </select>
          </label>
          <label class="flex items-center gap-2 text-xs text-zinc-500">
            <span class="w-14 shrink-0">Bone/node</span>
            <select
              value={nodeUuid ?? ''}
              onchange={(e) => builder.attach(part.id, part.parentId!, e.currentTarget.value || null)}
              class="h-6 min-w-0 flex-1 rounded border border-zinc-800 bg-zinc-900 px-1 text-xs text-zinc-200 outline-none"
            >
              <option value="">(model root)</option>
              {#each nodes as n (n.uuid)}
                <option value={n.uuid}>{n.name}</option>
              {/each}
            </select>
          </label>
          <button
            type="button"
            onclick={() => builder.snapToAttachPoint(part.id)}
            class="h-6 w-full rounded border border-zinc-800 text-xs text-zinc-300 hover:bg-zinc-800"
            title="Move this part to the origin of the bone/node it's attached to"
          >
            Snap to attach point
          </button>
        </div>
      {/if}

      <div class="space-y-1">
        {@render vec(part, 'Position', 'position', transform.position)}
        {@render vec(part, 'Rotation', 'rotation', transform.rotation)}
        {@render vec(part, 'Scale', 'scale', transform.scale)}
        <div class="flex items-center gap-1">
          <span class="w-14 shrink-0 text-xs text-zinc-500">Uniform</span>
          <input
            type="number"
            step="any"
            value={round(transform.scale[0])}
            onchange={(e) => setUniformScale(part, e.currentTarget.valueAsNumber)}
            class="h-6 w-full min-w-0 rounded border border-zinc-800 bg-zinc-900 px-1 text-xs text-zinc-200 tabular-nums outline-none focus:border-zinc-600"
          />
        </div>
      </div>

      {#if part.model.animations.length}
        <div class="flex items-center gap-1">
          <button
            type="button"
            onclick={() => builder.togglePlaying(part.id)}
            class="h-6 shrink-0 rounded border border-zinc-800 px-2 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            {anim?.playing ? 'Pause' : 'Play'}
          </button>
          <select
            value={anim?.clipIndex ?? 0}
            onchange={(e) => builder.setClip(part.id, +e.currentTarget.value)}
            class="h-6 min-w-0 flex-1 rounded border border-zinc-800 bg-zinc-900 px-1 text-xs text-zinc-200 outline-none"
          >
            {#each part.model.animations as clip, i (i)}
              <option value={i}>{clip.name || `Animation ${i + 1}`}</option>
            {/each}
          </select>
        </div>
      {/if}

      <div class="grid grid-cols-3 gap-1">
        <button
          type="button"
          onclick={() => store.archive && builder.duplicate(part.id, store.archive)}
          class="h-7 rounded border border-zinc-800 text-xs text-zinc-300 hover:bg-zinc-800"
        >
          Duplicate
        </button>
        <button type="button" onclick={() => builder.resetTransform(part.id)} class="h-7 rounded border border-zinc-800 text-xs text-zinc-300 hover:bg-zinc-800">
          Reset
        </button>
        <button type="button" onclick={() => builder.removeWithConfirm(part.id)} class="h-7 rounded border border-zinc-800 text-xs text-red-400 hover:bg-zinc-800">
          Remove
        </button>
      </div>
    </div>
  {/if}
</div>
