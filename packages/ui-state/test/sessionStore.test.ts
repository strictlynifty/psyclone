/**
 * Session store and command registry tests.
 *
 * Spec: [`10-Testing-Strategy.md` §7.1] — Zustand stores are one of the five areas that
 * "carry the real state machines", because "they hold the document *mirror*; drift from
 * the core is a whole bug class".
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  acceleratorConflicts,
  addPixelLayer,
  allCommands,
  asCommandId,
  duplicateLayerStructure,
  mergeDownLayer,
  newDocumentMirror,
  registerCommand,
  removeLayerById,
  reorderLayerInRoots,
  resetCommandRegistry,
  resetSessionStore,
  runCommand,
  selectCoreBanner,
  selectCoreStatus,
  selectPerfHudOpen,
  useSessionStore,
} from '../src/index.js';

beforeEach(() => {
  resetSessionStore();
  resetCommandRegistry();
});

describe('SessionStore (C23) — ADR-016', () => {
  it('starts in the booting state with no core information', () => {
    const s = useSessionStore.getState();
    expect(selectCoreStatus(s)).toBe('booting');
    expect(selectCoreBanner(s)).toBe('');
    expect(selectPerfHudOpen(s)).toBe(false);
  });

  it('records the core banner as a plain string', () => {
    useSessionStore.getState().setCoreReady({
      banner: 'core 0.1.0 (wasm32-unknown-unknown)',
      protocol: '0.1',
      topology: 'worker',
    });
    const s = useSessionStore.getState();
    expect(selectCoreStatus(s)).toBe('ready');
    expect(selectCoreBanner(s)).toBe('core 0.1.0 (wasm32-unknown-unknown)');
  });

  /**
   * ADR-016 / CLAUDE.md §3 Rule 2: "No pixel data, no tile data, no `ArrayBuffer` and
   * no core handle may be stored in any React state or Zustand store."
   *
   * A structural assertion rather than a comment, because this is the rule an agent
   * will break first and the breakage is invisible until the hot path exists.
   */
  it('holds nothing that is not a plain serialisable value', () => {
    const state = useSessionStore.getState() as Record<string, unknown>;
    for (const [key, value] of Object.entries(state)) {
      if (typeof value === 'function') continue; // actions
      // Phase 2: nested plain objects (document mirror, view) are allowed;
      // TypedArrays / ArrayBuffer / core handles are not (ADR-016).
      expect(value).not.toBeInstanceOf(ArrayBuffer);
      expect(ArrayBuffer.isView(value)).toBe(false);
      if (value !== null && typeof value === 'object') {
        expect(
          () => JSON.stringify(value),
          `session store field \`${key}\` must be JSON-serialisable (no handles/pixels)`,
        ).not.toThrow();
        const json = JSON.stringify(value);
        expect(json).not.toMatch(/ArrayBuffer|Uint8Array|TileView/);
      } else {
        expect(
          value === null || ['string', 'number', 'boolean'].includes(typeof value),
          `session store field \`${key}\` is a ${typeof value}`,
        ).toBe(true);
      }
    }
  });

  /**
   * ADR-016's whole reason for existing: "changing one layer's opacity re-renders the
   * Layers panel row and nothing else." A selector must not fire for an unrelated
   * change, or `03` R6's "React leaking into the hot path" risk is already live.
   */
  it('a selector-based subscription does not fire for an unrelated change', () => {
    const bannerListener = vi.fn();
    const unsubscribe = useSessionStore.subscribe((s, prev) => {
      if (selectCoreBanner(s) !== selectCoreBanner(prev)) bannerListener();
    });

    useSessionStore.getState().togglePerfHud();
    expect(bannerListener).not.toHaveBeenCalled();

    useSessionStore
      .getState()
      .setCoreReady({ banner: 'core 0.1.0 (x)', protocol: '0.1', topology: 'direct' });
    expect(bannerListener).toHaveBeenCalledTimes(1);

    unsubscribe();
  });

  it('creates a new document tab', () => {
    const before = useSessionStore.getState().tabs.length;
    useSessionStore.getState().newDocument(640, 480, 'Test');
    const s = useSessionStore.getState();
    expect(s.tabs.length).toBe(before + 1);
    expect(s.document.width).toBe(640);
    expect(s.document.height).toBe(480);
  });

  it('toggles the perf HUD', () => {
    useSessionStore.getState().togglePerfHud();
    expect(selectPerfHudOpen(useSessionStore.getState())).toBe(true);
    useSessionStore.getState().togglePerfHud();
    expect(selectPerfHudOpen(useSessionStore.getState())).toBe(false);
  });

  /**
   * Thumbnails and the histogram subscribe to `paintTick` so a pixel-only
   * commit (no structural mirror edit) still invalidates them. Both the
   * dedicated bumper and the general `markDirty()` must advance it.
   */
  it('markDirty() and bumpPaintTick() both advance paintTick', () => {
    useSessionStore.getState().newDocument(64, 64, 'Thumb');
    const t0 = useSessionStore.getState().paintTick;
    useSessionStore.getState().markDirty();
    const t1 = useSessionStore.getState().paintTick;
    useSessionStore.getState().bumpPaintTick();
    const t2 = useSessionStore.getState().paintTick;
    expect(t1).toBe(t0 + 1);
    expect(t2).toBe(t0 + 2);
  });

  it('swaps and resets foreground / background colours (Photoshop X/D)', () => {
    const s0 = useSessionStore.getState();
    expect(s0.backgroundHex).toBe('#ffffff');
    s0.setForegroundHex('#112233');
    s0.setBackgroundHex('#aabbcc');
    useSessionStore.getState().swapForegroundBackground();
    const swapped = useSessionStore.getState();
    expect(swapped.foregroundHex).toBe('#aabbcc');
    expect(swapped.backgroundHex).toBe('#112233');
    useSessionStore.getState().resetDefaultColors();
    const d = useSessionStore.getState();
    expect(d.foregroundHex).toBe('#000000');
    expect(d.backgroundHex).toBe('#ffffff');
  });

  it('rejects malformed colour hexes', () => {
    useSessionStore.getState().setForegroundHex('#00cae3');
    useSessionStore.getState().setBackgroundHex('#ffffff');
    useSessionStore.getState().setForegroundHex('not-a-color');
    useSessionStore.getState().setBackgroundHex('#fff');
    const s = useSessionStore.getState();
    expect(s.foregroundHex).toBe('#00cae3');
    expect(s.backgroundHex).toBe('#ffffff');
  });

  it('toggles rulers/grid/guides/snap and stores per-tab guides', () => {
    const st = useSessionStore.getState();
    expect(st.rulersVisible).toBe(false);
    expect(st.gridVisible).toBe(false);
    expect(st.snapEnabled).toBe(true);
    st.toggleRulers();
    st.toggleGrid();
    st.toggleSnap();
    st.addGuide('v', 120);
    st.addGuide('h', 40);
    const s = useSessionStore.getState();
    expect(s.rulersVisible).toBe(true);
    expect(s.gridVisible).toBe(true);
    expect(s.snapEnabled).toBe(false);
    expect(s.guides).toHaveLength(2);
    expect(s.guides[0]!.position).toBe(120);
    s.clearGuides();
    expect(useSessionStore.getState().guides).toHaveLength(0);
  });

  it('locks guides and blocks clear/add when locked', () => {
    const st = useSessionStore.getState();
    st.addGuide('v', 10);
    expect(useSessionStore.getState().guides).toHaveLength(1);
    st.toggleGuidesLocked();
    expect(useSessionStore.getState().guidesLocked).toBe(true);
    st.addGuide('h', 20);
    st.clearGuides();
    expect(useSessionStore.getState().guides).toHaveLength(1);
    st.toggleGuidesLocked();
    st.clearGuides();
    expect(useSessionStore.getState().guides).toHaveLength(0);
  });

  it('tracks pointer doc for status bar', () => {
    useSessionStore.getState().setPointerDoc({ x: 12, y: 34 });
    expect(useSessionStore.getState().pointerDoc).toEqual({ x: 12, y: 34 });
    useSessionStore.getState().setPointerDoc(null);
    expect(useSessionStore.getState().pointerDoc).toBeNull();
  });

  it('toggles Extras without clearing guides', () => {
    useSessionStore.getState().addGuide('v', 5);
    expect(useSessionStore.getState().extrasVisible).toBe(true);
    useSessionStore.getState().toggleExtras();
    expect(useSessionStore.getState().extrasVisible).toBe(false);
    expect(useSessionStore.getState().guides).toHaveLength(1);
    useSessionStore.getState().toggleExtras();
    expect(useSessionStore.getState().extrasVisible).toBe(true);
  });
});

