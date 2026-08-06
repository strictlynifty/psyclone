/**
 * `AppShell` component tests.
 *
 * Spec: **ADR-018** (Vitest + React Testing Library), [`10-Testing-Strategy.md` §7.2] —
 * "RTL for components with **behaviour**".
 *
 * `10` §7.1 is equally clear about what *not* to test: "presentational components with
 * no logic, colour tokens, `className` assertions, whether a `<div>` renders. They cost
 * real maintenance and catch defects a human notices in one second." So these assert
 * the three behaviours the shell actually owns: the boot lifecycle, the failure path,
 * and the HUD shortcut.
 *
 * The core connection is mocked here **on purpose**, and it is the one place in the
 * suite where that is correct: this file is testing React's reaction to the three
 * outcomes, not the boundary. The boundary is tested against a real WASM build in
 * `packages/core-bindings/test` (`10` §8).
 */

import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetSessionStore, useSessionStore } from '@psyclone/ui-state';

const connectCore = vi.hoisted(() => vi.fn());
const disconnectCore = vi.hoisted(() => vi.fn(() => Promise.resolve()));
/**
 * P0-26. `AppShell` subscribes to `WorkerHost.reloadCore()` so the banner refreshes
 * without a window reload (`09` §4's demo script, item 7). The mock captures the
 * listener so a test can fire a reload and assert what React does with it.
 */
const reloadListeners = vi.hoisted(() => [] as ((r: unknown) => void)[]);
const onCoreReloaded = vi.hoisted(() =>
  vi.fn((listener: (r: unknown) => void) => {
    reloadListeners.push(listener);
    return () => {
      const i = reloadListeners.indexOf(listener);
      if (i >= 0) reloadListeners.splice(i, 1);
    };
  }),
);

vi.mock('../src/app/coreConnection.js', () => ({
  connectCore,
  disconnectCore,
  coreHandle: () => null,
  onCoreReloaded,
  reloadCore: vi.fn(),
  coreGeneration: () => 0,
}));

// Imported after the mock is registered.
const { AppShell } = await import('../src/app/AppShell.js');

beforeEach(() => {
  resetSessionStore();
  connectCore.mockReset();
  disconnectCore.mockClear();
  onCoreReloaded.mockClear();
  reloadListeners.length = 0;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AppShell — 09 §4 Phase 0 exit criterion 3', () => {
  it('shows the Rust banner once the core is connected', async () => {
    connectCore.mockResolvedValue({
      banner: 'core 0.1.0 (wasm32-unknown-unknown)',
      protocol: '0.1',
      topology: 'worker',
      coreVersion: '0.1.0',
      target: 'wasm32-unknown-unknown',
    });

    render(<AppShell />);

    // Booting first — the shell never claims a version it has not received.
    expect(screen.getByTestId('core-banner').textContent).toContain('booting core');

    await waitFor(() => {
      expect(screen.getByTestId('core-banner').textContent).toContain(
        'core 0.1.0 (wasm32-unknown-unknown)',
      );
    });
    expect(screen.getByTestId('core-status').textContent).toContain('ready');
    // The string must have crossed a worker, not been read on the main thread.
    expect(screen.getByTestId('core-topology').textContent).toContain('worker');
  });

  it('surfaces a boot failure instead of hanging on "booting"', async () => {
    connectCore.mockRejectedValue(new Error('wasm artifact missing'));

    render(<AppShell />);

    await waitFor(() => {
      expect(screen.getByTestId('core-status').textContent).toContain('failed');
    });
    expect(screen.getByTestId('core-error').textContent).toContain('wasm artifact missing');
    expect(screen.getByTestId('core-banner').textContent).toContain('core unavailable');
  });

  it('reports the threading mode it detected (Spine C6)', async () => {
    connectCore.mockResolvedValue({
      banner: 'core 0.1.0 (x)',
      protocol: '0.1',
      topology: 'direct',
      coreVersion: '0.1.0',
      target: 'x',
    });

    render(<AppShell />);
    await waitFor(() => {
      // jsdom is not cross-origin isolated, which is the honest answer here.
      expect(screen.getByTestId('core-isolated').textContent).toContain('false');
    });
  });

  it('toggles the perf HUD on Ctrl+Alt+P', async () => {
    connectCore.mockResolvedValue({
      banner: 'core 0.1.0 (x)',
      protocol: '0.1',
      topology: 'direct',
      coreVersion: '0.1.0',
      target: 'x',
    });
    render(<AppShell />);

    expect(useSessionStore.getState().perfHudOpen).toBe(false);
    globalThis.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, altKey: true }),
    );
    await waitFor(() => {
      expect(useSessionStore.getState().perfHudOpen).toBe(true);
    });
  });

  it('tears the core down on unmount', async () => {
    connectCore.mockResolvedValue({
      banner: 'core 0.1.0 (x)',
      protocol: '0.1',
      topology: 'direct',
      coreVersion: '0.1.0',
      target: 'x',
    });
    const { unmount } = render(<AppShell />);
    await waitFor(() => {
      expect(screen.getByTestId('core-status').textContent).toContain('ready');
    });
    unmount();
    expect(disconnectCore).toHaveBeenCalled();
  });
});

