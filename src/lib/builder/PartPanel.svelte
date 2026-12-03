<script lang="ts">
  import * as THREE from 'three';
  import { store } from '../store.svelte';
  import { builder, type Part } from './builder.svelte';
  import { droppedEntryId, endEntryDrag, isEntryDrag } from '../dnd.svelte';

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

  /** Dropping a model onto a part row attaches it to that part */
  let dropTarget = $state<number | null>(null);
  function dropOnPart(e: DragEvent, partId: number) {
    if (!isEntryDrag(e)) return;
    e.preventDefault();
    dropTarget = null;
    const id = droppedEntryId(e);
    endEntryDrag();
    const entry = id === null ? null : store.archive?.entries[id];
    if (entry && store.archive) builder.add(store.archive, entry, partId);
  }
</script>

{#snippet vec(p: Part, label: string, kind: 'position' | 'rotation' | 'scale', values: number[])}
  <div class="flex items-center gap-1">
    <span class="label w-20 shrink-0 whitespace-nowrap">{label}</span>
    {#each [0, 1, 2] as const as axis (axis)}
      <input
        type="number"
        step="any"
        value={round(values[axis])}
        title={['X', 'Y', 'Z'][axis]}
        onchange={(e) => setVec(p, kind, axis, e.currentTarget.valueAsNumber)}
        class="field field-sm w-full min-w-0 px-1.5 tabular-nums"
      />
    {/each}
  </div>
{/snippet}

<div class="space-y-5">
  <section>
    <h3 class="label mb-1.5 px-2">Parts</h3>
    {#each tree as { part: p, depth } (p.id)}
      <button
        type="button"
        onclick={() => (builder.selectedId = p.id)}
        ondragover={(e) => {
          if (!isEntryDrag(e)) return;
          e.preventDefault();
          dropTarget = p.id;
        }}
        ondragleave={() => (dropTarget = null)}
        ondrop={(e) => dropOnPart(e, p.id)}
        class="block h-8 w-full truncate rounded-lg border text-left text-sm transition-colors duration-200 {dropTarget === p.id
          ? 'drop-box drop-box-active text-fg'
          : builder.selectedId === p.id
            ? 'border-transparent bg-surface-2 text-fg'
            : 'border-transparent text-muted hover:text-fg'}"
        style="padding-left: {depth * 12 + 8}px"
        title={p.entry.path}
      >
        {p.entry.name}{#if p.parentId === null}<span class="text-faint">{' · base'}</span>{/if}
      </button>
    {:else}
      <p class="drop-box px-3 py-8 text-center text-[0.8125rem] text-faint">No parts yet</p>
    {/each}
  </section>

  {#if part && transform}
    <section class="space-y-4">
      <div class="border-t border-line px-2 pt-4">
        <p class="truncate text-sm font-semibold" title={part.entry.path}>{part.entry.name}</p>
        <p class="hint truncate">{part.entry.dir || '/'}</p>
      </div>

      {#if part.parentId !== null}
        <div class="space-y-1.5">
          <label class="flex items-center gap-1">
            <span class="label w-20 shrink-0 whitespace-nowrap">Attach to</span>
            <select
              value={part.parentId}
              onchange={(e) => builder.attach(part.id, +e.currentTarget.value, null)}
              class="field field-sm min-w-0 flex-1"
            >
              {#each parentOptions as o (o.part.id)}
                <option value={o.part.id}>{indent(o.depth)}{o.part.entry.name}</option>
              {/each}
            </select>
          </label>
          <label class="flex items-center gap-1">
            <span class="label w-20 shrink-0 whitespace-nowrap">Bone</span>
            <select
              value={nodeUuid ?? ''}
              onchange={(e) => builder.attach(part.id, part.parentId!, e.currentTarget.value || null)}
              class="field field-sm min-w-0 flex-1"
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
            class="btn btn-sm w-full"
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
          <span class="label w-20 shrink-0 whitespace-nowrap">Uniform</span>
          <input
            type="number"
            step="any"
            value={round(transform.scale[0])}
            onchange={(e) => setUniformScale(part, e.currentTarget.valueAsNumber)}
            class="field field-sm w-full min-w-0 px-1.5 tabular-nums"
          />
        </div>
      </div>

      {#if part.model.animations.length}
        <div class="flex items-center gap-1">
          <button type="button" onclick={() => builder.togglePlaying(part.id)} class="btn btn-sm">
            {anim?.playing ? 'Pause' : 'Play'}
          </button>
          <select
            value={anim?.clipIndex ?? 0}
            onchange={(e) => builder.setClip(part.id, +e.currentTarget.value)}
            class="field field-sm min-w-0 flex-1"
          >
            {#each part.model.animations as clip, i (i)}
              <option value={i}>{clip.name || `Animation ${i + 1}`}</option>
            {/each}
          </select>
        </div>
      {/if}

      <div class="grid grid-cols-3 gap-1">
        <button type="button" onclick={() => store.archive && builder.duplicate(part.id, store.archive)} class="btn btn-sm px-2">Duplicate</button>
        <button type="button" onclick={() => builder.resetTransform(part.id)} class="btn btn-sm px-2">Reset</button>
        <button type="button" onclick={() => builder.removeWithConfirm(part.id)} class="btn btn-sm px-2 text-bad">Remove</button>
      </div>
    </section>
  {/if}
</div>
