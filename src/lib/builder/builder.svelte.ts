import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { Archive, Entry } from '../archive';
import { loadModel, type LoadedModel } from '../three/loadModel';

/**
 * The "builder": combine several models from the archive into one. The first
 * model added is the base; every other part is attached to a part (and
 * optionally to one of its bones/nodes), so e.g. a hat attached to a head bone
 * follows the base model's animation.
 *
 * Three.js objects aren't reactive, so UI-visible changes bump `version`.
 */

export interface AttachNode {
  uuid: string;
  name: string;
  depth: number;
  isBone: boolean;
}

export interface Part {
  id: number;
  entry: Entry;
  /** Parent part, or null for the base (scene root) */
  parentId: number | null;
  /** The part's transform handle; the loaded model sits inside it */
  wrapper: THREE.Group;
  model: LoadedModel;
  mixer: THREE.AnimationMixer | null;
  clipIndex: number;
  playing: boolean;
}

export type GizmoMode = 'translate' | 'rotate' | 'scale';

let nextId = 1;

class Builder {
  open = $state(false);
  parts = $state.raw<Part[]>([]);
  selectedId = $state<number | null>(null);
  mode = $state<GizmoMode>('translate');
  busy = $state(0);
  error = $state<string | null>(null);
  /** Bumped whenever three.js state the UI shows has changed */
  version = $state(0);

  /** Everything that gets exported lives under this group */
  readonly root = new THREE.Group();

  constructor() {
    this.root.name = 'Build';
  }

  get selected(): Part | null {
    return this.parts.find((p) => p.id === this.selectedId) ?? null;
  }

  get base(): Part | null {
    return this.parts.find((p) => p.parentId === null) ?? null;
  }

  touch() {
    this.version++;
  }

  part(id: number | null) {
    return id === null ? null : (this.parts.find((p) => p.id === id) ?? null);
  }