describe('AppShell — P0-26, the banner survives a core swap', () => {
  const connected = {
    banner: 'core 0.1.0 (wasm32-unknown-unknown)',
    protocol: '0.1',
    topology: 'worker' as const,
    coreVersion: '0.1.0',
    target: 'wasm32-unknown-unknown',
  };

  it('shows the new banner without remounting the tree', async () => {
    // `09` §4's demo script item 7: "Edit crates/psyclone-core/src/lib.rs to return a
    // different version string. Show it live in the About box **without the window
    // reloading**." The DOM-node identity check is the "without reloading" half — a
    // remount would replace the node and lose every piece of session state the
    // developer had set up.
    connectCore.mockResolvedValue(connected);
    render(<AppShell />);

    await waitFor(() => {
      expect(screen.getByTestId('core-status').textContent).toContain('ready');
    });
    const nodeBefore = screen.getByTestId('core-banner');
    expect(onCoreReloaded).toHaveBeenCalledTimes(1);

    reloadListeners[0]?.({
      mode: 'reload-and-reopen',
      generation: 1,
      preserved: false,
      banner: 'core 0.2.0 (wasm32-unknown-unknown)',
    });

    await waitFor(() => {
      expect(screen.getByTestId('core-banner').textContent).toContain('core 0.2.0');
    });
    expect(screen.getByTestId('core-banner')).toBe(nodeBefore);
    expect(screen.getByTestId('core-status').textContent).toContain('ready');
    expect(disconnectCore).not.toHaveBeenCalled();
  });

  it('reports a reload that came back without a banner rather than showing a stale one', async () => {
    connectCore.mockResolvedValue(connected);
    render(<AppShell />);
    await waitFor(() => {
      expect(screen.getByTestId('core-status').textContent).toContain('ready');
    });

    reloadListeners[0]?.({
      mode: 'reload-and-reopen',
      generation: 1,
      preserved: false,
      banner: null,
    });

    await waitFor(() => {
      expect(screen.getByTestId('core-status').textContent).toContain('failed');
    });
    // A stale banner after a failed swap is the worst outcome: it says the core is
    // fine, and the next call proves it is not.
    expect(screen.getByTestId('core-banner').textContent).toContain('core unavailable');
  });

  it('unsubscribes on unmount', async () => {
    connectCore.mockResolvedValue(connected);
    const { unmount } = render(<AppShell />);
    await waitFor(() => {
      expect(screen.getByTestId('core-status').textContent).toContain('ready');
    });
    expect(reloadListeners).toHaveLength(1);
    unmount();
    expect(reloadListeners).toHaveLength(0);
  });
});
