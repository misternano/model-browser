import * as THREE from 'three';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { DDSLoader } from 'three/addons/loaders/DDSLoader.js';
import { KTXLoader } from 'three/addons/loaders/KTXLoader.js';
import { TIFFLoader } from 'three/addons/loaders/TIFFLoader.js';
import type { Archive, Entry } from './archive';
import { DECODED_IMAGE_EXTS, HDR_IMAGE_EXTS } from './kinds';
import { getKTX2, initKTX2 } from './three/loadModel';

/**
 * Turns image formats browsers can't show (TGA, TIFF, DDS, KTX/KTX2, HDR,
 * EXR) into PNG blob URLs, so the image viewer and thumbnails can treat them
 * like any other image. GPU texture formats are decoded by drawing them with
 * WebGL; HDR images are tone mapped at a chosen exposure.
 */

const decoded = new Map<string, Promise<string>>();
/** The source size of decoded images that were scaled down to fit */
const sourceSizes = new Map<string, { width: number; height: number }>();

/** Longest side of a decoded image; bigger sources are scaled down */
const MAX_SIZE = 4096;

/**
 * Returns a URL that an <img> can display. Native formats use the blob URL
 * directly; others are decoded to PNG first. `exposure` (in stops) only
 * applies to HDR formats.
 */
export function imageUrl(archive: Archive, entry: Entry, exposure = 0): Promise<string> {
  if (!DECODED_IMAGE_EXTS.has(entry.ext)) return archive.url(entry);
  const ev = HDR_IMAGE_EXTS.has(entry.ext) ? exposure : 0;
  const key = `${archive.name}:${archive.size}:${entry.id}:${ev}`;
  let p = decoded.get(key);
  if (!p) {
    p = decode(archive, entry, ev);
    decoded.set(key, p);
    p.catch(() => decoded.delete(key));
    // Exposure variants are throwaway: keep only the default and the latest few
    if (ev !== 0) pruneExposures(key);
  }
  return p;
}

/** The size of the original image, if it was scaled down when decoded */
export function sourceSize(url: string) {
  return sourceSizes.get(url) ?? null;
}

const recentExposures: string[] = [];
function pruneExposures(key: string) {
  recentExposures.push(key);
  while (recentExposures.length > 4) {
    const old = recentExposures.shift()!;
    decoded.get(old)?.then((u) => URL.revokeObjectURL(u)).catch(() => {});
    decoded.delete(old);
  }
}

// Parsed HDR textures, so changing the exposure doesn't re-parse the file
const hdrTextures = new Map<string, Promise<THREE.Texture>>();

async function decode(archive: Archive, entry: Entry, exposure: number): Promise<string> {
  if (entry.ext === 'tga') return decodeTGA(await archive.arrayBuffer(entry));

  if (HDR_IMAGE_EXTS.has(entry.ext)) {
    const key = `${archive.name}:${archive.size}:${entry.id}`;
    let tex = hdrTextures.get(key);
    if (!tex) {
      tex = loadTexture(archive, entry);
      hdrTextures.set(key, tex);
      tex.catch(() => hdrTextures.delete(key));
      // Float textures are big; only keep the last couple around
      if (hdrTextures.size > 2) {
        const [oldest] = hdrTextures.keys();
        hdrTextures.get(oldest)?.then((t) => t.dispose()).catch(() => {});
        hdrTextures.delete(oldest);
      }
    }
    return draw(await tex, { hdr: true, exposure });
  }

  const tex = await loadTexture(archive, entry);
  try {
    return await draw(tex, { hdr: false, exposure: 0 });
  } finally {
    tex.dispose();
  }
}

function decodeTGA(buffer: ArrayBuffer) {
  const tex = new TGALoader().parse(buffer) as { data: Uint8Array; width: number; height: number };
  const { width, height, data } = tex;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  // TGALoader normalises pixel data to top-down rows
  img.data.set(data);
  ctx.putImageData(img, 0, 0);
  return toUrl(canvas);
}

async function toUrl(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('Could not decode image');
  return URL.createObjectURL(blob);
}

async function loadTexture(archive: Archive, entry: Entry): Promise<THREE.Texture> {
  const url = await archive.url(entry);
  switch (entry.ext) {
    case 'hdr':
      return new HDRLoader().setDataType(THREE.HalfFloatType).loadAsync(url);
    case 'exr':
      return new EXRLoader().setDataType(THREE.HalfFloatType).loadAsync(url);
    case 'tif':
    case 'tiff':
      return new TIFFLoader().loadAsync(url);
    case 'dds':
      return new DDSLoader().loadAsync(url);
    case 'ktx':
      return new KTXLoader().loadAsync(url);
    case 'ktx2':
      initKTX2(gl());
      return getKTX2()!.loadAsync(url);
    default:
      throw new Error(`Unsupported image format .${entry.ext}`);
  }
}

// ---------------------------------------------------------------------------
// Drawing textures with WebGL

let renderer: THREE.WebGLRenderer | null = null;
let quad: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
/** One draw at a time: they share the renderer */
let queue: Promise<unknown> = Promise.resolve();

function gl() {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ transparent: true }));
    scene.add(quad);
  }
  return renderer;
}

