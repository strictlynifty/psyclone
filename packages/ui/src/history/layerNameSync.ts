/**
 * Keep the core paint host's layer display names in step with the UI mirror.
 *
 * The mirror owns layer names (PSD names, Layers-panel renames, new layers),
 * but `.psy` export writes the names stored on the core paint workspace. The UI
 * never sent names there, so saved `.psy` files held "Layer0", "Layer1", …
 *
 * This watches the session document and sends `SetPaintLayerName` for every
 * layer whose name changed (or that is new). The command is metadata only: the
 * core ignores layers it doesn't have and adds no undo step.
 */
import { useSessionStore } from '@psyclone/ui-state';
import type { CommandBatch } from '@psyclone/shared-types';

import { coreHandle } from '../app/coreConnection.js';
import { isOk } from '@psyclone/core-bindings';
import { coreDocumentHasPixels, layerIdFromMirrorKey } from '../viewport/corePaint.js';

let started = false;
let lastDocId: string | null = null;
const sent = new Map<string, string>();
let chain: Promise<void> = Promise.resolve();
let pending = false;

async function sendName(mirrorId: string, name: string): Promise<void> {
  const handle = coreHandle();
  if (!handle) return;
  const batch: CommandBatch = {
    batchId: `layer-name-${mirrorId}`,
    documentId: 'shell-doc',
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [{ op: 'SetPaintLayerName', layer: layerIdFromMirrorKey(mirrorId), name }],
    deadlineMs: null,
    seq: 0,
  };
  const r = await handle.submit(batch);
  if (isOk(r) && r.value.ok) sent.set(mirrorId, name);
}

async function syncNow(): Promise<void> {
  pending = false;
  if (!coreDocumentHasPixels()) return;
  const doc = useSessionStore.getState().document;
  if (!doc) return;
  if (doc.documentId !== lastDocId) {
    lastDocId = doc.documentId ?? null;
    sent.clear();
  }
  for (const [id, layer] of Object.entries(doc.layers)) {
    if (!layer) continue;
    if (layer.kind === 'group') continue;
    const name = layer.name ?? '';
    if (!name || sent.get(id) === name) continue;
    await sendName(id, name);
  }
}

function enqueue(): void {
  if (pending) return;
  pending = true;
  chain = chain.then(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(() => {
          syncNow()
            .catch(() => undefined)
            .finally(resolve);
        }, 50);
      }),
  );
}

/**
 * A new layer can reach the core after the mirror already shows it, and the
 * command is a no-op for layers the core does not have yet. So each change is
 * followed by delayed re-sends of every name (a few small metadata commands).
 */
const RETRY_MS = [400, 1500, 4000];

function schedule(): void {
  sent.clear();
  enqueue();
  for (const ms of RETRY_MS) {
    setTimeout(() => {
      sent.clear();
      enqueue();
    }, ms);
  }
}

/** Start mirroring layer names to the core. Safe to call more than once. */
export function startLayerNameSync(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  useSessionStore.subscribe(() => schedule());
  schedule();
}
