/**
 * `AppShell` — **P2-01**, `02` §2 fixed two-column model (MVP-0).
 *
 * Canvas shows document preview; tabs + File/Layer commands are interactive.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import {
  selectActiveToolId,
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
  selectStatusMessage,
  selectView,
  useSessionStore,
  zoomAt,
} from '@psyclone/ui-state';

import { registerShellFileCommands } from '../commands/file/registerAll.js';
import { LayersPanel } from '../panels/layers/LayersPanel.js';
import { PerfHudHost } from '../perf/PerfHudHost.js';
import { paintDocumentPreview } from '../viewport/canvasPreview.js';
import {
  clearSurfaces,
  compositeToCanvas,
  ensureLayerSurface,
  getLayerSurface,
} from '../viewport/paintSurface.js';
import { startPresentSession, stopPresentSession } from '../viewport/presentSession.js';
import { ViewportHost, type ViewportGeometry } from '../viewport/ViewportHost.js';
import { usePaintTool } from '../viewport/usePaintTool.js';
import { connectCore, disconnectCore, onCoreReloaded } from './coreConnection.js';
import { DocumentTabs } from './DocumentTabs.js';
import { OptionsBar } from './OptionsBar.js';
import { PanelHost } from './PanelHost.js';
import type { PanelDescriptor } from './panelContract.js';
import { Toolbar } from './Toolbar.js';

/** Public web / shell phase label — phases 0–6 structural work is landed. */
const PHASE_LABEL = 'Phase 6 · preview';

function hexToRgba(hex: string | undefined): [number, number, number, number] {
  const h = (hex ?? '#888888').replace('#', '');
  if (h.length !== 6) return [136, 136, 136, 255];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

/** Prefer paint surfaces when any layer has real pixels; else solid preview. */
function repaintDocumentCanvas(
  canvas: HTMLCanvasElement,
  doc: ReturnType<typeof useSessionStore.getState>['document'],
): void {
  if (doc.width <= 0 || doc.height <= 0) {
    paintDocumentPreview(canvas, doc);
    return;
  }
  let hasPaint = false;
  for (const id of doc.roots) {
    if (getLayerSurface(id)) {
      hasPaint = true;
      break;
    }
  }
  if (!hasPaint) {
    // Seed layer surfaces so brush + preview share one composite path.
    for (const id of doc.roots) {
      const layer = doc.layers[id];
      if (!layer) continue;
      const isBg = id === doc.roots[0];
      const rgba = hexToRgba(layer.previewColor);
      ensureLayerSurface(
        id,
        doc.width,
        doc.height,
        isBg ? [rgba[0], rgba[1], rgba[2], 255] : undefined,
      );
    }
  }
  const visible = doc.roots.filter((id) => doc.layers[id]?.visible);
  const zoom = useSessionStore.getState().view.zoom;
  compositeToCanvas(canvas, visible, doc.width, doc.height, zoom);
}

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
      // Shortcuts for shell testing
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        useSessionStore.getState().newDocument();
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        useSessionStore.getState().addLayer();
      }
    };
    globalThis.addEventListener('keydown', onKey);
    return () => {
      globalThis.removeEventListener('keydown', onKey);
    };
  }, [togglePerfHud]);
}