describe('CommandRegistry (C24) — 02 §10.4', () => {
  const noop = () => {};

  it('registers and runs an enabled command', async () => {
    const run = vi.fn();
    registerCommand({
      id: asCommandId('ShowAbout'),
      label: 'About Psyclone',
      menuPath: ['Help'],
      accelerator: null,
      isEnabled: () => true,
      run,
    });
    expect(await runCommand(asCommandId('ShowAbout'))).toBe(true);
    expect(run).toHaveBeenCalledOnce();
  });

  it('does not run a disabled command', async () => {
    const run = vi.fn();
    registerCommand({
      id: asCommandId('SaveDocument'),
      label: 'Save',
      menuPath: ['File'],
      accelerator: 'CommandOrControl+S',
      isEnabled: () => false,
      run,
    });
    expect(await runCommand(asCommandId('SaveDocument'))).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it('returns false for an unknown command rather than throwing', async () => {
    expect(await runCommand(asCommandId('NoSuchCommand'))).toBe(false);
  });

  /** 02 §10.4: "conflicts are detected **at registration**, not on press". */
  it('rejects a duplicate command id at registration', () => {
    const d = {
      id: asCommandId('TogglePerformanceHud'),
      label: 'Performance HUD',
      menuPath: ['View'],
      accelerator: 'CommandOrControl+Alt+P',
      isEnabled: () => true,
      run: noop,
    };
    registerCommand(d);
    expect(() => {
      registerCommand(d);
    }).toThrow(/duplicate command id/);
  });

  it('detects accelerator collisions across the registry', () => {
    registerCommand({
      id: asCommandId('OpenDocument'),
      label: 'Open…',
      menuPath: ['File'],
      accelerator: 'CommandOrControl+O',
      isEnabled: () => true,
      run: noop,
    });
    expect(acceleratorConflicts()).toHaveLength(0);

    registerCommand({
      id: asCommandId('OpenRecent'),
      label: 'Open Recent',
      menuPath: ['File'],
      accelerator: 'CommandOrControl+O',
      isEnabled: () => true,
      run: noop,
    });
    const conflicts = acceleratorConflicts();
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.[0]).toBe('CommandOrControl+O');
    expect(conflicts[0]?.[1]).toHaveLength(2);
  });

  it('enumerates everything registered', () => {
    expect(allCommands()).toHaveLength(0);
    registerCommand({
      id: asCommandId('QuitApp'),
      label: 'Quit',
      menuPath: ['File'],
      accelerator: null,
      isEnabled: () => true,
      run: noop,
    });
    expect(allCommands()).toHaveLength(1);
  });
});

describe('Document mirror structure ops (Action play P6-02)', () => {
  it('removeLayerById drops unlocked layer; refuses locked', () => {
    let doc = newDocumentMirror(16, 16, 'T');
    const bg = doc.activeLayerId!;
    expect(removeLayerById(doc, bg)).toBeNull(); // locked background
    doc = addPixelLayer(doc, 'Free', '#abc');
    const free = doc.activeLayerId!;
    const next = removeLayerById(doc, free);
    expect(next).not.toBeNull();
    expect(next!.layers[free]).toBeUndefined();
  });

  it('duplicateLayerStructure honors fixed dest id (idempotent re-play)', () => {
    let doc = newDocumentMirror(16, 16, 'T');
    doc = addPixelLayer(doc, 'Src', '#111');
    const src = doc.activeLayerId!;
    const d1 = duplicateLayerStructure(doc, src, 'L-fixed-dest');
    expect(d1!.layers['L-fixed-dest']?.name).toMatch(/copy/);
    const d2 = duplicateLayerStructure(d1!, src, 'L-fixed-dest');
    expect(Object.keys(d2!.layers).filter((k) => k === 'L-fixed-dest')).toHaveLength(
      1,
    );
  });

  it('mergeDownLayer folds name and drops upper', () => {
    let doc = newDocumentMirror(16, 16, 'T');
    doc = addPixelLayer(doc, 'Lower', '#111');
    doc = addPixelLayer(doc, 'Upper', '#222');
    const upper = doc.roots[doc.roots.length - 1]!;
    const lower = doc.roots[doc.roots.length - 2]!;
    const next = mergeDownLayer(doc, upper);
    expect(next).not.toBeNull();
    expect(next!.layers[upper]).toBeUndefined();
    expect(next!.layers[lower]?.name).toBe('Lower+Upper');
  });

  it('reorderLayerInRoots swaps adjacent roots', () => {
    let doc = newDocumentMirror(16, 16, 'T');
    doc = addPixelLayer(doc, 'A', '#111');
    doc = addPixelLayer(doc, 'B', '#222');
    const a = doc.roots[doc.roots.length - 2]!;
    const b = doc.roots[doc.roots.length - 1]!;
    const next = reorderLayerInRoots(doc, a, true);
    expect(next).not.toBeNull();
    const ia = next!.roots.indexOf(a);
    const ib = next!.roots.indexOf(b);
    expect(ia).toBeGreaterThan(ib);
  });

  it('store removeLayer works for non-active ids', () => {
    let doc = newDocumentMirror(16, 16, 'T');
    doc = addPixelLayer(doc, 'A', '#111');
    doc = addPixelLayer(doc, 'B', '#222');
    const a = doc.roots[doc.roots.length - 2]!;
    const b = doc.roots[doc.roots.length - 1]!;
    useSessionStore.getState().openDocument(doc);
    useSessionStore.getState().setActiveLayer(b);
    useSessionStore.getState().setSelectedLayerIds([a, b]);
    expect(useSessionStore.getState().removeLayer(a)).toBe(a);
    expect(useSessionStore.getState().document.layers[a]).toBeUndefined();
    expect(useSessionStore.getState().document.layers[b]).toBeTruthy();
    expect(useSessionStore.getState().selectedLayerIds).not.toContain(a);
  });
});
