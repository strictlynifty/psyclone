/**
 * Multi-document tabs — **P2-36** depth + paint-host swap via `.psy` cache.
 */

import type { ReactNode } from 'react';

import {
  selectActiveTabId,
  selectTabs,
  useSessionStore,
} from '@psyclone/ui-state';

import { t as tr } from '../i18n/index.js';
import {
  dropTabPaint,
  storeTabPaint,
  takeTabPaint,
} from '../viewport/tabPaintCache.js';

async function presentActiveCanvas(): Promise<void> {
  const d = useSessionStore.getState().document;
  const v = useSessionStore.getState().view;
  const canvas = document.querySelector<HTMLCanvasElement>(
    '[data-testid="document-canvas"]',
  );
  if (!canvas) return;
  const { coreFlattenToCanvas, isCorePaintAvailable } = await import(
    '../viewport/corePaint.js'
  );
  if (!isCorePaintAvailable()) return;
  await coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY, {
    preferDirty: false,
  });
}

/**
 * Leave the current tab: export paint host into the tab paint cache.
 */
export async function stashActiveTabPaint(): Promise<void> {
  const active = useSessionStore.getState().activeTabId;
  if (!active) return;
  const { coreExportPsy, isCorePaintAvailable } = await import(
    '../viewport/corePaint.js'
  );
  if (!isCorePaintAvailable()) return;
  const psy = await coreExportPsy();
  if (psy && psy.byteLength >= 8) {
    storeTabPaint(active, psy);
  }
}

/**
 * Enter a tab: import cached paint if present; else reset blank workspace.
 * Reconciles mirror roots with host layer ids (preserves names/blends on match).
 * Never used on Undo — only tab restore / duplicate.
 */
export async function restoreTabPaint(tabId: string): Promise<void> {
  const {
    coreImportPsy,
    coreSyncNewDocument,
    isCorePaintAvailable,
  } = await import('../viewport/corePaint.js');
  if (!isCorePaintAvailable()) return;
  const cached = takeTabPaint(tabId);
  if (cached && cached.byteLength >= 8) {
    const info = await coreImportPsy(cached);
    if (info) {
      const { reconcileMirrorWithHost } = await import(
        '../viewport/reconcileMirrorHost.js'
      );
      useSessionStore.setState((s) => {
        const tab = s.tabs.find((t) => t.id === tabId);
        if (!tab) return s;
        const nextDoc = reconcileMirrorWithHost(tab.document, {
          width: info.width,
          height: info.height,
          layerIds: info.layerIds,
        });
        if (nextDoc === tab.document) return s;
        const tabs = s.tabs.map((t) =>
          t.id === tabId ? { ...t, document: nextDoc } : t,
        );
        return {
          tabs,
          document: nextDoc,
          selectedLayerIds: nextDoc.activeLayerId
            ? [nextDoc.activeLayerId]
            : [],
        };
      });
      return;
    }
  }
  // No cache: blank paint host matching tab dimensions.
  const d = useSessionStore.getState().document;
  const bg = d.activeLayerId ?? d.roots[0] ?? 'bg';
  await coreSyncNewDocument(d.documentId ?? tabId, d.width, d.height, bg);
}

export async function switchDocumentTab(nextTabId: string): Promise<void> {
  const active = useSessionStore.getState().activeTabId;
  if (!nextTabId || nextTabId === active) return;
  await stashActiveTabPaint();
  useSessionStore.getState().setActiveTab(nextTabId);
  await restoreTabPaint(nextTabId);
  await presentActiveCanvas();
  useSessionStore
    .getState()
    .setStatusMessage(
      `Document: ${useSessionStore.getState().document.title}`,
    );
}

export function DocumentTabs(): ReactNode {
  const tabs = useSessionStore(selectTabs);
  const active = useSessionStore(selectActiveTabId);
  const closeActiveDocument = useSessionStore((s) => s.closeActiveDocument);
  const newDocument = useSessionStore((s) => s.newDocument);

  return (
    <div className="psy-doc-tabs" data-testid="document-tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === active}
          className={t.id === active ? 'psy-doc-tab psy-doc-tab-active' : 'psy-doc-tab'}
          data-testid={`doc-tab-${t.id}`}
          onClick={() => {
            void switchDocumentTab(t.id);
          }}
        >
          {t.document.title}
          {t.document.dirty ? ' •' : ''}
        </button>
      ))}
      <button
        type="button"
        className="psy-doc-tab psy-doc-tab-action"
        title={tr('tabs.new')}
        aria-label={tr('tabs.new')}
        data-testid="doc-tab-new"
        onClick={() => {
          void (async () => {
            await stashActiveTabPaint();
            newDocument();
            const id = useSessionStore.getState().activeTabId;
            const d = useSessionStore.getState().document;
            if (id) {
              const { coreSyncNewDocument, isCorePaintAvailable } = await import(
                '../viewport/corePaint.js'
              );
              if (isCorePaintAvailable()) {
                const bg = d.activeLayerId ?? d.roots[0] ?? 'bg';
                await coreSyncNewDocument(
                  d.documentId ?? id,
                  d.width,
                  d.height,
                  bg,
                );
              }
              await presentActiveCanvas();
            }
            useSessionStore
              .getState()
              .setStatusMessage(`Created ${d.title} (${d.width}×${d.height})`);
          })();
        }}
      >
        +
      </button>
      <button
        type="button"
        className="psy-doc-tab psy-doc-tab-action"
        title={tr('tabs.close')}
        aria-label={tr('tabs.close')}
        data-testid="doc-tab-close"
        onClick={() => {
          void (async () => {
            const closing = useSessionStore.getState().activeTabId;
            if (closing) dropTabPaint(closing);
            closeActiveDocument();
            const next = useSessionStore.getState().activeTabId;
            if (next) {
              await restoreTabPaint(next);
              await presentActiveCanvas();
            }
          })();
        }}
      >
        ×
      </button>
    </div>
  );
}
