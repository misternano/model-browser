import * as THREE from 'three';
import { USDLoader } from 'three/addons/loaders/USDLoader.js';
import { VOXLoader, buildMesh } from 'three/addons/loaders/VOXLoader.js';
import { TDSLoader } from 'three/addons/loaders/TDSLoader.js';
import { LWOLoader } from 'three/addons/loaders/LWOLoader.js';
import { VRMLLoader } from 'three/addons/loaders/VRMLLoader.js';
import { AMFLoader } from 'three/addons/loaders/AMFLoader.js';
import { MD2Loader } from 'three/addons/loaders/MD2Loader.js';
import { LDrawLoader } from 'three/addons/loaders/LDrawLoader.js';
import { LDrawConditionalLineMaterial } from 'three/addons/materials/LDrawConditionalLineMaterial.js';
import { BVHLoader } from 'three/addons/loaders/BVHLoader.js';
import { GaussianSplatPLYLoader } from 'three/addons/loaders/GaussianSplatPLYLoader.js';
import { SPLATLoader } from 'three/addons/loaders/SPLATLoader.js';
import { SPZLoader } from 'three/addons/loaders/SPZLoader.js';
import { KSPLATLoader } from 'three/addons/loaders/KSPLATLoader.js';
import type { Archive, Entry } from '../archive';

/**
 * Loaders for the less common formats. Each returns the object to show and
 * any animations it carries.
 */

export interface Parsed {
  object: THREE.Object3D;
  animations?: THREE.AnimationClip[];
}

const decoder = new TextDecoder();

// ---------------------------------------------------------------------------
// USD (.usd/.usda/.usdc/.usdz)

const CRATE_MAGIC = 'PXR-USDC';

export function parseUSD(buffer: ArrayBuffer, ext: string, manager: THREE.LoadingManager): Promise<Parsed> {
  const head = decoder.decode(new Uint8Array(buffer, 0, Math.min(8, buffer.byteLength)));
  // .usda (and text .usd) is parsed from a string, .usdc / .usdz from bytes
  const data = ext === 'usda' || (ext === 'usd' && head !== CRATE_MAGIC && !head.startsWith('PK')) ? decoder.decode(buffer) : buffer;
  return new Promise((resolve, reject) => {
    try {
      const group = new USDLoader(manager).parse(data as any, '', (g: THREE.Group) => resolve({ object: g }), reject);
      // The group is usable straight away; textures may still be loading
      if (group?.isObject3D) resolve({ object: group });
    } catch (e) {
      reject(e);
    }
  });
}

// ---------------------------------------------------------------------------
// MagicaVoxel (.vox)

export function parseVOX(buffer: ArrayBuffer): Parsed {
  const result = new VOXLoader().parse(buffer) as unknown as { chunks: any[]; scene: THREE.Object3D | null } | undefined;
  if (!result) throw new Error('Not a valid MagicaVoxel file');
  if (result.scene) return { object: result.scene };
  const group = new THREE.Group();
  for (const chunk of result.chunks) group.add(buildMesh(chunk));
  // MagicaVoxel is Z-up
  group.rotation.x = -Math.PI / 2;
  return { object: group };
}

// ---------------------------------------------------------------------------
// 3D Studio (.3ds), LightWave (.lwo), VRML (.wrl), AMF

export function parse3DS(buffer: ArrayBuffer, manager: THREE.LoadingManager): Parsed {
  const object = new TDSLoader(manager).parse(buffer, '');
  // 3DS is Z-up
  object.rotation.x = -Math.PI / 2;
  return { object };
}

export function parseLWO(buffer: ArrayBuffer, name: string, manager: THREE.LoadingManager): Parsed {
  const { meshes } = new LWOLoader(manager).parse(buffer, '', name);
  const group = new THREE.Group();
  for (const mesh of meshes) group.add(mesh);
  return { object: group };
}

export function parseVRML(buffer: ArrayBuffer, manager: THREE.LoadingManager): Parsed {
  const scene = new VRMLLoader(manager).parse(decoder.decode(buffer), '');
  // Drop the VRML Background node: its huge sky/ground spheres would swallow the
  // camera framing (the loader renders that group first, with renderOrder -Infinity)
  scene.background = null;
  const group = new THREE.Group();
  group.add(...scene.children);
  const backgrounds: THREE.Object3D[] = [];
  group.traverse((o) => o.renderOrder === -Infinity && backgrounds.push(o));
  for (const o of backgrounds) o.removeFromParent();
  return { object: group };
}

