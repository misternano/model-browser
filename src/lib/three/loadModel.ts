import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Archive, Entry } from '../archive';
import { imageUrl } from '../image';
import {
  findMD2Skin,
  isSplatPLY,
  ldrawReferences,
  parse3DS,
  parseAMF,
  parseBVH,
  parseLDraw,
  parseLWO,
  parseMD2,
  parseSplats,
  parseUSD,
  parseVOX,
  parseVRML,
  type Parsed,
} from './formats';

export interface LoadedModel {
  object: THREE.Object3D;
  animations: THREE.AnimationClip[];
  dispose(): void;
}

let draco: DRACOLoader | null = null;
let ktx2: KTX2Loader | null = null;

function getDraco() {
  if (!draco) {
    // three.js bundles default decoder URLs, so no decoder path is needed.
    draco = new DRACOLoader();
  }
  return draco;
}

export function getKTX2() {
  return ktx2;
}

/** KTX2 needs a renderer to detect supported GPU formats. */
export function initKTX2(renderer: THREE.WebGLRenderer) {
  if (!ktx2) {
    ktx2 = new KTX2Loader();
    ktx2.detectSupport(renderer);
  }
}

const EXT_RE = /\.(?:png|jpe?g|tga|bmp|webp|gif|ktx2|dds|tiff?|bin|mtl)(?=$|[\s"'<>|\x00-\x1f,;)\]])/gi;
const STOP_RE = /[\s"'<>|*?\x00-\x1f\x7f-\xff(,;=\[]/;

/**
 * Scan a model file's bytes for things that look like referenced resource
 * paths (textures, buffers, material libs). Works for text and binary
 * formats alike, which lets us resolve external files from the archive.
 */
function scanReferences(buffer: ArrayBuffer, ext: string): string[] {
  let bytes = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 64 * 1024 * 1024));
  if (ext === 'glb' && buffer.byteLength >= 20) {
    // Only the JSON chunk can hold URIs.
    const view = new DataView(buffer);
    const jsonLength = view.getUint32(12, true);
    bytes = new Uint8Array(buffer, 20, Math.min(jsonLength, buffer.byteLength - 20));
  }
  const text = new TextDecoder('latin1').decode(bytes);
  const found = new Set<string>();
  for (const m of text.matchAll(EXT_RE)) {
    const end = m.index! + m[0].length;
    let start = m.index!;
    while (start > 0 && end - start < 260 && !STOP_RE.test(text[start - 1])) start--;
    const ref = text.slice(start, end);
    if (ref.length <= m[0].length) continue;
    found.add(ref);
    // Windows / absolute paths: also try just the file name
    const tail = ref.split(/[\\/]/).pop();
    if (tail && tail !== ref) found.add(tail);
  }
  return [...found];
}

interface Resolver {
  manager: THREE.LoadingManager;
  /** Resolves once every item queued through the manager has finished. */
  idle(timeout: number): Promise<void>;
}

/**
 * Build a LoadingManager whose URL modifier maps references inside the model
 * to blob URLs of files from the archive.
 */
async function createResolver(archive: Archive, entry: Entry, refs: string[]): Promise<Resolver> {
  const map = new Map<string, string>();
  const pending: Promise<void>[] = [];

  const add = (ref: string) => {
    const target = archive.resolve(ref, entry.dir);
    if (!target || target.id === entry.id) return;
    const key = normKey(ref);
    const baseKey = key.slice(key.lastIndexOf('/') + 1);
    pending.push(
      archive.url(target).then((u) => {
        map.set(key, u);
        if (!map.has(baseKey)) map.set(baseKey, u);
      }),
    );
  };
  refs.forEach(add);
  await Promise.allSettled(pending);

  let active = false;
  let waiters: (() => void)[] = [];
  const manager = new THREE.LoadingManager(() => {
    active = false;
    waiters.forEach((w) => w());
    waiters = [];
  });
  manager.onStart = () => {
    active = true;
  };
  const idle = (timeout: number) =>
    new Promise<void>((resolve) => {
      // Give loaders a tick to queue their requests.
      setTimeout(() => {
        if (!active) return resolve();
        waiters.push(resolve);
        setTimeout(resolve, timeout);
      }, 0);
    });
  manager.setURLModifier((url) => {
    if (/^(blob|data):/i.test(url)) return url;
    const key = normKey(url);
    if (map.has(key)) return map.get(key)!;
    // Try progressively shorter suffixes of the path
    const parts = key.split('/');
    for (let i = 1; i < parts.length; i++) {
      const suffix = parts.slice(i).join('/');
      if (map.has(suffix)) return map.get(suffix)!;
    }
    // Anything not in the zip: fail fast instead of requesting it from the site
    // (which could answer with the app's own HTML).
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return url;
    return `blob:${location.origin}/missing`;
  });
  manager.addHandler(/\.tga$/i, new TGALoader(manager));
  return { manager, idle };
}

function normKey(url: string) {
  let s = url.replace(/\\/g, '/');
  try {
    s = decodeURIComponent(s);
  } catch {
    /* ignore */
  }
  return s.replace(/^\.\//, '').toLowerCase();
}

function defaultMaterial(geometry: THREE.BufferGeometry) {
  return new THREE.MeshStandardMaterial({
    color: geometry.hasAttribute('color') ? 0xffffff : 0xb4b4c0,
    vertexColors: geometry.hasAttribute('color'),
    roughness: 0.6,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
}

export async function loadModel(archive: Archive, entry: Entry): Promise<LoadedModel> {
  const buffer = await archive.arrayBuffer(entry);
  const refs = scanReferences(buffer, entry.ext);

  // For OBJ, also pull in references from the material library.
  if (entry.ext === 'obj') {
    for (const ref of refs.filter((r) => /\.mtl$/i.test(r))) {
      const mtl = archive.resolve(ref, entry.dir);
      if (mtl) refs.push(mtl.path, ...scanReferences(await archive.arrayBuffer(mtl), 'mtl'));
    }
  }

  // LDraw models pull in sub-models and parts by name
  let ldrawText = '';
  if (entry.ext === 'ldr' || entry.ext === 'mpd') {
    ldrawText = new TextDecoder().decode(buffer);
    refs.push(...(await ldrawReferences(archive, entry, ldrawText)));
  }

  const { manager, idle } = await createResolver(archive, entry, refs);
  // Fake base path: the URL modifier resolves anything relative to it.
  const basePath = '';

  let object: THREE.Object3D;
  let animations: THREE.AnimationClip[] = [];

  switch (entry.ext) {
    case 'glb':
    case 'gltf': {
      const loader = new GLTFLoader(manager);
      loader.setDRACOLoader(getDraco());
      if (ktx2) loader.setKTX2Loader(ktx2);
      loader.setMeshoptDecoder(MeshoptDecoder);
      const gltf = await loader.parseAsync(entry.ext === 'gltf' ? new TextDecoder().decode(buffer) : buffer, basePath);
      object = gltf.scene ?? gltf.scenes[0];
      animations = gltf.animations;
      break;
    }
    case 'obj': {
      const text = new TextDecoder().decode(buffer);
      const loader = new OBJLoader(manager);
      const mtlRef = /^\s*mtllib\s+(.+?)\s*$/m.exec(text)?.[1];
      if (mtlRef) {
        const mtlEntry = archive.resolve(mtlRef, entry.dir);
        if (mtlEntry) {
          const mtlLoader = new MTLLoader(manager);
          const materials = mtlLoader.parse(await archive.text(mtlEntry), '');
          materials.preload();
          loader.setMaterials(materials);
        }
      }
      object = loader.parse(text);
      break;
    }
    case 'fbx': {
      const loader = new FBXLoader(manager);
      object = loader.parse(buffer, basePath);
      animations = (object as any).animations ?? [];
      break;
    }
    case 'stl': {
      const geometry = new STLLoader(manager).parse(buffer);
      geometry.computeVertexNormals();
      object = new THREE.Mesh(geometry, defaultMaterial(geometry));
      break;
    }
    case 'ply': {
      if (isSplatPLY(buffer)) {
        ({ object } = await parseSplats(buffer, 'ply'));
        break;
      }
      const geometry = new PLYLoader(manager).parse(buffer);
      if (geometry.index || geometry.getAttribute('position').count % 3 === 0 && geometry.hasAttribute('normal')) {
        if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals();
        object = new THREE.Mesh(geometry, defaultMaterial(geometry));
      } else {
        object = new THREE.Points(
          geometry,
          new THREE.PointsMaterial({
            size: 0.01,
            sizeAttenuation: true,
            vertexColors: geometry.hasAttribute('color'),
            color: geometry.hasAttribute('color') ? 0xffffff : 0xb4b4c0,
          }),
        );
      }
      break;
    }
    case 'dae': {
      const collada = new ColladaLoader(manager).parse(new TextDecoder().decode(buffer), basePath);
      if (!collada) throw new Error('Could not parse Collada file');
      object = collada.scene;
      animations = (collada as any).animations ?? collada.scene.animations ?? [];
      break;
    }
    case '3mf': {
      object = new ThreeMFLoader(manager).parse(buffer);
      // 3MF is Z-up
      object.rotation.x = -Math.PI / 2;
      break;
    }
    case 'usd':
    case 'usda':
    case 'usdc':
    case 'usdz':
      ({ object } = await parseUSD(buffer, entry.ext, manager));
      break;
    case 'vox':
      ({ object } = parseVOX(buffer));
      break;
    case '3ds':
      ({ object } = parse3DS(buffer, manager));
      break;
    case 'lwo':
      ({ object } = parseLWO(buffer, entry.name, manager));
      break;
    case 'wrl':
      ({ object } = parseVRML(buffer, manager));
      break;
    case 'amf':
      ({ object } = parseAMF(buffer));
      break;
    case 'md2': {
      const skinEntry = findMD2Skin(archive, entry);
      const skin = skinEntry ? await new THREE.TextureLoader().loadAsync(await imageUrl(archive, skinEntry)).catch(() => null) : null;
      ({ object, animations = [] } = parseMD2(buffer, skin) as Required<Parsed>);
      break;
    }
    case 'ldr':
    case 'mpd':
      ({ object } = await parseLDraw(ldrawText, manager));
      break;
    case 'bvh':
      ({ object, animations = [] } = parseBVH(buffer) as Required<Parsed>);
      break;
    case 'splat':
    case 'spz':
    case 'ksplat':
      ({ object } = await parseSplats(buffer, entry.ext));
      break;
    default:
      throw new Error(`Unsupported model format: .${entry.ext}`);
  }

  // Wait for any textures queued through the manager (bounded, so a missing
  // texture can't stall forever).
  await idle(8000);

  return {
    object,
    animations,
    dispose() {
      // Blob URLs are owned/cached by the archive, nothing to revoke here.
      disposeObject(object);
    },
  };
}

export function disposeObject(root: THREE.Object3D) {
  root.traverse((obj: any) => {
    obj.geometry?.dispose?.();
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of mats) {
      for (const key of Object.keys(m)) {
        const v = m[key];
        if (v && v.isTexture) v.dispose();
      }
      m.dispose?.();
    }
  });
}

export interface ModelStats {
  meshes: number;
  vertices: number;
  triangles: number;
  materials: number;
  textures: number;
  bones: number;
  size: THREE.Vector3;
}

export function computeStats(root: THREE.Object3D): ModelStats {
  let meshes = 0;
  let vertices = 0;
  let triangles = 0;
  let bones = 0;
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.updateMatrixWorld(true);
  root.traverse((obj: any) => {
    if ((obj as THREE.Bone).isBone) bones++;
    if (obj.isMesh || obj.isPoints || obj.isLine) {
      meshes++;
      const g: THREE.BufferGeometry = obj.geometry;
      const pos = g?.getAttribute('position');
      if (pos) {
        vertices += pos.count;
        if (obj.isMesh) triangles += (g.index ? g.index.count : pos.count) / 3;
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        materials.add(m);
        for (const key of Object.keys(m)) {
          const v = (m as any)[key];
          if (v && v.isTexture) textures.add(v);
        }
      }
    }
  });
  const box = new THREE.Box3().setFromObject(root);
  const size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
  return {
    meshes,
    vertices,
    triangles: Math.round(triangles),
    materials: materials.size,
    textures: textures.size,
    bones,
    size,
  };
}

/** Position camera so the object fills the view. Returns the target point. */
export function frameObject(
  object: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  padding = 1.25,
  direction = new THREE.Vector3(1, 0.65, 1.2),
) {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) {
    camera.position.set(2, 1.5, 2);
    camera.lookAt(0, 0, 0);
    return { center: new THREE.Vector3(), radius: 1 };
  }
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 1e-6);
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const fitH = radius / Math.sin(fov / 2);
  const fitW = radius / Math.sin(Math.atan(Math.tan(fov / 2) * camera.aspect));
  const dist = Math.max(fitH, fitW) * padding;
  camera.position.copy(sphere.center).add(direction.clone().normalize().multiplyScalar(dist));
  camera.near = Math.max(dist / 1000, radius / 1000);
  camera.far = dist * 100;
  camera.updateProjectionMatrix();
  camera.lookAt(sphere.center);
  return { center: sphere.center.clone(), radius };
}
