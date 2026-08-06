/**
 * `AppShell` — component **C12** (`03` §4), Phase 0 form.
 *
 * Spec: [`02-UI-UX-Specification.md` §2] (region layout), `09` §4 **P0-11**,
 * `09` §5 day 6 ("Mount the `AppShell` and the design-token CSS variables so the window
 * looks like the product rather than a blank page").
 *
 * # What this is, and what it is not
 *
 * This is the **proving vertical slice** of `09` §4 Phase 0 exit criterion 3:
 *
 * > "`pnpm dev` launches a window with a native OS menu bar, and a React component
 * > displays the string returned by `psyclone-core::version()` having crossed
 * > renderer → worker → wasm and back."
 *
 * It is **not** the app. There is no dock, no panel host, no options bar, no viewport —
 * `09` §4 Phase 0's scope-out list says "Any panel other than an empty shell", and
 * `02` §3's dock model is Phase 1 work with ~120 tests of its own (`10` §7.3).
 *
 * # Spine Rule 2 in practice
 *
 * React owns zero pixels here. The `CoreHandle` is not in state, not in a context, and
 * not in a ref — it lives in `coreConnection.ts`'s module scope. What React holds is
 * four strings, and it subscribes to each one with its own selector (ADR-016), so a
 * change to `coreStatus` does not re-render the row that shows the protocol version.
 */

import { useEffect } from 'react';

import {
  selectCoreBanner,
  selectCoreError,
  selectCoreProtocol,
  selectCoreStatus,
  selectCoreTopology,
  selectCrossOriginIsolated,
  selectPerfHudOpen,
  useSessionStore,
} from '@psyclone/ui-state';

import { PerfHudHost } from '../perf/PerfHudHost.js';
import { connectCore, disconnectCore, onCoreReloaded } from './coreConnection.js';

/** Boot the core once, on mount. */
function useCoreBoot(): void {
  const setCoreReady = useSessionStore((s) => s.setCoreReady);
  const setCoreFailed = useSessionStore((s) => s.setCoreFailed);
  const setCrossOriginIsolated = useSessionStore((s) => s.setCrossOriginIsolated);

  useEffect(() => {
    let cancelled = false;

    // Spine C6 / 09 §4 Phase 0 exit criterion 11: feature-detect, never assume, and log
    // which threading mode was selected.
    const isolated =
      (globalThis as unknown as { crossOriginIsolated?: boolean }).crossOriginIsolated === true;
    setCrossOriginIsolated(isolated);
    console.info(
      `[psyclone] crossOriginIsolated: ${isolated} — threading mode: ` +
        `${isolated ? 'shared (SharedArrayBuffer available)' : 'message-passing (Spine C6 degradation)'}`,
    );

    let unsubscribeReload: (() => void) | null = null;

    connectCore()
      .then((info) => {
        if (cancelled) return;
        setCoreReady({
          banner: info.banner,
          protocol: info.protocol,
          topology: info.topology,
        });

        // P0-26 / `09` §4's demo script item 7: "Edit `crates/psyclone-core/src/lib.rs`
        // to return a different version string. Show it live in the About box
        // **without the window reloading**." That is this subscription — the new banner
        // arrives as a string through the same store, so React re-renders one row and
        // the tree is never remounted (`03` §13.1).
        unsubscribeReload = onCoreReloaded((report) => {
          if (report.banner === null) {
            setCoreFailed('the core was reloaded but did not answer with a banner');
            return;
          }
          setCoreReady({
            banner: report.banner,
            protocol: info.protocol,
            topology: info.topology,
          });
        });
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setCoreFailed(String(cause));
      });

    return () => {
      cancelled = true;
      unsubscribeReload?.();
      void disconnectCore();
    };
  }, [setCoreReady, setCoreFailed, setCrossOriginIsolated]);
}

/** `03` §14.2's perf HUD toggle — `Ctrl/⌘+Alt+P` (`09` §4 Phase 0 exit criterion 10). */
function usePerfHudShortcut(): void {
  const togglePerfHud = useSessionStore((s) => s.togglePerfHud);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.altKey && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        togglePerfHud();
      }
    };
    globalThis.addEventListener('keydown', onKey);
    return () => {
      globalThis.removeEventListener('keydown', onKey);
    };
  }, [togglePerfHud]);
}

/** One labelled row of the status block. */
function StatusRow({
  label,
  value,
  testId,
}: {
  readonly label: string;
  readonly value: string;
  readonly testId: string;
}) {
  return (
    <div className="psy-status-row">
      <span className="psy-status-label">{label}</span>
      <span className="psy-status-value" data-testid={testId}>
        {value}
      </span>
    </div>
  );
}

/**
 * The Phase 0 app shell.
 *
 * Every `useSessionStore` call below takes a **selector** (ADR-016). A whole-store
 * subscription here would be invisible today, with seven pieces of state, and fatal in
 * Phase 2 with a document mirror in the same store — which is exactly why `03` R6 rates
 * "React leaking into the hot path" high/high.
 */
export function AppShell() {
  useCoreBoot();
  usePerfHudShortcut();

  const status = useSessionStore(selectCoreStatus);
  const banner = useSessionStore(selectCoreBanner);
  const protocol = useSessionStore(selectCoreProtocol);
  const topology = useSessionStore(selectCoreTopology);
  const error = useSessionStore(selectCoreError);
  const isolated = useSessionStore(selectCrossOriginIsolated);
  const perfHudOpen = useSessionStore(selectPerfHudOpen);

  return (
    <div className="psy-app" data-core-status={status}>
      <header className="psy-titlebar">
        <span className="psy-wordmark">Psyclone</span>
        <span className="psy-phase">Phase 0 — foundations</span>
      </header>

      <main className="psy-canvas-region">
        <section className="psy-slice-card" aria-labelledby="psy-slice-heading">
          <h1 id="psy-slice-heading" className="psy-slice-heading">
            Rust core, reached from React
          </h1>
          <p className="psy-slice-note">
            The line below was produced by <code>psyclone-core::version_banner()</code> and crossed
            renderer → worker → wasm → worker → renderer.
          </p>

          {status === 'ready' ? (
            <output className="psy-banner" data-testid="core-banner">
              {banner}
            </output>
          ) : status === 'failed' ? (
            <output className="psy-banner psy-banner-error" data-testid="core-banner">
              core unavailable
            </output>
          ) : (
            <output className="psy-banner psy-banner-pending" data-testid="core-banner">
              booting core…
            </output>
          )}

          <div className="psy-status">
            <StatusRow label="status" value={status} testId="core-status" />
            <StatusRow label="protocol" value={protocol || '—'} testId="core-protocol" />
            <StatusRow label="topology" value={topology} testId="core-topology" />
            <StatusRow
              label="crossOriginIsolated"
              value={String(isolated)}
              testId="core-isolated"
            />
          </div>

          {error !== null && (
            <pre className="psy-error" data-testid="core-error">
              {error}
            </pre>
          )}
        </section>
      </main>

      {/* 09 §4 Phase 0 exit criterion 10 / P0-31. `PerfHudHost` renders one empty div
          and mounts an imperative canvas HUD into it — 03 §14.2: "The HUD is an overlay
          canvas, not a React tree — it is a per-frame path and Spine Rule 2 applies to
          it too." Nothing below this line re-renders while the HUD is running. */}
      <PerfHudHost />

      <footer className="psy-statusbar">
        <span>Perf HUD: {perfHudOpen ? 'open' : 'closed'} (Ctrl/⌘+Alt+P)</span>
      </footer>
    </div>
  );
}
