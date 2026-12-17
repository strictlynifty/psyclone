/**
 * `SessionStore` — component **C23** (`03` section 4).
 *
 * Spec: ADR-016. Phase 2 + multi-doc tabs (P2-36 depth).
 */

import { create } from 'zustand';

import {
  EMPTY_MIRROR,
  addGroupLayer,
  addPixelLayer,
  demoMirror,
  duplicateLayerStructure as duplicateLayerStructureDoc,
  groupActiveLayer,
  mergeDownLayer as mergeDownLayerDoc,
  newDocumentMirror,
  removeLayerById,
  renameLayer,
  reorderLayerInRoots,
  setLayerColorLabel,
  setLayerLocked,
  showAllLayers,
  soloLayerVisibility,
  bringActiveToFront,
  sendActiveToBack,
  parseDimensionPair,
  ungroupActiveLayer,
  type DocumentMirror,
} from './documentMirror.js';
import type { ViewState } from './view.js';
import { DEFAULT_VIEW } from './view.js';

export type CoreStatus = 'booting' | 'ready' | 'failed';
export type CoreTopology = 'worker' | 'direct' | 'none';

/** Brush tool options bar values (**P2-03 / P2-19**) — UI → BeginStroke BrushSpec. */
export interface BrushToolOptions {
  /** Diameter in document pixels. */
  readonly sizePx: number;
  /** Hardness 0..=100 (%). */
  readonly hardness: number;
  /** Opacity 0..=100 (%) → stroke colour alpha. */
  readonly opacity: number;
  /** Flow 0..=100 (%). */
  readonly flow: number;
}

export const DEFAULT_BRUSH: BrushToolOptions = {
  sizePx: 24,
  hardness: 80,
  opacity: 100,
  flow: 100,
};

/** Paint bucket options — tolerance drives FloodFillPaint. */
export interface BucketToolOptions {
  /** Channel delta 0..=255 for seed match. */
  readonly tolerance: number;
}

export const DEFAULT_BUCKET: BucketToolOptions = {
  tolerance: 32,
};

/** Document-space guide (`02` §6.4 — per-document). */
export interface DocumentGuide {
  readonly id: string;
  readonly orientation: 'h' | 'v';
  readonly position: number;
}

export interface DocumentTab {
  readonly id: string;
  readonly document: DocumentMirror;
  readonly view: ViewState;
  /** Per-document guides (not global). */
  readonly guides: readonly DocumentGuide[];
}

export interface SessionState {
  readonly perfHudOpen: boolean;
  readonly coreStatus: CoreStatus;
  readonly coreTopology: CoreTopology;
  readonly coreBanner: string;
  readonly coreProtocol: string;
  readonly coreError: string | null;
  readonly crossOriginIsolated: boolean;