function useRegisterCommands(): void {
  useEffect(() => {
    registerShellFileCommands();
  }, []);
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
  useRegisterCommands();
  usePaintTool();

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
  const tool = useSessionStore(selectActiveToolId);
  const statusMessage = useSessionStore(selectStatusMessage);
  const newDocument = useSessionStore((s) => s.newDocument);
  const addLayer = useSessionStore((s) => s.addLayer);
  const setActiveTool = useSessionStore((s) => s.setActiveTool);
  const setView = useSessionStore((s) => s.setView);

  const viewportWrapRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 640, height: 400 });

  // Fill the canvas region — fixed 720×480 left most of the shell empty and
  // stacked content below the fold on short viewports.
  useEffect(() => {
    const el = viewportWrapRef.current;
    if (!el) return;
    const apply = (w: number, h: number): void => {
      const width = Math.max(64, Math.floor(w));
      const height = Math.max(64, Math.floor(h));
      setViewportSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height },
      );
    };
    apply(el.clientWidth, el.clientHeight);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      apply(width, height);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
    };
  }, []);

  // GPU present session (WebGL2/WebGPU ladder) for frame stats + composite path.
  useEffect(() => {
    startPresentSession();
    return () => {
      stopPresentSession();
    };
  }, []);

  const onSurfaceReady = useCallback(
    (surface: OffscreenCanvas | HTMLCanvasElement, _geo: ViewportGeometry) => {
      if (surface instanceof HTMLCanvasElement) {
        repaintDocumentCanvas(surface, useSessionStore.getState().document);
      }
    },
    [],
  );

  // Drop paint surfaces when the active document identity changes (new/open/tab).
  // Not on every layer add — that would wipe strokes mid-session.
  const docIdentity = doc.documentId ?? `${doc.title}|${doc.width}x${doc.height}`;
  const prevIdentity = useRef(docIdentity);
  useEffect(() => {
    if (prevIdentity.current !== docIdentity) {
      clearSurfaces();
      prevIdentity.current = docIdentity;
    }
  }, [docIdentity]);

  // Repaint when document/view/viewport size changes
  useEffect(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (canvas) repaintDocumentCanvas(canvas, doc);
  }, [doc, view, doc.revision, doc.activeLayerId, viewportSize.width, viewportSize.height, docIdentity]);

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
        <span className="psy-phase">{PHASE_LABEL}</span>
        <span className="psy-doc-title" data-testid="doc-title">
          {doc.title}
          {doc.dirty ? ' •' : ''}
        </span>
        <div className="psy-titlebar-actions">
          <button
            type="button"
            data-testid="btn-new"
            onClick={() => {
              newDocument();
            }}
          >
            New
          </button>
          <button
            type="button"
            data-testid="btn-add-layer"
            onClick={() => {
              addLayer();
            }}
          >
            + Layer
          </button>
          <button
            type="button"
            data-testid="btn-open"
            onClick={() => {
              void import('../commands/file/registerAll.js').then(() => {
                // trigger same as menu open via file input
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = '.psd,.psb,.png,.jpg,.jpeg';
                input.onchange = async () => {
                  const file = input.files?.[0];
                  if (!file) return;
                  const { openBySignature } = await import('../commands/file/open.js');
                  const { mirrorFromPsdIngest } = await import('@psyclone/ui-state');
                  const buf = new Uint8Array(await file.arrayBuffer());
                  const result = openBySignature(buf);
                  if (result.format === 'psd' && result.psd) {
                    const names: string[] = [];
                    const walk = (nodes: typeof result.psd.roots): void => {
                      for (const n of nodes) {
                        names.push(n.name);
                        if (n.kind === 'group') walk(n.children);
                      }
                    };
                    walk(result.psd.roots);
                    useSessionStore.getState().openDocument(
                      mirrorFromPsdIngest({
                        title: file.name,
                        width: result.psd.width,
                        height: result.psd.height,
                        layerNames: names.length ? names : ['Background'],
                      }),
                    );
                  } else if (result.format === 'png') {
                    const bmp = await createImageBitmap(new Blob([buf], { type: 'image/png' }));
                    useSessionStore.getState().openDocument(
                      mirrorFromPsdIngest({
                        title: file.name,
                        width: bmp.width,
                        height: bmp.height,
                        layerNames: ['Background'],
                      }),
                    );
                    bmp.close();
                  } else {
                    useSessionStore
                      .getState()
                      .setStatusMessage(result.error ?? 'Open failed');
                  }
                };
                input.click();
              });
            }}
          >
            Open…
          </button>
        </div>
      </header>

      <DocumentTabs />

      {optionsBarVisible ? <OptionsBar /> : null}

      <div className="psy-body">
        <Toolbar />
        <main className="psy-canvas-region" data-testid="canvas-region">
          <div className="psy-viewport-wrap" ref={viewportWrapRef}>
            <ViewportHost
              width={viewportSize.width}
              height={viewportSize.height}
              transferToOffscreen={false}
              onSurfaceReady={onSurfaceReady}
              className="psy-document-canvas"
              data-testid="document-canvas"
            />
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
              <span data-testid="active-tool">{tool}</span>
            </div>
            {error !== null && (
              <pre className="psy-error" data-testid="core-error">
                {error}
              </pre>
            )}
          </div>
          <div className="psy-tool-hint">
            <strong>New</strong> · <strong>Open…</strong> · <strong>+ Layer</strong> · tools on
            the left · paint with Brush on the canvas.
            <button
              type="button"
              onClick={() => {
                setActiveTool('brush');
              }}
            >
              Brush
            </button>
          </div>
        </main>
        <PanelHost panels={panels} initialActive="layers" widthPx={rightDockPx} />
      </div>

      <PerfHudHost />

      <footer className="psy-statusbar">
        <span className="psy-scrubby" data-testid="status-zoom">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => {
              setView(zoomAt(view, 1 / 1.25, doc.width / 2, doc.height / 2));
            }}
          >
            −
          </button>
          <span>{Math.round(view.zoom * 100)}%</span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => {
              setView(zoomAt(view, 1.25, doc.width / 2, doc.height / 2));
            }}
          >
            +
          </button>
          <button
            type="button"
            aria-label="Reset zoom"
            onClick={() => {
              setView({ ...view, zoom: 1, panX: 0, panY: 0 });
            }}
          >
            100%
          </button>
        </span>
        <span>
          {doc.width}×{doc.height}
        </span>
        <span data-testid="status-message">{statusMessage}</span>
        <span>Perf HUD: {perfHudOpen ? 'open' : 'closed'} (Ctrl/⌘+Alt+P)</span>
      </footer>
    </div>
  );
}