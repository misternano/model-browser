<script lang="ts">
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
  import type { Archive, Entry } from '../archive';
  import { computeStats, frameObject, initKTX2, loadModel, type LoadedModel, type ModelStats } from '../three/loadModel';

  let {
    archive,
    entry,
    onstats,
  }: { archive: Archive; entry: Entry; onstats?: (s: ModelStats | null, clips: number) => void } = $props();

  let container: HTMLDivElement;
  let canvas: HTMLCanvasElement;

  let status = $state<'loading' | 'ready' | 'error'>('loading');
  let error = $state('');
  let autoRotate = $state(false);
  let wireframe = $state(false);
  let showGrid = $state(true);
  let bg = $state<'dark' | 'light'>('dark');
  let clips = $state<THREE.AnimationClip[]>([]);
  let clipIndex = $state(0);
  let playing = $state(true);
  let progress = $state(0);

  let renderer: THREE.WebGLRenderer;
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let controls: OrbitControls;
  let grid: THREE.GridHelper | null = null;
  let current: LoadedModel | null = null;
  let mixer: THREE.AnimationMixer | null = null;
  let action: THREE.AnimationAction | null = null;
  const timer = new THREE.Timer();
  let token = 0;
  let mounted = $state(false);

  onMount(() => {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    initKTX2(renderer);

    scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(3, 5, 4);
    scene.add(key);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x444455, 0.5));

    camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1000);
    controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotateSpeed = 2;

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = container;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    renderer.setAnimationLoop((time) => {
      timer.update(time);
      const dt = timer.getDelta();
      if (mixer && playing) {
        mixer.update(dt);
        if (action) {
          const d = action.getClip().duration;
          progress = d ? (action.time % d) / d : 0;
        }
      }
      controls.autoRotate = autoRotate;
      controls.update();
      renderer.render(scene, camera);
    });
    mounted = true;

    return () => {
      token++;
      ro.disconnect();
      renderer.setAnimationLoop(null);
      unload();
      controls.dispose();
      scene.environment?.dispose();
      timer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    };
  });

  function unload() {
    if (current) {
      scene.remove(current.object);
      current.dispose();
      current = null;
    }
    if (grid) {
      scene.remove(grid);
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
      grid = null;
    }
    mixer?.stopAllAction();
    mixer = null;
    action = null;
  }

  $effect(() => {
    if (!mounted) return;
    const e = entry;
    const a = archive;
    const my = ++token;
    status = 'loading';
    error = '';
    clips = [];
    onstats?.(null, 0);
    unload();
    loadModel(a, e).then(
      (model) => {
        if (my !== token) return model.dispose();
        current = model;
        scene.add(model.object);
        clips = model.animations;
        clipIndex = 0;
        playing = true;
        if (clips.length) {
          mixer = new THREE.AnimationMixer(model.object);
          playClip(0);
        }
        setupGrid();
        resetView();
        applyWireframe();
        onstats?.(computeStats(model.object), clips.length);
        status = 'ready';
      },
      (err) => {
        if (my !== token) return;
        console.error(err);
        error = err instanceof Error ? err.message : String(err);
        status = 'error';
      },
    );
  });

  function setupGrid() {
    if (!current) return;
    const box = new THREE.Box3().setFromObject(current.object);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.z, size.y * 0.5) * 3;
    // Round to a "nice" size so cells have sensible dimensions
    const step = 10 ** Math.floor(Math.log10(span / 10 || 1));
    const total = Math.ceil(span / step / 2) * 2 * step;
    grid = new THREE.GridHelper(total, Math.round(total / step), 0x52525b, 0x27272a);
    const mat = grid.material as THREE.Material;
    mat.transparent = true;
    mat.opacity = 0.6;
    mat.depthWrite = false;
    const center = box.getCenter(new THREE.Vector3());
    grid.position.set(center.x, box.min.y, center.z);
    grid.visible = showGrid;
    scene.add(grid);
  }

  function resetView() {
    if (!current) return;
    const { center } = frameObject(current.object, camera, 1.35);
    controls.target.copy(center);
    controls.update();
  }

  function playClip(i: number) {
    if (!mixer) return;
    mixer.stopAllAction();
    clipIndex = i;
    action = mixer.clipAction(clips[i]);
    action.reset().play();
    playing = true;
  }

  function applyWireframe() {
    current?.object.traverse((o: any) => {
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) if ('wireframe' in m) m.wireframe = wireframe;
    });
  }

  $effect(() => {
    void wireframe;
    applyWireframe();
  });

  $effect(() => {
    if (grid) grid.visible = showGrid;
  });

  $effect(() => {
    if (!mounted) return;
    (grid?.material as THREE.LineBasicMaterial | undefined)?.color?.set(bg === 'light' ? 0xa1a1aa : 0x52525b);
  });

  function screenshot() {
    renderer.render(scene, camera);
    renderer.domElement.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${entry.stem}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
  }

</script>

<div bind:this={container} class="relative h-full w-full overflow-hidden {bg === 'dark' ? 'bg-zinc-900' : 'bg-zinc-200'}">
  <canvas bind:this={canvas} class="block h-full w-full cursor-grab outline-none active:cursor-grabbing"></canvas>

  {#if status === 'loading'}
    <p class="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-zinc-500">Loading…</p>
  {:else if status === 'error'}
    <div class="absolute inset-0 flex flex-col items-center justify-center p-8 text-center text-sm">
      <p class="text-zinc-200">Couldn't load this model.</p>
      <p class="mt-1 max-w-md text-xs break-words text-zinc-500">{error}</p>
    </div>
  {/if}

  {#snippet toggle(label: string, active: boolean, onclick: () => void)}
    <button
      type="button"
      {onclick}
      class="h-7 rounded px-2 text-xs {active ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'}"
    >
      {label}
    </button>
  {/snippet}

  <div class="absolute right-0 bottom-3 left-0 flex flex-col items-center gap-2 px-3">
    {#if clips.length}
      <div class="flex max-w-full items-center gap-2 rounded-md border border-zinc-800 bg-zinc-950 p-1">
        {@render toggle(playing ? 'Pause' : 'Play', false, () => (playing = !playing))}
        <select
          value={clipIndex}
          onchange={(e) => playClip(+e.currentTarget.value)}
          class="h-7 max-w-[200px] min-w-0 truncate rounded border border-zinc-800 bg-zinc-900 px-1.5 text-xs text-zinc-200 outline-none"
        >
          {#each clips as clip, i (i)}
            <option value={i}>{clip.name || `Animation ${i + 1}`}</option>
          {/each}
        </select>
        <div class="h-1 w-24 bg-zinc-800">
          <div class="h-full bg-zinc-400" style="width: {progress * 100}%"></div>
        </div>
        <span class="pr-1 text-xs text-zinc-500 tabular-nums">{clips[clipIndex]?.duration.toFixed(1)}s</span>
      </div>
    {/if}
    <div class="flex flex-wrap items-center justify-center gap-0.5 rounded-md border border-zinc-800 bg-zinc-950 p-1">
      {@render toggle('Rotate', autoRotate, () => (autoRotate = !autoRotate))}
      {@render toggle('Wireframe', wireframe, () => (wireframe = !wireframe))}
      {@render toggle('Grid', showGrid, () => (showGrid = !showGrid))}
      {@render toggle('Light background', bg === 'light', () => (bg = bg === 'light' ? 'dark' : 'light'))}
      {@render toggle('Reset view', false, resetView)}
      {@render toggle('Screenshot', false, screenshot)}
    </div>
  </div>
</div>
