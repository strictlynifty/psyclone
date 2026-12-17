/**
 * Named paint-host snapshots — **P3-26** UI half.
 * Pins store exported `.psy` workspace bytes (tiles + layer graph in core).
 * Restore uses ImportPsy — does **not** call openDocument (undo policy).
 * Labels only in React; pixel bytes stay in this module Map (not Zustand).
 */

import { idSuffix } from '@psyclone/ui-state';

export interface PaintSnapshotMeta {
  readonly id: string;
  readonly label: string;
  readonly createdAtMs: number;
  readonly byteLength: number;
}

const store = new Map<string, Uint8Array>();
const order: string[] = [];

export function listPaintSnapshots(): readonly PaintSnapshotMeta[] {
  return order
    .map((id) => {
      const bytes = store.get(id);
      if (!bytes) return null;
      // meta is encoded as id prefix: id|label|ms
      const parts = id.split('\0');
      const label = parts[1] ?? id;
      const createdAtMs = Number(parts[2] ?? 0);
      return {
        id,
        label,
        createdAtMs,
        byteLength: bytes.byteLength,
      } satisfies PaintSnapshotMeta;
    })
    .filter((m): m is PaintSnapshotMeta => m !== null);
}

export function pinPaintSnapshot(
  label: string,
  bytes: Uint8Array,
  nowMs = Date.now(),
): PaintSnapshotMeta {
  const id = `snap\0${label}\0${nowMs}\0${idSuffix(6)}`;
  store.set(id, bytes);
  order.push(id);
  // Soft cap: keep last 12 pins (memory budget).
  while (order.length > 12) {
    const drop = order.shift();
    if (drop) store.delete(drop);
  }
  return {
    id,
    label,
    createdAtMs: nowMs,
    byteLength: bytes.byteLength,
  };
}

export function getPaintSnapshotBytes(id: string): Uint8Array | null {
  return store.get(id) ?? null;
}

export function unpinPaintSnapshot(id: string): boolean {
  const had = store.delete(id);
  const i = order.indexOf(id);
  if (i >= 0) order.splice(i, 1);
  return had;
}

export function clearPaintSnapshots(): void {
  store.clear();
  order.length = 0;
}

export function paintSnapshotCount(): number {
  return order.length;
}

export function formatSnapshotSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
