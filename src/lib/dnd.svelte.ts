/** Drag-and-drop of archive entries, e.g. a model card into the builder. */
import type { Entry } from './archive';

export const ENTRY_MIME = 'application/x-model-browser-entry';

/** The entry currently being dragged inside the app (null when none) */
export const drag = $state<{ entry: Entry | null }>({ entry: null });

export function startEntryDrag(e: DragEvent, entry: Entry) {
  if (!e.dataTransfer) return;
  e.dataTransfer.setData(ENTRY_MIME, String(entry.id));
  e.dataTransfer.setData('text/plain', entry.path);
  e.dataTransfer.effectAllowed = 'copy';
  drag.entry = entry;
}

export function endEntryDrag() {
  drag.entry = null;
}

export function isEntryDrag(e: DragEvent) {
  return !!e.dataTransfer?.types.includes(ENTRY_MIME);
}

export function droppedEntryId(e: DragEvent): number | null {
  const raw = e.dataTransfer?.getData(ENTRY_MIME);
  return raw ? Number(raw) : null;
}