/** The WebGL extension a compressed texture format needs, if any */
function requiredExtension(format: THREE.PixelFormat | THREE.CompressedPixelFormat): string | null {
  switch (format) {
    case THREE.RGB_S3TC_DXT1_Format:
    case THREE.RGBA_S3TC_DXT1_Format:
    case THREE.RGBA_S3TC_DXT3_Format:
    case THREE.RGBA_S3TC_DXT5_Format:
      return 'WEBGL_compressed_texture_s3tc';
    case THREE.RGB_ETC1_Format:
      return 'WEBGL_compressed_texture_etc1';
    case THREE.RGB_ETC2_Format:
    case THREE.RGBA_ETC2_EAC_Format:
      return 'WEBGL_compressed_texture_etc';
    case THREE.RGBA_BPTC_Format:
    case THREE.RGB_BPTC_SIGNED_Format:
    case THREE.RGB_BPTC_UNSIGNED_Format:
      return 'EXT_texture_compression_bptc';
    case THREE.RED_RGTC1_Format:
    case THREE.SIGNED_RED_RGTC1_Format:
    case THREE.RED_GREEN_RGTC2_Format:
    case THREE.SIGNED_RED_GREEN_RGTC2_Format:
      return 'EXT_texture_compression_rgtc';
    case THREE.RGB_PVRTC_4BPPV1_Format:
    case THREE.RGB_PVRTC_2BPPV1_Format:
    case THREE.RGBA_PVRTC_4BPPV1_Format:
    case THREE.RGBA_PVRTC_2BPPV1_Format:
      return 'WEBGL_compressed_texture_pvrtc';
    default:
      return (format as number) >= THREE.RGBA_ASTC_4x4_Format && (format as number) <= THREE.RGBA_ASTC_12x12_Format
        ? 'WEBGL_compressed_texture_astc'
        : null;
  }
}

const FORMAT_NAMES: [string, string][] = [
  ['WEBGL_compressed_texture_s3tc', 'DXT/BC1–3'],
  ['WEBGL_compressed_texture_etc1', 'ETC1'],
  ['WEBGL_compressed_texture_etc', 'ETC2'],
  ['EXT_texture_compression_bptc', 'BC7'],
  ['EXT_texture_compression_rgtc', 'BC4/BC5'],
  ['WEBGL_compressed_texture_pvrtc', 'PVRTC'],
  ['WEBGL_compressed_texture_astc', 'ASTC'],
];

function textureSize(tex: THREE.Texture) {
  const img = (tex as THREE.CompressedTexture).isCompressedTexture
    ? ((tex as THREE.CompressedTexture).mipmaps?.[0] ?? tex.image)
    : tex.image;
  const { width = 0, height = 0 } = (img ?? {}) as { width?: number; height?: number };
  return { width, height };
}

function draw(tex: THREE.Texture, { hdr, exposure }: { hdr: boolean; exposure: number }): Promise<string> {
  const run = queue.then(async () => {
    const r = gl();
    if ((tex as THREE.Texture & { isCubeTexture?: boolean }).isCubeTexture || (tex.image as any)?.length === 6) {
      throw new Error('Cube map textures can’t be previewed');
    }
    const ext = requiredExtension(tex.format);
    if (ext && !r.extensions.has(ext)) {
      const name = FORMAT_NAMES.find(([e]) => e === ext)?.[1] ?? ext;
      throw new Error(`This browser/GPU can’t decode ${name} compressed textures`);
    }

    const { width, height } = textureSize(tex);
    if (!width || !height) throw new Error('Image has no size');
    const fit = Math.min(1, MAX_SIZE / Math.max(width, height));
    const w = Math.max(1, Math.round(width * fit));
    const h = Math.max(1, Math.round(height * fit));

    // LDR textures: sRGB in and out, so pixel values pass through unchanged
    // (normal maps etc. included). HDR: linear in, tone mapped at the exposure.
    tex.colorSpace = hdr ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace;
    tex.minFilter = tex.mipmaps?.length > 1 && fit < 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    // Textures that aren't flipped on upload have their first row at the top
    tex.repeat.set(1, tex.flipY ? 1 : -1);
    tex.offset.set(0, tex.flipY ? 0 : 1);
    tex.needsUpdate = true;

    r.toneMapping = hdr ? THREE.NeutralToneMapping : THREE.NoToneMapping;
    r.toneMappingExposure = 2 ** exposure;
    r.setSize(w, h, false);
    const material = quad!.material;
    material.map = tex;
    material.toneMapped = hdr;
    material.needsUpdate = true;
    r.clear();
    r.render(scene, camera);
    material.map = null;

    const url = await toUrl(r.domElement);
    if (fit < 1) sourceSizes.set(url, { width, height });
    return url;
  });
  queue = run.catch(() => {});
  return run;
}

export function clearDecodedImages() {
  for (const p of decoded.values()) p.then((u) => URL.revokeObjectURL(u)).catch(() => {});
  decoded.clear();
  recentExposures.length = 0;
  sourceSizes.clear();
  for (const t of hdrTextures.values()) t.then((x) => x.dispose()).catch(() => {});
  hdrTextures.clear();
}