  readonly activeToolId: string;
  /**
   * Multi-selected layer ids for Align/Distribute (Ctrl/Shift-click in Layers).
   * Always includes active when non-empty.
   */
  readonly selectedLayerIds: readonly string[];
  /** Brush options bar (live; read by usePaintTool). */
  readonly brush: BrushToolOptions;
  /** Paint bucket options (live; read by useBucketTool). */
  readonly bucket: BucketToolOptions;
  /** Foreground hex (#rrggbb) for brush / fill / bucket. */
  readonly foregroundHex: string;
  /** Background hex (#rrggbb) for fill / swap (Photoshop X/D). */
  readonly backgroundHex: string;
  /** Rectangular marquee in document space (null = none). */
  readonly selection: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  } | null;
  /** Last non-null selection (Select ▸ Reselect). */
  readonly lastSelection: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  } | null;
  /** Open documents (P2-36). Active is `activeTabId`. */
  readonly tabs: readonly DocumentTab[];
  readonly activeTabId: string | null;
  /** Convenience: active document (EMPTY if none). */
  readonly document: DocumentMirror;
  readonly view: ViewState;
  readonly rightDockPx: number;
  readonly optionsBarVisible: boolean;
  /** View ▸ Rulers (`02` §6.4) — chrome only, no pixels. */
  readonly rulersVisible: boolean;
  /** View ▸ Grid — global (not per-document). */
  readonly gridVisible: boolean;
  /** View ▸ Guides visibility (guides themselves are per-tab). */
  readonly guidesVisible: boolean;
  /** View ▸ Snap master toggle. */
  readonly snapEnabled: boolean;
  /** View ▸ Lock Guides — blocks drag/delete of existing guides. */
  readonly guidesLocked: boolean;
  /**
   * View ▸ Extras (⌘H) — master show for selection edges, guides, grid chrome.
   * Does not delete guides/selection; only hides overlays.
   */
  readonly extrasVisible: boolean;
  /** Active document guides (mirror of active tab). */
  readonly guides: readonly DocumentGuide[];
  /** Live pointer in document space (status bar); null when outside canvas. */
  readonly pointerDoc: { readonly x: number; readonly y: number } | null;
  readonly statusMessage: string;
  /**
   * Monotonic counter bumped on any paint-host commit (strokes, fills, undo,
   * redo…). Dependents that need to re-fetch pixels (layer thumbnails,
   * histogram, navigator) watch this instead of `document.revision` so a
   * pixel-only change (no structural mirror edit) still invalidates them.
   */
  readonly paintTick: number;

  togglePerfHud: () => void;
  setPerfHud: (open: boolean) => void;
  setCoreReady: (info: { banner: string; protocol: string; topology: CoreTopology }) => void;
  setCoreFailed: (message: string) => void;
  setCrossOriginIsolated: (value: boolean) => void;
  setActiveTool: (id: string) => void;
  /** Select one layer (replaces multi-select). */
  setActiveLayer: (id: string | null) => void;
  /** Toggle layer in multi-select (Ctrl/Cmd-click). */
  toggleLayerSelected: (id: string) => void;
  /** Set multi-select explicitly. */
  setSelectedLayerIds: (ids: readonly string[]) => void;
  setBrush: (partial: Partial<BrushToolOptions>) => void;
  setBucket: (partial: Partial<BucketToolOptions>) => void;
  setForegroundHex: (hex: string) => void;
  setBackgroundHex: (hex: string) => void;
  /** Swap FG ↔ BG. */
  swapForegroundBackground: () => void;
  /** Reset FG black / BG white (Photoshop D). */
  resetDefaultColors: () => void;
  setSelection: (
    sel: {
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    } | null,
  ) => void;
  setDocument: (doc: DocumentMirror) => void;
  setLayerVisible: (id: string, visible: boolean) => void;
  setLayerOpacity: (id: string, opacity: number) => void;
  /** Fill opacity 0–255 (pixels only; styles unscaled). */
  setLayerFillOpacity: (id: string, fillOpacity: number) => void;
  setLayerBlendMode: (id: string, blendMode: string) => void;
  setLayerClipping: (id: string, clipping: boolean) => void;
  /** User mask flag + density/feather (no A8 — Rule 2). */
  setLayerMaskMeta: (
    id: string,
    meta: {
      hasLayerMask: boolean;
      maskDensity?: number;
      maskFeather?: number;
    },
  ) => void;
  removeActiveLayer: () => string | null;
  /** Remove any unlocked layer by id (Action play session mirror). */
  removeLayer: (id: string) => string | null;
  /**
   * Structural merge-down stub for Action play (name fold + drop upper).
   * Returns lower id or null.
   */
  mergeDownLayer: (upperId: string) => string | null;
  /**
   * Structure-only duplicate with optional fixed dest id (Action destLayerId).
   */
  duplicateLayerStructure: (srcId: string, destId?: string) => string | null;
  /** Reorder any root layer one step (Action play session mirror). */
  reorderLayer: (layerId: string, towardTop: boolean) => boolean;
  moveActiveLayer: (dir: 'up' | 'down') => void;
  setView: (view: ViewState) => void;
  setRightDockPx: (px: number) => void;
  setOptionsBarVisible: (v: boolean) => void;
  toggleRulers: () => void;
  setRulersVisible: (v: boolean) => void;
  toggleGrid: () => void;
  toggleGuidesVisible: () => void;
  toggleSnap: () => void;
  toggleGuidesLocked: () => void;
  toggleExtras: () => void;
  addGuide: (orientation: 'h' | 'v', position: number) => void;
  /** Replace active tab guides (e.g. New Guide Layout). */
  setGuides: (guides: readonly DocumentGuide[]) => void;
  moveGuide: (id: string, position: number) => void;
  clearGuides: () => void;
  removeGuide: (id: string) => void;
  setPointerDoc: (p: { x: number; y: number } | null) => void;
  setStatusMessage: (msg: string) => void;

  newDocument: (width?: number, height?: number, title?: string) => void;
  openDocument: (doc: DocumentMirror) => void;
  closeActiveDocument: () => void;
  setActiveTab: (tabId: string) => void;
  addLayer: (name?: string, color?: string) => void;
  /** Empty group folder (mirror structure only — **P3**). */
  addGroup: (name?: string) => void;
  /** Wrap active layer in a new group (**P3** structure). */
  groupActive: (name?: string) => void;
  /** Rename a layer by id (mirror). */
  renameLayer: (id: string, name: string) => void;
  /** Ungroup active folder (structure). */
  ungroupActive: () => void;
  /** Lock / unlock layer. */
  setLayerLocked: (id: string, locked: boolean) => void;
  /** Colour label 0–7. */
  setLayerColorLabel: (id: string, colorLabel: number) => void;
  /** Solo active layer visibility. */
  soloActiveLayer: () => void;
  /** Show all layers. */
  showAllLayers: () => void;
  /** Bring active root to front / send to back. */
  bringActiveToFront: () => void;
  sendActiveToBack: () => void;
  /** Structure-only duplicate of active pixel layer (mirror); caller syncs core. */
  duplicateActiveLayer: () => string | null;
  markDirty: () => void;
  /**
   * Bump `paintTick`. Called by the paint-tool / undo / redo paths after the
   * core has committed pixel changes so dependents re-fetch.
   */
  bumpPaintTick: () => void;
}