export function parseAMF(buffer: ArrayBuffer): Parsed {
  const object = new AMFLoader().parse(buffer);
  // AMF (like other 3D printing formats) is Z-up
  object.rotation.x = -Math.PI / 2;
  return { object };
}

// ---------------------------------------------------------------------------
// Quake II models (.md2): morph-target animated, skin is a separate image

/** Find a skin image for an MD2: same name, or an image in the folder or a skins/ subfolder */
export function findMD2Skin(archive: Archive, entry: Entry): Entry | undefined {
  const images = archive.entries.filter(
    (e) => e.kind === 'image' && ['png', 'jpg', 'jpeg', 'tga', 'bmp', 'webp'].includes(e.ext),
  );
  const near = images.filter((e) => e.dir === entry.dir || e.dir.startsWith(entry.dir ? `${entry.dir}/` : ''));
  const stem = entry.stem.toLowerCase();
  return (
    near.find((e) => e.dir === entry.dir && e.stem.toLowerCase() === stem) ??
    near.find((e) => e.dir === entry.dir) ??
    near.find((e) => /(^|\/)skins?$/i.test(e.dir) && e.dir.split('/').length <= entry.dir.split('/').length + 1)
  );
}

export function parseMD2(buffer: ArrayBuffer, skin: THREE.Texture | null): Parsed {
  const geometry = new MD2Loader().parse(buffer);
  if (skin) skin.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ map: skin, color: skin ? 0xffffff : 0xb4b4c0, roughness: 0.8 }),
  );
  return { object: mesh, animations: (geometry as any).animations ?? [] };
}

// ---------------------------------------------------------------------------
// LDraw (.ldr/.mpd)

const LDRAW_REF = /^\s*1\s+(?:\S+\s+){13}(.+?)\s*$/gm;

/**
 * Collect the archive files an LDraw model references (sub-models and parts,
 * recursively), so they can be served to the loader. Packed .mpd files carry
 * their own parts; loose .ldr files need the parts library in the zip.
 */
export async function ldrawReferences(archive: Archive, entry: Entry, text: string): Promise<string[]> {
  const refs = new Set<string>();
  const seen = new Set<number>([entry.id]);
  const queue = [text];
  while (queue.length && refs.size < 5000) {
    const body = queue.shift()!;
    for (const m of body.matchAll(LDRAW_REF)) {
      const name = m[1].replace(/\\/g, '/');
      if (refs.has(name.toLowerCase())) continue;
      refs.add(name.toLowerCase());
      const target = archive.resolve(name, entry.dir);
      if (target && !seen.has(target.id) && target.size < 4 * 1024 * 1024) {
        seen.add(target.id);
        queue.push(await archive.text(target));
      }
    }
  }
  return [...refs];
}

export async function parseLDraw(text: string, manager: THREE.LoadingManager): Promise<Parsed> {
  const loader = new LDrawLoader(manager);
  loader.setConditionalLineMaterial(LDrawConditionalLineMaterial);
  // Parts that aren't in the zip are skipped rather than failing the whole model
  const cache = (loader as any).partsCache.parseCache;
  const fetchData = cache.fetchData.bind(cache);
  cache.fetchData = async (name: string) => {
    try {
      return await fetchData(name);
    } catch {
      return '';
    }
  };
  loader.addDefaultMaterials();
  const group = await new Promise<THREE.Group>((resolve, reject) => loader.parse(text, resolve, reject));
  // LDraw units are -Y up
  group.rotation.x = Math.PI;
  return { object: group };
}

// ---------------------------------------------------------------------------
// Motion capture (.bvh): a skeleton with joints

