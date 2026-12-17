/**
 * Core paint + open path — **P2-24 / P1-29 / P1-32 depth**.
 *
 * Stroke: BeginStroke / StrokeSamples / EndStroke.
 * Open: ResetPaintWorkspace + LoadLayerPixels (PSD/PNG → TileStore).
 * Present: FlattenRgba (imperative viewport only — Spine Rule 2).
 */

import type { IngestedDocument, IngestedNode, IngestedPixelLayer } from '@psyclone/psd-ts';
import type { BrushSpec, Command, CommandBatch, LayerId } from '@psyclone/shared-types';
import { isOk } from '@psyclone/core-bindings';

import { coreHandle } from '../app/coreConnection.js';

/** Crockford base-32 ULID length on the wire (ADR-029). */
const ULID_LEN = 26;
const ULID_RE = /^[0-9A-HJKMNP-TV-Z]{26}$/i;

/**
 * Deterministic LayerId from a mirror key (ADR-029: recorded, not clock-based).
 *
 * When the mirror already holds a core LayerId ULID (Import .psy / WorkspaceInfo),
 * pass it through so paint stores and brush strokes hit the same tiles.
 * Otherwise hash the mirror key into a stable synthetic ULID.
 */
export function layerIdFromMirrorKey(key: string): LayerId {
  if (key.length === ULID_LEN && ULID_RE.test(key)) {
    return key.toUpperCase() as LayerId;
  }
  // Crockford base-32 only (no I/L/O/U). Fixed high-order timestamp digits so the
  // 48-bit ms field stays in range; hash fills the rest so redo is stable.
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let out = '01'; // small timestamp prefix (valid ULID start)
  let x = h;
  for (let i = 0; i < 24; i++) {
    x = Math.imul(x ^ (i + 1), 16777619) >>> 0;
    out += alphabet[x & 31]!;
  }
  return out as LayerId;
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64ToClamped(b64: string): Uint8ClampedArray {
  const bytes = b64ToBytes(b64);
  return new Uint8ClampedArray(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function bytesToB64(bytes: Uint8Array | Uint8ClampedArray): string {
  // Chunked to avoid call-stack limits on large layers.
  const chunk = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, Math.min(i + chunk, bytes.length));
    let s = '';
    for (let j = 0; j < slice.length; j++) s += String.fromCharCode(slice[j]!);
    parts.push(s);
  }
  return btoa(parts.join(''));
}

let sampleBuf: number[] = [];
let strokeOpen = false;
let docId = 'shell-doc';
let seq = 1;
/** True after a successful Reset/Load so present prefers core flatten. */
let coreHasPixels = false;
/** Bump to drop in-flight FlattenRgba results (mid-stroke / re-seed). */
let presentGen = 0;

/** Call when starting a stroke so late FlattenRgba cannot paint over the preview. */
export function invalidatePresent(): void {
  presentGen += 1;
}

export function presentGeneration(): number {
  return presentGen;
}

function nextSeq(): number {
  seq = (seq + 1) % 1_000_000_000;
  return seq;
}

export function setPaintDocumentId(id: string): void {
  docId = id;
}

export function isCorePaintAvailable(): boolean {
  return coreHandle() !== null;
}

export function coreDocumentHasPixels(): boolean {
  return coreHasPixels && isCorePaintAvailable();
}

/** Collect pixel layers bottom-first (document stack order). Flattens groups. */
export function collectPixelLayers(
  nodes: readonly IngestedNode[],
  out: IngestedPixelLayer[] = [],
): IngestedPixelLayer[] {
  for (const n of nodes) {
    if (n.kind === 'group') collectPixelLayers(n.children, out);
    else out.push(n);
  }
  return out;
}

/** Max decoded RGBA bytes per LoadLayerPixels command (matches core budget). */
export const LOAD_CHUNK_MAX_BYTES = 4 * 1024 * 1024; // 4 MiB strips (safe under 64 MiB cap)

export async function coreResetWorkspace(width: number, height: number): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `reset-${width}x${height}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [{ op: 'ResetPaintWorkspace', width, height }],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  if (isOk(r) && r.value.ok) {
    coreHasPixels = false;
    // Core's `ResetPaintWorkspace` drops `PAINT_UNDO`; drop the UI-side
    // structural mirror history too so a cross-document Undo can't restore
    // the previous file's layer stack.
    try {
      const { clearStructuralHistory } = await import(
        '../history/structuralHistory.js'
      );
      clearStructuralHistory();
    } catch {
      /* optional */
    }
    return true;
  }
  return false;
}

/** Ensure a paint tile store for a mirror layer (New / + Layer). */
export async function coreEnsureLayer(
  mirrorLayerId: string,
  fillWhite: boolean,
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `ensure-${mirrorLayerId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [
      {
        op: 'EnsurePaintLayer',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        fill_white: fillWhite,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  if (isOk(r) && r.value.ok) {
    coreHasPixels = true;
    return true;
  }
  return false;
}

/** Toggle Invert display LUT on core flatten (P2-09 CPU path). */
export async function coreSetDisplayInvert(enabled: boolean): Promise<boolean> {
  return coreSetDisplayLut(enabled ? 'invert' : 'none', 0);
}

/**
 * Display LUT on flatten — **P2-09 / P3-19**.
 * `kind`: `none` | `invert` | `posterize` | `threshold`
 */
export async function coreSetDisplayLut(
  kind: 'none' | 'invert' | 'posterize' | 'threshold',
  param = 0,
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `display-lut-${kind}-${param}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [{ op: 'SetDisplayLut', kind, param }],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  return isOk(r) && r.value.ok;
}

/**
 * Clear a rectangular region on a layer (transparent) — marquee Delete / Cut hole.
 * Records `clearLayerRect` when Actions Record is on (params only — no pixel payload).
 */
export async function coreClearLayerRect(
  mirrorLayerId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  opts?: { record?: boolean },
): Promise<boolean> {
  if (width < 1 || height < 1) return false;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  const cw = Math.floor(width);
  const ch = Math.floor(height);
  const rgba = new Uint8Array(cw * ch * 4); // transparent
  const ok = await coreLoadLayerPixels(mirrorLayerId, cx, cy, cw, ch, rgba);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'clearLayerRect',
          `Clear ${cw}×${ch} @ (${cx},${cy})`,
          { layerId: mirrorLayerId, x: cx, y: cy, width: cw, height: ch },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Fill paint layer (respects core selection mask when set).
 * Records `fillLayer` when Actions Record is on.
 */
export async function coreFillLayer(
  mirrorLayerId: string,
  r: number,
  g: number,
  b: number,
  a = 255,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const rr = r & 255;
  const gg = g & 255;
  const bb = b & 255;
  const aa = a & 255;
  const batch: CommandBatch = {
    batchId: `fill-${mirrorLayerId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Fill' },
    commands: [
      {
        op: 'FillPaintLayer',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        r: rr,
        g: gg,
        b: bb,
        a: aa,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const res = await handle.submit(batch);
  const ok = isOk(res) && res.value.ok;
  if (ok) {
    coreHasPixels = true;
    if (opts?.record !== false) {
      try {
        const { isActionsRecording, recordActionStep } = await import(
          '../panels/actions/actionsSession.js'
        );
        if (isActionsRecording()) {
          recordActionStep(
            'fillLayer',
            `Fill layer rgba(${rr},${gg},${bb},${aa})`,
            { layerId: mirrorLayerId, r: rr, g: gg, b: bb, a: aa },
          );
        }
      } catch {
        /* optional */
      }
    }
  }
  return ok;
}

/**
 * Rectangular selection. Records `selectRect` when Actions Record is on
 * (mode `new` only — compound marquee modes stay live-session).
 */
export async function coreSetSelectionRect(
  x: number,
  y: number,
  width: number,
  height: number,
  mode: string = 'new',
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const sx = Math.floor(x);
  const sy = Math.floor(y);
  const sw = Math.floor(width);
  const sh = Math.floor(height);
  const batch: CommandBatch = {
    batchId: `sel-rect-${sx},${sy},${sw}x${sh}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [
      {
        op: 'SetSelectionRect',
        x: sx,
        y: sy,
        width: sw,
        height: sh,
        mode,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const res = await handle.submit(batch);
  const ok = isOk(res) && res.value.ok;
  if (
    ok &&
    opts?.record !== false &&
    mode === 'new' &&
    sw >= 1 &&
    sh >= 1
  ) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'selectRect',
          `Select ${sw}×${sh} @ (${sx},${sy})`,
          { x: sx, y: sy, width: sw, height: sh, mode },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/** Clear selection. Records `deselect` when Actions Record is on. */
export async function coreClearSelection(
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: 'sel-clear',
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [{ op: 'ClearSelection' }],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const res = await handle.submit(batch);
  const ok = isOk(res) && res.value.ok;
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('deselect', 'Deselect', {});
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Magic Wand selection. Records `selectMagicWand` when Actions Record is on
 * and mode is `new`.
 */
export async function coreMagicWand(
  mirrorLayerId: string,
  x: number,
  y: number,
  tolerance: number,
  contiguous = true,
  mode: string = 'new',
  sampleAllLayers = false,
  antiAlias = true,
  sampleSize: number = 1,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const sz = [1, 3, 5, 11, 31, 51, 101].includes(sampleSize) ? sampleSize : 1;
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const tol = Math.max(0, Math.min(255, Math.floor(tolerance)));
  const batch: CommandBatch = {
    batchId: `wand-${mirrorLayerId}-${fx},${fy}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [
      {
        op: 'MagicWandSelect',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        x: fx,
        y: fy,
        tolerance: tol,
        contiguous,
        mode,
        sample_all_layers: sampleAllLayers,
        anti_alias: antiAlias,
        sample_size: sz,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const res = await handle.submit(batch);
  const ok = isOk(res) && res.value.ok;
  if (ok && opts?.record !== false && mode === 'new') {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'selectMagicWand',
          `Wand @ ${fx},${fy} tol ${tol}`,
          {
            layerId: mirrorLayerId,
            x: fx,
            y: fy,
            tolerance: tol,
            contiguous,
            mode,
            sampleAllLayers,
            antiAlias,
            sampleSize: sz,
          },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Merge upper paint layer into the one below.
 * Records `mergeDown` when Actions Record is on.
 */
export async function coreMergeDown(
  upperMirrorId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `merge-${upperMirrorId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Merge Down' },
    commands: [
      {
        op: 'MergePaintDown',
        upper: layerIdFromMirrorKey(upperMirrorId),
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const res = await handle.submit(batch);
  if (isOk(res) && res.value.ok) {
    coreHasPixels = true;
    if (opts?.record !== false) {
      try {
        const { isActionsRecording, recordActionStep } = await import(
          '../panels/actions/actionsSession.js'
        );
        if (isActionsRecording()) {
          recordActionStep('mergeDown', 'Merge Down', {
            layerId: upperMirrorId,
          });
        }
      } catch {
        /* optional */
      }
    }
    return true;
  }
  return false;
}

/**
 * Flatten all visible paint into dest. Does not auto-record — callers
 * (Merge Visible menu) record `flattenVisible` once with destLayerId.
 */
export async function coreFlattenVisible(destMirrorId: string): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `flatten-${destMirrorId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Flatten Image' },
    commands: [
      {
        op: 'FlattenPaintVisible',
        dest: layerIdFromMirrorKey(destMirrorId),
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const res = await handle.submit(batch);
  if (isOk(res) && res.value.ok) {
    coreHasPixels = true;
    return true;
  }
  return false;
}

export async function coreUndoPaint(): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `undo-${nextSeq()}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [{ op: 'UndoPaint' }],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const res = await handle.submit(batch);
  return isOk(res) && res.value.ok;
}

export async function coreRedoPaint(): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `redo-${nextSeq()}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [{ op: 'RedoPaint' }],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const res = await handle.submit(batch);
  return isOk(res) && res.value.ok;
}

export interface PaintUndoInfo {
  readonly undoDepth: number;
  readonly redoDepth: number;
  readonly maxDepth: number;
  readonly undoBytes: number;
}

/** Paint-host undo/redo stack depths (wasm snapshot stack). */
export async function corePaintUndoInfo(): Promise<PaintUndoInfo | null> {
  const handle = coreHandle();
  if (!handle) return null;
  const r = await handle.query({ kind: 'PaintUndoInfo' });
  if (!isOk(r) || r.value.kind !== 'PaintUndoInfo') return null;
  const v = r.value as {
    kind: 'PaintUndoInfo';
    undo_depth: number;
    redo_depth: number;
    max_depth: number;
    undo_bytes: number;
  };
  return {
    undoDepth: v.undo_depth,
    redoDepth: v.redo_depth,
    maxDepth: v.max_depth,
    undoBytes: v.undo_bytes,
  };
}

/** Cap paint-host undo stack depth (prefs `historyStates`; byte budget still applies). */
/** Convert paint-host tiles between 8 / 16 / 32 bpc (**P5-09** F32 host). */
export async function coreConvertPaintBitDepth(
  bits: 8 | 16 | 32,
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `paint-bit-depth-${bits}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: `${bits} Bits/Channel` },
    commands: [{ op: 'ConvertPaintBitDepth', bits }],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  return isOk(r) && r.value.ok;
}

export async function coreSetPaintUndoMax(max: number): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const n = Math.round(Math.min(1000, Math.max(5, max)));
  const batch: CommandBatch = {
    batchId: `undo-max-${nextSeq()}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [{ op: 'SetPaintUndoMax', max: n }],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const res = await handle.submit(batch);
  return isOk(res) && res.value.ok;
}

export async function coreSelectionBounds(): Promise<{
  has: boolean;
  bounds: { x: number; y: number; width: number; height: number } | null;
} | null> {
  const handle = coreHandle();
  if (!handle) return null;
  const r = await handle.query({ kind: 'SelectionBounds' });
  if (!isOk(r) || r.value.kind !== 'SelectionBounds') return null;
  const v = r.value as {
    kind: 'SelectionBounds';
    has: boolean;
    bounds: { x: number; y: number; width: number; height: number } | null;
  };
  return { has: v.has, bounds: v.bounds };
}

async function submitPaint(
  batchId: string,
  commands: Command[],
  label?: string,
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: label ? { kind: 'entry', label } : { kind: 'none' },
    commands,
    deadlineMs: null,
    seq: nextSeq(),
  };
  const res = await handle.submit(batch);
  if (isOk(res) && res.value.ok) {
    coreHasPixels = true;
    // P3-26: journal every successful paint mutation (heal/patch/filter/clone…).
    void import('../history/crashJournal.js')
      .then(({ recordPaintMutation }) =>
        recordPaintMutation(
          label ?? batchId,
          Date.now() % 1_000_000_000,
          { batchId, ops: commands.map((c) => (c as { op?: string }).op) },
          () => coreExportPsy(),
          4,
        ),
      )
      .catch(() => {
        /* journal optional */
      });
    return true;
  }
  return false;
}

/**
 * Elliptical selection. Records `selectEllipse` when mode is `new` and Record is on.
 */
export async function coreSetSelectionEllipse(
  x: number,
  y: number,
  width: number,
  height: number,
  mode: string = 'new',
  opts?: { record?: boolean },
): Promise<boolean> {
  const sx = Math.floor(x);
  const sy = Math.floor(y);
  const sw = Math.floor(width);
  const sh = Math.floor(height);
  const ok = await submitPaint(`sel-ell-${sx},${sy}`, [
    {
      op: 'SetSelectionEllipse',
      x: sx,
      y: sy,
      width: sw,
      height: sh,
      mode,
    },
  ]);
  if (ok && opts?.record !== false && mode === 'new' && sw >= 1 && sh >= 1) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'selectEllipse',
          `Select ellipse ${sw}×${sh} @ (${sx},${sy})`,
          { x: sx, y: sy, width: sw, height: sh, mode },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Polygonal selection. Records `selectPolygon` when mode is `new` and Record is on.
 */
export async function coreSetSelectionPolygon(
  coords: number[],
  mode: string = 'new',
  opts?: { record?: boolean },
): Promise<boolean> {
  const flat = coords.map((n) => Math.floor(n));
  const ok = await submitPaint('sel-poly', [
    { op: 'SetSelectionPolygon', coords: flat, mode },
  ]);
  if (ok && opts?.record !== false && mode === 'new' && flat.length >= 6) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'selectPolygon',
          `Select polygon (${flat.length / 2} pts)`,
          { coords: flat, mode },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

async function recordMaskStep(
  commandId: string,
  label: string,
  layerId: string,
): Promise<void> {
  try {
    const { isActionsRecording, recordActionStep } = await import(
      '../panels/actions/actionsSession.js'
    );
    if (isActionsRecording()) {
      recordActionStep(commandId, label, { layerId });
    }
  } catch {
    /* optional */
  }
}

/**
 * Modify selection mask (invert/expand/contract/feather/…).
 * Records `selectInverse` or `selectModify` when Actions Record is on.
 */
export async function coreModifySelection(
  mode: string,
  param: number,
  atCanvasBounds = true,
  opts?: { record?: boolean },
): Promise<boolean> {
  const m = String(mode || 'expand');
  const p = Number.isFinite(param) ? param : 0;
  const ok = await submitPaint(`sel-${m}`, [
    {
      op: 'ModifySelection',
      mode: m,
      param: p,
      at_canvas_bounds: atCanvasBounds,
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        if (m === 'invert') {
          recordActionStep('selectInverse', 'Inverse selection', {});
        } else {
          recordActionStep(
            'selectModify',
            `Selection ${m} ${p}`,
            {
              op: m,
              param: p,
              atCanvasBounds,
            },
          );
        }
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Load layer alpha into selection. Records `selectTransparency` when Record is on.
 */
export async function coreSelectTransparency(
  mirrorLayerId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint(`sel-alpha-${mirrorLayerId}`, [
    {
      op: 'SelectLayerTransparency',
      layer: layerIdFromMirrorKey(mirrorLayerId),
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'selectTransparency',
          'Load transparency as selection',
          { layerId: mirrorLayerId },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Selection from R/G/B/A/luminance plane of one layer (**P3-24**).
 * channel: 0=R, 1=G, 2=B, 3=A, 4=Rec.709 luminance (composite row).
 * Records `selectLayerChannel` when Actions Record is on.
 */
export async function coreSelectLayerChannel(
  mirrorLayerId: string,
  channel: 0 | 1 | 2 | 3 | 4,
  invert = false,
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint(`sel-ch-${channel}`, [
    {
      op: 'SelectLayerChannel',
      layer: layerIdFromMirrorKey(mirrorLayerId),
      channel,
      invert,
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'selectLayerChannel',
          `Select channel ${channel}${invert ? ' invert' : ''}`,
          { layerId: mirrorLayerId, channel, invert },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/** Create/update document-level alpha or spot channel plane (**P3-24**). */
export async function coreUpsertExtraChannel(
  id: string,
  name: string,
  kind: 'alpha' | 'spot',
  solidity = 100,
  color: readonly [number, number, number, number] = kind === 'spot'
    ? [255, 0, 255, 255]
    : [128, 128, 128, 255],
): Promise<boolean> {
  return submitPaint(`extra-up-${id}`, [
    {
      op: 'UpsertExtraChannel',
      id,
      name,
      kind,
      solidity,
      color_r: color[0] ?? 0,
      color_g: color[1] ?? 0,
      color_b: color[2] ?? 0,
      color_a: color[3] ?? 255,
    },
  ]);
}

/** Delete document-level extra channel. */
export async function coreDeleteExtraChannel(id: string): Promise<boolean> {
  return submitPaint(`extra-del-${id}`, [{ op: 'DeleteExtraChannel', id }]);
}

/**
 * Save selection into alpha/spot channel plane.
 * Records `selectionToExtraChannel` when Actions Record is on.
 */
export async function coreSelectionToExtraChannel(
  id: string,
  name: string,
  kind: 'alpha' | 'spot',
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint(`sel-to-extra-${id}`, [
    { op: 'SelectionToExtraChannel', id, name, kind },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'selectionToExtraChannel',
          `Save selection → “${name}”`,
          { channelId: id, name, kind },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Load extra channel plane as selection.
 * Records `extraChannelToSelection` when Actions Record is on.
 */
export async function coreExtraChannelToSelection(
  id: string,
  invert = false,
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint(`extra-to-sel-${id}`, [
    { op: 'ExtraChannelToSelection', id, invert },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'extraChannelToSelection',
          `Load channel “${id}” as selection${invert ? ' invert' : ''}`,
          { channelId: id, invert },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/** Spot solidity 0..=100. */
export async function coreSetExtraChannelSolidity(
  id: string,
  solidity: number,
): Promise<boolean> {
  return submitPaint(`extra-sol-${id}`, [
    {
      op: 'SetExtraChannelSolidity',
      id,
      solidity: Math.max(0, Math.min(100, Math.round(solidity))),
    },
  ]);
}

/** Soft dab on extra channel plane (paint into channel). */
export async function corePaintExtraChannelDab(
  id: string,
  x: number,
  y: number,
  radius: number,
  value: number,
): Promise<boolean> {
  const ok = await submitPaint(`extra-dab-${id}`, [
    {
      op: 'PaintExtraChannelDab',
      id,
      x,
      y,
      radius,
      value: Math.max(0, Math.min(255, Math.round(value))),
    },
  ]);
  if (ok) {
    try {
      const g = globalThis as unknown as { __psyExtraChDirty?: number };
      g.__psyExtraChDirty = (g.__psyExtraChDirty ?? 0) + 1;
    } catch {
      /* ignore */
    }
  }
  return ok;
}

export interface ExtraChannelExport {
  readonly name: string;
  readonly channelKind: string;
  readonly solidity: number;
  readonly colorRgb: readonly [number, number, number];
  readonly width: number;
  readonly height: number;
  readonly a8: Uint8Array;
}

/** Fetch document-level alpha/spot plane for overlay (**P3-24**). */
export async function coreExtraChannel(
  id: string,
): Promise<ExtraChannelExport | null> {
  const handle = coreHandle();
  if (!handle) return null;
  const r = await handle.query({ kind: 'ExtraChannel', id });
  if (!isOk(r) || r.value.kind !== 'ExtraChannel') return null;
  const v = r.value as {
    kind: 'ExtraChannel';
    has: boolean;
    name: string;
    channel_kind: string;
    solidity: number;
    color_r: number;
    color_g: number;
    color_b: number;
    width: number;
    height: number;
    a8_b64: string;
  };
  if (!v.has || v.width < 1 || v.height < 1) return null;
  return {
    name: v.name,
    channelKind: v.channel_kind,
    solidity: v.solidity,
    colorRgb: [v.color_r, v.color_g, v.color_b],
    width: v.width,
    height: v.height,
    a8: b64ToBytes(v.a8_b64),
  };
}

export interface ExtraChannelListEntry {
  readonly id: string;
  readonly name: string;
  readonly channelKind: string;
  readonly solidity: number;
  readonly colorRgb: readonly [number, number, number];
}

/** List paint-host document-level alpha/spot channels (**P3-24** PSD export). */
export async function coreExtraChannelList(): Promise<
  readonly ExtraChannelListEntry[]
> {
  const handle = coreHandle();
  if (!handle) return [];
  const r = await handle.query({ kind: 'ExtraChannelList' });
  if (!isOk(r) || r.value.kind !== 'ExtraChannelList') return [];
  const v = r.value as {
    kind: 'ExtraChannelList';
    ids: string[];
    names: string[];
    channel_kinds: string[];
    solidities: number[];
    color_rs?: number[];
    color_gs?: number[];
    color_bs?: number[];
  };
  const out: ExtraChannelListEntry[] = [];
  for (let i = 0; i < v.ids.length; i++) {
    out.push({
      id: v.ids[i]!,
      name: v.names[i] ?? v.ids[i]!,
      channelKind: v.channel_kinds[i] ?? 'alpha',
      solidity: v.solidities[i] ?? 100,
      colorRgb: [
        v.color_rs?.[i] ?? 255,
        v.color_gs?.[i] ?? 0,
        v.color_bs?.[i] ?? 255,
      ],
    });
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(s);
}

/**
 * Define paint-host pattern tile (**P3-30**).
 * Records `definePaintPattern` when Actions Record is on (embeds rgbaB64).
 */
export async function coreDefinePaintPattern(
  patternId: string,
  name: string,
  width: number,
  height: number,
  rgba: Uint8Array | Uint8ClampedArray,
  opts?: { record?: boolean },
): Promise<boolean> {
  const flat =
    rgba instanceof Uint8Array
      ? rgba
      : new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength);
  const rgbaB64 = bytesToBase64(flat);
  const ok = await submitPaint(`def-pat-${patternId}`, [
    {
      op: 'DefinePaintPattern',
      pattern_id: patternId,
      name,
      width,
      height,
      rgba_b64: rgbaB64,
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'definePaintPattern',
          `Define Pattern “${name}”`,
          {
            patternId,
            name,
            tileWidth: width,
            tileHeight: height,
            rgbaB64,
          },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Tile fill rect with defined pattern (**P3-30**).
 * Records `fillPaintPattern` when Actions Record is on.
 * Optional `define` embeds the pattern tile so play is self-contained.
 */
export async function coreFillPaintPattern(
  mirrorLayerId: string,
  patternId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  opts?: {
    record?: boolean;
    define?: {
      name?: string;
      tileWidth: number;
      tileHeight: number;
      rgba: Uint8Array | Uint8ClampedArray;
    };
  },
): Promise<boolean> {
  const ok = await submitPaint(`fill-pat-${patternId}`, [
    {
      op: 'FillPaintPattern',
      layer: layerIdFromMirrorKey(mirrorLayerId),
      pattern_id: patternId,
      x,
      y,
      width,
      height,
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        const params: Record<string, unknown> = {
          layerId: mirrorLayerId,
          patternId,
          x,
          y,
          width,
          height,
        };
        if (opts?.define) {
          const flat =
            opts.define.rgba instanceof Uint8Array
              ? opts.define.rgba
              : new Uint8Array(
                  opts.define.rgba.buffer,
                  opts.define.rgba.byteOffset,
                  opts.define.rgba.byteLength,
                );
          params.patternName = opts.define.name ?? patternId;
          params.tileWidth = opts.define.tileWidth;
          params.tileHeight = opts.define.tileHeight;
          params.rgbaB64 = bytesToBase64(flat);
        }
        recordActionStep(
          'fillPaintPattern',
          `Pattern fill “${patternId}”`,
          params,
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Edit ▸ Fade last filter/fill (**P3-26** stand-in). amount 0..=100.
 * Records `fadeLastOp` when Actions Record is on.
 */
export async function coreFadeLastOp(
  amount: number,
  opts?: { record?: boolean },
): Promise<boolean> {
  const amt = Math.max(0, Math.min(100, Math.round(amount)));
  const ok = await submitPaint(`fade-${amt}`, [
    { op: 'FadeLastOp', amount: amt },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('fadeLastOp', `Fade ${amt}%`, { amount: amt });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Colour Range selection. Records `selectColourRange` when Actions Record is on.
 */
export async function coreColourRange(
  mirrorLayerId: string,
  r: number,
  g: number,
  b: number,
  fuzziness: number,
  opts?: {
    readonly extraRgb?: readonly number[];
    readonly invert?: boolean;
    readonly preset?: string;
    readonly sampleXy?: readonly number[];
    readonly localizedRange?: number;
    readonly record?: boolean;
  },
): Promise<boolean> {
  const rr = r & 255;
  const gg = g & 255;
  const bb = b & 255;
  const fuzz = Number.isFinite(fuzziness) ? fuzziness : 40;
  const ok = await submitPaint(`sel-cr-${mirrorLayerId}`, [
    {
      op: 'ColourRangeSelect',
      layer: layerIdFromMirrorKey(mirrorLayerId),
      r: rr,
      g: gg,
      b: bb,
      fuzziness: fuzz,
      extra_rgb: opts?.extraRgb ? Array.from(opts.extraRgb) : [],
      invert: opts?.invert ?? false,
      preset: opts?.preset ?? '',
      sample_xy: opts?.sampleXy ? Array.from(opts.sampleXy) : [],
      localized_range: opts?.localizedRange ?? 0,
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'selectColourRange',
          `Colour Range rgb(${rr},${gg},${bb}) fuzz ${fuzz}`,
          {
            layerId: mirrorLayerId,
            r: rr,
            g: gg,
            b: bb,
            fuzziness: fuzz,
            extraRgb: opts?.extraRgb ? Array.from(opts.extraRgb) : [],
            invert: opts?.invert ?? false,
            preset: opts?.preset ?? '',
            sampleXy: opts?.sampleXy ? Array.from(opts.sampleXy) : [],
            localizedRange: opts?.localizedRange ?? 0,
          },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Quick Selection brush dab (**P3-21**). mode: add|subtract|new.
 * Records `selectQuick` when Actions Record is on.
 */
export async function coreQuickSelect(
  mirrorLayerId: string,
  x: number,
  y: number,
  fuzziness: number,
  radius: number,
  mode: string = 'add',
  sampleAllLayers = false,
  opts?: { record?: boolean },
): Promise<boolean> {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const rad = Math.max(1, Math.floor(radius));
  const fuzz = Number.isFinite(fuzziness) ? fuzziness : 32;
  const ok = await submitPaint(`qs-${mirrorLayerId}-${fx},${fy}`, [
    {
      op: 'QuickSelect',
      layer: layerIdFromMirrorKey(mirrorLayerId),
      x: fx,
      y: fy,
      fuzziness: fuzz,
      radius: rad,
      mode,
      sample_all_layers: sampleAllLayers,
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'selectQuick',
          `Quick Select @ ${fx},${fy} r ${rad}`,
          {
            layerId: mirrorLayerId,
            x: fx,
            y: fy,
            fuzziness: fuzz,
            radius: rad,
            mode,
            sampleAllLayers,
          },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Selection → work path (**P3-14**).
 * Records `selectionToWorkPath` when Actions Record is on.
 */
export async function coreSelectionToWorkPath(
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint('path-from-sel', [
    { op: 'SelectionToWorkPath' },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('selectionToWorkPath', 'Selection to Work Path', {});
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Work path → selection mask (**P3-14**).
 * Records `workPathToSelection` when Actions Record is on.
 */
export async function coreWorkPathToSelection(
  soft = 0,
  opts?: { record?: boolean },
): Promise<boolean> {
  const s = Math.max(0, soft);
  const ok = await submitPaint('path-to-sel', [
    { op: 'WorkPathToSelection', soft: s },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('workPathToSelection', 'Work Path to Selection', {
          soft: s,
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Replace work path with a document rect (**P3-14**).
 * Records `setWorkPathRect` when Actions Record is on.
 */
export async function coreSetWorkPathRect(
  x: number,
  y: number,
  width: number,
  height: number,
  opts?: { record?: boolean },
): Promise<boolean> {
  const sx = Math.floor(x);
  const sy = Math.floor(y);
  const sw = Math.floor(width);
  const sh = Math.floor(height);
  const ok = await submitPaint(`path-rect-${sx},${sy}`, [
    { op: 'SetWorkPathRect', x: sx, y: sy, width: sw, height: sh },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'setWorkPathRect',
          `Work Path rect ${sw}×${sh}`,
          { x: sx, y: sy, width: sw, height: sh },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Replace work path with a polyline (**P3-12** pen close).
 * Records `setWorkPathPolyline` when Actions Record is on.
 */
export async function coreSetWorkPathPolyline(
  coords: number[],
  closed = true,
  opts?: { record?: boolean },
): Promise<boolean> {
  if (coords.length < 6) return false;
  const flat = coords.map((n) => Number(n));
  const ok = await submitPaint('path-poly', [
    { op: 'SetWorkPathPolyline', coords: flat, closed },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'setWorkPathPolyline',
          `Work Path polyline (${flat.length / 2} pts)`,
          { coords: flat, closed },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Boolean work path with another polyline (**P3-11**).
 * Records `workPathBoolean` when Actions Record is on.
 */
export async function coreWorkPathBoolean(
  otherCoords: number[],
  otherClosed: boolean,
  booleanOp: 'combine' | 'subtract' | 'intersect' | 'exclude',
  opts?: { record?: boolean },
): Promise<boolean> {
  if (otherCoords.length < 6) return false;
  const flat = otherCoords.map((n) => Number(n));
  const ok = await submitPaint(`path-bool-${booleanOp}`, [
    {
      op: 'WorkPathBoolean',
      other_coords: flat,
      other_closed: otherClosed,
      boolean_op: booleanOp,
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'workPathBoolean',
          `Work Path ${booleanOp}`,
          {
            otherCoords: flat,
            otherClosed,
            booleanOp,
          },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Free Transform commit: scale/place/rotate layer (**P2-27**).
 * Records `transformLayer` when Actions Record is on.
 */
export async function coreTransformLayer(
  mirrorLayerId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  rotationDeg = 0,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  if (width < 1 || height < 1) return false;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  const cw = Math.floor(width);
  const ch = Math.floor(height);
  const rot = Number.isFinite(rotationDeg) ? rotationDeg : 0;
  const batch: CommandBatch = {
    batchId: `xform-${mirrorLayerId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Free Transform' },
    commands: [
      {
        op: 'TransformPaintLayer',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        x: cx,
        y: cy,
        width: cw,
        height: ch,
        rotation_deg: rot,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  if (isOk(r) && r.value.ok) {
    coreHasPixels = true;
    if (opts?.record !== false) {
      try {
        const { isActionsRecording, recordActionStep } = await import(
          '../panels/actions/actionsSession.js'
        );
        if (isActionsRecording()) {
          recordActionStep(
            'transformLayer',
            `Transform ${cw}×${ch} @ (${cx},${cy})`,
            {
              layerId: mirrorLayerId,
              x: cx,
              y: cy,
              width: cw,
              height: ch,
              rotationDeg: rot,
            },
          );
        }
      } catch {
        /* optional */
      }
    }
    return true;
  }
  return false;
}

/** Tight alpha AABB of a paint layer (Free Transform initial bounds). */
export async function coreLayerContentBounds(
  mirrorLayerId: string,
): Promise<{ x: number; y: number; width: number; height: number } | null> {
  const handle = coreHandle();
  if (!handle) return null;
  const r = await handle.query({
    kind: 'LayerContentBounds',
    layer: layerIdFromMirrorKey(mirrorLayerId),
  });
  if (!isOk(r) || r.value.kind !== 'LayerContentBounds') return null;
  const v = r.value as {
    kind: 'LayerContentBounds';
    has: boolean;
    bounds: { x: number; y: number; width: number; height: number } | null;
  };
  if (!v.has || !v.bounds) return null;
  return v.bounds;
}

/**
 * Linear/radial gradient fill. Records `applyGradient` when Actions Record is on.
 */
export async function coreApplyGradient(
  mirrorLayerId: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  c0: [number, number, number, number],
  c1: [number, number, number, number],
  radial = false,
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint(
    `grad-${mirrorLayerId}`,
    [
      {
        op: 'ApplyGradientPaint',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        x0,
        y0,
        x1,
        y1,
        c0,
        c1,
        radial,
      },
    ],
    'Gradient',
  );
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'applyGradient',
          radial ? 'Radial gradient' : 'Linear gradient',
          {
            layerId: mirrorLayerId,
            x0,
            y0,
            x1,
            y1,
            c0: [...c0],
            c1: [...c1],
            radial,
          },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Flip paint workspace H and/or V (**P2-28**).
 * Records `flipDocument` when Actions Record is on.
 */
export async function coreFlip(
  horizontal: boolean,
  vertical: boolean,
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint(
    `flip-${horizontal}-${vertical}`,
    [{ op: 'FlipPaintWorkspace', horizontal, vertical }],
    'Flip',
  );
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        const axis =
          horizontal && vertical
            ? 'H+V'
            : horizontal
              ? 'H'
              : vertical
                ? 'V'
                : 'none';
        recordActionStep('flipDocument', `Flip ${axis}`, {
          horizontal,
          vertical,
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Rotate paint workspace in 90° steps (**P2-28**).
 * Records `rotateDocument` when Actions Record is on.
 */
export async function coreRotate90(
  quarters: number,
  opts?: { record?: boolean },
): Promise<boolean> {
  const q = Math.trunc(quarters);
  const ok = await submitPaint(
    `rot-${q}`,
    [{ op: 'RotatePaintWorkspace', quarters: q }],
    'Rotate',
  );
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('rotateDocument', `Rotate 90° × ${q}`, {
          quarters: q,
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Resize paint workspace with resampling (**P2-28**).
 * Records `resizeDocument` when Actions Record is on.
 */
export async function coreResize(
  width: number,
  height: number,
  mode = 'bilinear',
  opts?: { record?: boolean },
): Promise<boolean> {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const ok = await submitPaint(
    `resize-${w}x${h}`,
    [{ op: 'ResizePaintWorkspace', width: w, height: h, mode }],
    'Image Size',
  );
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('resizeDocument', `Resize ${w}×${h}`, {
          width: w,
          height: h,
          mode,
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Dodge (lighten) or burn (darken) under selection / full layer.
 * Records `dodgeBurn` when Actions Record is on.
 */
export async function coreDodgeBurn(
  mirrorLayerId: string,
  burn: boolean,
  amount: number,
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint(
    `db-${burn}-${mirrorLayerId}`,
    [
      {
        op: 'DodgeBurnPaint',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        burn,
        amount,
      },
    ],
    burn ? 'Burn' : 'Dodge',
  );
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'dodgeBurn',
          burn ? `Burn ${amount}` : `Dodge ${amount}`,
          { layerId: mirrorLayerId, burn, amount },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

export async function coreSelectionContour(): Promise<{
  segments: Float32Array;
  emptyWarning: boolean;
} | null> {
  const handle = coreHandle();
  if (!handle) return null;
  const r = await handle.query({ kind: 'SelectionContour' });
  if (!isOk(r) || r.value.kind !== 'SelectionContour') return null;
  const v = r.value as {
    kind: 'SelectionContour';
    segments: number[];
    empty_warning: boolean;
  };
  return {
    segments: Float32Array.from(v.segments),
    emptyWarning: v.empty_warning,
  };
}

export async function coreCloneStampDab(
  mirrorLayerId: string,
  dx: number,
  dy: number,
  sx: number,
  sy: number,
  radius: number,
  hardness: number,
  flow: number,
): Promise<boolean> {
  return submitPaint(`clone-${mirrorLayerId}`, [
    {
      op: 'CloneStampDab',
      layer: layerIdFromMirrorKey(mirrorLayerId),
      dx,
      dy,
      sx,
      sy,
      radius,
      hardness,
      flow,
    },
  ]);
}

/**
 * Flush many clone dabs in one batch (one undo entry).
 * Records `cloneStamp` when Actions Record is on.
 */
export async function coreCloneStampDabs(
  mirrorLayerId: string,
  dabs: ReadonlyArray<{
    dx: number;
    dy: number;
    sx: number;
    sy: number;
    radius: number;
    hardness: number;
    flow: number;
  }>,
  sampleAllLayers = false,
  opts?: { record?: boolean },
): Promise<boolean> {
  if (dabs.length === 0) return true;
  const layer = layerIdFromMirrorKey(mirrorLayerId);
  const commands: Command[] = dabs.map((d) => ({
    op: 'CloneStampDab' as const,
    layer,
    dx: d.dx,
    dy: d.dy,
    sx: d.sx,
    sy: d.sy,
    radius: d.radius,
    hardness: d.hardness,
    flow: d.flow,
    sample_all_layers: sampleAllLayers,
  }));
  const ok = await submitPaint(`clone-batch-${dabs.length}`, commands);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'cloneStamp',
          `Clone stamp (${dabs.length})`,
          {
            layerId: mirrorLayerId,
            sampleAllLayers,
            dabs: dabs.map((d) => ({
              dx: d.dx,
              dy: d.dy,
              sx: d.sx,
              sy: d.sy,
              radius: d.radius,
              hardness: d.hardness,
              flow: d.flow,
            })),
          },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Spot healing dabs — proximity match or create texture (**P3-22**).
 * Records `spotHeal` when Actions Record is on.
 */
export async function coreSpotHealDabs(
  mirrorLayerId: string,
  dabs: ReadonlyArray<{ x: number; y: number; radius: number }>,
  createTexture = false,
  diffusion = 5,
  opts?: { record?: boolean },
): Promise<boolean> {
  if (dabs.length === 0) return true;
  const layer = layerIdFromMirrorKey(mirrorLayerId);
  const commands: Command[] = dabs.map((d) => ({
    op: 'SpotHealDab' as const,
    layer,
    x: d.x,
    y: d.y,
    radius: d.radius,
    create_texture: createTexture,
    diffusion,
  }));
  const ok = await submitPaint(`spot-heal-${dabs.length}`, commands);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('spotHeal', `Spot heal (${dabs.length})`, {
          layerId: mirrorLayerId,
          createTexture,
          diffusion,
          dabs: dabs.map((d) => ({ x: d.x, y: d.y, radius: d.radius })),
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Healing brush dabs — seamless clone from source (**P3-22**).
 * Records `healBrush` when Actions Record is on.
 */
export async function coreHealDabs(
  mirrorLayerId: string,
  dabs: ReadonlyArray<{
    dx: number;
    dy: number;
    sx: number;
    sy: number;
    radius: number;
  }>,
  sampleAllLayers = false,
  diffusion = 5,
  usePattern = false,
  patternId = '',
  opts?: { record?: boolean },
): Promise<boolean> {
  if (dabs.length === 0) return true;
  const layer = layerIdFromMirrorKey(mirrorLayerId);
  const commands: Command[] = dabs.map((d) => ({
    op: 'HealDab' as const,
    layer,
    dx: d.dx,
    dy: d.dy,
    sx: d.sx,
    sy: d.sy,
    radius: d.radius,
    sample_all_layers: sampleAllLayers,
    diffusion,
    use_pattern: usePattern,
    pattern_id: patternId,
  }));
  const ok = await submitPaint(`heal-${dabs.length}`, commands);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('healBrush', `Heal brush (${dabs.length})`, {
          layerId: mirrorLayerId,
          sampleAllLayers,
          diffusion,
          usePattern,
          patternId,
          dabs: dabs.map((d) => ({
            dx: d.dx,
            dy: d.dy,
            sx: d.sx,
            sy: d.sy,
            radius: d.radius,
          })),
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Red-eye correction dabs (**P3-22**).
 * Records `redEye` when Actions Record is on.
 */
export async function coreRedEyeDabs(
  mirrorLayerId: string,
  dabs: ReadonlyArray<{ x: number; y: number; radius: number; strength: number }>,
  opts?: { record?: boolean },
): Promise<boolean> {
  if (dabs.length === 0) return true;
  const layer = layerIdFromMirrorKey(mirrorLayerId);
  const commands: Command[] = dabs.map((d) => ({
    op: 'RedEyeDab' as const,
    layer,
    x: d.x,
    y: d.y,
    radius: d.radius,
    strength: d.strength,
  }));
  const ok = await submitPaint(`redeye-${dabs.length}`, commands);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('redEye', `Red eye (${dabs.length})`, {
          layerId: mirrorLayerId,
          dabs: dabs.map((d) => ({
            x: d.x,
            y: d.y,
            radius: d.radius,
            strength: d.strength,
          })),
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Patch selection from offset source (**P3-22**). Heal = mean-bias seamless blend.
 * Records `patchSelection` when Actions Record is on.
 */
export async function corePatchSelection(
  mirrorLayerId: string,
  offX: number,
  offY: number,
  feather = 2,
  heal = false,
  sampleAllLayers = false,
  destination = false,
  diffusion = 5,
  transparent = false,
  usePattern = false,
  patternId = '',
  opts?: { record?: boolean },
): Promise<boolean> {
  const ox = Math.round(offX);
  const oy = Math.round(offY);
  const f = Math.round(feather);
  const ok = await submitPaint(`patch-${mirrorLayerId}`, [
    {
      op: 'PatchSelection',
      layer: layerIdFromMirrorKey(mirrorLayerId),
      off_x: ox,
      off_y: oy,
      feather: f,
      heal,
      sample_all_layers: sampleAllLayers,
      destination,
      diffusion,
      transparent,
      use_pattern: usePattern,
      pattern_id: patternId,
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'patchSelection',
          heal ? `Patch heal ${ox},${oy}` : `Patch ${ox},${oy}`,
          {
            layerId: mirrorLayerId,
            offX: ox,
            offY: oy,
            feather: f,
            heal,
            sampleAllLayers,
            destination,
            diffusion,
            transparent,
            usePattern,
            patternId,
          },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Snapshot live tiles as SO source body (**P3-09**).
 * Records `snapshotSmartSource` when Actions Record is on.
 */
export async function coreSnapshotSmartSource(
  mirrorLayerId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint(`so-snap-${mirrorLayerId}`, [
    {
      op: 'SnapshotSmartSource',
      layer: layerIdFromMirrorKey(mirrorLayerId),
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('snapshotSmartSource', 'Convert to Smart Object', {
          layerId: mirrorLayerId,
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Clear SO source body (**P3-09** Rasterize).
 * Records `clearSmartSource` when Actions Record is on.
 */
export async function coreClearSmartSource(
  mirrorLayerId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint(`so-clear-${mirrorLayerId}`, [
    {
      op: 'ClearSmartSource',
      layer: layerIdFromMirrorKey(mirrorLayerId),
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('clearSmartSource', 'Rasterize Smart Object', {
          layerId: mirrorLayerId,
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Restore SO source body onto live tiles (**P3-09** Edit Contents).
 * Records `restoreSmartSource` when Actions Record is on.
 */
export async function coreRestoreSmartSource(
  mirrorLayerId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint(`so-restore-${mirrorLayerId}`, [
    {
      op: 'RestoreSmartSource',
      layer: layerIdFromMirrorKey(mirrorLayerId),
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('restoreSmartSource', 'Restore Smart Source', {
          layerId: mirrorLayerId,
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Restore source + re-apply smart filter stack (**P3-09 / P3-10**).
 * `entries` use the same filter name tokens as ApplyPaintFilter.
 * Records `reevalSmartFilters` when Actions Record is on.
 */
export async function coreReevalSmartFilters(
  mirrorLayerId: string,
  entries: ReadonlyArray<{ filter: string; param: number }>,
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint(`so-reeval-${mirrorLayerId}`, [
    {
      op: 'ReevalSmartFilters',
      layer: layerIdFromMirrorKey(mirrorLayerId),
      filters: entries.map((e) => e.filter),
      params: entries.map((e) => e.param),
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('reevalSmartFilters', 'Re-evaluate Smart Filters', {
          layerId: mirrorLayerId,
          filters: entries.map((e) => ({
            filter: e.filter,
            param: e.param,
          })),
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Capture selection as the shared smart-filter mask (**P3-10**).
 * Records `setSmartFilterMask` when Actions Record is on.
 */
export async function coreSetSmartFilterMaskFromSelection(
  mirrorLayerId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint(`so-mask-${mirrorLayerId}`, [
    {
      op: 'SetSmartFilterMaskFromSelection',
      layer: layerIdFromMirrorKey(mirrorLayerId),
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'setSmartFilterMask',
          'Set Smart Filter Mask from Selection',
          { layerId: mirrorLayerId },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Clear shared smart-filter mask.
 * Records `clearSmartFilterMask` when Actions Record is on.
 */
export async function coreClearSmartFilterMask(
  mirrorLayerId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint(`so-mask-clear-${mirrorLayerId}`, [
    {
      op: 'ClearSmartFilterMask',
      layer: layerIdFromMirrorKey(mirrorLayerId),
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('clearSmartFilterMask', 'Clear Smart Filter Mask', {
          layerId: mirrorLayerId,
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Background Eraser dabs (**P3-21**).
 * Records `backgroundEraser` when Actions Record is on.
 */
export async function coreBackgroundEraserDabs(
  mirrorLayerId: string,
  dabs: ReadonlyArray<{ x: number; y: number; radius: number; tolerance: number }>,
  opts?: { record?: boolean },
): Promise<boolean> {
  if (dabs.length === 0) return true;
  const layer = layerIdFromMirrorKey(mirrorLayerId);
  const commands: Command[] = dabs.map((d) => ({
    op: 'BackgroundEraserDab' as const,
    layer,
    x: d.x,
    y: d.y,
    radius: d.radius,
    tolerance: d.tolerance,
  }));
  const ok = await submitPaint(
    `bg-erase-${dabs.length}`,
    commands,
    'Background Eraser',
  );
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'backgroundEraser',
          `Background eraser (${dabs.length})`,
          {
            layerId: mirrorLayerId,
            dabs: dabs.map((d) => ({
              x: d.x,
              y: d.y,
              radius: d.radius,
              tolerance: d.tolerance,
            })),
          },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Set SO placement then re-evaluate filters so live tiles match (**P3-09**).
 * Source body is not baked by Free Transform.
 * Records `setSmartPlacement` when Actions Record is on (unless `record: false`).
 */
export async function coreSetSmartPlacementAndReeval(
  mirrorLayerId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  rotationDeg: number,
  filters: ReadonlyArray<{ filter: string; param: number }> = [],
  opts?: { record?: boolean },
): Promise<boolean> {
  const layer = layerIdFromMirrorKey(mirrorLayerId);
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.max(1, Math.round(width));
  const rh = Math.max(1, Math.round(height));
  const commands: Command[] = [
    {
      op: 'SetSmartPlacement',
      layer,
      x: rx,
      y: ry,
      width: rw,
      height: rh,
      rotation_deg: rotationDeg,
    },
    {
      op: 'ReevalSmartFilters',
      layer,
      filters: filters.map((f) => f.filter),
      params: filters.map((f) => f.param),
    },
  ];
  const ok = await submitPaint(
    `so-place-${mirrorLayerId}`,
    commands,
    'SO Placement',
  );
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'setSmartPlacement',
          `SO placement ${rw}×${rh} @ ${rx},${ry}`,
          {
            layerId: mirrorLayerId,
            x: rx,
            y: ry,
            width: rw,
            height: rh,
            rotationDeg,
          },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Smudge segment smear (**P2-24**).
 * Records `smudge` when Actions Record is on.
 */
export async function coreSmudgeSegment(
  mirrorLayerId: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  strength: number,
  opts?: { record?: boolean },
): Promise<boolean> {
  const ok = await submitPaint(`smudge-${mirrorLayerId}`, [
    {
      op: 'SmudgeSegment',
      layer: layerIdFromMirrorKey(mirrorLayerId),
      x0,
      y0,
      x1,
      y1,
      radius,
      strength,
    },
  ]);
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('smudge', `Smudge ${x0},${y0}→${x1},${y1}`, {
          layerId: mirrorLayerId,
          x0,
          y0,
          x1,
          y1,
          radius,
          strength,
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Paint-bucket flood fill at document (x,y).
 * Records `floodFill` when Actions Record is on.
 */
export async function coreFloodFill(
  mirrorLayerId: string,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  a: number,
  tolerance: number,
  contiguous = true,
  sampleAllLayers = false,
  sampleSize: number = 1,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const sz = [1, 3, 5, 11, 31, 51, 101].includes(sampleSize) ? sampleSize : 1;
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const rr = r & 255;
  const gg = g & 255;
  const bb = b & 255;
  const aa = a & 255;
  const tol = Math.max(0, Math.min(255, Math.floor(tolerance)));
  const batch: CommandBatch = {
    batchId: `flood-${mirrorLayerId}-${fx},${fy}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Paint Bucket' },
    commands: [
      {
        op: 'FloodFillPaint',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        x: fx,
        y: fy,
        r: rr,
        g: gg,
        b: bb,
        a: aa,
        tolerance: tol,
        contiguous,
        sample_all_layers: sampleAllLayers,
        sample_size: sz,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const res = await handle.submit(batch);
  const ok = isOk(res) && res.value.ok;
  if (ok) {
    coreHasPixels = true;
    if (opts?.record !== false) {
      try {
        const { isActionsRecording, recordActionStep } = await import(
          '../panels/actions/actionsSession.js'
        );
        if (isActionsRecording()) {
          recordActionStep(
            'floodFill',
            `Flood fill @ ${fx},${fy} tol ${tol}`,
            {
              layerId: mirrorLayerId,
              x: fx,
              y: fy,
              r: rr,
              g: gg,
              b: bb,
              a: aa,
              tolerance: tol,
              contiguous,
              sampleAllLayers,
              sampleSize: sz,
            },
          );
        }
      } catch {
        /* optional */
      }
    }
  }
  return ok;
}

/**
 * Duplicate paint tiles into a new LayerId (client-minted dest).
 * Records `duplicateLayer` when Actions Record is on.
 */
export async function coreDuplicateLayer(
  sourceMirrorId: string,
  destMirrorId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `dup-${sourceMirrorId}-${destMirrorId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Duplicate Layer' },
    commands: [
      {
        op: 'DuplicatePaintLayer',
        source: layerIdFromMirrorKey(sourceMirrorId),
        dest: layerIdFromMirrorKey(destMirrorId),
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const res = await handle.submit(batch);
  if (isOk(res) && res.value.ok) {
    coreHasPixels = true;
    if (opts?.record !== false) {
      try {
        const { isActionsRecording, recordActionStep } = await import(
          '../panels/actions/actionsSession.js'
        );
        if (isActionsRecording()) {
          recordActionStep('duplicateLayer', 'Duplicate Layer', {
            layerId: sourceMirrorId,
            destLayerId: destMirrorId,
            newLayerId: destMirrorId,
          });
        }
      } catch {
        /* optional */
      }
    }
    return true;
  }
  return false;
}

export interface LayerThumbPixels {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8ClampedArray;
}

/**
 * Move a paint layer one or more steps in stack order.
 * Records `reorderLayer` when Actions Record is on (unless `record: false`).
 *
 * `steps` defaults to 1 (Bring Forward / Send Backward). Bring to Front and
 * Send to Back pass `steps > 1`; all N moves go through a single batch so the
 * core's per-batch snapshot gives a single Undo entry for the whole move.
 */
export async function coreReorderLayer(
  mirrorLayerId: string,
  towardTop: boolean,
  opts?: { record?: boolean; steps?: number },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const steps = Math.max(1, Math.floor(opts?.steps ?? 1));
  const layer = layerIdFromMirrorKey(mirrorLayerId);
  const commands: Command[] = [];
  for (let i = 0; i < steps; i++) {
    commands.push({ op: 'ReorderPaintLayer', layer, toward_top: towardTop });
  }
  const batch: CommandBatch = {
    batchId: `reorder-${mirrorLayerId}-${towardTop}-${steps}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    // `kind: 'entry'` so the paint-host snapshot the core takes is paired with
    // a UI-side structural mirror snapshot (handoff item 2).
    history: { kind: 'entry', label: steps > 1 ? (towardTop ? 'Bring to Front' : 'Send to Back') : (towardTop ? 'Bring Forward' : 'Send Backward') },
    commands,
    deadlineMs: null,
    seq: nextSeq(),
  };
  const res = await handle.submit(batch);
  const ok = isOk(res) && res.value.ok;
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'reorderLayer',
          towardTop ? 'Bring layer forward' : 'Send layer backward',
          { layerId: mirrorLayerId, towardTop, steps },
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Crop paint workspace to a document-space rect (**P2-29**).
 * Records `cropDocument` when Actions Record is on.
 */
export async function coreCropWorkspace(
  x: number,
  y: number,
  width: number,
  height: number,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  if (width < 1 || height < 1) return false;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  const cw = Math.floor(width);
  const ch = Math.floor(height);
  const batch: CommandBatch = {
    batchId: `crop-${cx},${cy},${cw}x${ch}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Crop' },
    commands: [
      {
        op: 'CropPaintWorkspace',
        x: cx,
        y: cy,
        width: cw,
        height: ch,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const res = await handle.submit(batch);
  const ok = isOk(res) && res.value.ok;
  if (ok) {
    coreHasPixels = true;
    if (opts?.record !== false) {
      try {
        const { isActionsRecording, recordActionStep } = await import(
          '../panels/actions/actionsSession.js'
        );
        if (isActionsRecording()) {
          recordActionStep(
            'cropDocument',
            `Crop ${cw}×${ch} @ (${cx},${cy})`,
            { x: cx, y: cy, width: cw, height: ch },
          );
        }
      } catch {
        /* optional */
      }
    }
  }
  return ok;
}

/** Downscaled layer thumbnail from core (P2-02). Imperative only — Rule 2. */
export async function coreLayerThumb(
  mirrorLayerId: string,
  maxEdge = 48,
): Promise<LayerThumbPixels | null> {
  const handle = coreHandle();
  if (!handle) return null;
  const r = await handle.query({
    kind: 'LayerThumb',
    layer: layerIdFromMirrorKey(mirrorLayerId),
    max_edge: Math.max(8, Math.min(256, Math.floor(maxEdge))),
  });
  if (!isOk(r) || r.value.kind !== 'LayerThumb') return null;
  const v = r.value as {
    kind: 'LayerThumb';
    width: number;
    height: number;
    rgba_b64: string;
  };
  return {
    width: v.width,
    height: v.height,
    pixels: b64ToClamped(v.rgba_b64),
  };
}

/** Full-resolution paint-layer RGBA for multi-layer PSD export (**P2-32**). Rule 2. */
export interface LayerRgbaExport {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly revision: number;
  readonly opacity: number;
  readonly blendMode: string;
  readonly visible: boolean;
  readonly clipping: boolean;
  /** Straight RGBA8 covering [left,right)×[top,bottom); empty when width/height 0. */
  readonly rgba: Uint8Array;
}

export async function coreLayerRgba(
  mirrorLayerId: string,
  tight = true,
): Promise<LayerRgbaExport | null> {
  const handle = coreHandle();
  if (!handle) return null;
  const r = await handle.query({
    kind: 'LayerRgba',
    layer: layerIdFromMirrorKey(mirrorLayerId),
    tight,
  });
  if (!isOk(r) || r.value.kind !== 'LayerRgba') return null;
  const v = r.value as {
    kind: 'LayerRgba';
    left: number;
    top: number;
    width: number;
    height: number;
    revision: number;
    opacity: number;
    blend_mode: string;
    visible: boolean;
    clipping: boolean;
    rgba_b64: string;
  };
  return {
    left: v.left,
    top: v.top,
    width: v.width,
    height: v.height,
    revision: v.revision,
    opacity: v.opacity,
    blendMode: v.blend_mode,
    visible: v.visible,
    clipping: v.clipping,
    rgba: b64ToBytes(v.rgba_b64),
  };
}

/** User layer mask A8 for PSD channel −2. */
export interface LayerMaskExport {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly a8: Uint8Array;
  readonly density: number;
  readonly feather: number;
}

export async function coreLayerMask(
  mirrorLayerId: string,
  tight = true,
): Promise<LayerMaskExport | null> {
  const handle = coreHandle();
  if (!handle) return null;
  const r = await handle.query({
    kind: 'LayerMask',
    layer: layerIdFromMirrorKey(mirrorLayerId),
    tight,
  });
  if (!isOk(r) || r.value.kind !== 'LayerMask') return null;
  const v = r.value as {
    kind: 'LayerMask';
    has: boolean;
    left: number;
    top: number;
    width: number;
    height: number;
    a8_b64: string;
    density?: number;
    feather?: number;
  };
  if (!v.has || v.width < 1 || v.height < 1) return null;
  return {
    left: v.left,
    top: v.top,
    width: v.width,
    height: v.height,
    a8: b64ToBytes(v.a8_b64),
    density: v.density ?? 255,
    feather: v.feather ?? 0,
  };
}

export async function coreSelectionToLayerMask(
  mirrorLayerId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `sel-mask-${mirrorLayerId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Add Layer Mask' },
    commands: [
      {
        op: 'SelectionToLayerMask',
        layer: layerIdFromMirrorKey(mirrorLayerId),
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  if (isOk(r) && r.value.ok) {
    coreHasPixels = true;
    if (opts?.record !== false) {
      await recordMaskStep(
        'addLayerMask',
        'Add Layer Mask from Selection',
        mirrorLayerId,
      );
    }
    return true;
  }
  return false;
}

/** Work path → layer user mask + retain vector path (**P3-14**). */
export async function coreWorkPathToLayerMask(
  mirrorLayerId: string,
  soft = 0,
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `vmask-${mirrorLayerId}-${soft}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Work Path as Vector Mask' },
    commands: [
      {
        op: 'WorkPathToLayerMask',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        soft,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  if (isOk(r) && r.value.ok) {
    coreHasPixels = true;
    return true;
  }
  return false;
}

/** Re-raster retained vector mask path (**P3-14**). */
export async function coreRerasterizeVectorMask(
  mirrorLayerId: string,
  soft = 0,
): Promise<boolean> {
  return submitPaint(`vmask-reraster-${mirrorLayerId}`, [
    {
      op: 'RerasterizeVectorMask',
      layer: layerIdFromMirrorKey(mirrorLayerId),
      soft,
    },
  ]);
}

export async function coreClearLayerMask(
  mirrorLayerId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `clr-mask-${mirrorLayerId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Delete Layer Mask' },
    commands: [
      {
        op: 'ClearLayerMask',
        layer: layerIdFromMirrorKey(mirrorLayerId),
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  const ok = isOk(r) && r.value.ok;
  if (ok && opts?.record !== false) {
    await recordMaskStep('deleteLayerMask', 'Delete Layer Mask', mirrorLayerId);
  }
  return ok;
}

export async function coreLoadLayerMaskA8(
  mirrorLayerId: string,
  a8: Uint8Array,
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `load-mask-${mirrorLayerId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [
      {
        op: 'LoadLayerMask',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        a8_b64: bytesToB64(a8),
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  return isOk(r) && r.value.ok;
}

export async function coreRevealAllLayerMask(
  mirrorLayerId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `reveal-mask-${mirrorLayerId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Reveal All Layer Mask' },
    commands: [
      { op: 'RevealAllLayerMask', layer: layerIdFromMirrorKey(mirrorLayerId) },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  if (isOk(r) && r.value.ok) {
    coreHasPixels = true;
    if (opts?.record !== false) {
      await recordMaskStep(
        'revealAllLayerMask',
        'Reveal All Layer Mask',
        mirrorLayerId,
      );
    }
    return true;
  }
  return false;
}

export async function coreHideAllLayerMask(
  mirrorLayerId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `hide-mask-${mirrorLayerId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Hide All Layer Mask' },
    commands: [
      { op: 'HideAllLayerMask', layer: layerIdFromMirrorKey(mirrorLayerId) },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  if (isOk(r) && r.value.ok) {
    coreHasPixels = true;
    if (opts?.record !== false) {
      await recordMaskStep(
        'hideAllLayerMask',
        'Hide All Layer Mask',
        mirrorLayerId,
      );
    }
    return true;
  }
  return false;
}

export async function coreApplyLayerMask(
  mirrorLayerId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `apply-mask-${mirrorLayerId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Apply Layer Mask' },
    commands: [
      { op: 'ApplyLayerMask', layer: layerIdFromMirrorKey(mirrorLayerId) },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  if (isOk(r) && r.value.ok) {
    coreHasPixels = true;
    if (opts?.record !== false) {
      await recordMaskStep('applyLayerMask', 'Apply Layer Mask', mirrorLayerId);
    }
    return true;
  }
  return false;
}

/**
 * Soft mask density/feather. When `record` is false (live slider scrub), skip
 * Actions auto-record — commit on pointerup with record true (default).
 */
export async function coreSetLayerMaskParams(
  mirrorLayerId: string,
  opts: { density?: number; feather?: number; record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const density =
    opts.density !== undefined
      ? Math.max(0, Math.min(255, Math.round(opts.density)))
      : undefined;
  const feather = opts.feather !== undefined ? opts.feather : undefined;
  const batch: CommandBatch = {
    batchId: `mask-params-${mirrorLayerId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Layer Mask Options' },
    commands: [
      {
        op: 'SetLayerMaskParams',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        density: density !== undefined ? density : null,
        feather: feather !== undefined ? feather : null,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  const ok = isOk(r) && r.value.ok;
  if (ok && opts.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        const params: Record<string, unknown> = { layerId: mirrorLayerId };
        if (density !== undefined) params.density = density;
        if (feather !== undefined) params.feather = feather;
        recordActionStep(
          'setLayerMaskParams',
          `Mask density/feather ${density ?? '—'} / ${feather ?? '—'}`,
          params,
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

export async function coreLayerStyleJson(
  mirrorLayerId: string,
): Promise<string | null> {
  const handle = coreHandle();
  if (!handle) return null;
  const r = await handle.query({
    kind: 'LayerStyleJson',
    layer: layerIdFromMirrorKey(mirrorLayerId),
  });
  if (!isOk(r) || r.value.kind !== 'LayerStyleJson') return null;
  const v = r.value as { kind: 'LayerStyleJson'; has: boolean; json: string };
  return v.has && v.json ? v.json : null;
}

/** Retained vector-mask polyline for PSD `vmsk` export (**P3-14/28**). */
export async function coreLayerVectorPath(
  mirrorLayerId: string,
): Promise<number[] | null> {
  const handle = coreHandle();
  if (!handle) return null;
  const r = await handle.query({
    kind: 'LayerVectorPath',
    layer: layerIdFromMirrorKey(mirrorLayerId),
  });
  if (!isOk(r) || r.value.kind !== 'LayerVectorPath') return null;
  const v = r.value as {
    kind: 'LayerVectorPath';
    has: boolean;
    coords: number[];
  };
  return v.has && v.coords.length >= 6 ? v.coords : null;
}

export async function corePaintLayerMaskDab(
  mirrorLayerId: string,
  x: number,
  y: number,
  radius: number,
  value: number,
  hardness: number,
  flow: number,
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `mask-dab-${mirrorLayerId}-${Math.round(x)},${Math.round(y)}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [
      {
        op: 'PaintLayerMaskDab',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        x,
        y,
        radius,
        value: Math.max(0, Math.min(255, Math.round(value))),
        hardness: Math.max(0, Math.min(1, hardness)),
        flow: Math.max(0, Math.min(1, flow)),
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  if (isOk(r) && r.value.ok) {
    coreHasPixels = true;
    return true;
  }
  return false;
}

/** Imperative paint target — Rule 2: not React state. */
export type PaintTarget = 'pixels' | 'mask' | 'extraChannel';
let paintTarget: PaintTarget = 'pixels';
/** Active document alpha/spot channel id when paintTarget === 'extraChannel'. */
let extraChannelPaintId: string | null = null;

export function getPaintTarget(): PaintTarget {
  return paintTarget;
}

export function setPaintTarget(t: PaintTarget): void {
  paintTarget = t;
  if (t !== 'extraChannel') {
    extraChannelPaintId = null;
  }
}

export function togglePaintTarget(): PaintTarget {
  // Cycle pixels ↔ mask only (extra channel is driven by Channels panel).
  if (paintTarget === 'extraChannel') {
    paintTarget = 'pixels';
    extraChannelPaintId = null;
    return paintTarget;
  }
  paintTarget = paintTarget === 'pixels' ? 'mask' : 'pixels';
  return paintTarget;
}

/** Route brush into a document-level alpha/spot plane (**P3-24**). */
export function setExtraChannelPaintTarget(id: string | null): void {
  if (id) {
    paintTarget = 'extraChannel';
    extraChannelPaintId = id;
  } else if (paintTarget === 'extraChannel') {
    paintTarget = 'pixels';
    extraChannelPaintId = null;
  } else {
    extraChannelPaintId = null;
  }
}

export function getExtraChannelPaintId(): string | null {
  return extraChannelPaintId;
}

/** Destructive filter on one paint layer (**P2-13**). */
export type PaintFilterName =
  | 'gaussianBlur'
  | 'boxBlur'
  | 'motionBlur'
  | 'median'
  | 'emboss'
  | 'findEdges'
  | 'solarize'
  | 'maximum'
  | 'minimum'
  | 'offset'
  | 'mosaic'
  | 'clouds'
  | 'reduceNoise'
  | 'addNoise'
  | 'unsharpMask'
  | 'highPass'
  | 'equalize'
  | 'photoFilter'
  | 'gradientMap'
  | 'blackAndWhite'
  | 'vibrance'
  | 'hueSaturation'
  | 'posterize'
  | 'threshold'
  | 'invert'
  | 'channelMixer'
  | 'surfaceBlur'
  | 'radialBlur'
  | 'dustAndScratches'
  | 'custom'
  /** P3-19 Auto Tone / Contrast / Color */
  | 'autoTone'
  | 'autoContrast'
  | 'autoColor'
  /** P3-20 / P3-19 remaining */
  | 'smartSharpen'
  | 'shadowsHighlights'
  | 'replaceColor'
  | 'colorLookup'
  | 'selectiveColor'
  | 'brightnessContrast'
  | 'levels'
  | 'curves'
  | 'exposure'
  | 'hdrToning'
  | 'colorBalance'
  /** P6-17 Blur Gallery exact kernels */
  | 'fieldBlur'
  | 'irisBlur'
  | 'tiltShift'
  | 'spinBlur'
  | 'pathBlur';

export async function coreApplyPaintFilter(
  mirrorLayerId: string,
  filter: PaintFilterName,
  param: number,
  /** Optional JSON extras (e.g. Color Lookup `{ cubeText }`). */
  extraJson?: string | null,
  /**
   * Seed command id for Actions recording (**P6-01**).
   * Filter Gallery UI / scripts use `galleryFilter`; other paths use `applyFilter`.
   */
  recordCommandId: 'applyFilter' | 'galleryFilter' = 'applyFilter',
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `filter-${filter}-${param}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: `Filter ${filter}` },
    commands: [
      {
        op: 'ApplyPaintFilter',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        filter,
        param,
        ...(extraJson
          ? { extra_json: extraJson }
          : { extra_json: null }),
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  if (isOk(r) && r.value.ok) {
    coreHasPixels = true;
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        const cmd =
          recordCommandId === 'galleryFilter' ? 'galleryFilter' : 'applyFilter';
        recordActionStep(cmd, `Filter ${filter}`, {
          layerId: mirrorLayerId,
          filterId: filter,
          params: { radius: param, amount: param },
        });
      }
    } catch {
      /* optional actions record */
    }
    return true;
  }
  return false;
}

/** Paint-host layer style presets applied on FlattenRgba (**P3-07**). */
export type PaintLayerStyleEffect =
  | 'none'
  | 'dropShadow'
  | 'innerShadow'
  | 'outerGlow'
  | 'innerGlow'
  | 'stroke'
  | 'colorOverlay'
  | 'gradientOverlay'
  | 'satin'
  | 'bevelEmboss'
  | 'patternOverlay';

export interface PaintLayerStyleParams {
  readonly distance?: number;
  readonly size?: number;
  readonly opacity?: number;
  /** RGB 0–255 tint for shadow/glow/overlay/stroke. */
  readonly color?: readonly [number, number, number];
  /** When true, add this effect to the existing stack (multi-effect). */
  readonly merge?: boolean;
  /** Pattern Overlay — paint-host pattern id after DefinePaintPattern. */
  readonly patternId?: string;
  /** Drop/outer glow spread % 0..100. */
  readonly spread?: number;
  /** Inner shadow/glow choke % 0..100. */
  readonly choke?: number;
  /** Noise % 0..100. */
  readonly noise?: number;
  /** Per-effect angle (when useGlobalLight is false). */
  readonly angleDeg?: number;
  /** Use document global light (default true). */
  readonly useGlobalLight?: boolean;
}

/**
 * Document global light for layer styles (**P3-07**).
 * Records `setGlobalLight` when Actions Record is on.
 */
export async function coreSetGlobalLight(
  angleDeg: number,
  altitudeDeg: number,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `global-light-${angleDeg}-${altitudeDeg}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Global Light' },
    commands: [
      {
        op: 'SetGlobalLight',
        angle_deg: angleDeg,
        altitude_deg: altitudeDeg,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  const ok = isOk(r) && r.value.ok;
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('setGlobalLight', `Global Light ${angleDeg}° / ${altitudeDeg}°`, {
          angleDeg,
          altitudeDeg,
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Bake paint-host layer styles into pixels and clear the style stack (**P3-31**).
 * Uses LayerRgba (styles already applied) → LoadLayerPixels → SetPaintLayerStyle none.
 * Records `rasterizeLayerStyle` when Actions Record is on (style clear is not
 * recorded separately — play bakes via paint-host `rasterize_layer_style`).
 */
export async function coreRasterizeLayerStyle(
  mirrorLayerId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const styleJson = await coreLayerStyleJson(mirrorLayerId);
  if (!styleJson) return false;
  const exp = await coreLayerRgba(mirrorLayerId, false);
  if (!exp || exp.width <= 0 || exp.height <= 0) return false;
  const okLoad = await coreLoadLayerPixels(
    mirrorLayerId,
    exp.left,
    exp.top,
    exp.width,
    exp.height,
    exp.rgba,
  );
  if (!okLoad) return false;
  // Suppress nested setLayerStyle record — one Action step for the bake.
  const ok = await coreSetPaintLayerStyle(mirrorLayerId, 'none', false, undefined, {
    record: false,
  });
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('rasterizeLayerStyle', 'Rasterize Layer Style', {
          layerId: mirrorLayerId,
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * Play a recorded Action through wasm DocTree + paint host (**P6-02**).
 * Falls back to false when core is unavailable.
 */
export async function corePlayAction(action: {
  name: string;
  steps: readonly {
    commandId: string;
    params?: Record<string, unknown>;
    enabled?: boolean;
    modal?: boolean;
  }[];
}): Promise<boolean> {
  const handle = coreHandle();
  if (!handle?.playAction) return false;
  const r = await handle.playAction(action);
  return isOk(r) && r.value === true;
}

/**
 * Coarse artboard op against core DocTree (**P6-15**).
 * Host membership remains authoritative for UI; this dual-writes when core is up.
 */
export async function coreArtboardOp(
  request: Record<string, unknown>,
): Promise<unknown | null> {
  const handle = coreHandle();
  if (!handle?.artboardOp) return null;
  const r = await handle.artboardOp(request);
  if (!isOk(r)) return null;
  return r.value;
}

/** Sync host auto-nest into core Document.artboards.membership. */
export async function coreArtboardAutoNest(
  layerId: string,
  cx: number,
  cy: number,
): Promise<string | null> {
  const v = await coreArtboardOp({
    op: 'autoNest',
    layerId,
    cx,
    cy,
  });
  if (!v || typeof v !== 'object') return null;
  const id = (v as { artboardId?: string | null }).artboardId;
  return id ?? null;
}

/**
 * Commit a Liquify warp onto a paint layer — **P6-16**.
 * Reads LayerRgba (no React pixels), warps in host pure-TS mesh sample, writes back.
 */
export async function coreApplyLiquifyMesh(
  mirrorLayerId: string,
  mesh: {
    readonly cols: number;
    readonly rows: number;
    readonly dx: Float32Array;
    readonly dy: Float32Array;
  },
): Promise<boolean> {
  const exp = await coreLayerRgba(mirrorLayerId, false);
  if (!exp || exp.width <= 0 || exp.height <= 0) return false;
  const { sampleWarpedRgba8, meshHasDisplacement } = await import(
    '../modal/liquify/warpMesh.js'
  );
  if (!meshHasDisplacement(mesh as import('../modal/liquify/warpMesh.js').WarpMesh)) {
    return true;
  }
  const src = exp.rgba;
  const dst = new Uint8ClampedArray(src.length);
  sampleWarpedRgba8(src, dst, exp.width, exp.height, mesh as import('../modal/liquify/warpMesh.js').WarpMesh);
  const ok = await coreLoadLayerPixels(
    mirrorLayerId,
    exp.left,
    exp.top,
    exp.width,
    exp.height,
    new Uint8Array(dst.buffer, dst.byteOffset, dst.byteLength),
  );
  if (ok) {
    try {
      const { recordPaintMutation } = await import('../history/crashJournal.js');
      void recordPaintMutation('Liquify');
    } catch {
      /* optional history */
    }
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep(
          'liquifyCommit',
          'Liquify',
          {
            layerId: mirrorLayerId,
            mesh: {
              cols: mesh.cols,
              rows: mesh.rows,
              dx: Array.from(mesh.dx),
              dy: Array.from(mesh.dy),
            },
          },
          true,
        );
      }
    } catch {
      /* optional actions record */
    }
  }
  return ok;
}

/**
 * Paint-host layer style preset applied on FlattenRgba (**P3-07**).
 * Records `setLayerStyle` when Actions Record is on.
 */
export async function coreSetPaintLayerStyle(
  mirrorLayerId: string,
  effect: PaintLayerStyleEffect,
  enabled: boolean,
  params?: PaintLayerStyleParams,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const opacity =
    params?.opacity !== undefined
      ? Math.max(0, Math.min(255, Math.round(params.opacity)))
      : null;
  const batch: CommandBatch = {
    batchId: `style-${mirrorLayerId}-${effect}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Layer Style' },
    commands: [
      {
        op: 'SetPaintLayerStyle',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        effect,
        enabled,
        merge: params?.merge === true,
        distance: params?.distance ?? null,
        size: params?.size ?? null,
        opacity,
        color_r: params?.color?.[0] ?? null,
        color_g: params?.color?.[1] ?? null,
        color_b: params?.color?.[2] ?? null,
        pattern_id: params?.patternId ?? null,
        spread: params?.spread ?? null,
        choke: params?.choke ?? null,
        noise: params?.noise ?? null,
        angle_deg: params?.angleDeg ?? null,
        use_global_light: params?.useGlobalLight ?? null,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  const ok = isOk(r) && r.value.ok;
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        const rec: Record<string, unknown> = {
          layerId: mirrorLayerId,
          effect,
          enabled,
        };
        if (params?.merge) rec.merge = true;
        if (params?.distance !== undefined) rec.distance = params.distance;
        if (params?.size !== undefined) rec.size = params.size;
        if (opacity !== null) rec.opacity = opacity;
        if (params?.color) {
          rec.colorR = params.color[0];
          rec.colorG = params.color[1];
          rec.colorB = params.color[2];
          rec.color = [params.color[0], params.color[1], params.color[2]];
        }
        if (params?.patternId) rec.patternId = params.patternId;
        if (params?.spread !== undefined) rec.spread = params.spread;
        if (params?.choke !== undefined) rec.choke = params.choke;
        if (params?.noise !== undefined) rec.noise = params.noise;
        if (params?.angleDeg !== undefined) rec.angleDeg = params.angleDeg;
        if (params?.useGlobalLight !== undefined) {
          rec.useGlobalLight = params.useGlobalLight;
        }
        recordActionStep(
          'setLayerStyle',
          enabled && effect !== 'none'
            ? `Layer Style ${effect}`
            : 'Clear Layer Style',
          rec,
        );
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/** Translate active paint layer pixels (Move tool). */
/**
 * Translate paint layer by integer dx/dy.
 * Records `translateLayer` when Actions Record is on (one step per call —
 * Move tool commits total drag delta once; nudge is one step per key).
 */
export async function coreTranslateLayer(
  mirrorLayerId: string,
  dx: number,
  dy: number,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const rdx = Math.round(dx);
  const rdy = Math.round(dy);
  if (rdx === 0 && rdy === 0) return true;
  const batch: CommandBatch = {
    batchId: `translate-${mirrorLayerId}-${rdx},${rdy}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Move Layer' },
    commands: [
      {
        op: 'TranslatePaintLayer',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        dx: rdx,
        dy: rdy,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  const ok = isOk(r) && r.value.ok;
  if (ok) {
    coreHasPixels = true;
    if (opts?.record !== false) {
      try {
        const { isActionsRecording, recordActionStep } = await import(
          '../panels/actions/actionsSession.js'
        );
        if (isActionsRecording()) {
          recordActionStep(
            'translateLayer',
            `Move layer by ${rdx}, ${rdy}`,
            { layerId: mirrorLayerId, dx: rdx, dy: rdy },
          );
        }
      } catch {
        /* optional */
      }
    }
  }
  return ok;
}

/** Export paint workspace as `.psy` bytes (P2-33). */
export async function coreExportPsy(): Promise<Uint8Array | null> {
  const handle = coreHandle();
  if (!handle) return null;
  const r = await handle.query({ kind: 'ExportPsy' });
  if (!isOk(r) || r.value.kind !== 'ExportPsy') return null;
  const b64 = (r.value as { psy_b64: string }).psy_b64;
  return b64ToBytes(b64);
}

export interface WorkspaceInfo {
  width: number;
  height: number;
  revision: number;
  layerIds: string[];
  invert: boolean;
}

export async function coreWorkspaceInfo(): Promise<WorkspaceInfo | null> {
  const handle = coreHandle();
  if (!handle) return null;
  const r = await handle.query({ kind: 'WorkspaceInfo' });
  if (!isOk(r) || r.value.kind !== 'WorkspaceInfo') return null;
  const v = r.value as {
    width: number;
    height: number;
    revision: number;
    layer_ids: string[];
    invert: boolean;
  };
  return {
    width: v.width,
    height: v.height,
    revision: v.revision,
    layerIds: v.layer_ids,
    invert: v.invert,
  };
}

/** Import a `.psy` archive into the paint host (P2-33). */
export async function coreImportPsy(bytes: Uint8Array): Promise<WorkspaceInfo | null> {
  const handle = coreHandle();
  if (!handle) return null;
  const batch: CommandBatch = {
    batchId: `import-psy-${bytes.length}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Open .psy' },
    commands: [{ op: 'ImportPsy', psy_b64: bytesToB64(bytes) }],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  if (!isOk(r) || !r.value.ok) return null;
  coreHasPixels = true;
  // Core `ImportPsy` clears paint history; drop UI structural snapshots too.
  try {
    const { clearStructuralHistory } = await import(
      '../history/structuralHistory.js'
    );
    clearStructuralHistory();
  } catch {
    /* optional */
  }
  return coreWorkspaceInfo();
}

/**
 * Remove a paint layer store.
 * Records `deleteLayer` when Actions Record is on (unless `record: false` —
 * menu path may record first for correct layerId when mirror already dropped).
 */
export async function coreRemoveLayer(
  mirrorLayerId: string,
  opts?: { record?: boolean },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `rm-${mirrorLayerId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [
      {
        op: 'RemovePaintLayer',
        layer: layerIdFromMirrorKey(mirrorLayerId),
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  const ok = isOk(r) && r.value.ok;
  if (ok && opts?.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('deleteLayer', 'Delete Layer', {
          layerId: mirrorLayerId,
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/** DocTree + paint host visibility (affects FlattenRgba present). */
export async function coreSetLayerVisible(
  mirrorLayerId: string,
  visible: boolean,
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const batch: CommandBatch = {
    batchId: `vis-${mirrorLayerId}-${visible}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [
      {
        op: 'SetLayerVisible',
        layers: [layerIdFromMirrorKey(mirrorLayerId)],
        visible,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  const ok = isOk(r) && r.value.ok;
  if (ok) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('setLayerVisible', `Visible ${visible}`, {
          layerId: mirrorLayerId,
          visible,
        });
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/** Opacity + fill opacity + PSD 4CC blend + clipping for paint flatten. */
export async function coreSetLayerBlend(
  mirrorLayerId: string,
  opts: {
    opacity?: number;
    /** 0–255 fill opacity (pixels only; styles unscaled). */
    fillOpacity?: number;
    blendMode?: string;
    clipping?: boolean;
    /**
     * When false, skip Actions auto-record (live slider scrub).
     * Default true — commit paths and scripts record as before.
     */
    record?: boolean;
  },
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const blend =
    opts.blendMode !== undefined
      ? opts.blendMode.padEnd(4, ' ').slice(0, 4)
      : undefined;
  const batch: CommandBatch = {
    batchId: `blend-${mirrorLayerId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [
      {
        op: 'SetLayerBlend',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        opacity: opts.opacity !== undefined ? opts.opacity : null,
        fill_opacity:
          opts.fillOpacity !== undefined ? opts.fillOpacity & 255 : null,
        blend_mode: blend ?? null,
        clipping: opts.clipping !== undefined ? opts.clipping : null,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  const ok = isOk(r) && r.value.ok;
  // Adversarial: scrubbing a range must not append N action steps (record on pointerup).
  if (ok && opts.record !== false) {
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        if (opts.opacity !== undefined) {
          recordActionStep('setLayerOpacity', `Opacity ${opts.opacity}`, {
            layerId: mirrorLayerId,
            opacity: opts.opacity,
          });
        }
        // Adversarial: fill was applied to core but never recorded — Actions
        // play could not restore pixel-scale fill (05 §12.2).
        if (opts.fillOpacity !== undefined) {
          recordActionStep(
            'setLayerFillOpacity',
            `Fill opacity ${opts.fillOpacity}`,
            {
              layerId: mirrorLayerId,
              fillOpacity: opts.fillOpacity & 255,
            },
          );
        }
        if (opts.blendMode !== undefined) {
          recordActionStep('setBlendMode', `Blend ${opts.blendMode}`, {
            layerId: mirrorLayerId,
            blendMode: opts.blendMode,
          });
        }
        if (opts.clipping !== undefined) {
          recordActionStep(
            'setLayerClipping',
            opts.clipping ? 'Clip to layer below' : 'Unclip from below',
            {
              layerId: mirrorLayerId,
              clipping: opts.clipping,
            },
          );
        }
      }
    } catch {
      /* optional */
    }
  }
  return ok;
}

/**
 * New blank document: reset workspace + white Background layer store.
 * Call after the session mirror is created so ids match.
 */
export async function coreSyncNewDocument(
  documentId: string | null,
  width: number,
  height: number,
  backgroundMirrorId: string,
): Promise<boolean> {
  if (documentId) setPaintDocumentId(documentId);
  if (!(await coreResetWorkspace(width, height))) return false;
  return coreEnsureLayer(backgroundMirrorId, true);
}

/** Packed solid RGBA8 for seeding layer tiles (testing / demo). */
export function solidRgba(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  a = 255,
): Uint8ClampedArray {
  const n = Math.max(0, width | 0) * Math.max(0, height | 0);
  const out = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    out[o] = r;
    out[o + 1] = g;
    out[o + 2] = b;
    out[o + 3] = a;
  }
  return out;
}

/**
 * Sky decoration: soft blue **upper third only**, max alpha ~100 so Background
 * strokes still read through. Fully transparent below the fade.
 */
export function skyGradientRgba(width: number, height: number): Uint8ClampedArray {
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);
  const out = new Uint8ClampedArray(w * h * 4);
  const bandEnd = Math.floor(h * 0.28);
  const fadeEnd = Math.floor(h * 0.4);
  for (let y = 0; y < h; y++) {
    let a = 0;
    let t = 0;
    if (y < bandEnd) {
      t = bandEnd <= 0 ? 0 : y / bandEnd;
      a = 100;
    } else if (y < fadeEnd) {
      const u = (y - bandEnd) / Math.max(1, fadeEnd - bandEnd);
      t = 1;
      a = Math.round(100 * (1 - u));
    } else {
      continue;
    }
    const r = Math.round(80 + t * 40);
    const g = Math.round(140 + t * 40);
    const b = Math.round(210 + t * 20);
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = b;
      out[o + 3] = a;
    }
  }
  return out;
}

/**
 * Seed demo tiles: paper Background, soft Sky band, empty top paint layer.
 * Clears any prior local surfaces so solid-colour ghosts cannot composite.
 */
export async function coreSeedDemoDocument(
  documentId: string | null,
  width: number,
  height: number,
  backgroundMirrorId: string,
  skyMirrorId: string | null,
  paintMirrorId: string | null = null,
): Promise<boolean> {
  if (documentId) setPaintDocumentId(documentId);
  if (!(await coreResetWorkspace(width, height))) return false;
  if (!(await coreEnsureLayer(backgroundMirrorId, false))) return false;
  // Warm paper fill (#f0eee8)
  const paper = solidRgba(width, height, 0xf0, 0xee, 0xe8, 255);
  if (!(await coreLoadLayerPixels(backgroundMirrorId, 0, 0, width, height, paper))) {
    return false;
  }
  if (skyMirrorId) {
    if (!(await coreEnsureLayer(skyMirrorId, false))) return false;
    const sky = skyGradientRgba(width, height);
    if (!(await coreLoadLayerPixels(skyMirrorId, 0, 0, width, height, sky))) {
      return false;
    }
  }
  // Empty top layer — default active so strokes sit above Sky.
  if (paintMirrorId) {
    if (!(await coreEnsureLayer(paintMirrorId, false))) return false;
  }
  coreHasPixels = true;
  presentGen += 1; // invalidate any in-flight presents
  void import('./viewPresent.js').then((m) => {
    m.clearDocCache();
  });
  return true;
}

/** Single-region load (no chunking). Prefer {@link coreLoadLayerPixels}. */
async function coreLoadLayerPixelsOnce(
  mirrorLayerId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  rgba: Uint8ClampedArray | Uint8Array,
  sourceOver = false,
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  if (width < 1 || height < 1 || rgba.length !== width * height * 4) return false;
  const cmd: Command = {
    op: 'LoadLayerPixels',
    layer: layerIdFromMirrorKey(mirrorLayerId),
    x,
    y,
    width,
    height,
    rgba_b64: bytesToB64(rgba),
    source_over: sourceOver,
  };
  const batch: CommandBatch = {
    batchId: `load-${mirrorLayerId}-${x},${y}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [cmd],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  if (isOk(r) && r.value.ok) {
    coreHasPixels = true;
    return true;
  }
  return false;
}

/**
 * Load RGBA into a layer. Automatically strips large regions into horizontal
 * chunks under {@link LOAD_CHUNK_MAX_BYTES} so JSON/wasm stays under budget.
 */
export async function coreLoadLayerPixels(
  mirrorLayerId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  rgba: Uint8ClampedArray | Uint8Array,
  opts?: { readonly sourceOver?: boolean },
): Promise<boolean> {
  if (width < 1 || height < 1 || rgba.length !== width * height * 4) return false;
  const sourceOver = opts?.sourceOver === true;
  const rowBytes = width * 4;
  const maxRows = Math.max(1, Math.floor(LOAD_CHUNK_MAX_BYTES / rowBytes));
  if (height <= maxRows && rgba.length <= LOAD_CHUNK_MAX_BYTES) {
    return coreLoadLayerPixelsOnce(mirrorLayerId, x, y, width, height, rgba, sourceOver);
  }
  let okAll = true;
  for (let row = 0; row < height; row += maxRows) {
    const h = Math.min(maxRows, height - row);
    const start = row * rowBytes;
    const end = start + h * rowBytes;
    const strip = rgba.subarray(start, end);
    const ok = await coreLoadLayerPixelsOnce(
      mirrorLayerId,
      x,
      y + row,
      width,
      h,
      strip,
      sourceOver,
    );
    if (!ok) okAll = false;
  }
  return okAll;
}

/**
 * Reset workspace and load every pixel layer from an ingested PSD.
 * `mirrorLayerIds` must align 1:1 with `collectPixelLayers(psd.roots)` order.
 */
export async function coreLoadIngestedDocument(
  psd: IngestedDocument,
  mirrorLayerIds: readonly string[],
): Promise<{ loaded: number; failed: number }> {
  const pixels = collectPixelLayers(psd.roots);
  let loaded = 0;
  let failed = 0;
  if (!(await coreResetWorkspace(psd.width, psd.height))) {
    return { loaded: 0, failed: pixels.length };
  }
  const n = Math.min(pixels.length, mirrorLayerIds.length);
  for (let i = 0; i < n; i++) {
    const L = pixels[i]!;
    const id = mirrorLayerIds[i]!;
    if (!L.rgba || L.bounds.width < 1 || L.bounds.height < 1) continue;
    const ok = await coreLoadLayerPixels(
      id,
      L.bounds.x,
      L.bounds.y,
      L.bounds.width,
      L.bounds.height,
      L.rgba,
    );
    if (ok) {
      loaded += 1;
      // Preserve PSD opacity / blend / visibility on the paint host (flatten path).
      await coreSetLayerBlend(id, {
        opacity: L.opacity,
        blendMode: L.blendMode,
        clipping: L.clipping,
      });
      if (L.visible === false) {
        await coreSetLayerVisible(id, false);
      }
      // User mask (channel −2) when ingest assembled full-canvas A8.
      if (L.maskA8 && L.maskA8.length > 0) {
        await coreLoadLayerMaskA8(id, L.maskA8);
        // Density / feather from PSD mask record (flags bit4 + pflags).
        const dens =
          typeof (L as { maskDensity?: number | null }).maskDensity === 'number'
            ? (L as { maskDensity: number }).maskDensity
            : undefined;
        const feath =
          typeof (L as { maskFeather?: number | null }).maskFeather === 'number'
            ? (L as { maskFeather: number }).maskFeather
            : undefined;
        if (dens !== undefined || feath !== undefined) {
          await coreSetLayerMaskParams(id, { density: dens, feather: feath });
        }
      }
      // Style: psyS or shallow lfx2 map → ImportLayerStyle on open.
      if (L.styleJson) {
        await coreImportLayerStyle(id, L.styleJson);
      }
    } else failed += 1;
  }
  // Fallback: if no layer channels, use merged composite as Background.
  if (loaded === 0 && psd.compositeRgba && mirrorLayerIds[0]) {
    const ok = await coreLoadLayerPixels(
      mirrorLayerIds[0],
      0,
      0,
      psd.width,
      psd.height,
      psd.compositeRgba,
    );
    if (ok) loaded = 1;
    else failed += 1;
  }
  // Document-level alpha/spot planes (**P3-24**).
  const extras = psd.extraChannels ?? [];
  const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  for (let i = 0; i < extras.length; i++) {
    const ch = extras[i]!;
    const id = `ch-open-${stamp}-${i}`;
    const kind = ch.kind === 'spot' ? 'spot' : 'alpha';
    const color = ch.colorRgb
      ? ([ch.colorRgb[0], ch.colorRgb[1], ch.colorRgb[2], 255] as const)
      : kind === 'spot'
        ? ([255, 0, 255, 255] as const)
        : ([128, 128, 128, 255] as const);
    const up = await coreUpsertExtraChannel(
      id,
      ch.name,
      kind,
      ch.solidity ?? 100,
      color,
    );
    if (!up) continue;
    await submitPaint(`extra-load-${id}`, [
      {
        op: 'LoadExtraChannelA8',
        id,
        a8_b64: bytesToBase64(
          ch.a8 instanceof Uint8Array
            ? ch.a8
            : new Uint8Array(ch.a8.buffer, ch.a8.byteOffset, ch.a8.byteLength),
        ),
      },
    ]);
  }
  // Single rebuild of Channels panel (avoids per-channel race + active steal).
  try {
    window.dispatchEvent(new CustomEvent('psy:channels-from-core'));
  } catch {
    /* ignore */
  }
  return { loaded, failed };
}

/** Restore layer style from `psyS` JSON (ImportLayerStyle). */
export async function coreImportLayerStyle(
  mirrorLayerId: string,
  json: string,
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle || !json) return false;
  const batch: CommandBatch = {
    batchId: `import-style-${mirrorLayerId}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'none' },
    commands: [
      {
        op: 'ImportLayerStyle',
        layer: layerIdFromMirrorKey(mirrorLayerId),
        json,
      },
    ],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  if (isOk(r) && r.value.ok) {
    coreHasPixels = true;
    return true;
  }
  return false;
}

/** Load a full-canvas RGBA buffer as a single Background layer. */
export async function coreLoadFullCanvas(
  mirrorLayerId: string,
  width: number,
  height: number,
  rgba: Uint8ClampedArray | Uint8Array,
): Promise<boolean> {
  if (!(await coreResetWorkspace(width, height))) return false;
  return coreLoadLayerPixels(mirrorLayerId, 0, 0, width, height, rgba);
}

/** Active stroke metadata for Actions auto-record (**P6-02**). */
let strokeRecordLayer: string | null = null;
let strokeRecordBrush: BrushSpec | null = null;
let strokeRecordDabs: [number, number][] = [];

export async function coreBeginStroke(
  mirrorLayerId: string,
  brush: BrushSpec,
  seed: number,
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const layer = layerIdFromMirrorKey(mirrorLayerId);
  const cmd: Command = {
    op: 'BeginStroke',
    layer,
    brush,
    seed,
  };
  sampleBuf = [];
  strokeRecordLayer = mirrorLayerId;
  strokeRecordBrush = brush;
  strokeRecordDabs = [];
  // Only mark open after a successful BeginStroke so StrokeSamples cannot race
  // ahead of the host (that caused lost first dabs / black→colour glitches).
  strokeOpen = false;
  // Streaming batch: history none until EndStroke.
  const batch: CommandBatch = {
    batchId: `stroke-begin-${seed}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'streaming',
    history: { kind: 'none' },
    commands: [cmd],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  const ok = isOk(r) && r.value.ok;
  strokeOpen = ok;
  return ok;
}

/** Queue one sample (x,y,pressure). Flushed in batches. */
export function coreQueueSample(x: number, y: number, pressure: number): void {
  if (!strokeOpen) return;
  sampleBuf.push(x, y, pressure, 0, 0, performance.now());
  // Subsample for Actions: keep dab centres sparse enough to replay.
  const last = strokeRecordDabs[strokeRecordDabs.length - 1];
  if (!last || Math.hypot(x - last[0], y - last[1]) >= 1.5) {
    strokeRecordDabs.push([x, y]);
  }
}

export async function coreFlushSamples(): Promise<boolean> {
  const handle = coreHandle();
  if (!handle || !strokeOpen || sampleBuf.length === 0) return true;
  const samples = sampleBuf;
  sampleBuf = [];
  const cmd: Command = { op: 'StrokeSamples', samples };
  const batch: CommandBatch = {
    batchId: `stroke-samp-${samples.length}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'streaming',
    history: { kind: 'none' },
    commands: [cmd],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  return isOk(r) && r.value.ok;
}

export async function coreEndStroke(): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  await coreFlushSamples();
  strokeOpen = false;
  const batch: CommandBatch = {
    batchId: `stroke-end`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Brush Stroke' },
    commands: [{ op: 'EndStroke' }],
    deadlineMs: null,
    seq: nextSeq(),
  };
  const r = await handle.submit(batch);
  if (isOk(r) && r.value.ok) {
    coreHasPixels = true;
    // Actions auto-record: stamp centres + brush (replay via play_action_with_paint).
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../panels/actions/actionsSession.js'
      );
      if (
        isActionsRecording() &&
        strokeRecordLayer &&
        strokeRecordBrush &&
        strokeRecordDabs.length > 0
      ) {
        const b = strokeRecordBrush;
        recordActionStep('paintStroke', `Paint stroke (${strokeRecordDabs.length})`, {
          layerId: strokeRecordLayer,
          dabs: strokeRecordDabs.slice(),
          diameterPx: b.diameterPx,
          hardness: b.hardness,
          flow: b.flow,
          color: [...b.color],
          erase: b.erase === true,
        });
      }
    } catch {
      /* optional */
    }
    strokeRecordLayer = null;
    strokeRecordBrush = null;
    strokeRecordDabs = [];
    return true;
  }
  strokeRecordLayer = null;
  strokeRecordBrush = null;
  strokeRecordDabs = [];
  return false;
}

/** Full-document FlattenRgba bytes for magnetic lasso / edge tools (**P3-21**). */
export async function coreFlattenRgbaBytes(
  width: number,
  height: number,
): Promise<Uint8Array | null> {
  const handle = coreHandle();
  if (!handle || width < 1 || height < 1) return null;
  const r = await handle.query({
    kind: 'FlattenRgba',
    roi: { x: 0, y: 0, width, height },
  });
  if (!isOk(r) || r.value.kind !== 'FlattenRgba') return null;
  const { rgba_b64 } = r.value as { kind: 'FlattenRgba'; rgba_b64: string };
  const px = b64ToBytes(rgba_b64);
  if (px.length < width * height * 4) return null;
  return px;
}

/** Sample flattened composite at one document pixel (eyedropper). */
export async function coreSamplePixel(
  x: number,
  y: number,
): Promise<[number, number, number, number] | null> {
  const handle = coreHandle();
  if (!handle) return null;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const r = await handle.query({
    kind: 'FlattenRgba',
    roi: { x: xi, y: yi, width: 1, height: 1 },
  });
  if (!isOk(r) || r.value.kind !== 'FlattenRgba') return null;
  const { rgba_b64 } = r.value as { kind: 'FlattenRgba'; rgba_b64: string };
  const px = b64ToBytes(rgba_b64);
  if (px.length < 4) return null;
  return [px[0]!, px[1]!, px[2]!, px[3]!];
}

/**
 * Sample flattened composite over a document ROI and return average opaque RGB
 * (eyedropper sample size 3×3…31×31). Single FlattenRgba query — Rule 3 batch.
 */
export async function coreSampleAverage(
  roi: { x: number; y: number; width: number; height: number },
): Promise<[number, number, number] | null> {
  const handle = coreHandle();
  if (!handle || roi.width < 1 || roi.height < 1) return null;
  const r = await handle.query({
    kind: 'FlattenRgba',
    roi: {
      x: Math.floor(roi.x),
      y: Math.floor(roi.y),
      width: Math.max(1, Math.floor(roi.width)),
      height: Math.max(1, Math.floor(roi.height)),
    },
  });
  if (!isOk(r) || r.value.kind !== 'FlattenRgba') return null;
  const v = r.value as {
    kind: 'FlattenRgba';
    rgba_b64: string;
    width?: number;
    height?: number;
  };
  const px = b64ToBytes(v.rgba_b64);
  const w = v.width ?? Math.max(1, Math.floor(roi.width));
  const h = v.height ?? Math.max(1, Math.floor(roi.height));
  const { averageOpaqueRgb } = await import('../color/sampleAverage.js');
  return averageOpaqueRgb(px, w, h);
}

export interface FlattenPresentOptions {
  /**
   * Upload flattened pixels into the WebGL2 LUT source (P2-09).
   * Default true — set false mid-stroke to avoid texImage2D lag.
   */
  readonly uploadGpu?: boolean;
  /**
   * Prefer last_dirty ROI flatten + patch into doc cache when warm.
   * Default true. Full flatten when cold / dirty large / styles expand full frame.
   */
  readonly preferDirty?: boolean;
}

function expandDirtyRoi(
  dirty: { x: number; y: number; width: number; height: number },
  docW: number,
  docH: number,
  pad: number,
): { x: number; y: number; width: number; height: number } {
  const x = Math.max(0, Math.floor(dirty.x - pad));
  const y = Math.max(0, Math.floor(dirty.y - pad));
  const x1 = Math.min(docW, Math.ceil(dirty.x + dirty.width + pad));
  const y1 = Math.min(docH, Math.ceil(dirty.y + dirty.height + pad));
  return { x, y, width: Math.max(1, x1 - x), height: Math.max(1, y1 - y) };
}

/** Present: pull flattened ROI from core into canvas (letterboxed by caller). */
export async function coreFlattenToCanvas(
  canvas: HTMLCanvasElement,
  docW: number,
  docH: number,
  viewZoom = 1,
  panX = 0,
  panY = 0,
  opts?: FlattenPresentOptions,
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const genAtStart = presentGen;
  const {
    hasDocCache,
    setDocCacheFromPixels,
    patchDocCacheRoi,
    blitDocCacheToViewport,
  } = await import('./viewPresent.js');

  // ROI present: patch only last_dirty when cache is warm and dirty is small.
  if (opts?.preferDirty !== false && hasDocCache() && docW > 0 && docH > 0) {
    const info = await handle.query({ kind: 'WorkspaceInfo' });
    if (genAtStart !== presentGen) return false;
    if (isOk(info) && info.value.kind === 'WorkspaceInfo') {
      const dirty = (info.value as { dirty?: { x: number; y: number; width: number; height: number } | null })
        .dirty;
      if (dirty && dirty.width > 0 && dirty.height > 0) {
        // Core already expands last_dirty by layer-style write radius (P3-02).
        // Pad is residual AA + style_expand_pad when dirty was set before expand.
        const stylePad =
          typeof (info.value as { style_expand_pad?: number }).style_expand_pad ===
          'number'
            ? Math.max(
                0,
                (info.value as { style_expand_pad?: number }).style_expand_pad ?? 0,
              )
            : 0;
        // Dirty from core is style-expanded; keep a small AA fringe only.
        // When style_expand_pad is large but dirty looks unexpanded (legacy), pad more.
        const pad = Math.max(2, Math.min(8, Math.ceil(stylePad * 0.05) || 2));
        const roi = expandDirtyRoi(dirty, docW, docH, pad);
        const area = roi.width * roi.height;
        const full = docW * docH;
        // Only ROI when clearly cheaper than full frame.
        if (area < full * 0.45) {
          const rRoi = await handle.query({
            kind: 'FlattenRgba',
            roi: {
              x: roi.x,
              y: roi.y,
              width: roi.width,
              height: roi.height,
            },
          });
          if (genAtStart !== presentGen) return false;
          if (isOk(rRoi) && rRoi.value.kind === 'FlattenRgba') {
            const { width, height, rgba_b64 } = rRoi.value as {
              kind: 'FlattenRgba';
              width: number;
              height: number;
              rgba_b64: string;
            };
            const pixels = b64ToClamped(rgba_b64);
            if (
              pixels.length >= width * height * 4 &&
              width === roi.width &&
              height === roi.height &&
              patchDocCacheRoi(docW, docH, roi.x, roi.y, width, height, pixels)
            ) {
              if (opts?.uploadGpu !== false) {
                // Full GPU upload still needs full cache — skip mid-ROI for LUT.
              }
              blitDocCacheToViewport(canvas, docW, docH, viewZoom, panX, panY);
              return true;
            }
          }
        }
      }
    }
  }

  const r = await handle.query({
    kind: 'FlattenRgba',
    roi: { x: 0, y: 0, width: docW, height: docH },
  });
  // Drop stale results (user started a stroke / re-seeded while we awaited).
  if (genAtStart !== presentGen) return false;
  if (!isOk(r) || r.value.kind !== 'FlattenRgba') return false;
  const { width, height, rgba_b64 } = r.value as {
    kind: 'FlattenRgba';
    width: number;
    height: number;
    rgba_b64: string;
  };
  const pixels = b64ToClamped(rgba_b64);
  if (pixels.length < width * height * 4) return false;

  // GPU LUT source only when requested and a display LUT is bound (skip mid-stroke lag).
  if (opts?.uploadGpu !== false) {
    void import('./presentSession.js').then((m) => {
      if (m.presentDisplayLutKind() !== 'none') {
        m.uploadPresentDocumentSource(pixels, width, height);
      }
    });
  }

  if (genAtStart !== presentGen) return false;
  // Cache document-space composite so pan/zoom never re-flattens (Hand lag fix).
  setDocCacheFromPixels(width, height, pixels);
  blitDocCacheToViewport(canvas, docW, docH, viewZoom, panX, panY);
  return true;
}