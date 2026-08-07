/**
 * `AppShell` — **P2-01**, `02` §2 fixed two-column model (MVP-0).
 *
 * Phase 0 vertical slice (core banner) remains in the status bar / about strip.
 * Canvas region hosts ViewportHost; right dock is PanelHost.
 */

import { useEffect, type ReactNode } from 'react';

import {
  selectCoreBanner,
  selectCoreError,
  selectCoreProtocol,
  selectCoreStatus,
  selectCoreTopology,
  selectCrossOriginIsolated,
  selectDocument,
  selectOptionsBarVisible,
  selectPerfHudOpen,
  selectRightDockPx,
  selectView,
  useSessionStore,
} from '@psyclone/ui-state';

import { LayersPanel } from '../panels/layers/LayersPanel.js';
import { PerfHudHost } from '../perf/PerfHudHost.js';
import { ViewportHost } from '../viewport/ViewportHost.js';
import { connectCore, disconnectCore, onCoreReloaded } from './coreConnection.js';
import { OptionsBar } from './OptionsBar.js';
import { PanelHost } from './PanelHost.js';
import type { PanelDescriptor } from './panelContract.js';
import { Toolbar } from './Toolbar.js';

function useCoreBoot(): void {
  const setCoreReady = useSessionStore((s) => s.setCoreReady);
  const setCoreFailed = useSessionStore((s) => s.setCoreFailed);
  const setCrossOriginIsolated = useSessionStore((s) => s.setCrossOriginIsolated);

  useEffect(() => {
    let cancelled = false;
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

function PlaceholderPanel({ title }: { readonly title: string }): ReactNode {
  return (
    <div className="psy-panel-placeholder" data-testid={`panel-placeholder-${title}`}>
      {title}
    </div>
  );
}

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
  const optionsBarVisible = useSessionStore(selectOptionsBarVisible);
  const rightDockPx = useSessionStore(selectRightDockPx);
  const doc = useSessionStore(selectDocument);
  const view = useSessionStore(selectView);

  const panels: PanelDescriptor[] = [
    { id: 'layers', title: 'Layers', render: () => <LayersPanel /> },
    { id: 'properties', title: 'Properties', render: () => <PlaceholderPanel title="Properties" /> },
    { id: 'history', title: 'History', render: () => <PlaceholderPanel title="History" /> },
    { id: 'color', title: 'Color', render: () => <PlaceholderPanel title="Color" /> },
  ];

  return (
    <div className="psy-app" data-core-status={status} data-testid="app-shell">
      <header className="psy-titlebar">
        <span className="psy-wordmark">Psyclone</span>
        <span className="psy-phase">Phase 2 — editing MVP</span>
        <span className="psy-doc-title" data-testid="doc-title">
          {doc.title}
        </span>
      </header>

      {optionsBarVisible ? <OptionsBar /> : null}

      <div className="psy-body">
        <Toolbar />
        <main className="psy-canvas-region" data-testid="canvas-region">
          <div className="psy-viewport-wrap">
            <ViewportHost width={640} height={400} transferToOffscreen={false} />
            <div className="psy-core-chip" aria-live="polite">
              <span data-testid="core-status">{status}</span>
              <output className="psy-banner-inline" data-testid="core-banner">
                {status === 'ready'
                  ? banner
                  : status === 'failed'
                    ? 'core unavailable'
                    : 'booting core…'}
              </output>
              <span data-testid="core-protocol">{protocol || '—'}</span>
              <span data-testid="core-topology">{topology}</span>
              <span data-testid="core-isolated">{String(isolated)}</span>
              <span data-testid="view-zoom">{Math.round(view.zoom * 100)}%</span>
            </div>
            {error !== null && (
              <pre className="psy-error" data-testid="core-error">
                {error}
              </pre>
            )}
          </div>
        </main>
        <PanelHost panels={panels} initialActive="layers" widthPx={rightDockPx} />
      </div>

      <PerfHudHost />

      <footer className="psy-statusbar">
        <span data-testid="status-zoom">{Math.round(view.zoom * 100)}%</span>
        <span>
          {doc.width}×{doc.height}
        </span>
        <span>Perf HUD: {perfHudOpen ? 'open' : 'closed'} (Ctrl/⌘+Alt+P)</span>
      </footer>
    </div>
  );
}