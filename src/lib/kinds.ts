export type Kind = 'model' | 'image' | 'audio' | 'video' | 'text' | 'other';

export const KIND_ORDER: Kind[] = ['model', 'image', 'audio', 'video', 'text', 'other'];

export interface KindMeta {
  label: string;
  plural: string;
}

export const KIND_META: Record<Kind, KindMeta> = {
  model: { label: 'Model', plural: 'Models' },
  image: { label: 'Image', plural: 'Images' },
  audio: { label: 'Audio', plural: 'Audio' },
  video: { label: 'Video', plural: 'Video' },
  text: { label: 'Text', plural: 'Text' },
  other: { label: 'Other', plural: 'Other' },
};

/** Model formats we can render with three.js */
export const MODEL_EXTS = new Set([
  'glb', 'gltf', 'obj', 'fbx', 'stl', 'ply', 'dae', '3mf', 'usdz', 'usd', 'usda', 'usdc', 'vox', '3ds', 'lwo', 'wrl',
  'amf', 'md2', 'ldr', 'mpd',
  // Gaussian splats (shown as a point cloud) and motion capture (shown as a skeleton)
  'splat', 'spz', 'ksplat', 'bvh',
]);
/** Images the browser can display natively */
export const NATIVE_IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'avif', 'ico']);
/** HDR images, tone mapped at an adjustable exposure */
export const HDR_IMAGE_EXTS = new Set(['hdr', 'exr']);
/** Images we decode ourselves */
export const DECODED_IMAGE_EXTS = new Set(['tga', 'tif', 'tiff', 'dds', 'ktx', 'ktx2', ...HDR_IMAGE_EXTS]);
const IMAGE_EXTS = new Set([...NATIVE_IMAGE_EXTS, ...DECODED_IMAGE_EXTS, 'psd']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'ogg', 'oga', 'flac', 'm4a', 'aac', 'opus', 'weba']);
const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'm4v', 'ogv']);
const TEXT_EXTS = new Set([
  'txt', 'md', 'markdown', 'json', 'xml', 'csv', 'tsv', 'yml', 'yaml', 'toml', 'ini', 'cfg', 'log',
  'mtl', 'html', 'htm', 'css', 'js', 'ts', 'glsl', 'vert', 'frag', 'shader', 'hlsl', 'py', 'lua',
  'cs', 'gd', 'tscn', 'tres', 'sh', 'bat', 'license', 'readme', 'svelte', 'vue', 'jsx', 'tsx', 'rs',
  'c', 'cpp', 'h', 'hpp', 'java', 'kt', 'go', 'rb', 'php', 'swift', 'gitignore', 'gitattributes', 'atlas', 'fnt',
]);
/** Extensions without a dot that are commonly text files */
const TEXT_NAMES = new Set(['license', 'readme', 'changelog', 'authors', 'notice', 'copying', 'makefile']);

/** Formats that we can't preview but still categorise as models */
const OTHER_MODEL_EXTS = new Set(['blend', 'max', 'ma', 'mb', 'c4d', 'x3d']);

export function kindOf(ext: string, name: string): Kind {
  if (MODEL_EXTS.has(ext)) return 'model';
  if (IMAGE_EXTS.has(ext)) return 'image';
  if (AUDIO_EXTS.has(ext)) return 'audio';
  if (VIDEO_EXTS.has(ext)) return 'video';
  if (TEXT_EXTS.has(ext)) return 'text';
  if (!ext && TEXT_NAMES.has(name.toLowerCase())) return 'text';
  if (OTHER_MODEL_EXTS.has(ext)) return 'model';
  return 'other';
}

/** Whether we can render a visual / interactive preview of this file */
export function canPreview(kind: Kind, ext: string): boolean {
  switch (kind) {
    case 'model':
      return MODEL_EXTS.has(ext);
    case 'image':
      return NATIVE_IMAGE_EXTS.has(ext) || DECODED_IMAGE_EXTS.has(ext);
    case 'audio':
    case 'video':
    case 'text':
      return true;
    default:
      return false;
  }
}

export const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  avif: 'image/avif',
  ico: 'image/x-icon',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  opus: 'audio/opus',
  weba: 'audio/webm',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  ogv: 'video/ogg',
  glb: 'model/gltf-binary',
  gltf: 'model/gltf+json',
  json: 'application/json',
};