export function parseBVH(buffer: ArrayBuffer): Parsed {
  const { skeleton, clip } = new BVHLoader().parse(decoder.decode(buffer));
  const group = new THREE.Group();
  const root = skeleton.bones[0];
  group.add(root);
  // Pose at the first frame, so framing and joint size match what plays
  const mixer = new THREE.AnimationMixer(group);
  mixer.clipAction(clip).play();
  mixer.update(0);
  group.updateMatrixWorld(true);

  // Joint size relative to the skeleton
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  for (const bone of skeleton.bones) box.expandByPoint(bone.getWorldPosition(p));
  const span = box.getSize(p).length() || 1;
  const joint = new THREE.SphereGeometry(span * 0.008, 12, 8);
  const material = new THREE.MeshStandardMaterial({ color: 0x5aa9ff, roughness: 0.5 });
  for (const bone of skeleton.bones) bone.add(new THREE.Mesh(joint, material));

  // Bones as lines between joints (a SkeletonHelper follows the animation)
  const helper = new THREE.SkeletonHelper(root);
  (helper.material as THREE.LineBasicMaterial).vertexColors = false;
  (helper.material as THREE.LineBasicMaterial).color.set(0xd4d4d4);
  group.add(helper);
  return { object: group, animations: [clip] };
}

// ---------------------------------------------------------------------------
// Gaussian splats (.ply with splat properties, .splat, .spz, .ksplat)
//
// three's GaussianSplat object needs the WebGPU renderer, so splats are drawn
// here as a soft point cloud: one round, coloured sprite per splat, sized
// from its covariance. Not a true splat render, but it shows the scene.

export function isSplatPLY(buffer: ArrayBuffer) {
  const head = decoder.decode(new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 4096)));
  return head.startsWith('ply') && /property\s+\S+\s+f_dc_0/.test(head);
}

export async function parseSplats(buffer: ArrayBuffer, ext: string): Promise<Parsed> {
  let geometry: THREE.BufferGeometry;
  switch (ext) {
    case 'ply':
      geometry = new GaussianSplatPLYLoader().parse(buffer);
      break;
    case 'splat':
      geometry = new SPLATLoader().parse(buffer);
      break;
    case 'spz':
      geometry = await Promise.resolve(new SPZLoader().parse(buffer) as THREE.BufferGeometry | Promise<THREE.BufferGeometry>);
      break;
    case 'ksplat':
      geometry = new KSPLATLoader().parse(buffer) as THREE.BufferGeometry;
      break;
    default:
      throw new Error(`Unsupported splat format .${ext}`);
  }
  if (!geometry) throw new Error('Could not read the splats');
  const points = splatPoints(geometry);
  // Splat captures (INRIA .ply, .splat) are usually Y-down
  if (ext === 'ply' || ext === 'splat' || ext === 'ksplat') points.rotation.x = Math.PI;
  return { object: points };
}

function splatPoints(source: THREE.BufferGeometry) {
  const position = source.getAttribute('position');
  const covariance = source.getAttribute('covariance');
  const color = source.getAttribute('color');
  const count = position.count;

  // A per-splat radius: the largest standard deviation, from the covariance diagonal
  const radius = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const xx = covariance.getX(i);
    const yy = covariance.getW(i);
    const zz = (covariance.array as ArrayLike<number>)[i * covariance.itemSize + 5];
    radius[i] = Math.sqrt(Math.max(xx, yy, zz, 0));
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('splatColor', color);
  geometry.setAttribute('radius', new THREE.BufferAttribute(radius, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  source.dispose();

  const material = new THREE.ShaderMaterial({
    uniforms: { viewportHeight: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 splatColor;
      attribute float radius;
      uniform float viewportHeight;
      varying vec4 vColor;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        // Two standard deviations across, in pixels
        float px = 4.0 * radius * projectionMatrix[1][1] * viewportHeight * 0.5 / max(-mv.z, 1e-4);
        gl_PointSize = clamp(px, 1.5, 48.0);
        vColor = splatColor;
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vColor;
      void main() {
        vec2 d = gl_PointCoord * 2.0 - 1.0;
        float a = vColor.a * exp(-dot(d, d) * 4.0);
        if (a < 0.25) discard;
        gl_FragColor = vec4(vColor.rgb, 1.0);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  const size = new THREE.Vector2();
  points.onBeforeRender = (renderer) => {
    material.uniforms.viewportHeight.value = renderer.getDrawingBufferSize(size).y;
  };
  points.userData.splats = count;
  return points;
}
