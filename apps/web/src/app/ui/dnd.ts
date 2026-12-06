/** Cosa si trascina: una foglia di prodotto base, una parte dalla palette, una parte già usata. */
export type DragPayload =
  | { kind: 'leaf'; productId: string; leafId: string }
  | { kind: 'part'; id: string }
  | { kind: 'use'; id: string };

const MIME = 'application/x-linetime';
/** Il contenuto si legge solo al drop: durante il trascinamento serve sapere il tipo. */
let current: DragPayload | null = null;

export function startDrag(ev: DragEvent, payload: DragPayload) {
  current = payload;
  ev.dataTransfer?.setData(MIME, JSON.stringify(payload));
  ev.dataTransfer?.setData('text/plain', payload.kind);
  if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'copyMove';
}

export function endDrag() {
  current = null;
}

/** Payload trascinato ora, se è di uno dei tipi indicati. */
export function dragging(...kinds: DragPayload['kind'][]): DragPayload | null {
  return current && kinds.includes(current.kind) ? current : null;
}

export function dropped(ev: DragEvent): DragPayload | null {
  const raw = ev.dataTransfer?.getData(MIME);
  current = null;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DragPayload;
  } catch {
    return null;
  }
}