  /** Parts in tree order, with their depth */
  tree(): { part: Part; depth: number }[] {
    const out: { part: Part; depth: number }[] = [];
    const walk = (parentId: number | null, depth: number) => {
      for (const p of this.parts) {
        if (p.parentId !== parentId) continue;
        out.push({ part: p, depth });
        walk(p.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  }

  descendants(id: number): Set<number> {
    const out = new Set<number>();
    const walk = (pid: number) => {
      for (const p of this.parts)
        if (p.parentId === pid) {
          out.add(p.id);
          walk(p.id);
        }
    };
    walk(id);
    return out;
  }

  /**
   * Add a model. The first one becomes the base; later ones attach to
   * `parentId` (defaults to the base). With `at`, the part is dropped at that
   * world-space point and attached to the parent's nearest bone/node, upright
   * and at its native scale.
   */
  async add(archive: Archive, entry: Entry, parentId: number | null = this.base?.id ?? null, at?: THREE.Vector3) {
    this.busy++;
    this.error = null;
    try {
      const model = await loadModel(archive, entry);
      const wrapper = new THREE.Group();
      wrapper.name = entry.stem;
      wrapper.add(model.object);
      const id = nextId++;
      wrapper.userData.partId = id;

      // The first part is the base; later parts attach to the given part, or the base.
      const parentPart = this.base ? (this.part(parentId) ?? this.base) : null;
      parentId = parentPart?.id ?? null;
      if (parentPart && at) {
        const holder = this.nearestNode(parentPart, at);
        // Place in world space (root is untransformed), then re-parent keeping that placement
        this.root.add(wrapper);
        wrapper.position.copy(at);
        this.root.updateMatrixWorld(true);
        holder.attach(wrapper);
      } else (parentPart?.wrapper ?? this.root).add(wrapper);

      let mixer: THREE.AnimationMixer | null = null;
      if (model.animations.length) {
        mixer = new THREE.AnimationMixer(model.object);
        mixer.clipAction(model.animations[0]).play();
        mixer.update(0);
      }

      const part: Part = { id, entry, parentId, wrapper, model, mixer, clipIndex: 0, playing: false };
      this.parts = [...this.parts, part];
      this.selectedId = id;
      this.touch();
      return part;
    } catch (e) {
      console.error(e);
      this.error = `Couldn't add ${entry.name}: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      this.busy--;
    }
  }

  remove(id: number) {
    const ids = this.descendants(id);
    ids.add(id);
    for (const p of this.parts) {
      if (!ids.has(p.id)) continue;
      p.mixer?.stopAllAction();
      p.wrapper.removeFromParent();
      p.model.dispose();
    }
    const removed = this.part(id);
    this.parts = this.parts.filter((p) => !ids.has(p.id));
    if (this.selectedId !== null && ids.has(this.selectedId)) this.selectedId = removed?.parentId ?? null;
    this.touch();
  }

  /** Remove, asking first if that would take other parts with it */
  removeWithConfirm(id: number) {
    const attached = this.descendants(id).size;
    const name = this.part(id)?.entry.name ?? 'this part';
    if (attached && !confirm(`Remove ${name} and the ${attached} part${attached === 1 ? '' : 's'} attached to it?`)) return;
    this.remove(id);
  }

  async duplicate(id: number, archive: Archive) {
    const src = this.part(id);
    if (!src) return;
    const parent = this.part(src.parentId);
    const copy = await this.add(archive, src.entry, src.parentId);
    if (!copy) return;
    // Same attachment node and transform as the original
    const node = src.wrapper.parent;
    if (parent && node && node !== copy.wrapper.parent) node.add(copy.wrapper);
    copy.wrapper.position.copy(src.wrapper.position);
    copy.wrapper.quaternion.copy(src.wrapper.quaternion);
    copy.wrapper.scale.copy(src.wrapper.scale);
    this.touch();
  }

  clear() {
    for (const p of this.parts) {
      p.mixer?.stopAllAction();
      p.wrapper.removeFromParent();
      p.model.dispose();
    }
    this.parts = [];
    this.selectedId = null;
    this.error = null;
    this.touch();
  }

  /** Bones and named nodes of a part that other parts can be attached to */
  nodesOf(part: Part): AttachNode[] {
    const out: AttachNode[] = [];
    const walk = (obj: THREE.Object3D, depth: number) => {
      for (const child of obj.children) {
        // Don't descend into other parts attached to this one
        if (child.userData.partId) continue;
        const isBone = (child as THREE.Bone).isBone === true;
        if (child.name && (isBone || !(child as THREE.Mesh).isMesh)) {
          out.push({ uuid: child.uuid, name: child.name, depth, isBone });
          walk(child, depth + 1);
        } else walk(child, depth);
      }
    };
    walk(part.model.object, 0);
    return out;
  }

  /** The part's bone (or, without bones, named node) closest to a world-space point */
  nearestNode(part: Part, point: THREE.Vector3): THREE.Object3D {
    const nodes = this.nodesOf(part);
    const candidates = nodes.some((n) => n.isBone) ? nodes.filter((n) => n.isBone) : nodes;
    this.root.updateMatrixWorld(true);
    let best: THREE.Object3D = part.wrapper;
    let bestDist = Infinity;
    const p = new THREE.Vector3();
    for (const n of candidates) {
      const obj = part.wrapper.getObjectByProperty('uuid', n.uuid);
      if (!obj) continue;
      const d = obj.getWorldPosition(p).distanceToSquared(point);
      if (d < bestDist) {
        bestDist = d;
        best = obj;
      }
    }
    return best;
  }

  /** The node uuid a part is attached to (null = the parent part's root) */
  attachedNode(part: Part): string | null {
    const parent = this.part(part.parentId);
    const holder = part.wrapper.parent;
    if (!parent || !holder || holder === parent.wrapper) return null;
    return holder.uuid;
  }

  /**
   * Re-attach a part to another part / node, keeping its current position in
   * the world.
   */
  attach(id: number, parentId: number, nodeUuid: string | null) {
    const part = this.part(id);
    const parent = this.part(parentId);
    if (!part || !parent || parentId === id || this.descendants(id).has(parentId)) return;
    const holder = (nodeUuid && parent.wrapper.getObjectByProperty('uuid', nodeUuid)) || parent.wrapper;
    this.root.updateMatrixWorld(true);
    holder.attach(part.wrapper);
    if (part.parentId !== parentId) {
      this.parts = this.parts.map((p) => (p.id === id ? { ...p, parentId } : p));
    }
    this.touch();
  }

  /** Move a part to its attachment point: at the node's origin, upright, at its native scale */
  snapToAttachPoint(id: number) {
    const part = this.part(id);
    const holder = part?.wrapper.parent;
    if (!part || !holder) return;
    this.root.updateMatrixWorld(true);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    holder.matrixWorld.decompose(pos, quat, scale);
    part.wrapper.position.set(0, 0, 0);
    // Cancel the holder's world rotation and scale so the part stays upright at 1:1
    part.wrapper.quaternion.copy(quat).invert();
    part.wrapper.scale.set(1 / (scale.x || 1), 1 / (scale.y || 1), 1 / (scale.z || 1));
    this.touch();
  }

  resetTransform(id: number) {
    const part = this.part(id);
    if (!part) return;
    part.wrapper.position.set(0, 0, 0);
    part.wrapper.rotation.set(0, 0, 0);
    part.wrapper.scale.set(1, 1, 1);
    this.touch();
  }

  setClip(id: number, index: number) {
    const part = this.part(id);
    if (!part?.mixer) return;
    part.mixer.stopAllAction();
    part.mixer.clipAction(part.model.animations[index]).reset().play();
    part.clipIndex = index;
    part.playing = true;
    this.touch();
  }

  togglePlaying(id: number) {
    const part = this.part(id);
    if (!part?.mixer) return;
    part.playing = !part.playing;
    this.touch();
  }

  update(dt: number) {
    for (const p of this.parts) if (p.mixer && p.playing) p.mixer.update(dt);
  }

  async exportGLB(filename = 'build.glb') {
    // Only the base's animations are exported; they drive any parts attached to its bones.
    const animations = this.base?.model.animations ?? [];
    const result = await new GLTFExporter().parseAsync(this.root, { binary: true, animations, onlyVisible: true });
    const blob = new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}

export const builder = new Builder();
