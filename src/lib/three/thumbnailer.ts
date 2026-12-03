import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Archive, Entry } from '../archive';
import { frameObject, initKTX2, loadModel } from './loadModel';

/**
 * Renders model thumbnails with a single shared, offscreen WebGL renderer so
 * a grid of hundreds of models doesn't exhaust the browser's WebGL contexts.
 * Requests are processed most-recent-first, so whatever the user has just
 * scrolled to is rendered before things that scrolled out of view.
 */

const SIZE = 384;

interface Job {
  archive: Archive;
  entry: Entry;
  resolve: (url: string) => void;
  reject: (e: unknown) => void;
  cancelled: boolean;
}

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;

const cache = new Map<string, Promise<string>>();
const stack: Job[] = [];
let running = false;

function setup() {
  if (renderer) return;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  initKTX2(renderer);

  scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(3, 5, 4);
  scene.add(key);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444455, 0.6));
  camera = new THREE.PerspectiveCamera(35, 1, 0.01, 1000);
}

function keyOf(archive: Archive, entry: Entry) {
  return `${archive.name}:${archive.size}:${entry.id}`;
}

export interface ThumbnailRequest {
  promise: Promise<string>;
  cancel(): void;
}

export function requestModelThumbnail(archive: Archive, entry: Entry): ThumbnailRequest {
  const key = keyOf(archive, entry);
  const cached = cache.get(key);
  if (cached) return { promise: cached, cancel() {} };

  let job!: Job;
  const promise = new Promise<string>((resolve, reject) => {
    job = { archive, entry, resolve, reject, cancelled: false };
  });
  cache.set(key, promise);
  stack.push(job);
  pump();

  return {
    promise,
    cancel() {
      // Only cancel jobs that haven't started yet
      const i = stack.indexOf(job);
      if (i >= 0) {
        stack.splice(i, 1);
        job.cancelled = true;
        cache.delete(key);
        job.reject(new DOMException('cancelled', 'AbortError'));
      }
    },
  };
}

async function pump() {
  if (running) return;
  running = true;
  try {
    while (stack.length) {
      const job = stack.pop()!;
      if (job.cancelled) continue;
      try {
        job.resolve(await render(job.archive, job.entry));
      } catch (e) {
        job.reject(e);
      }
      // Yield so the UI stays responsive between renders
      await new Promise((r) => setTimeout(r, 0));
    }
  } finally {
    running = false;
  }
}

async function render(archive: Archive, entry: Entry): Promise<string> {
  setup();
  const model = await loadModel(archive, entry);
  try {
    // Show the first frame of the first animation, if any, for skinned models
    // that otherwise sit in a bind pose.
    if (model.animations.length) {
      const mixer = new THREE.AnimationMixer(model.object);
      mixer.clipAction(model.animations[0]).play();
      mixer.update(0);
    }
    scene.add(model.object);
    camera.aspect = 1;
    frameObject(model.object, camera, 1.1);
    renderer!.render(scene, camera);
    const blob = await new Promise<Blob | null>((r) => renderer!.domElement.toBlob(r, 'image/webp', 0.9));
    if (!blob) throw new Error('Could not render thumbnail');
    return URL.createObjectURL(blob);
  } finally {
    scene.remove(model.object);
    model.dispose();
  }
}

export function clearThumbnailCache() {
  for (const job of stack) job.cancelled = true;
  stack.length = 0;
  for (const p of cache.values()) p.then((u) => URL.revokeObjectURL(u)).catch(() => {});
  cache.clear();
}
