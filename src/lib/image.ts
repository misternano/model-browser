import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import type { Archive, Entry } from './archive';
import { DECODED_IMAGE_EXTS } from './kinds';

const decoded = new Map<string, Promise<string>>();

/**
 * Returns a URL that an <img> can display. Native formats use the blob URL
 * directly; formats browsers can't show (TGA) are decoded to PNG first.
 */
export function imageUrl(archive: Archive, entry: Entry): Promise<string> {
  if (!DECODED_IMAGE_EXTS.has(entry.ext)) return archive.url(entry);
  const key = `${archive.name}:${archive.size}:${entry.id}`;
  let p = decoded.get(key);
  if (!p) {
    p = decode(archive, entry);
    decoded.set(key, p);
    p.catch(() => decoded.delete(key));
  }
  return p;
}

async function decode(archive: Archive, entry: Entry): Promise<string> {
  const buffer = await archive.arrayBuffer(entry);
  if (entry.ext !== 'tga') throw new Error(`Unsupported image format .${entry.ext}`);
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
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('Could not decode image');
  return URL.createObjectURL(blob);
}

export function clearDecodedImages() {
  for (const p of decoded.values()) p.then((u) => URL.revokeObjectURL(u)).catch(() => {});
  decoded.clear();
}