function tabFromDoc(
  doc: DocumentMirror,
  view: ViewState = DEFAULT_VIEW,
  guides: readonly DocumentGuide[] = [],
): DocumentTab {
  return {
    id: doc.documentId ?? `tab-${Date.now()}`,
    document: doc,
    view,
    guides,
  };
}

function withActive(tabs: readonly DocumentTab[], activeTabId: string | null): Pick<
  SessionState,
  'tabs' | 'activeTabId' | 'document' | 'view' | 'guides'
> {
  const tab = tabs.find((t) => t.id === activeTabId) ?? tabs[tabs.length - 1] ?? null;
  if (!tab) {
    return {
      tabs: [],
      activeTabId: null,
      document: EMPTY_MIRROR,
      view: DEFAULT_VIEW,
      guides: [],
    };
  }
  return {
    tabs,
    activeTabId: tab.id,
    document: tab.document,
    view: tab.view,
    guides: tab.guides ?? [],
  };
}

function updateActiveDoc(
  s: SessionState,
  fn: (doc: DocumentMirror) => DocumentMirror,
): Partial<SessionState> {
  if (!s.activeTabId) return {};
  const tabs = s.tabs.map((t) =>
    t.id === s.activeTabId ? { ...t, document: fn(t.document) } : t,
  );
  return withActive(tabs, s.activeTabId);
}

const initialDoc = demoMirror();
const initialTab = tabFromDoc(initialDoc);

