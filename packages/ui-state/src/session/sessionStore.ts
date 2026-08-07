/**
 * `SessionStore` — component **C23** (`03` §4).
 *
 * Spec: [`03-Architecture-Overview.md` §7], **ADR-016**.
 * Phase 2 adds active tool + document mirror (structure only).
 */

import { create } from 'zustand';

import { EMPTY_MIRROR, type DocumentMirror, demoMirror } from './documentMirror.js';
import type { ViewState } from './view.js';
import { DEFAULT_VIEW } from './view.js';

export type CoreStatus = 'booting' | 'ready' | 'failed';
export type CoreTopology = 'worker' | 'direct' | 'none';

export interface SessionState {
  readonly perfHudOpen: boolean;
  readonly coreStatus: CoreStatus;
  readonly coreTopology: CoreTopology;
  readonly coreBanner: string;
  readonly coreProtocol: string;
  readonly coreError: string | null;
  readonly crossOriginIsolated: boolean;

  /** Active tool id (`move`, `hand`, `brush`, …). */
  readonly activeToolId: string;
  /** Document structure mirror — never pixels. */
  readonly document: DocumentMirror;
  readonly view: ViewState;
  /** Right dock width in CSS px. */
  readonly rightDockPx: number;
  /** Options bar visible. */
  readonly optionsBarVisible: boolean;

  togglePerfHud: () => void;
  setPerfHud: (open: boolean) => void;
  setCoreReady: (info: { banner: string; protocol: string; topology: CoreTopology }) => void;
  setCoreFailed: (message: string) => void;
  setCrossOriginIsolated: (value: boolean) => void;
  setActiveTool: (id: string) => void;
  setDocument: (doc: DocumentMirror) => void;
  setActiveLayer: (id: string | null) => void;
  setLayerVisible: (id: string, visible: boolean) => void;
  setView: (view: ViewState) => void;
  setRightDockPx: (px: number) => void;
  setOptionsBarVisible: (v: boolean) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  perfHudOpen: false,
  coreStatus: 'booting',
  coreTopology: 'none',
  coreBanner: '',
  coreProtocol: '',
  coreError: null,
  crossOriginIsolated: false,
  activeToolId: 'move',
  document: demoMirror(),
  view: DEFAULT_VIEW,
  rightDockPx: 320,
  optionsBarVisible: true,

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
    set({ activeToolId: id });
  },
  setDocument: (doc) => {
    set({ document: doc });
  },
  setActiveLayer: (id) => {
    set((s) => ({
      document: { ...s.document, activeLayerId: id },
    }));
  },
  setLayerVisible: (id, visible) => {
    set((s) => {
      const layer = s.document.layers[id];
      if (!layer) return s;
      return {
        document: {
          ...s.document,
          layers: { ...s.document.layers, [id]: { ...layer, visible } },
          revision: s.document.revision + 1,
        },
      };
    });
  },
  setView: (view) => {
    set({ view });
  },
  setRightDockPx: (px) => {
    set({ rightDockPx: Math.min(640, Math.max(200, px)) });
  },
  setOptionsBarVisible: (v) => {
    set({ optionsBarVisible: v });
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
export const selectDocument = (s: SessionState): DocumentMirror => s.document;
export const selectView = (s: SessionState): ViewState => s.view;
export const selectRightDockPx = (s: SessionState): number => s.rightDockPx;
export const selectOptionsBarVisible = (s: SessionState): boolean => s.optionsBarVisible;

export function resetSessionStore(): void {
  useSessionStore.setState({
    perfHudOpen: false,
    coreStatus: 'booting',
    coreTopology: 'none',
    coreBanner: '',
    coreProtocol: '',
    coreError: null,
    crossOriginIsolated: false,
    activeToolId: 'move',
    document: demoMirror(),
    view: DEFAULT_VIEW,
    rightDockPx: 320,
    optionsBarVisible: true,
  });
}

export { EMPTY_MIRROR, demoMirror };
export type { DocumentMirror, MirrorLayer, MirrorLayerId } from './documentMirror.js';