<script lang="ts">
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import { TransformControls } from 'three/addons/controls/TransformControls.js';
  import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
  import { frameObject, initKTX2 } from '../three/loadModel';
  import { builder } from './builder.svelte';
  import { store } from '../store.svelte';
  import { drag, droppedEntryId, endEntryDrag, isEntryDrag } from '../dnd.svelte';

  let container: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let ready = $state(false);

  let renderer: THREE.WebGLRenderer;
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let orbit: OrbitControls;
  let gizmo: TransformControls;
  let grid: THREE.GridHelper | null = null;
  const box = new THREE.BoxHelper(new THREE.Object3D(), 0x71717a);
  const timer = new THREE.Timer();
  let framedBase: number | null = null;

  onMount(() => {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x161514);
    initKTX2(renderer);

    scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(3, 5, 4);
    scene.add(key);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x444455, 0.5));
    scene.add(builder.root);
    box.visible = false;
    scene.add(box);

    camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1000);
    camera.position.set(3, 2, 4);
    orbit = new OrbitControls(camera, canvas);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;

    gizmo = new TransformControls(camera, canvas);
    gizmo.addEventListener('dragging-changed', (e) => (orbit.enabled = !(e as any).value));
    gizmo.addEventListener('objectChange', () => builder.touch());
    scene.add(gizmo.getHelper());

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
      builder.update(timer.getDelta());
      if (box.visible) box.update();
      orbit.update();
      renderer.render(scene, camera);
    });
    ready = true;

    return () => {
      ro.disconnect();
      renderer.setAnimationLoop(null);
      gizmo.detach();
      gizmo.dispose();
      orbit.dispose();
      // The build itself lives on in the builder store; just unhook it.
      scene.remove(builder.root);
      if (grid) disposeGrid();
      scene.environment?.dispose();
      timer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    };
  });

  // Keep the gizmo / selection box on the selected part
  $effect(() => {
    if (!ready) return;
    void builder.version;
    const part = builder.selected;
    if (part) {
      if (gizmo.object !== part.wrapper) gizmo.attach(part.wrapper);
      box.setFromObject(part.wrapper);
      box.visible = true;
    } else {
      gizmo.detach();
      box.visible = false;
    }
  });

  $effect(() => {
    if (ready) gizmo.setMode(builder.mode);
  });

  // Frame the camera whenever a new base model is added
  $effect(() => {
    if (!ready) return;
    void builder.version;
    const base = builder.base;
    if (!base) {
      framedBase = null;
      if (grid) disposeGrid();
      return;
    }
    if (framedBase !== base.id) {
      framedBase = base.id;
      frameAll();
    }
  });

  function disposeGrid() {
    if (!grid) return;
    scene.remove(grid);
    grid.geometry.dispose();
    (grid.material as THREE.Material).dispose();
    grid = null;
  }

  export function frameAll() {
    if (!builder.parts.length) return;
    const { center, radius } = frameObject(builder.root, camera, 1.5);
    orbit.target.copy(center);
    orbit.update();
    // A grid sized to the build, sitting under it
    disposeGrid();
    const bounds = new THREE.Box3().setFromObject(builder.root);
    const span = radius * 6;
    const step = 10 ** Math.floor(Math.log10(span / 10 || 1));
    const total = Math.ceil(span / step / 2) * 2 * step;
    grid = new THREE.GridHelper(total, Math.round(total / step), 0x4a4744, 0x262422);
    grid.position.set(center.x, bounds.min.y, center.z);
    scene.add(grid);
    gizmo.size = 0.9;
  }

  function pickPart(clientX: number, clientY: number): { partId: number; point: THREE.Vector3 } | null {
    const rect = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObject(builder.root, true).find((h) => h.object.visible);
    let obj: THREE.Object3D | null = hit?.object ?? null;
    while (obj && !obj.userData.partId) obj = obj.parent;
    return obj && hit ? { partId: obj.userData.partId, point: hit.point.clone() } : null;
  }

  // Dropping a model: onto a part attaches it at that spot (nearest bone);
  // anywhere else adds it to the base (or makes it the base).
  let dropOver = $state(false);
  function ondragover(e: DragEvent) {
    if (!isEntryDrag(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    dropOver = true;
  }
  function ondrop(e: DragEvent) {
    if (!isEntryDrag(e)) return;
    e.preventDefault();
    dropOver = false;
    const id = droppedEntryId(e);
    endEntryDrag();
    const archive = store.archive;
    const entry = id === null ? null : archive?.entries[id];
    if (!archive || !entry) return;
    const target = pickPart(e.clientX, e.clientY);
    if (target) builder.add(archive, entry, target.partId, target.point);
    else builder.add(archive, entry);
  }

  // Click (without dragging) to select a part
  let down = { x: 0, y: 0 };
  function onpointerdown(e: PointerEvent) {
    down = { x: e.clientX, y: e.clientY };
  }
  function onpointerup(e: PointerEvent) {
    if (e.button !== 0 || gizmo.dragging) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return;
    // Clicking empty space keeps the selection; it's easy to lose otherwise.
    const target = pickPart(e.clientX, e.clientY);
    if (target) builder.selectedId = target.partId;
  }
</script>

<div
  bind:this={container}
  role="application"
  aria-label="Builder viewport"
  {ondragover}
  ondragleave={() => (dropOver = false)}
  {ondrop}
  class="relative h-full w-full overflow-hidden rounded-xl {builder.parts.length
    ? dropOver
      ? 'border-[1.5px] border-dashed border-accent'
      : drag.entry
        ? 'border-[1.5px] border-dashed border-line-strong'
        : 'border border-line'
    : 'border border-transparent'}"
>
  <canvas bind:this={canvas} class="block h-full w-full outline-none" {onpointerdown} {onpointerup}></canvas>
  {#if !builder.parts.length}
    <div class="drop-box absolute inset-0 grid place-content-center place-items-center gap-1 px-5 text-center {dropOver ? 'drop-box-active' : ''}">
      <strong class="font-semibold">Drop a model here</strong>
      <span class="text-[0.8125rem] text-faint">or pick one from the list to use as the base</span>
    </div>
  {/if}
</div>