export const useSessionStore = create<SessionState>((set, get) => ({
  perfHudOpen: false,
  coreStatus: 'booting',
  coreTopology: 'none',
  coreBanner: '',
  coreProtocol: '',
  coreError: null,
  crossOriginIsolated: false,
  activeToolId: 'move',
  selectedLayerIds: initialDoc.activeLayerId ? [initialDoc.activeLayerId] : [],
  brush: DEFAULT_BRUSH,
  bucket: DEFAULT_BUCKET,
  /** Mockup cyan — visible on demo paper/sky (not black-on-black). */
  foregroundHex: '#00cae3',
  backgroundHex: '#ffffff',
  selection: null,
  lastSelection: null,
  tabs: [initialTab],
  activeTabId: initialTab.id,
  document: initialDoc,
  view: DEFAULT_VIEW,
  rightDockPx: 320,
  optionsBarVisible: true,
  rulersVisible: false,
  gridVisible: false,
  guidesVisible: true,
  snapEnabled: true,
  guidesLocked: false,
  extrasVisible: true,
  guides: [],
  pointerDoc: null,
  statusMessage: 'Ready — File › New or Open a PSD/PNG',
  paintTick: 0,

  togglePerfHud: () => {
    set((s) => ({ perfHudOpen: !s.perfHudOpen }));
  },
  setPerfHud: (open) => {
    set({ perfHudOpen: open });
  },
  setCoreReady: ({ banner, protocol, topology }) => {
    set({
      coreStatus: 'ready',
      coreBanner: banner,
      coreProtocol: protocol,
      coreTopology: topology,
      coreError: null,
    });
  },
  setCoreFailed: (message) => {
    set({ coreStatus: 'failed', coreError: message });
  },
  setCrossOriginIsolated: (value) => {
    set({ crossOriginIsolated: value });
  },
  setActiveTool: (id) => {
    set({ activeToolId: id, statusMessage: `Tool: ${id}` });
  },
  setBrush: (partial) => {
    set((s) => {
      const next: BrushToolOptions = {
        sizePx: Math.max(1, Math.min(500, partial.sizePx ?? s.brush.sizePx)),
        hardness: Math.max(0, Math.min(100, partial.hardness ?? s.brush.hardness)),
        opacity: Math.max(0, Math.min(100, partial.opacity ?? s.brush.opacity)),
        flow: Math.max(1, Math.min(100, partial.flow ?? s.brush.flow)),
      };
      return { brush: next };
    });
  },
  setBucket: (partial) => {
    set((s) => ({
      bucket: {
        tolerance: Math.max(
          0,
          Math.min(255, partial.tolerance ?? s.bucket.tolerance),
        ),
      },
    }));
  },
  setForegroundHex: (hex) => {
    const h = hex.startsWith('#') ? hex : `#${hex}`;
    if (!/^#[0-9A-Fa-f]{6}$/.test(h)) return;
    set({ foregroundHex: h.toLowerCase() });
  },
  setBackgroundHex: (hex) => {
    const h = hex.startsWith('#') ? hex : `#${hex}`;
    if (!/^#[0-9A-Fa-f]{6}$/.test(h)) return;
    set({ backgroundHex: h.toLowerCase() });
  },
  swapForegroundBackground: () => {
    set((s) => ({
      foregroundHex: s.backgroundHex,
      backgroundHex: s.foregroundHex,
      statusMessage: `Swapped FG/BG · ${s.backgroundHex} / ${s.foregroundHex}`,
    }));
  },
  resetDefaultColors: () => {
    set({
      foregroundHex: '#000000',
      backgroundHex: '#ffffff',
      statusMessage: 'Default colours · FG black / BG white',
    });
  },
  setSelection: (sel) => {
    set((s) => ({
      selection: sel,
      lastSelection: sel ?? s.lastSelection,
    }));
  },
  setDocument: (doc) => {
    set((s) => updateActiveDoc(s, () => doc));
  },
  setActiveLayer: (id) => {
    set((s) => {
      const next = updateActiveDoc(s, (d) => ({
        ...d,
        activeLayerId: id,
      }));
      return {
        ...next,
        selectedLayerIds: id ? [id] : [],
      };
    });
  },
  toggleLayerSelected: (id) => {
    set((s) => {
      const has = s.selectedLayerIds.includes(id);
      let selected: string[];
      if (has) {
        selected = s.selectedLayerIds.filter((x) => x !== id);
        if (selected.length === 0) selected = [id];
      } else {
        selected = [...s.selectedLayerIds, id];
      }
      const active = selected[selected.length - 1] ?? id;
      const next = updateActiveDoc(s, (d) => ({
        ...d,
        activeLayerId: active,
      }));
      return { ...next, selectedLayerIds: selected };
    });
  },
  setSelectedLayerIds: (ids) => {
    set((s) => {
      const selected = [...ids];
      const active = selected[selected.length - 1] ?? s.document.activeLayerId;
      const next = updateActiveDoc(s, (d) => ({
        ...d,
        activeLayerId: active,
      }));
      return { ...next, selectedLayerIds: selected };
    });
  },
  setLayerVisible: (id, visible) => {
    set((s) =>
      updateActiveDoc(s, (d) => {
        const layer = d.layers[id];
        if (!layer) return d;
        return {
          ...d,
          layers: { ...d.layers, [id]: { ...layer, visible } },
          revision: d.revision + 1,
          dirty: true,
        };
      }),
    );
  },
  setLayerOpacity: (id, opacity) => {
    const op = Math.max(0, Math.min(255, Math.round(opacity)));
    set((s) =>
      updateActiveDoc(s, (d) => {
        const layer = d.layers[id];
        if (!layer) return d;
        return {
          ...d,
          layers: { ...d.layers, [id]: { ...layer, opacity: op } },
          revision: d.revision + 1,
          dirty: true,
        };
      }),
    );
  },
  setLayerFillOpacity: (id, fillOpacity) => {
    const fo = Math.max(0, Math.min(255, Math.round(fillOpacity)));
    set((s) =>
      updateActiveDoc(s, (d) => {
        const layer = d.layers[id];
        if (!layer) return d;
        return {
          ...d,
          layers: { ...d.layers, [id]: { ...layer, fillOpacity: fo } },
          revision: d.revision + 1,
          dirty: true,
        };
      }),
    );
  },
  setLayerBlendMode: (id, blendMode) => {
    const blend = blendMode.padEnd(4, ' ').slice(0, 4);
    set((s) =>
      updateActiveDoc(s, (d) => {
        const layer = d.layers[id];
        if (!layer) return d;
        return {
          ...d,
          layers: { ...d.layers, [id]: { ...layer, blendMode: blend } },
          revision: d.revision + 1,
          dirty: true,
        };
      }),
    );
  },
  setLayerClipping: (id, clipping) => {
    set((s) =>
      updateActiveDoc(s, (d) => {
        const layer = d.layers[id];
        if (!layer) return d;
        return {
          ...d,
          layers: { ...d.layers, [id]: { ...layer, clipping } },
          revision: d.revision + 1,
          dirty: true,
        };
      }),
    );
  },
  setLayerMaskMeta: (id, meta) => {
    set((s) =>
      updateActiveDoc(s, (d) => {
        const layer = d.layers[id];
        if (!layer) return d;
        return {
          ...d,
          layers: {
            ...d.layers,
            [id]: {
              ...layer,
              hasLayerMask: meta.hasLayerMask,
              maskDensity: meta.hasLayerMask
                ? (meta.maskDensity ?? layer.maskDensity ?? 255)
                : undefined,
              maskFeather: meta.hasLayerMask
                ? (meta.maskFeather ?? layer.maskFeather ?? 0)
                : undefined,
            },
          },
          revision: d.revision + 1,
        };
      }),
    );
  },
  removeActiveLayer: () => {
    const id = get().document.activeLayerId;
    if (!id) return null;
    return get().removeLayer(id);
  },
  removeLayer: (id) => {
    let removed: string | null = null;
    set((s) => {
      const layer = s.document.layers[id];
      if (!layer || layer.locked) return s;
      const next = removeLayerById(s.document, id);
      if (!next) return s;
      removed = id;
      // Adversarial: selection must not retain deleted layer ids.
      const selectedLayerIds = s.selectedLayerIds.filter((x) => x !== id);
      return {
        ...updateActiveDoc(s, () => next),
        selectedLayerIds:
          selectedLayerIds.length > 0
            ? selectedLayerIds
            : next.activeLayerId
              ? [next.activeLayerId]
              : [],
        statusMessage: `Removed layer “${layer.name}”`,
      };
    });
    return removed;
  },
  mergeDownLayer: (upperId) => {
    let lower: string | null = null;
    set((s) => {
      const next = mergeDownLayerDoc(s.document, upperId);
      if (!next) return s;
      const roots = s.document.roots;
      const i = roots.indexOf(upperId);
      lower = i > 0 ? (roots[i - 1] ?? null) : null;
      const selectedLayerIds = s.selectedLayerIds.filter((x) => x !== upperId);
      return {
        ...updateActiveDoc(s, () => next),
        selectedLayerIds:
          selectedLayerIds.length > 0
            ? selectedLayerIds
            : next.activeLayerId
              ? [next.activeLayerId]
              : [],
        statusMessage: 'Merged down',
      };
    });
    return lower;
  },
  duplicateLayerStructure: (srcId, destId) => {
    let newId: string | null = null;
    set((s) => {
      const next = duplicateLayerStructureDoc(s.document, srcId, destId);
      if (!next) return s;
      newId = next.activeLayerId;
      const src = s.document.layers[srcId];
      return {
        ...updateActiveDoc(s, () => next),
        statusMessage: src ? `Duplicated “${src.name}”` : 'Duplicated layer',
      };
    });
    return newId;
  },
  reorderLayer: (layerId, towardTop) => {
    let ok = false;
    set((s) => {
      const next = reorderLayerInRoots(s.document, layerId, towardTop);
      if (!next) return s;
      ok = true;
      return {
        ...updateActiveDoc(s, () => next),
        statusMessage: towardTop ? 'Layer moved up' : 'Layer moved down',
      };
    });
    return ok;
  },
  moveActiveLayer: (dir) => {
    const id = get().document.activeLayerId;
    if (!id) return;
    // UI "up" = toward top of stack = towardTop true.
    get().reorderLayer(id, dir === 'up');
  },
  setView: (view) => {
    set((s) => {
      if (!s.activeTabId) return { view };
      const tabs = s.tabs.map((t) => (t.id === s.activeTabId ? { ...t, view } : t));
      return { ...withActive(tabs, s.activeTabId), view };
    });
  },
  setRightDockPx: (px) => {
    set({ rightDockPx: Math.min(640, Math.max(200, px)) });
  },
  setOptionsBarVisible: (v) => {
    set({ optionsBarVisible: v });
  },
  toggleRulers: () => {
    set((s) => ({
      rulersVisible: !s.rulersVisible,
      statusMessage: !s.rulersVisible ? 'Rulers on' : 'Rulers off',
    }));
  },
  setRulersVisible: (v) => {
    set({ rulersVisible: v });
  },
  toggleGrid: () => {
    set((s) => ({
      gridVisible: !s.gridVisible,
      statusMessage: !s.gridVisible ? 'Grid on' : 'Grid off',
    }));
  },
  toggleGuidesVisible: () => {
    set((s) => ({
      guidesVisible: !s.guidesVisible,
      statusMessage: !s.guidesVisible ? 'Guides shown' : 'Guides hidden',
    }));
  },
  toggleSnap: () => {
    set((s) => ({
      snapEnabled: !s.snapEnabled,
      statusMessage: !s.snapEnabled ? 'Snap on' : 'Snap off',
    }));
  },
  toggleGuidesLocked: () => {
    set((s) => ({
      guidesLocked: !s.guidesLocked,
      statusMessage: !s.guidesLocked ? 'Guides locked' : 'Guides unlocked',
    }));
  },
  toggleExtras: () => {
    set((s) => ({
      extrasVisible: !s.extrasVisible,
      statusMessage: !s.extrasVisible ? 'Extras on' : 'Extras off (⌘H)',
    }));
  },
  addGuide: (orientation, position) => {
    set((s) => {
      if (!s.activeTabId) return s;
      if (s.guidesLocked) {
        return { statusMessage: 'Guides locked — unlock to add' };
      }
      const id = `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const guide: DocumentGuide = {
        id,
        orientation,
        position: Math.round(position),
      };
      const tabs = s.tabs.map((t) =>
        t.id === s.activeTabId
          ? { ...t, guides: [...(t.guides ?? []), guide] }
          : t,
      );
      return {
        ...withActive(tabs, s.activeTabId),
        statusMessage: `Guide ${orientation} @ ${guide.position}`,
      };
    });
  },
  setGuides: (guides) => {
    set((s) => {
      if (!s.activeTabId) return s;
      if (s.guidesLocked) {
        return { statusMessage: 'Guides locked — unlock to change layout' };
      }
      const tabs = s.tabs.map((t) =>
        t.id === s.activeTabId ? { ...t, guides: [...guides] } : t,
      );
      return {
        ...withActive(tabs, s.activeTabId),
        statusMessage: `Guides layout · ${guides.length} guide(s)`,
      };
    });
  },
  moveGuide: (id, position) => {
    set((s) => {
      if (!s.activeTabId || s.guidesLocked) return s;
      const pos = Math.round(position);
      const tabs = s.tabs.map((t) =>
        t.id === s.activeTabId
          ? {
              ...t,
              guides: (t.guides ?? []).map((g) =>
                g.id === id ? { ...g, position: pos } : g,
              ),
            }
          : t,
      );
      return withActive(tabs, s.activeTabId);
    });
  },
  clearGuides: () => {
    set((s) => {
      if (!s.activeTabId) return s;
      if (s.guidesLocked) {
        return { statusMessage: 'Guides locked — unlock to clear' };
      }
      const tabs = s.tabs.map((t) =>
        t.id === s.activeTabId ? { ...t, guides: [] } : t,
      );
      return {
        ...withActive(tabs, s.activeTabId),
        statusMessage: 'Guides cleared',
      };
    });
  },
  removeGuide: (id) => {
    set((s) => {
      if (!s.activeTabId || s.guidesLocked) return s;
      const tabs = s.tabs.map((t) =>
        t.id === s.activeTabId
          ? { ...t, guides: (t.guides ?? []).filter((g) => g.id !== id) }
          : t,
      );
      return withActive(tabs, s.activeTabId);
    });
  },
  setPointerDoc: (p) => {
    set({ pointerDoc: p });
  },
  setStatusMessage: (msg) => {
    set({ statusMessage: msg });
  },

  newDocument: (width = 800, height = 600, title = 'Untitled') => {
    set((s) => {
      const doc = newDocumentMirror(width, height, `${title}-${s.tabs.length + 1}`);
      const tab = tabFromDoc(doc);
      const tabs = [...s.tabs, tab];
      return {
        ...withActive(tabs, tab.id),
        statusMessage: `Created ${doc.title} (${width}×${height})`,
      };
    });
  },
  openDocument: (doc) => {
    set((s) => {
      const tab = tabFromDoc(doc);
      const tabs = [...s.tabs, tab];
      return {
        ...withActive(tabs, tab.id),
        statusMessage: `Opened ${doc.title}`,
      };
    });
  },
  closeActiveDocument: () => {
    set((s) => {
      if (s.tabs.length <= 1) {
        const doc = newDocumentMirror(800, 600, 'Untitled');
        const tab = tabFromDoc(doc);
        return {
          ...withActive([tab], tab.id),
          statusMessage: 'Closed — new blank document',
        };
      }
      const tabs = s.tabs.filter((t) => t.id !== s.activeTabId);
      const nextId = tabs[tabs.length - 1]?.id ?? null;
      return {
        ...withActive(tabs, nextId),
        statusMessage: 'Document closed',
      };
    });
  },
  setActiveTab: (tabId) => {
    set((s) => withActive(s.tabs, tabId));
  },
  addLayer: (name = 'Layer', color = '#e74c3c') => {
    set((s) => {
      const updated = updateActiveDoc(s, (d) => addPixelLayer(d, name, color));
      return {
        ...updated,
        statusMessage: `Added layer “${name}”`,
      };
    });
  },
  addGroup: (name = 'Group') => {
    set((s) => {
      const updated = updateActiveDoc(s, (d) => addGroupLayer(d, name));
      return {
        ...updated,
        statusMessage: `Added group “${name}”`,
      };
    });
  },
  groupActive: (name = 'Group') => {
    set((s) => {
      const updated = updateActiveDoc(s, (d) => groupActiveLayer(d, name));
      return {
        ...updated,
        statusMessage: `Grouped into “${name}”`,
      };
    });
  },
  renameLayer: (id, name) => {
    set((s) => {
      const updated = updateActiveDoc(s, (d) => renameLayer(d, id, name));
      return {
        ...updated,
        statusMessage: `Renamed to “${name.trim()}”`,
      };
    });
  },
  ungroupActive: () => {
    set((s) => {
      const id = s.document.activeLayerId;
      const L = id ? s.document.layers[id] : null;
      if (!L || L.kind !== 'group') {
        return { ...s, statusMessage: 'Ungroup: active layer is not a group' };
      }
      const updated = updateActiveDoc(s, (d) => ungroupActiveLayer(d));
      return {
        ...updated,
        statusMessage: `Ungrouped “${L.name}”`,
      };
    });
  },
  setLayerLocked: (id, locked) => {
    set((s) => {
      const updated = updateActiveDoc(s, (d) => setLayerLocked(d, id, locked));
      return {
        ...updated,
        statusMessage: locked ? 'Layer locked' : 'Layer unlocked',
      };
    });
  },
  setLayerColorLabel: (id, colorLabel) => {
    set((s) => {
      const updated = updateActiveDoc(s, (d) =>
        setLayerColorLabel(d, id, colorLabel),
      );
      return {
        ...updated,
        statusMessage: `Colour label ${colorLabel}`,
      };
    });
  },
  soloActiveLayer: () => {
    set((s) => {
      const id = s.document.activeLayerId;
      if (!id) return s;
      const updated = updateActiveDoc(s, (d) => soloLayerVisibility(d, id));
      return {
        ...updated,
        statusMessage: 'Solo active layer',
      };
    });
  },
  showAllLayers: () => {
    set((s) => {
      const updated = updateActiveDoc(s, (d) => showAllLayers(d));
      return {
        ...updated,
        statusMessage: 'Show all layers',
      };
    });
  },
  bringActiveToFront: () => {
    set((s) => {
      const updated = updateActiveDoc(s, (d) => bringActiveToFront(d));
      return {
        ...updated,
        statusMessage: 'Brought to front',
      };
    });
  },
  sendActiveToBack: () => {
    set((s) => {
      const updated = updateActiveDoc(s, (d) => sendActiveToBack(d));
      return {
        ...updated,
        statusMessage: 'Sent to back',
      };
    });
  },
  duplicateActiveLayer: () => {
    let newId: string | null = null;
    set((s) => {
      const srcId = s.document.activeLayerId;
      if (!srcId) return s;
      const src = s.document.layers[srcId];
      if (!src || src.kind === 'group') return s;
      const updated = updateActiveDoc(s, (d) => {
        const next = addPixelLayer(
          d,
          `${src.name} copy`,
          src.previewColor ?? '#888888',
        );
        const nid = next.activeLayerId;
        if (!nid) return next;
        newId = nid;
        const copy = next.layers[nid];
        if (!copy) return next;
        return {
          ...next,
          layers: {
            ...next.layers,
            [nid]: {
              ...copy,
              kind: src.kind,
              opacity: src.opacity,
              blendMode: src.blendMode,
              clipping: src.clipping,
              visible: src.visible,
              // Instance: keep same smartObjectId (shared content).
              smartObjectId: src.smartObjectId,
              smartFilters: src.smartFilters ? [...src.smartFilters] : undefined,
            },
          },
        };
      });
      return {
        ...updated,
        statusMessage: `Duplicated “${src.name}”`,
      };
    });
    return newId;
  },
  markDirty: () => {
    set((s) => ({
      ...updateActiveDoc(s, (d) => ({ ...d, dirty: true })),
      paintTick: s.paintTick + 1,
    }));
  },
  bumpPaintTick: () => {
    set((s) => ({ paintTick: s.paintTick + 1 }));
  },
}));

export const selectPerfHudOpen = (s: SessionState): boolean => s.perfHudOpen;
export const selectCoreStatus = (s: SessionState): CoreStatus => s.coreStatus;
export const selectCoreBanner = (s: SessionState): string => s.coreBanner;
export const selectCoreProtocol = (s: SessionState): string => s.coreProtocol;
export const selectCoreTopology = (s: SessionState): CoreTopology => s.coreTopology;
export const selectCoreError = (s: SessionState): string | null => s.coreError;
export const selectCrossOriginIsolated = (s: SessionState): boolean => s.crossOriginIsolated;
export const selectActiveToolId = (s: SessionState): string => s.activeToolId;
export const selectSelectedLayerIds = (s: SessionState): readonly string[] =>
  s.selectedLayerIds;
export const selectDocument = (s: SessionState): DocumentMirror => s.document;
export const selectView = (s: SessionState): ViewState => s.view;
export const selectRightDockPx = (s: SessionState): number => s.rightDockPx;
export const selectOptionsBarVisible = (s: SessionState): boolean => s.optionsBarVisible;
export const selectRulersVisible = (s: SessionState): boolean => s.rulersVisible;
export const selectGridVisible = (s: SessionState): boolean => s.gridVisible;
export const selectGuidesVisible = (s: SessionState): boolean => s.guidesVisible;
export const selectSnapEnabled = (s: SessionState): boolean => s.snapEnabled;
export const selectGuidesLocked = (s: SessionState): boolean => s.guidesLocked;
export const selectExtrasVisible = (s: SessionState): boolean => s.extrasVisible;
export const selectGuides = (s: SessionState): readonly DocumentGuide[] =>
  s.guides;
export const selectPointerDoc = (
  s: SessionState,
): SessionState['pointerDoc'] => s.pointerDoc;
export const selectTabs = (s: SessionState): readonly DocumentTab[] => s.tabs;
export const selectActiveTabId = (s: SessionState): string | null => s.activeTabId;
export const selectStatusMessage = (s: SessionState): string => s.statusMessage;
export const selectPaintTick = (s: SessionState): number => s.paintTick;
export const selectBrush = (s: SessionState): BrushToolOptions => s.brush;
export const selectBucket = (s: SessionState): BucketToolOptions => s.bucket;
export const selectForegroundHex = (s: SessionState): string => s.foregroundHex;
export const selectBackgroundHex = (s: SessionState): string => s.backgroundHex;
export const selectSelection = (
  s: SessionState,
): SessionState['selection'] => s.selection;

export function resetSessionStore(): void {
  const doc = demoMirror();
  const tab = tabFromDoc(doc);
  useSessionStore.setState({
    perfHudOpen: false,
    coreStatus: 'booting',
    coreTopology: 'none',
    coreBanner: '',
    coreProtocol: '',
    coreError: null,
    crossOriginIsolated: false,
    activeToolId: 'move',
    selectedLayerIds: doc.activeLayerId ? [doc.activeLayerId] : [],
    brush: DEFAULT_BRUSH,
    bucket: DEFAULT_BUCKET,
    foregroundHex: '#00cae3',
    backgroundHex: '#ffffff',
    selection: null,
    lastSelection: null,
    tabs: [tab],
    activeTabId: tab.id,
    document: doc,
    view: DEFAULT_VIEW,
    rightDockPx: 320,
    optionsBarVisible: true,
    rulersVisible: false,
    gridVisible: false,
    guidesVisible: true,
    snapEnabled: true,
    guidesLocked: false,
    extrasVisible: true,
    guides: [],
    pointerDoc: null,
    statusMessage: 'Ready',
  });
}

export {
  EMPTY_MIRROR,
  demoMirror,
  newDocumentMirror,
  addPixelLayer,
  addGroupLayer,
  groupActiveLayer,
  renameLayer,
  removeLayerById,
  mergeDownLayerDoc as mergeDownLayer,
  duplicateLayerStructureDoc as duplicateLayerStructure,
  reorderLayerInRoots,
  ungroupActiveLayer,
  setLayerLocked,
  setLayerColorLabel,
  soloLayerVisibility,
  showAllLayers,
  bringActiveToFront,
  sendActiveToBack,
  parseDimensionPair,
};