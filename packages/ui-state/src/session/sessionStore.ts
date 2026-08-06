/**
 * `SessionStore` — component **C23** (`03` §4).
 *
 * Spec: [`03-Architecture-Overview.md` §7], **ADR-016**, `09` §4 **P0-12**.
 *
 * # The rule this store exists to make easy rather than merely permitted
 *
 * ADR-016 distinguishes three kinds of state and says "conflating them is the actual
 * failure mode":
 *
 * 1. **Document state** — layers, masks, pixels, history. Owned by the Rust core.
 *    React sees a *mirrored read-model* (component C25), never a live view of core data.
 * 2. **Session/UI state** — panel layout, active tool, zoom, dialog open/closed,
 *    preferences. **This store.**
 * 3. **Interaction state** — tool and gesture state machines. XState, not here.
 *
 * > **No pixel data, no tile data, no `ArrayBuffer` and no core handle may be stored in
 * > any React state or Zustand store.** — ADR-016, restated as CLAUDE.md §3 Rule 2.
 *
 * That is why {@link SessionState} holds a `coreBanner: string` and not a `CoreHandle`.
 * The handle lives in a module-scoped singleton in `@psyclone/ui`, outside React's
 * render graph entirely.
 *
 * # Selectors, always
 *
 * ADR-016: "with selector-based subscriptions everywhere (never whole-store
 * subscriptions)". `03` §7.2 is the reason — a whole-store subscription re-renders the
 * Layers panel when the zoom changes, which puts React on the per-frame path and
 * violates Spine Rule 2. The selectors at the bottom of this file are the sanctioned
 * entry points; `useSessionStore` is exported for them and for tests.
 */

import { create } from 'zustand';

/** `09` §4 Phase 0 exit criterion 3's lifecycle, made observable. */
export type CoreStatus = 'booting' | 'ready' | 'failed';

/** Which transport the core is reached through (`03` §5.2). Surfaced because the
 * Phase 0 demo has to *show* that the string crossed a worker boundary. */
export type CoreTopology = 'worker' | 'direct' | 'none';

/** `03` §7 session state. Phase 0 subset. */
export interface SessionState {
  /** `03` §14.2's HUD toggle, bound to Ctrl/⌘+Alt+P (`09` §5 day 6). */
  readonly perfHudOpen: boolean;
  readonly coreStatus: CoreStatus;
  readonly coreTopology: CoreTopology;
  /** `core 0.1.0 (wasm32-unknown-unknown)` — a **string**, deliberately. */
  readonly coreBanner: string;
  readonly coreProtocol: string;
  /** Developer-facing message when `coreStatus === 'failed'`. */
  readonly coreError: string | null;
  /** Spine C6: feature-detected, never assumed. */
  readonly crossOriginIsolated: boolean;

  togglePerfHud: () => void;
  setPerfHud: (open: boolean) => void;
  setCoreReady: (info: { banner: string; protocol: string; topology: CoreTopology }) => void;
  setCoreFailed: (message: string) => void;
  setCrossOriginIsolated: (value: boolean) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  perfHudOpen: false,
  coreStatus: 'booting',
  coreTopology: 'none',
  coreBanner: '',
  coreProtocol: '',
  coreError: null,
  crossOriginIsolated: false,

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
}));

/* -------------------------------------------------------------------------- */
/* Selectors — ADR-016. Import these, not the store.                           */
/* -------------------------------------------------------------------------- */

export const selectPerfHudOpen = (s: SessionState): boolean => s.perfHudOpen;
export const selectCoreStatus = (s: SessionState): CoreStatus => s.coreStatus;
export const selectCoreBanner = (s: SessionState): string => s.coreBanner;
export const selectCoreProtocol = (s: SessionState): string => s.coreProtocol;
export const selectCoreTopology = (s: SessionState): CoreTopology => s.coreTopology;
export const selectCoreError = (s: SessionState): string | null => s.coreError;
export const selectCrossOriginIsolated = (s: SessionState): boolean => s.crossOriginIsolated;

/** Reset. Tests only — Zustand stores are module singletons and leak across cases. */
export function resetSessionStore(): void {
  useSessionStore.setState({
    perfHudOpen: false,
    coreStatus: 'booting',
    coreTopology: 'none',
    coreBanner: '',
    coreProtocol: '',
    coreError: null,
    crossOriginIsolated: false,
  });
}
