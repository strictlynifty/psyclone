/**
 * `AppShell` — **P2-01**, `02` §2 fixed two-column model (MVP-0).
 *
 * Canvas shows document preview; tabs + File/Layer commands are interactive.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  asCommandId,
  runCommand,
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
  selectPointerDoc,
  selectSelection,
  selectStatusMessage,
  selectView,
  useSessionStore,
  zoomAt,
} from '@psyclone/ui-state';

import { registerShellFileCommands } from '../commands/file/registerAll.js';
import { useAcceleratorDispatcher } from '../keymap/useAcceleratorDispatcher.js';
import { MenuBar } from './MenuBar.js';
import { isElectronShell } from './shellEnv.js';
import {
  ChannelsPanel,
  type ChannelRow,
} from '../panels/channels/ChannelsPanel.js';
import {
  canDeleteChannel,
  canSplitChannels,
  deleteChannel,
  pickMergeLayerIds,
  pickMergeTabIds,
} from '../panels/channels/channelOps.js';
import { LayersPanel } from '../panels/layers/LayersPanel.js';
import { SmartFiltersPanel } from '../panels/filters/SmartFiltersPanel.js';
import { useMagneticLassoTool } from '../viewport/useMagneticLassoTool.js';
import { useQuickSelectTool } from '../viewport/useQuickSelectTool.js';
import { useBackgroundEraserTool } from '../viewport/useBackgroundEraserTool.js';
import { useMagicEraserTool } from '../viewport/useMagicEraserTool.js';
import { ColourRangeDialog } from '../dialogs/ColourRangeDialog.js';
import { useShapeTool } from '../viewport/useShapeTool.js';
import { LayerStyleDialog } from '../panels/style/LayerStyleDialog.js';
import {
  MissingFontsDialog,
  type MissingFontEntry,
} from '../dialogs/MissingFonts.js';
import { RecoveryOfferDialog } from '../history/RecoveryOfferDialog.js';
import { buildRecoveryOffer, type RecoveryOffer } from '../history/recoveryOffer.js';
import { PropertiesPanel } from '../panels/properties/PropertiesPanel.js';
import { VariablesDialogHost } from '../variables/VariablesDialogHost.js';
import { BatchDialog } from '../dialogs/Batch.js';
import { ImageProcessorDialog } from '../dialogs/ImageProcessor.js';
import { CommandPalette } from '../commands/CommandPalette.js';
import { PerfHudHost } from '../perf/PerfHudHost.js';
import { paintDocumentPreview } from '../viewport/canvasPreview.js';
import {
  coreDefinePaintPattern,
  coreDocumentHasPixels,
  coreEnsureLayer,
  coreFlattenToCanvas,
  coreSeedDemoDocument,
  coreSetPaintLayerStyle,
  coreSetGlobalLight,
  coreSyncNewDocument,
  isCorePaintAvailable,
} from '../viewport/corePaint.js';
import {
  clearSurfaces,
  compositeToCanvas,
  ensureLayerSurface,
  getLayerSurface,
} from '../viewport/paintSurface.js';
import { startPresentSession, stopPresentSession } from '../viewport/presentSession.js';
import { ViewportHost, type ViewportGeometry } from '../viewport/ViewportHost.js';
import { ProxyViewBadge } from '../viewport/ProxyViewBadge.js';
import { RulersOverlay } from '../viewport/RulersOverlay.js';
import { GridGuidesOverlay } from '../viewport/GridGuidesOverlay.js';
import { createHudSources } from '../perf/hud/hudSources.js';
import {
  getProxySession,
  requestProxyFullResolution,
  setProxyBudgetBytes,
  setProxyPinnedBytes,
  subscribeProxySession,
} from '../services/proxySession.js';
import { estimatePinnedAtZoom } from '../services/proxyView.js';
import type { ProxySessionSnapshot } from '../services/proxySession.js';
import { registerSelectCommands } from '../commands/select/index.js';
import logoMark from '../assets/icons/logo.png';
import { HistoryPanel } from '../panels/history/HistoryPanel.js';
import { HistogramPanel } from '../panels/histogram/HistogramPanel.js';
import { PreferencesPanel } from '../panels/preferences/PreferencesPanel.js';
import { ColorSwatchesPanel } from '../panels/color/ColorSwatchesPanel.js';
import { PatternsPanel } from '../panels/patterns/PatternsPanel.js';
import { CloneSourcePanel } from '../panels/clonesource/CloneSourcePanel.js';
import { ActionsPanel } from '../panels/actions/ActionsPanel.js';
import {
  clearActionSteps,
  deleteAction,
  exportActionJson,
  getActionSets,
  getCurrentActionNames,
  importActionJson,
  isActionsRecording,
  newBlankAction,
  playNamedAction,
  recordActionStep,
  setActionPlayHandler,
  setCurrentAction,
  toggleActionStep,
  toggleActionsRecording,
} from '../panels/actions/actionsSession.js';
import { CompsPanel } from '../panels/comps/CompsPanel.js';
import {
  applyComp,
  compsLastApplied,
  deleteComp,
  listComps,
  newComp,
  setCompCaptureFlags,
  updateComp,
} from '../panels/comps/compsSession.js';
import { ArtboardsPanel } from '../panels/artboards/ArtboardsPanel.js';
import {
  activeArtboardId,
  deleteArtboard,
  getArtboards,
  listArtboards,
  newArtboard,
  renameArtboard,
  setActiveArtboard,
  setArtboardBackground,
  setPreventAutoNest,
} from '../panels/artboards/artboardsSession.js';
import {
  ArtboardsOverlay,
  notifyArtboardsOverlay,
} from '../viewport/ArtboardsOverlay.js';
import { t } from '../i18n/index.js';
import { a11yLabelsFromI18n } from '../a11y/index.js';
import { FilterGalleryDialog } from '../dialogs/FilterGallery.js';
import type { FilterGalleryItem } from '../dialogs/FilterGallery.js';
import { LiquifyWorkspace, type LiquifyTool } from '../modal/liquify/Liquify.js';
import {
  beginLiquifySession,
  endLiquifySession,
  getLiquifySession,
  liquifyDabAtDoc,
  liquifyReconstructAll,
  setLiquifyDensity,
  setLiquifyPressure,
  setLiquifySize,
  setLiquifyTool,
  takeLiquifyMesh,
} from '../modal/liquify/liquifySession.js';
import {
  BlurGalleryWorkspace,
  blurGalleryToPaintFilter,
  type BlurGalleryKind,
} from '../modal/blurgallery/BlurGallery.js';
import { FilterParamDialog } from '../dialogs/FilterParamDialog.js';
import {
  BitmapDialog,
  IndexedColorDialog,
} from '../dialogs/IndexedColorDialog.js';
import {
  AddNoiseDialog,
  BlackAndWhiteDialog,
  BrightnessContrastDialog,
  ChannelMixerDialog,
  ColorBalanceDialog,
  CurvesDialog,
  CustomFilterDialog,
  ExposureDialog,
  GradientMapDialog,
  HueSaturationDialog,
  LevelsDialog,
  MotionBlurDialog,
  OffsetFilterDialog,
  PhotoFilterDialog,
  ReplaceColorDialog,
  SelectiveColorDialog,
  ShadowsHighlightsDialog,
  SmartSharpenDialog,
  SurfaceBlurDialog,
  UnsharpMaskDialog,
  VibranceDialog,
} from '../dialogs/AdjustDialogs.js';
import {
  PathsPanel,
  type PathListItem,
} from '../panels/paths/PathsPanel.js';
import { TypePanel } from '../panels/type/TypePanel.js';
import { useBucketTool } from '../viewport/useBucketTool.js';
import { useCloneStampTool } from '../viewport/useCloneStampTool.js';
import { useSpotHealTool } from '../viewport/useSpotHealTool.js';
import { useHealTool } from '../viewport/useHealTool.js';
import { usePatchTool } from '../viewport/usePatchTool.js';
import { useRedEyeTool } from '../viewport/useRedEyeTool.js';
import { useEyedropperTool } from '../viewport/useEyedropperTool.js';
import { useColorSamplerTool } from '../viewport/useColorSamplerTool.js';
import { useGradientTool } from '../viewport/useGradientTool.js';
import { useLassoTool } from '../viewport/useLassoTool.js';
import { useMagicWandTool } from '../viewport/useMagicWandTool.js';
import { useMarchingAnts } from '../viewport/useMarchingAnts.js';
import { useMarqueeTool } from '../viewport/useMarqueeTool.js';
import { usePaintTool } from '../viewport/usePaintTool.js';
import { useFreeTransformTool } from '../viewport/useFreeTransform.js';
import { useMoveTool } from '../viewport/useMoveTool.js';
import { useGuideInteraction } from '../viewport/GuideInteraction.js';
import { usePointerDocStatus } from '../viewport/usePointerDocStatus.js';
import { useToolKeyboard } from './useToolKeyboard.js';
import { useSpaceHand } from './useSpaceHand.js';
import { InfoPanel } from '../panels/info/InfoPanel.js';
import { NavigatorPanel } from '../panels/navigator/NavigatorPanel.js';
import { useCropTool } from '../viewport/useCropTool.js';
import { usePathSelectTool } from '../viewport/usePathSelectTool.js';
import { usePenTool } from '../viewport/usePenTool.js';
import { useTypeTool } from '../viewport/useTypeTool.js';
import { useSmudgeTool } from '../viewport/useSmudgeTool.js';
import { useViewTools } from '../viewport/useViewTools.js';
import { connectCore, disconnectCore, onCoreReloaded } from './coreConnection.js';
import { DocumentTabs } from './DocumentTabs.js';
import { OptionsBar } from './OptionsBar.js';
import {
  DOCK_CHANGED_EVENT,
  ensureDockPanels,
  loadDockModel,
  persistDockModel,
  type DockModel,
} from './docking/DockModel.js';
import { PanelHost } from './PanelHost.js';
import type { PanelDescriptor } from './panelContract.js';
import { Toolbar } from './Toolbar.js';
import {
  defaultChannelRows,
  nextAlphaChannelName,
  nextSpotChannelName,
  channelIdForName,
  restoreAllChannelVisibility,
  soloChannelVisibility,
  statusChannelComposite,
  statusChannelIsolated,
  statusLoadChannelSelection,
  statusNewAlpha,
  statusNewSpot,
} from '../tools/type/textWarp.js';
import {
  setPresentChannelIsolateFromKind,
  setPresentChannelVisibility,
  writeChannelPresentGlobals,
} from '../viewport/channelPresent.js';
import { useTransformSelectionTool } from '../viewport/useTransformSelection.js';

/** Public web / shell phase label — phases 0–6 structural work is landed. */
const PHASE_LABEL = 'Early preview';

function hexToRgba(hex: string | undefined): [number, number, number, number] {
  const h = (hex ?? '#888888').replace('#', '');
  if (h.length !== 6) return [136, 136, 136, 255];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

/**
 * Full document re-composite from core (or local surfaces).
 * Expensive — only for pixel changes, not pan/zoom.
 */
function repaintDocumentCanvas(
  canvas: HTMLCanvasElement,
  doc: ReturnType<typeof useSessionStore.getState>['document'],
): void {
  if (doc.width <= 0 || doc.height <= 0) {
    paintDocumentPreview(canvas, doc);
    return;
  }
  const view = useSessionStore.getState().view;
  if (coreDocumentHasPixels()) {
    void coreFlattenToCanvas(
      canvas,
      doc.width,
      doc.height,
      view.zoom,
      view.panX,
      view.panY,
    ).finally(() => {
      // Attempt finished — cache is warm on success; on failure allow one later retry.
      coldViewFillInFlight = false;
    });
    return;
  }
  repaintLocalSurfaces(canvas, doc, view.zoom, view.panX, view.panY);
  coldViewFillInFlight = false;
}

/**
 * At most one cold-cache FlattenRgba while pan/zoom ticks.
 * Held for the duration of that single async flatten so continuous pan cannot
 * re-open the multi-minute Hand backlog.
 */
let coldViewFillInFlight = false;

/** Pan/zoom only — blit cached FlattenRgba; never re-query core per tick. */
function blitViewOnly(
  canvas: HTMLCanvasElement,
  doc: ReturnType<typeof useSessionStore.getState>['document'],
): void {
  if (doc.width <= 0 || doc.height <= 0) return;
  const view = useSessionStore.getState().view;
  void import('../viewport/viewPresent.js').then((m) => {
    if (
      m.blitDocCacheToViewport(
        canvas,
        doc.width,
        doc.height,
        view.zoom,
        view.panX,
        view.panY,
      )
    ) {
      coldViewFillInFlight = false;
      return;
    }
    // Cold cache: one flatten only (boot / after clearDocCache). Never per pan tick.
    if (coldViewFillInFlight) return;
    coldViewFillInFlight = true;
    repaintDocumentCanvas(canvas, doc);
  });
}

function repaintLocalSurfaces(
  canvas: HTMLCanvasElement,
  doc: ReturnType<typeof useSessionStore.getState>['document'],
  zoom: number,
  panX = 0,
  panY = 0,
): void {
  let hasPaint = false;
  for (const id of doc.roots) {
    if (getLayerSurface(id)) {
      hasPaint = true;
      break;
    }
  }
  if (!hasPaint) {
    // Pre-core boot only: fill paper on bottom layer. Never solid-fill upper
    // layers (solid Sky was the “whole canvas blue” composite ghost).
    for (let i = 0; i < doc.roots.length; i++) {
      const id = doc.roots[i]!;
      const layer = doc.layers[id];
      if (!layer) continue;
      if (i === 0) {
        const rgba = hexToRgba(layer.previewColor);
        ensureLayerSurface(id, doc.width, doc.height, [
          rgba[0],
          rgba[1],
          rgba[2],
          255,
        ]);
      } else {
        ensureLayerSurface(id, doc.width, doc.height);
      }
    }
  }
  const visible = doc.roots.filter((id) => doc.layers[id]?.visible);
  compositeToCanvas(canvas, visible, doc.width, doc.height, zoom, panX, panY);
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
      .then(async (info) => {
        if (cancelled) return;
        setCoreReady({
          banner: info.banner,
          protocol: info.protocol,
          topology: info.topology,
        });
        // P3-26: checkpoint on tab hide when dirty (web recovery depth).
        void import('../history/crashJournal.js').then(
          ({ installVisibilityCheckpoint }) => {
            void import('../viewport/corePaint.js').then(({ coreExportPsy }) => {
              installVisibilityCheckpoint(
                () => coreExportPsy(),
                () => useSessionStore.getState().document.revision,
              );
            });
          },
        );
        // Exit #9 / P3-26: offer recovery dialog when dirty journal exists.
        try {
          const {
            loadJournal,
            journalNeedsRecovery,
            journalSummary,
            loadCheckpointPsy,
            scanElectronRecovery,
          } = await import('../history/crashJournal.js');
          const j = loadJournal();
          const localDirty = journalNeedsRecovery(j);
          const sum = journalSummary(j);
          const psy = loadCheckpointPsy();
          const hasCkpt = Boolean(psy && psy.byteLength > 0);
          const electron = await scanElectronRecovery();
          const offer = buildRecoveryOffer(j, psy, electron.needsRecovery);
          if (offer.kind === 'offer') {
            // Broadcast for AppShell dialog (module event — no Zustand pixels).
            (
              globalThis as unknown as { __psyRecoveryOffer?: RecoveryOffer }
            ).__psyRecoveryOffer = offer;
            window.dispatchEvent(new CustomEvent('psy-recovery-offer'));
            useSessionStore.getState().setStatusMessage(
              `Recovery available` +
                (localDirty
                  ? ` · journal ${sum.commits} commit(s)` +
                    (sum.lastLabel ? ` last “${sum.lastLabel}”` : '') +
                    (hasCkpt ? ' · checkpoint ready' : ' · no .psy checkpoint')
                  : '') +
                (electron.needsRecovery > 0
                  ? ` · Electron ${electron.needsRecovery} dirty`
                  : '') +
                ' — dialog open or File ▸ Recover',
            );
          }
        } catch {
          /* journal optional */
        }
        // Seed demo tiles. Wait for flatten before "ready" so the first basemap is real.
        const d = useSessionStore.getState().document;
        if (d.documentId === 'demo' && d.roots.length >= 1) {
          useSessionStore.getState().setStatusMessage('Seeding demo document…');
          const bg = d.roots[0]!;
          const sky = d.roots.find((id) => d.layers[id]?.name === 'Sky') ?? null;
          const paint =
            d.roots.find((id) => d.layers[id]?.name === 'Layer 1') ??
            d.roots[d.roots.length - 1] ??
            null;
          // Drop local ghost surfaces from pre-core boot.
          clearSurfaces();
          const ok = await coreSeedDemoDocument(
            d.documentId,
            d.width,
            d.height,
            bg,
            sky,
            paint && paint !== bg && paint !== sky ? paint : null,
          );
          if (!cancelled && ok) {
            const canvas = document.querySelector<HTMLCanvasElement>(
              '[data-testid="document-canvas"]',
            );
            if (canvas) {
              await coreFlattenToCanvas(
                canvas,
                d.width,
                d.height,
                useSessionStore.getState().view.zoom,
              );
            }
            useSessionStore
              .getState()
              .setStatusMessage(
                'Ready · paint on “Layer 1” (top). Hide Sky to see Background underpaint.',
              );
          } else if (!cancelled) {
            useSessionStore
              .getState()
              .setStatusMessage('Demo seed failed — try File › New');
          }
        }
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
        void runCommand(asCommandId('file.new'));
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        void runCommand(asCommandId('layer.new'));
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        void runCommand(asCommandId('select.all'));
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        void runCommand(asCommandId('select.deselect'));
      }
      // ⌘J = Layer via Copy (falls through to duplicate with no selection);
      // ⇧⌘J = Layer via Cut.
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        void runCommand(
          asCommandId(e.shiftKey ? 'layer.viaCut' : 'layer.viaCopy'),
        );
      }
      if (e.altKey && e.key === 'Backspace') {
        e.preventDefault();
        void runCommand(asCommandId('edit.fillForeground'));
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Backspace') {
        e.preventDefault();
        void runCommand(asCommandId('edit.fillBackground'));
      }
      // Photoshop X / D — skip when typing in form controls.
      const t = e.target as HTMLElement | null;
      const typing =
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.isContentEditable);
      if (typing) return;
      // Clipboard (host pixel clipboard — not system OS clipboard).
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        void runCommand(asCommandId('edit.copy'));
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        void runCommand(asCommandId('edit.copyMerged'));
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        void runCommand(asCommandId('edit.paste'));
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        void runCommand(asCommandId('edit.cut'));
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key.toLowerCase() === 'x') {
          e.preventDefault();
          void runCommand(asCommandId('edit.swapColors'));
        }
        if (e.key.toLowerCase() === 'd') {
          e.preventDefault();
          void runCommand(asCommandId('edit.defaultColors'));
        }
      }
      // Alt+[ / Alt+] — select previous / next layer (bottom-first roots).
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === '[') {
        e.preventDefault();
        void runCommand(asCommandId('layer.selectPrevious'));
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === ']') {
        e.preventDefault();
        void runCommand(asCommandId('layer.selectNext'));
      }
      // ⌘R / ⌘; / ⌘' / ⇧⌘; — View rulers / guides / grid / snap (`02` §6.4).
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        void runCommand(asCommandId('view.rulers'));
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === ';') {
        e.preventDefault();
        void runCommand(asCommandId('view.guides'));
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === ';') {
        e.preventDefault();
        void runCommand(asCommandId('view.snap'));
      }
      if ((e.ctrlKey || e.metaKey) && e.altKey && e.key === ';') {
        e.preventDefault();
        void runCommand(asCommandId('view.lockGuides'));
      }
      // ⌘H — Extras (hide selection edges / guides / grid chrome).
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        void runCommand(asCommandId('view.extras'));
      }
      if (e.key === 'F8') {
        e.preventDefault();
        void runCommand(asCommandId('window.info'));
      }
      if (e.key === 'F7') {
        e.preventDefault();
        void runCommand(asCommandId('window.layers'));
      }
      if (e.altKey && e.key === 'F10') {
        e.preventDefault();
        void runCommand(asCommandId('window.history'));
      }
      // Tab — toggle options bar (panels stay; lightweight “hide chrome”).
      if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const st = useSessionStore.getState();
        const next = !st.optionsBarVisible;
        st.setOptionsBarVisible(next);
        st.setStatusMessage(next ? 'Options bar shown' : 'Options bar hidden');
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === "'" || e.code === 'Quote')) {
        e.preventDefault();
        void runCommand(asCommandId('view.grid'));
      }
      // Command palette — `02` maps Ctrl/⌘+P (Shift+P also accepted to avoid print habits).
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'p' &&
        !e.altKey
      ) {
        e.preventDefault();
        void runCommand(asCommandId('edit.commandPalette'));
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        void runCommand(asCommandId('edit.undo'));
      }
      if (
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z') ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y')
      ) {
        e.preventDefault();
        void runCommand(asCommandId('edit.redo'));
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
    const syncBounds = async (): Promise<void> => {
      const { coreSelectionBounds, coreSetSelectionRect, isCorePaintAvailable } =
        await import('../viewport/corePaint.js');
      if (!isCorePaintAvailable()) return;
      const b = await coreSelectionBounds();
      if (b?.has && b.bounds) {
        useSessionStore.getState().setSelection(b.bounds);
      } else {
        useSessionStore.getState().setSelection(null);
      }
      void coreSetSelectionRect;
    };
    registerSelectCommands({
      selectAll: () => {
        const d = useSessionStore.getState().document;
        if (d.width < 1 || d.height < 1) return;
        useSessionStore.getState().setSelection({
          x: 0,
          y: 0,
          width: d.width,
          height: d.height,
        });
        void import('../viewport/corePaint.js').then(
          ({ coreSetSelectionRect, isCorePaintAvailable }) => {
            if (isCorePaintAvailable()) {
              // coreSetSelectionRect records selectRect; also pin selectAll label.
              void coreSetSelectionRect(0, 0, d.width, d.height, 'new', {
                record: false,
              }).then(() => {
                void import('../panels/actions/actionsSession.js').then(
                  ({ isActionsRecording, recordActionStep }) => {
                    if (isActionsRecording()) {
                      recordActionStep('selectAll', 'Select All', {
                        width: d.width,
                        height: d.height,
                      });
                    }
                  },
                );
              });
            } else {
              void import('../panels/actions/actionsSession.js').then(
                ({ isActionsRecording, recordActionStep }) => {
                  if (isActionsRecording()) {
                    recordActionStep('selectAll', 'Select All', {
                      width: d.width,
                      height: d.height,
                    });
                  }
                },
              );
            }
          },
        );
        useSessionStore
          .getState()
          .setStatusMessage(`Select All ${d.width}×${d.height}`);
      },
      deselect: () => {
        useSessionStore.getState().setSelection(null);
        void import('../viewport/corePaint.js').then(
          ({ coreClearSelection, isCorePaintAvailable }) => {
            if (isCorePaintAvailable()) {
              void coreClearSelection(); // auto-records deselect
            } else {
              void import('../panels/actions/actionsSession.js').then(
                ({ isActionsRecording, recordActionStep }) => {
                  if (isActionsRecording()) {
                    recordActionStep('deselect', 'Deselect', {});
                  }
                },
              );
            }
          },
        );
        useSessionStore.getState().setStatusMessage('Deselect');
      },
      reselect: () => {
        const last = useSessionStore.getState().lastSelection;
        if (!last) {
          useSessionStore.getState().setStatusMessage('Nothing to reselect');
          return;
        }
        useSessionStore.getState().setSelection(last);
        void import('../viewport/corePaint.js').then(
          ({ coreSetSelectionRect, isCorePaintAvailable }) => {
            if (isCorePaintAvailable()) {
              void coreSetSelectionRect(last.x, last.y, last.width, last.height);
            }
          },
        );
        useSessionStore.getState().setStatusMessage('Reselect');
      },
      inverse: () => {
        void import('../viewport/corePaint.js').then(
          async ({ coreModifySelection, isCorePaintAvailable }) => {
            if (!isCorePaintAvailable()) return;
            const ok = await coreModifySelection('invert', 0);
            if (ok) {
              await syncBounds();
              useSessionStore.getState().setStatusMessage('Inverse selection (mask)');
            }
          },
        );
      },
      expand: (px) => {
        void import('../viewport/corePaint.js').then(
          async ({ coreModifySelection, isCorePaintAvailable }) => {
            if (!isCorePaintAvailable()) return;
            const { getAtCanvasBounds } = await import(
              '../viewport/selectionModify.js'
            );
            const bounds = getAtCanvasBounds();
            const ok = await coreModifySelection('expand', px, bounds);
            if (ok) {
              await syncBounds();
              useSessionStore
                .getState()
                .setStatusMessage(
                  `Expand ${px}px${bounds ? '' : ' · open (no canvas edge)'}`,
                );
            }
          },
        );
      },
      contract: (px) => {
        void import('../viewport/corePaint.js').then(
          async ({ coreModifySelection, isCorePaintAvailable }) => {
            if (!isCorePaintAvailable()) return;
            const { getAtCanvasBounds } = await import(
              '../viewport/selectionModify.js'
            );
            const bounds = getAtCanvasBounds();
            const ok = await coreModifySelection('contract', px, bounds);
            if (ok) {
              await syncBounds();
              useSessionStore
                .getState()
                .setStatusMessage(
                  `Contract ${px}px${bounds ? '' : ' · open (no canvas edge)'}`,
                );
            }
          },
        );
      },
      feather: (px) => {
        void import('../viewport/corePaint.js').then(
          async ({ coreModifySelection, isCorePaintAvailable }) => {
            if (!isCorePaintAvailable()) return;
            const ok = await coreModifySelection('feather', px);
            if (ok) {
              await syncBounds();
              useSessionStore.getState().setStatusMessage(`Feather ${px}px (soft mask)`);
            }
          },
        );
      },
      grow: (fuzz) => {
        void import('../viewport/corePaint.js').then(
          async ({ coreModifySelection, isCorePaintAvailable }) => {
            if (!isCorePaintAvailable()) return;
            const ok = await coreModifySelection('grow', fuzz);
            if (ok) {
              await syncBounds();
              useSessionStore
                .getState()
                .setStatusMessage(`Grow (contiguous colour · fuzz ${fuzz})`);
            }
          },
        );
      },
      border: (px) => {
        void import('../viewport/corePaint.js').then(
          async ({ coreModifySelection, isCorePaintAvailable }) => {
            if (!isCorePaintAvailable()) return;
            const ok = await coreModifySelection('border', px);
            if (ok) {
              await syncBounds();
              useSessionStore.getState().setStatusMessage(`Border ${px}px`);
            }
          },
        );
      },
      smooth: (px) => {
        void import('../viewport/corePaint.js').then(
          async ({ coreModifySelection, isCorePaintAvailable }) => {
            if (!isCorePaintAvailable()) return;
            const ok = await coreModifySelection('smooth', px);
            if (ok) {
              await syncBounds();
              useSessionStore
                .getState()
                .setStatusMessage(`Smooth (majority) ${px}px`);
            }
          },
        );
      },
      loadLayerTransparency: () => {
        const id = useSessionStore.getState().document.activeLayerId;
        if (!id) return;
        void import('../viewport/corePaint.js').then(
          async ({ coreSelectTransparency, isCorePaintAvailable }) => {
            if (!isCorePaintAvailable()) return;
            const ok = await coreSelectTransparency(id);
            if (ok) {
              await syncBounds();
              useSessionStore.getState().setStatusMessage('Loaded layer transparency');
            }
          },
        );
      },
      colourRangeFromFg: () => {
        // Open dialog with live grayscale preview (P3-21 chrome).
        const d = useSessionStore.getState().document;
        void import('../color/colorRangeSession.js').then((sess) => {
          if (!sess.getPrimarySampleXy()) {
            sess.setPrimarySampleXy(d.width / 2, d.height / 2);
          }
        });
        // Use store flag so register-once effect can still open later mounts.
        (
          globalThis as unknown as { __psyOpenColourRange?: () => void }
        ).__psyOpenColourRange?.();
      },
      colourRangePreset: (preset: string) => {
        const id = useSessionStore.getState().document.activeLayerId;
        if (!id) return;
        void import('../color/colorRangeSession.js').then((sess) => {
          void import('../tools/type/selectAmount.js').then(
            ({ promptSelectAmount }) => {
              const fuzz = promptSelectAmount(
                `Color Range “${preset}” fuzziness`,
                sess.getColourRangeFuzz(),
                { min: 0, max: 200, integer: true },
              );
              if (fuzz == null) return;
              sess.setColourRangeFuzz(fuzz);
              const invert = sess.getColourRangeInvert();
              void import('../viewport/corePaint.js').then(
                async ({ coreColourRange, isCorePaintAvailable }) => {
                  if (!isCorePaintAvailable()) return;
                  const ok = await coreColourRange(id, 0, 0, 0, fuzz, {
                    preset,
                    invert,
                  });
                  if (ok) {
                    await syncBounds();
                    useSessionStore
                      .getState()
                      .setStatusMessage(
                        `Color Range preset “${preset}” fuzz ${fuzz}` +
                          (invert ? ' invert' : ''),
                      );
                  }
                },
              );
            },
          );
        });
      },
      colourRangeAddFgSample: () => {
        void import('../color/colourRangePresets.js').then(({ hexToRgbTriple }) => {
          void import('../color/colorRangeSession.js').then((sess) => {
            const st = useSessionStore.getState();
            const rgb = hexToRgbTriple(st.foregroundHex ?? '#000000');
            const ptr = st.pointerDoc;
            const xy: [number, number] | undefined = ptr
              ? [ptr.x, ptr.y]
              : [st.document.width / 2, st.document.height / 2];
            if (!sess.getPrimarySampleXy()) {
              sess.setPrimarySampleXy(xy[0], xy[1]);
            }
            sess.addColourRangeSample(rgb, xy);
            useSessionStore
              .getState()
              .setStatusMessage(
                `Color Range sample +rgb(${rgb[0]},${rgb[1]},${rgb[2]}) @ (${Math.round(xy[0])},${Math.round(xy[1])}) · ${sess.listColourRangeExtras().length} extra(s)`,
              );
          });
        });
      },
      colourRangeClearSamples: () => {
        void import('../color/colorRangeSession.js').then((sess) => {
          sess.clearColourRangeSamples();
          useSessionStore.getState().setStatusMessage('Color Range samples cleared');
        });
      },
      colourRangeToggleInvert: () => {
        void import('../color/colorRangeSession.js').then((sess) => {
          const next = !sess.getColourRangeInvert();
          sess.setColourRangeInvert(next);
          useSessionStore
            .getState()
            .setStatusMessage(
              next ? 'Color Range invert ON' : 'Color Range invert OFF',
            );
        });
      },
      colourRangeToggleLocalized: () => {
        void import('../color/colorRangeSession.js').then((sess) => {
          const next = !sess.getLocalizedEnabled();
          sess.setLocalizedEnabled(next);
          useSessionStore
            .getState()
            .setStatusMessage(
              next
                ? 'Color Range Localized Clusters ON (prompt range on apply)'
                : 'Color Range Localized Clusters OFF',
            );
        });
      },
      similar: (fuzz) => {
        void import('../viewport/corePaint.js').then(
          async ({ coreModifySelection, isCorePaintAvailable }) => {
            if (!isCorePaintAvailable()) return;
            const ok = await coreModifySelection('similar', fuzz);
            if (ok) {
              await syncBounds();
              useSessionStore.getState().setStatusMessage(`Similar (fuzz ${fuzz})`);
            }
          },
        );
      },
    });
  }, []);
}

export function AppShell() {
  // P6-20: restore locale before first chrome paint.
  useEffect(() => {
    void import('../i18n/index.js').then(({ initLocale }) => {
      initLocale();
    });
  }, []);
  useCoreBoot();
  usePerfHudShortcut();
  useRegisterCommands();
  // Bridge registered accelerators (e.g. file.saveAs = CmdOrCtrl+Shift+S) to
  // the browser. Electron binds them through its native menu, so the hook is
  // a no-op there.
  useAcceleratorDispatcher(!isElectronShell());
  usePaintTool();
  useBucketTool();
  useMagicWandTool();
  useGradientTool();
  useLassoTool();
  useCloneStampTool();
  useSpotHealTool();
  useHealTool();
  usePatchTool();
  useRedEyeTool();
  useSmudgeTool();
  useMagneticLassoTool();
  useQuickSelectTool();
  useBackgroundEraserTool();
  useMagicEraserTool();
  useShapeTool();
  useEyedropperTool();
  useColorSamplerTool();
  useViewTools();
  useMoveTool();
  useGuideInteraction();
  usePointerDocStatus();
  useToolKeyboard();
  useSpaceHand();
  useCropTool();
  useFreeTransformTool();
  useTransformSelectionTool();
  useMarqueeTool();
  usePenTool();
  usePathSelectTool();
  useTypeTool();
  useMarchingAnts();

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
  const pointerDoc = useSessionStore(selectPointerDoc);
  const selection = useSessionStore(selectSelection);
  const newDocument = useSessionStore((s) => s.newDocument);
  const addLayer = useSessionStore((s) => s.addLayer);
  const setActiveTool = useSessionStore((s) => s.setActiveTool);
  const setView = useSessionStore((s) => s.setView);

  const viewportWrapRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 640, height: 400 });
  /** P3-07 Layer Style dialog → paint host presets. */
  const [styleOpen, setStyleOpen] = useState(false);
  /** P4-13 Missing fonts (preserve original family; display substitute). */
  const [missingFonts, setMissingFonts] = useState<readonly MissingFontEntry[]>(
    [],
  );
  const [fontReplacements, setFontReplacements] = useState<
    Record<string, string>
  >({});
  /** P3-26 crash recovery offer (exit #9 product half). */
  const [recoveryOffer, setRecoveryOffer] = useState<Extract<
    RecoveryOffer,
    { kind: 'offer' }
  > | null>(null);
  /** P5-08 Proxy View badge (gate 4) — numbers only in React. */
  const [proxySnap, setProxySnap] = useState<ProxySessionSnapshot>(() =>
    getProxySession(),
  );
  /** P6-19 soft-proof status chrome (no pixels). */
  const [proofSnap, setProofSnap] = useState({
    enabled: false,
    gamutWarning: false,
    simulatePaperWhite: false,
  });
  /** P3-20 Filter Gallery dialog. */
  const [filterGalleryOpen, setFilterGalleryOpen] = useState(false);
  /** P6-16 Liquify modal (mesh in session module). */
  const [liquifyOpen, setLiquifyOpen] = useState(false);
  const [liquifyUi, setLiquifyUi] = useState(() => getLiquifySession());
  /** P6-02 Actions panel re-render tick (record/toggle are imperative). */
  const [actionsTick, setActionsTick] = useState(0);
  void actionsTick;
  /** P6-14 Layer Comps panel re-render tick. */
  const [compsTick, setCompsTick] = useState(0);
  void compsTick;
  /** P6-15 Artboards panel re-render tick. */
  const [artboardsTick, setArtboardsTick] = useState(0);
  void artboardsTick;
  /** P6-08 Variables dialog. */
  const [variablesOpen, setVariablesOpen] = useState(false);
  const [variablesTick, setVariablesTick] = useState(0);
  void variablesTick;
  /** `02` command palette. */
  const [paletteOpen, setPaletteOpen] = useState(false);
  /** P6-03 Batch / P6-04 Image Processor. */
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchSource, setBatchSource] = useState('');
  const [batchDest, setBatchDest] = useState('');
  const [batchAction, setBatchAction] = useState('Default');
  const [batchTemplate, setBatchTemplate] = useState('{index}_{base}.png');
  const [batchStatus, setBatchStatus] = useState('');
  const [ipOpen, setIpOpen] = useState(false);
  const [ipSource, setIpSource] = useState('');
  const [ipJpeg, setIpJpeg] = useState(true);
  const [ipQuality, setIpQuality] = useState(10);
  const [ipStatus, setIpStatus] = useState('');
  /** P6-17 Blur Gallery. */
  const [blurGalleryOpen, setBlurGalleryOpen] = useState(false);
  const [blurGalleryKind, setBlurGalleryKind] =
    useState<BlurGalleryKind>('field');
  const [blurGalleryRadius, setBlurGalleryRadius] = useState(8);
  /** P3-20 single-param filter dialog (e.g. Gaussian Blur radius). */
  const [filterParam, setFilterParam] = useState<{
    filter: string;
    title: string;
    paramLabel: string;
    initial: number;
    min: number;
    max: number;
    step: number;
  } | null>(null);
  /** P6-13 Indexed Color / Bitmap dialogs. */
  const [indexedOpen, setIndexedOpen] = useState(false);
  const [bitmapOpen, setBitmapOpen] = useState(false);
  /** P3-19 multi-control adjustments. */
  const [adjustKind, setAdjustKind] = useState<
    | 'levels'
    | 'curves'
    | 'brightnessContrast'
    | 'exposure'
    | 'hueSaturation'
    | 'shadowsHighlights'
    | 'colorBalance'
    | 'smartSharpen'
    | 'replaceColor'
    | 'photoFilter'
    | 'vibrance'
    | 'blackAndWhite'
    | 'channelMixer'
    | 'selectiveColor'
    | 'surfaceBlur'
    | 'motionBlur'
    | 'unsharpMask'
    | 'offsetFilter'
    | 'gradientMap'
    | 'customFilter'
    | 'addNoise'
    | null
  >(null);
  /** P3-24 Channels panel structure (no pixels in React). */
  const [channels, setChannels] = useState<ChannelRow[]>(() =>
    defaultChannelRows().map((c) => ({ ...c })),
  );
  const [activeChannelId, setActiveChannelId] = useState<string | null>('rgb');
  /** P3-21 Colour Range dialog. */
  const [colourRangeOpen, setColourRangeOpen] = useState(false);
  useEffect(() => {
    const g = globalThis as unknown as { __psyOpenColourRange?: () => void };
    g.__psyOpenColourRange = () => {
      setColourRangeOpen(true);
    };
    return () => {
      delete g.__psyOpenColourRange;
    };
  }, []);
  /** P3-14 Paths panel (structure until path engine is paint-host wired). */
  const [paths, setPaths] = useState<PathListItem[]>([]);
  const [activePathId, setActivePathId] = useState<string | null>(null);
  const [pathStashAReady, setPathStashAReady] = useState(false);

  /** P3-25 dock model + float chrome (session + local + live workspace apply). */
  const [dock, setDock] = useState<DockModel>(() => loadDockModel());
  const onDockChange = useCallback((next: DockModel) => {
    setDock(next);
    persistDockModel(next);
  }, []);

  // Workspace commands write storage + dispatch; keep React dock in sync.
  useEffect(() => {
    const onDockEvt = (ev: Event): void => {
      const detail = (ev as CustomEvent<DockModel>).detail;
      if (detail && Array.isArray(detail.panels)) {
        setDock(detail);
      }
    };
    window.addEventListener(DOCK_CHANGED_EVENT, onDockEvt);
    return () => window.removeEventListener(DOCK_CHANGED_EVENT, onDockEvt);
  }, []);

  const syncChannelPresent = useCallback(
    (rows: ChannelRow[], activeId: string | null) => {
      const active = rows.find((c) => c.id === activeId);
      if (active) {
        setPresentChannelIsolateFromKind(active.kind);
      } else {
        setPresentChannelIsolateFromKind('composite');
      }
      setPresentChannelVisibility(rows);
      writeChannelPresentGlobals();
      // Force re-present so channel isolate is visible.
      const canvas = document.querySelector<HTMLCanvasElement>(
        '[data-testid="document-canvas"]',
      );
      const d = useSessionStore.getState().document;
      if (canvas && d.width > 0) {
        void coreFlattenToCanvas(
          canvas,
          d.width,
          d.height,
          useSessionStore.getState().view.zoom,
          useSessionStore.getState().view.panX,
          useSessionStore.getState().view.panY,
          { preferDirty: false },
        );
      }
    },
    [],
  );

  // Save Selection: append one row. Open PSD: full rebuild from core list.
  useEffect(() => {
    const onExtra = (ev: Event): void => {
      const d = (ev as CustomEvent<{
        id: string;
        name: string;
        kind: 'alpha' | 'spot';
        action?: string;
      }>).detail;
      if (!d?.id || !d.name) return;
      // Open path uses psy:channels-from-core; ignore per-id open noise.
      if (d.action === 'open') return;
      setChannels((prev) => {
        if (prev.some((c) => c.id === d.id)) return prev;
        return [
          ...prev,
          {
            id: d.id,
            name: d.name,
            kind: d.kind === 'spot' ? 'spot' : 'alpha',
            visible: false,
            solidity: d.kind === 'spot' ? 100 : undefined,
            colorRgb: d.kind === 'spot' ? ([255, 0, 255] as const) : undefined,
          },
        ];
      });
      setActiveChannelId(d.id);
    };
    const onFromCore = (): void => {
      void import('../viewport/corePaint.js').then(
        async ({ coreExtraChannelList, isCorePaintAvailable }) => {
          if (!isCorePaintAvailable()) {
            setChannels(defaultChannelRows().map((c) => ({ ...c })));
            setActiveChannelId('ch-rgb');
            return;
          }
          const { buildChannelRowsWithExtras } = await import(
            '../panels/channels/channelOps.js'
          );
          const list = await coreExtraChannelList();
          const rows = buildChannelRowsWithExtras(list);
          setChannels(rows);
          setActiveChannelId('ch-rgb');
          syncChannelPresent(rows, 'ch-rgb');
        },
      );
    };
    window.addEventListener('psy:extra-channel', onExtra);
    window.addEventListener('psy:channels-from-core', onFromCore);
    return () => {
      window.removeEventListener('psy:extra-channel', onExtra);
      window.removeEventListener('psy:channels-from-core', onFromCore);
    };
  }, [syncChannelPresent]);

  // Pen close / path tools → Paths list (structure only).
  useEffect(() => {
    let unsub = (): void => {};
    void import('../viewport/pathEvents.js').then(({ onWorkPathChanged }) => {
      unsub = onWorkPathChanged(({ id, name }) => {
        setPaths([{ id, name, visible: true }]);
        setActivePathId(id);
      });
    });
    return () => {
      unsub();
    };
  }, []);

  // P4-13: missing-font dialog (type commit / Type menu probe).
  useEffect(() => {
    const onMissing = (ev: Event): void => {
      const detail = (ev as CustomEvent<{ families?: string[] }>).detail;
      const families = detail?.families ?? [];
      if (families.length === 0) return;
      void import('../tools/type/missingFontDetect.js').then(
        ({ detectMissingFamilies }) => {
          const entries = detectMissingFamilies(families, fontReplacements);
          if (entries.length === 0) {
            useSessionStore
              .getState()
              .setStatusMessage('Fonts produce ink on this host');
            return;
          }
          setMissingFonts(entries);
        },
      );
    };
    window.addEventListener('psy:missing-fonts', onMissing);
    // Sync replacements for type bake display family.
    (
      globalThis as unknown as { __psyFontReplacements?: Record<string, string> }
    ).__psyFontReplacements = fontReplacements;
    return () => {
      window.removeEventListener('psy:missing-fonts', onMissing);
    };
  }, [fontReplacements]);

  // P5-08: Proxy View — pin budget/pinned from HUD or host estimate; badge non-dismissable.
  useEffect(() => {
    const unsub = subscribeProxySession(() => {
      setProxySnap(getProxySession());
    });
    setProxySnap(getProxySession());
    // Prefer live TileCache from frame ring; fall back to host estimate (Rule 2 numbers).
    const sources = createHudSources(() => 0);
    const tick = (): void => {
      const st = useSessionStore.getState();
      const d = st.document;
      const v = st.view;
      const layerCount = Object.keys(d.layers).length;
      const cache = sources.tileCache();
      const budget =
        cache.wired && cache.budgetBytes > 0
          ? cache.budgetBytes
          : getProxySession().budgetBytes;
      const pinned =
        cache.wired && cache.pinnedBytes > 0
          ? cache.pinnedBytes
          : estimatePinnedAtZoom({
              docW: d.width,
              docH: d.height,
              zoom: v.zoom,
              layerCount,
            });
      setProxyBudgetBytes(budget);
      setProxyPinnedBytes(pinned);
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => {
      unsub();
      window.clearInterval(id);
    };
  }, []);

  // Re-estimate when doc/view dimensions change (zoom out can clear engagement).
  useEffect(() => {
    const layerCount = Object.keys(doc.layers).length;
    const cache = createHudSources(() => 0).tileCache();
    if (!(cache.wired && cache.pinnedBytes > 0)) {
      setProxyPinnedBytes(
        estimatePinnedAtZoom({
          docW: doc.width,
          docH: doc.height,
          zoom: view.zoom,
          layerCount,
        }),
      );
    }
  }, [doc.width, doc.height, doc.layers, view.zoom]);

  // P3-26: recovery dialog when core boot detects dirty journal.
  useEffect(() => {
    const onOffer = (): void => {
      const o = (globalThis as unknown as { __psyRecoveryOffer?: RecoveryOffer })
        .__psyRecoveryOffer;
      if (o && o.kind === 'offer') setRecoveryOffer(o);
    };
    window.addEventListener('psy-recovery-offer', onOffer);
    // Late subscriber: offer may already be stashed.
    onOffer();
    return () => {
      window.removeEventListener('psy-recovery-offer', onOffer);
    };
  }, []);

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

  // Pixel changes / resize → full FlattenRgba into cache.
  useEffect(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (canvas) repaintDocumentCanvas(canvas, doc);
  }, [doc.revision, docIdentity, viewportSize.width, viewportSize.height, doc.width, doc.height]);

  // Pan/zoom only → blit cached composite (Hand tool must stay 60fps).
  useEffect(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (canvas) blitViewOnly(canvas, doc);
  }, [view.zoom, view.panX, view.panY, doc.width, doc.height]);

  // Restore chrome prefs (theme/brightness/scale) + undo depth on shell boot.
  useEffect(() => {
    void import('../prefs/applyChromePrefs.js').then(
      async ({ applyChromePrefs, loadPrefsJson }) => {
        const { PrefsStore, DEFAULT_PREFS } = await import('@psyclone/platform');
        const raw = loadPrefsJson();
        const store = raw
          ? PrefsStore.fromJSON('user', raw)
          : new PrefsStore('user', DEFAULT_PREFS);
        const p = store.get();
        applyChromePrefs(p);
        useSessionStore.getState().setOptionsBarVisible(p.optionsBarVisible);
        useSessionStore.getState().setRightDockPx(p.rightDockPx);
        const { coreSetPaintUndoMax } = await import('../viewport/corePaint.js');
        void coreSetPaintUndoMax(p.historyStates);
      },
    );
    // P5-11 / P6-19: display ICC probe (web = honest unavailable; desktop may inject).
    void import('../color/proofSession.js').then((m) => {
      const g = globalThis as unknown as {
        __psyDisplayProfile?: {
          available?: boolean;
          note?: string;
          byteLen?: number;
        };
      };
      if (g.__psyDisplayProfile) {
        m.setDisplayProfileProbe({
          available: Boolean(g.__psyDisplayProfile.available),
          note:
            g.__psyDisplayProfile.note ??
            'Display profile status from host.',
          byteLen: g.__psyDisplayProfile.byteLen ?? 0,
        });
      } else {
        m.probeDisplayProfileWeb();
      }
    });
  }, []);

  useEffect(() => {
    const open = (): void => setFilterGalleryOpen(true);
    globalThis.addEventListener('psy:open-filter-gallery', open);
    return () =>
      globalThis.removeEventListener('psy:open-filter-gallery', open);
  }, []);

  // P6-02 Actions play — same allow-listed bridge as Automate ▸ Run Script (JSON).
  useEffect(() => {
    let cancelled = false;
    void import('../scripting/uiScriptBridge.js').then(({ createUiScriptHandler }) => {
      if (cancelled) return;
      setActionPlayHandler(createUiScriptHandler());
    });
    return () => {
      cancelled = true;
      setActionPlayHandler(null);
    };
  }, []);

  // P6-16 Liquify modal.
  useEffect(() => {
    const open = (): void => {
      const d = useSessionStore.getState().document;
      beginLiquifySession(d.width, d.height);
      setLiquifyUi(getLiquifySession());
      setLiquifyOpen(true);
    };
    globalThis.addEventListener('psy:open-liquify', open);
    return () => globalThis.removeEventListener('psy:open-liquify', open);
  }, []);

  // P6-17 Blur Gallery.
  useEffect(() => {
    const open = (): void => setBlurGalleryOpen(true);
    globalThis.addEventListener('psy:open-blur-gallery', open);
    return () => globalThis.removeEventListener('psy:open-blur-gallery', open);
  }, []);

  useEffect(() => {
    const open = (ev: Event): void => {
      const d = (ev as CustomEvent).detail as {
        filter: string;
        title: string;
        paramLabel: string;
        initial: number;
        min: number;
        max: number;
        step: number;
      };
      if (d?.filter) setFilterParam(d);
    };
    globalThis.addEventListener('psy:open-filter-param', open);
    return () =>
      globalThis.removeEventListener('psy:open-filter-param', open);
  }, []);

  useEffect(() => {
    const open = (ev: Event): void => {
      const kind = (ev as CustomEvent<{ kind?: string }>).detail?.kind;
      if (
        kind === 'levels' ||
        kind === 'curves' ||
        kind === 'brightnessContrast' ||
        kind === 'exposure' ||
        kind === 'hueSaturation' ||
        kind === 'shadowsHighlights' ||
        kind === 'colorBalance' ||
        kind === 'smartSharpen' ||
        kind === 'replaceColor' ||
        kind === 'photoFilter' ||
        kind === 'vibrance' ||
        kind === 'blackAndWhite' ||
        kind === 'channelMixer' ||
        kind === 'selectiveColor' ||
        kind === 'surfaceBlur' ||
        kind === 'motionBlur' ||
        kind === 'unsharpMask' ||
        kind === 'offsetFilter' ||
        kind === 'gradientMap' ||
        kind === 'customFilter' ||
        kind === 'addNoise'
      ) {
        setAdjustKind(kind);
      }
    };
    globalThis.addEventListener('psy:open-adjust-dialog', open);
    return () =>
      globalThis.removeEventListener('psy:open-adjust-dialog', open);
  }, []);

  // P6-13: Indexed Color / Bitmap mode dialogs.
  useEffect(() => {
    const openIndexed = (): void => setIndexedOpen(true);
    const openBitmap = (): void => setBitmapOpen(true);
    globalThis.addEventListener('psy:open-indexed-dialog', openIndexed);
    globalThis.addEventListener('psy:open-bitmap-dialog', openBitmap);
    return () => {
      globalThis.removeEventListener('psy:open-indexed-dialog', openIndexed);
      globalThis.removeEventListener('psy:open-bitmap-dialog', openBitmap);
    };
  }, []);

  // P6-14: refresh Layer Comps panel after PSD seed / external mutation.
  useEffect(() => {
    const bump = (): void => setCompsTick((n) => n + 1);
    globalThis.addEventListener('psy:comps-changed', bump);
    return () => globalThis.removeEventListener('psy:comps-changed', bump);
  }, []);

  // P6-15: refresh Artboards panel / overlay after external mutation.
  useEffect(() => {
    const bump = (): void => {
      setArtboardsTick((n) => n + 1);
      notifyArtboardsOverlay();
    };
    globalThis.addEventListener('psy:artboards-changed', bump);
    return () =>
      globalThis.removeEventListener('psy:artboards-changed', bump);
  }, []);

  // P6-08: Variables dialog open from command registry.
  useEffect(() => {
    const open = (): void => {
      setVariablesOpen(true);
      setVariablesTick((n) => n + 1);
    };
    globalThis.addEventListener('psy:open-variables', open);
    return () => globalThis.removeEventListener('psy:open-variables', open);
  }, []);

  // Command palette (`02` Ctrl/⌘+P).
  useEffect(() => {
    const open = (): void => setPaletteOpen(true);
    globalThis.addEventListener('psy:open-command-palette', open);
    return () =>
      globalThis.removeEventListener('psy:open-command-palette', open);
  }, []);

  // P6-19: re-render status when soft-proof toggles (chrome only).
  useEffect(() => {
    let unsub: (() => void) | undefined;
    void import('../color/proofSession.js').then(
      ({ subscribeProof, getProofSettings }) => {
        const pull = (): void => {
          const s = getProofSettings();
          setProofSnap({
            enabled: s.enabled,
            gamutWarning: s.gamutWarning,
            simulatePaperWhite: s.simulatePaperWhite,
          });
        };
        pull();
        unsub = subscribeProof(pull);
      },
    );
    return () => {
      unsub?.();
    };
  }, []);

  // P6-03 / P6-04 Automate dialogs.
  useEffect(() => {
    const openBatch = (): void => {
      setBatchStatus('');
      // Prefill with current Actions selection (play target).
      try {
        const cur = getCurrentActionNames();
        if (cur.actionName) setBatchAction(cur.actionName);
      } catch {
        /* optional */
      }
      setBatchOpen(true);
    };
    const openIp = (): void => {
      setIpStatus('');
      setIpOpen(true);
    };
    globalThis.addEventListener('psy:open-batch', openBatch);
    globalThis.addEventListener('psy:open-image-processor', openIp);
    return () => {
      globalThis.removeEventListener('psy:open-batch', openBatch);
      globalThis.removeEventListener('psy:open-image-processor', openIp);
    };
  }, []);

  const panels: PanelDescriptor[] = [
    { id: 'layers', title: t('panel.layers'), render: () => <LayersPanel /> },
    { id: 'info', title: t('panel.info'), render: () => <InfoPanel /> },
    {
      id: 'navigator',
      title: t('panel.navigator'),
      render: () => <NavigatorPanel />,
    },
    {
      id: 'color',
      title: t('panel.color'),
      render: () => <ColorSwatchesPanel />,
    },
    {
      id: 'patterns',
      title: 'Patterns',
      render: () => <PatternsPanel />,
    },
    {
      id: 'preferences',
      title: t('panel.preferences'),
      render: () => <PreferencesPanel />,
    },
    {
      id: 'smartFilters',
      title: 'Smart Filters',
      render: () => <SmartFiltersPanel />,
    },
    {
      id: 'histogram',
      title: 'Histogram',
      render: () => <HistogramPanel />,
    },
    {
      id: 'channels',
      title: 'Channels',
      render: () => (
        <ChannelsPanel
          channels={channels}
          activeId={activeChannelId}
          onSelect={(id) => {
            setActiveChannelId(id);
            const rows = channels;
            syncChannelPresent(rows, id);
            const ch = rows.find((c) => c.id === id);
            // Alpha/spot selection routes brush into that plane (**P3-24**).
            void import('../viewport/corePaint.js').then(
              ({ setExtraChannelPaintTarget, setPaintTarget }) => {
                if (ch?.kind === 'alpha' || ch?.kind === 'spot') {
                  setExtraChannelPaintTarget(ch.id);
                  useSessionStore
                    .getState()
                    .setStatusMessage(
                      `Paint target: channel “${ch.name}” (brush paints plane)`,
                    );
                } else {
                  setExtraChannelPaintTarget(null);
                  setPaintTarget('pixels');
                }
              },
            );
            useSessionStore
              .getState()
              .setStatusMessage(
                ch && ch.kind !== 'composite'
                  ? statusChannelIsolated(ch.name)
                  : statusChannelComposite(),
              );
          }}
          onToggleVisible={(id) => {
            setChannels((prev) => {
              const next = prev.map((c) =>
                c.id === id ? { ...c, visible: !c.visible } : c,
              );
              syncChannelPresent(next, activeChannelId);
              return next;
            });
          }}
          onSolo={(id) => {
            setChannels((prev) => {
              const next = soloChannelVisibility(prev, id).map((c) => ({
                ...c,
                kind: c.kind as ChannelRow['kind'],
              }));
              setActiveChannelId(id);
              syncChannelPresent(next as ChannelRow[], id);
              return next as ChannelRow[];
            });
          }}
          onShowAll={() => {
            setChannels((prev) => {
              const next = restoreAllChannelVisibility(prev).map((c) => ({
                ...c,
                kind: c.kind as ChannelRow['kind'],
              })) as ChannelRow[];
              setActiveChannelId('rgb');
              syncChannelPresent(next, 'rgb');
              useSessionStore.getState().setStatusMessage(statusChannelComposite());
              return next;
            });
          }}
          onNewAlpha={() => {
            setChannels((prev) => {
              const name = nextAlphaChannelName(prev.map((c) => c.name));
              const id = channelIdForName(name);
              const next: ChannelRow[] = [
                ...prev,
                { id, name, kind: 'alpha', visible: false },
              ];
              void import('../viewport/corePaint.js').then(
                async ({ coreUpsertExtraChannel, isCorePaintAvailable }) => {
                  if (isCorePaintAvailable()) {
                    await coreUpsertExtraChannel(id, name, 'alpha');
                  }
                },
              );
              useSessionStore.getState().setStatusMessage(statusNewAlpha(name));
              return next;
            });
          }}
          onNewSpot={() => {
            setChannels((prev) => {
              const name = nextSpotChannelName(prev.map((c) => c.name));
              const id = channelIdForName(name);
              const next: ChannelRow[] = [
                ...prev,
                {
                  id,
                  name,
                  kind: 'spot',
                  visible: false,
                  solidity: 100,
                  colorRgb: [255, 0, 255],
                },
              ];
              void import('../viewport/corePaint.js').then(
                async ({ coreUpsertExtraChannel, isCorePaintAvailable }) => {
                  if (isCorePaintAvailable()) {
                    await coreUpsertExtraChannel(id, name, 'spot', 100, [
                      255, 0, 255, 255,
                    ]);
                  }
                },
              );
              useSessionStore.getState().setStatusMessage(statusNewSpot(name));
              return next;
            });
          }}
          deleteEnabled={canDeleteChannel(channels, activeChannelId)}
          onDuplicate={() => {
            if (!activeChannelId) return;
            void import('../panels/channels/channelOps.js').then(
              async ({ duplicateExtraChannel }) => {
                const result = duplicateExtraChannel(channels, activeChannelId);
                if (!result.ok) {
                  useSessionStore
                    .getState()
                    .setStatusMessage(`Duplicate channel: ${result.reason}`);
                  return;
                }
                const src = channels.find((c) => c.id === activeChannelId);
                if (!src) return;
                // Copy plane: load src → selection → save to new id.
                const {
                  coreExtraChannelToSelection,
                  coreSelectionToExtraChannel,
                  coreUpsertExtraChannel,
                  isCorePaintAvailable,
                } = await import('../viewport/corePaint.js');
                if (isCorePaintAvailable()) {
                  await coreUpsertExtraChannel(
                    result.newId,
                    `${src.name} copy`,
                    src.kind === 'spot' ? 'spot' : 'alpha',
                    src.solidity ?? 100,
                    src.kind === 'spot'
                      ? [255, 0, 255, 255]
                      : [128, 128, 128, 255],
                  );
                  const loaded = await coreExtraChannelToSelection(
                    activeChannelId,
                    false,
                  );
                  if (loaded) {
                    await coreSelectionToExtraChannel(
                      result.newId,
                      `${src.name} copy`,
                      src.kind === 'spot' ? 'spot' : 'alpha',
                    );
                  }
                }
                setChannels(result.channels);
                setActiveChannelId(result.newId);
                useSessionStore
                  .getState()
                  .setStatusMessage(`Duplicated channel “${src.name} copy”`);
              },
            );
          }}
          onDelete={() => {
            if (!activeChannelId) return;
            const result = deleteChannel(channels, activeChannelId);
            if (!result.ok) {
              useSessionStore
                .getState()
                .setStatusMessage(`Delete channel: ${result.reason}`);
              return;
            }
            const name =
              channels.find((c) => c.id === activeChannelId)?.name ?? activeChannelId;
            const delId = activeChannelId;
            setChannels(result.channels);
            setActiveChannelId('rgb');
            syncChannelPresent(result.channels, 'rgb');
            void import('../viewport/corePaint.js').then(
              async ({ coreDeleteExtraChannel, isCorePaintAvailable }) => {
                if (isCorePaintAvailable()) {
                  await coreDeleteExtraChannel(delId);
                }
              },
            );
            useSessionStore
              .getState()
              .setStatusMessage(`Deleted channel “${name}”`);
          }}
          splitEnabled={canSplitChannels(channels)}
          mergeEnabled={(() => {
            const list = doc.roots
              .map((id) => doc.layers[id])
              .filter((L): L is NonNullable<typeof L> => Boolean(L))
              .map((L) => ({ id: L.id, name: L.name }));
            if (pickMergeLayerIds(list) != null) return true;
            // Multi-tab merge after Split Channels → Red/Green/Blue docs.
            const tabs = useSessionStore.getState().tabs;
            return (
              pickMergeTabIds(
                tabs.map((t) => ({
                  id: t.id,
                  title: t.document.title,
                  document: { title: t.document.title },
                })),
              ) != null
            );
          })()}
          onSplit={() => {
            void (async () => {
              const {
                planSplitChannels,
                extractChannelGrayscaleRgba,
              } = await import('../panels/channels/channelOps.js');
              const plan = planSplitChannels(channels);
              if (!plan.ok) {
                useSessionStore
                  .getState()
                  .setStatusMessage(`Split Channels: ${plan.reason}`);
                return;
              }
              const {
                coreFlattenRgbaBytes,
                coreEnsureLayer,
                coreLoadLayerPixels,
                coreFlattenToCanvas,
                isCorePaintAvailable,
              } = await import('../viewport/corePaint.js');
              if (!isCorePaintAvailable()) {
                useSessionStore
                  .getState()
                  .setStatusMessage('Split Channels: core not ready');
                return;
              }
              const d0 = useSessionStore.getState().document;
              const w = d0.width;
              const h = d0.height;
              const flat = await coreFlattenRgbaBytes(w, h);
              if (!flat || flat.length < w * h * 4) {
                useSessionStore
                  .getState()
                  .setStatusMessage('Split Channels: flatten failed');
                return;
              }
              // P3-24: three grayscale *document tabs* + restore source tab.
              const { stashActiveTabPaint, restoreTabPaint } = await import(
                './DocumentTabs.js',
              );
              const { coreSyncNewDocument, coreExportPsy } = await import(
                '../viewport/corePaint.js',
              );
              const { storeTabPaint } = await import(
                '../viewport/tabPaintCache.js',
              );
              await stashActiveTabPaint();
              const sourceTabId = useSessionStore.getState().activeTabId;
              const names = ['Red', 'Green', 'Blue'] as const;
              const idxs = [0, 1, 2] as const;
              for (let i = 0; i < 3; i++) {
                const name = names[i]!;
                const idx = idxs[i]!;
                const gray = extractChannelGrayscaleRgba(flat, w, h, idx);
                useSessionStore.getState().newDocument(w, h, name);
                const dNew = useSessionStore.getState().document;
                const tabId = useSessionStore.getState().activeTabId;
                const bgId =
                  dNew.roots[0] ?? dNew.activeLayerId ?? `bg-${name}`;
                await coreSyncNewDocument(
                  dNew.documentId ?? tabId,
                  w,
                  h,
                  bgId,
                );
                // Load grayscale into the background layer of the new tab.
                await coreLoadLayerPixels(bgId, 0, 0, w, h, gray);
                if (tabId) {
                  const psy = await coreExportPsy();
                  if (psy && psy.byteLength >= 8) storeTabPaint(tabId, psy);
                }
              }
              if (sourceTabId) {
                useSessionStore.getState().setActiveTab(sourceTabId);
                await restoreTabPaint(sourceTabId);
              }
              const canvas = document.querySelector<HTMLCanvasElement>(
                '[data-testid="document-canvas"]',
              );
              const d = useSessionStore.getState().document;
              const v = useSessionStore.getState().view;
              if (canvas) {
                await coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY, {
                  preferDirty: false,
                });
              }
              useSessionStore.getState().markDirty();
              useSessionStore
                .getState()
                .setStatusMessage(
                  'Split Channels → tabs Red / Green / Blue (grayscale · multi-doc)',
                );
            })();
          }}
          onMerge={() => {
            void (async () => {
              const {
                pickMergeLayerIds,
                pickMergeTabIds,
                mergeGrayscalePlanesRgba,
              } = await import('../panels/channels/channelOps.js');
              const {
                coreLayerRgba,
                coreEnsureLayer,
                coreLoadLayerPixels,
                coreFlattenToCanvas,
                coreFlattenRgbaBytes,
                coreSyncNewDocument,
                coreExportPsy,
                isCorePaintAvailable,
              } = await import('../viewport/corePaint.js');
              if (!isCorePaintAvailable()) {
                useSessionStore
                  .getState()
                  .setStatusMessage('Merge Channels: core not ready');
                return;
              }
              const st = useSessionStore.getState();
              const d0 = st.document;
              // Prefer multi-tab merge (after Split Channels → tabs).
              const tabPick = pickMergeTabIds(
                st.tabs.map((t) => ({
                  id: t.id,
                  title: t.document.title,
                  document: { title: t.document.title },
                })),
              );
              const pad = (
                exp: Awaited<ReturnType<typeof coreLayerRgba>>,
                w: number,
                h: number,
              ): Uint8Array => {
                const need = w * h * 4;
                const full = new Uint8Array(need);
                if (!exp || exp.width < 1 || exp.height < 1) return full;
                for (let y = 0; y < exp.height; y++) {
                  for (let x = 0; x < exp.width; x++) {
                    const dx = exp.left + x;
                    const dy = exp.top + y;
                    if (dx < 0 || dy < 0 || dx >= w || dy >= h) continue;
                    const si = (y * exp.width + x) * 4;
                    const di = (dy * w + dx) * 4;
                    full[di] = exp.rgba[si]!;
                    full[di + 1] = exp.rgba[si + 1]!;
                    full[di + 2] = exp.rgba[si + 2]!;
                    full[di + 3] = exp.rgba[si + 3]!;
                  }
                }
                return full;
              };
              if (tabPick) {
                const { stashActiveTabPaint, restoreTabPaint } = await import(
                  './DocumentTabs.js',
                );
                const { storeTabPaint } = await import(
                  '../viewport/tabPaintCache.js',
                );
                await stashActiveTabPaint();
                const loadTabPlane = async (
                  tabId: string,
                ): Promise<{ w: number; h: number; rgba: Uint8Array } | null> => {
                  useSessionStore.getState().setActiveTab(tabId);
                  await restoreTabPaint(tabId);
                  const d = useSessionStore.getState().document;
                  const flat = await coreFlattenRgbaBytes(d.width, d.height);
                  if (!flat || flat.length < d.width * d.height * 4) return null;
                  return { w: d.width, h: d.height, rgba: flat };
                };
                const redP = await loadTabPlane(tabPick.red);
                const greenP = await loadTabPlane(tabPick.green);
                const blueP = await loadTabPlane(tabPick.blue);
                if (!redP || !greenP || !blueP) {
                  useSessionStore
                    .getState()
                    .setStatusMessage('Merge Channels: failed to load channel tabs');
                  return;
                }
                const w = Math.min(redP.w, greenP.w, blueP.w);
                const h = Math.min(redP.h, greenP.h, blueP.h);
                const merged = mergeGrayscalePlanesRgba(
                  redP.rgba,
                  greenP.rgba,
                  blueP.rgba,
                  w,
                  h,
                );
                useSessionStore.getState().newDocument(w, h, 'RGB (Merged)');
                const dNew = useSessionStore.getState().document;
                const tabId = useSessionStore.getState().activeTabId;
                const bgId =
                  dNew.roots[0] ?? dNew.activeLayerId ?? 'bg-merged';
                await coreSyncNewDocument(
                  dNew.documentId ?? tabId,
                  w,
                  h,
                  bgId,
                );
                await coreLoadLayerPixels(bgId, 0, 0, w, h, merged);
                if (tabId) {
                  const psy = await coreExportPsy();
                  if (psy && psy.byteLength >= 8) storeTabPaint(tabId, psy);
                }
                const canvas = document.querySelector<HTMLCanvasElement>(
                  '[data-testid="document-canvas"]',
                );
                const d = useSessionStore.getState().document;
                const v = useSessionStore.getState().view;
                if (canvas) {
                  await coreFlattenToCanvas(
                    canvas,
                    d.width,
                    d.height,
                    v.zoom,
                    v.panX,
                    v.panY,
                    { preferDirty: false },
                  );
                }
                useSessionStore.getState().markDirty();
                useSessionStore
                  .getState()
                  .setStatusMessage(
                    'Merge Channels → new tab “RGB (Merged)” from Red/Green/Blue tabs',
                  );
                return;
              }
              // Fallback: same-document layers named Red/Green/Blue.
              const list = d0.roots
                .map((id) => d0.layers[id])
                .filter((L): L is NonNullable<typeof L> => Boolean(L))
                .map((L) => ({ id: L.id, name: L.name }));
              const ids = pickMergeLayerIds(list);
              if (!ids) {
                useSessionStore
                  .getState()
                  .setStatusMessage(
                    'Merge Channels: need Red/Green/Blue layers or tabs',
                  );
                return;
              }
              const w = d0.width;
              const h = d0.height;
              const need = w * h * 4;
              const redExp = await coreLayerRgba(ids.red, false);
              const greenExp = await coreLayerRgba(ids.green, false);
              const blueExp = await coreLayerRgba(ids.blue, false);
              const merged = mergeGrayscalePlanesRgba(
                pad(redExp, w, h),
                pad(greenExp, w, h),
                pad(blueExp, w, h),
                w,
                h,
              );
              if (merged.length < need) {
                useSessionStore
                  .getState()
                  .setStatusMessage('Merge Channels: empty planes');
                return;
              }
              useSessionStore.getState().addLayer('RGB (Merged)', '#cccccc');
              const d1 = useSessionStore.getState().document;
              const id = d1.activeLayerId;
              if (id) {
                await coreEnsureLayer(id, false);
                await coreLoadLayerPixels(id, 0, 0, w, h, merged);
              }
              const canvas = document.querySelector<HTMLCanvasElement>(
                '[data-testid="document-canvas"]',
              );
              const d = useSessionStore.getState().document;
              const v = useSessionStore.getState().view;
              if (canvas) {
                await coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY, {
                  preferDirty: false,
                });
              }
              useSessionStore.getState().markDirty();
              useSessionStore
                .getState()
                .setStatusMessage(
                  'Merge Channels → layer “RGB (Merged)” from Red/Green/Blue',
                );
            })();
          }}
          onLoadAsSelection={(id, invert) => {
            const ch = channels.find((c) => c.id === id);
            if (!ch) return;
            const inv = invert === true;
            void import('../viewport/corePaint.js').then(
              async ({
                coreSelectLayerChannel,
                coreExtraChannelToSelection,
                coreSelectTransparency,
                coreSelectionBounds,
                isCorePaintAvailable,
              }) => {
                if (!isCorePaintAvailable()) return;
                const d = useSessionStore.getState().document;
                const layerId = d.activeLayerId;
                if (!layerId) return;
                // True channel plane → selection (**P3-24**). Alt = invert.
                // Alpha/spot rows load document-level extra channel planes.
                let ok = false;
                if (ch.kind === 'red') {
                  ok = await coreSelectLayerChannel(layerId, 0, inv);
                } else if (ch.kind === 'green') {
                  ok = await coreSelectLayerChannel(layerId, 1, inv);
                } else if (ch.kind === 'blue') {
                  ok = await coreSelectLayerChannel(layerId, 2, inv);
                } else if (ch.kind === 'composite') {
                  ok = await coreSelectLayerChannel(layerId, 4, inv);
                } else if (ch.kind === 'alpha' || ch.kind === 'spot') {
                  ok = await coreExtraChannelToSelection(ch.id, inv);
                  // Fallback: layer alpha plane if no extra plane yet.
                  if (!ok && ch.kind === 'alpha') {
                    ok = await coreSelectLayerChannel(layerId, 3, inv);
                  }
                } else {
                  ok = await coreSelectTransparency(layerId);
                }
                if (ok) {
                  const b = await coreSelectionBounds();
                  if (b?.has && b.bounds) {
                    useSessionStore.getState().setSelection(b.bounds);
                  }
                }
                useSessionStore
                  .getState()
                  .setStatusMessage(
                    ok
                      ? `${statusLoadChannelSelection(ch.name)}${inv ? ' · invert' : ''}`
                      : `Load ${ch.name} as selection failed`,
                  );
              },
            );
          }}
          onSaveSelection={(id) => {
            const ch = channels.find((c) => c.id === id);
            if (!ch || (ch.kind !== 'alpha' && ch.kind !== 'spot')) return;
            void import('../viewport/corePaint.js').then(
              async ({
                coreSelectionToExtraChannel,
                isCorePaintAvailable,
              }) => {
                if (!isCorePaintAvailable()) return;
                const ok = await coreSelectionToExtraChannel(
                  ch.id,
                  ch.name,
                  ch.kind as 'alpha' | 'spot',
                );
                useSessionStore
                  .getState()
                  .setStatusMessage(
                    ok
                      ? `Saved selection → “${ch.name}”`
                      : `Save selection to ${ch.name} failed`,
                  );
              },
            );
          }}
          onSetSolidity={(id, solidity) => {
            setChannels((prev) =>
              prev.map((c) =>
                c.id === id && c.kind === 'spot'
                  ? { ...c, solidity: Math.max(0, Math.min(100, Math.round(solidity))) }
                  : c,
              ),
            );
            void import('../viewport/corePaint.js').then(
              async ({
                coreSetExtraChannelSolidity,
                isCorePaintAvailable,
              }) => {
                if (!isCorePaintAvailable()) return;
                await coreSetExtraChannelSolidity(id, solidity);
              },
            );
          }}
        />
      ),
    },
    { id: 'history', title: t('panel.history'), render: () => <HistoryPanel /> },
    {
      id: 'actions',
      title: t('panel.actions'),
      render: () => (
        <ActionsPanel
          sets={getActionSets()}
          recording={isActionsRecording()}
          currentSetName={getCurrentActionNames().setName}
          currentActionName={getCurrentActionNames().actionName}
          onToggleRecord={() => {
            const on = toggleActionsRecording();
            useSessionStore
              .getState()
              .setStatusMessage(on ? 'Actions: recording…' : 'Actions: stopped');
            setActionsTick((n) => n + 1);
          }}
          onSelectAction={(setName, actionName) => {
            setCurrentAction(setName, actionName);
            useSessionStore
              .getState()
              .setStatusMessage(`Actions: current “${actionName}”`);
            setActionsTick((n) => n + 1);
          }}
          onNewAction={() => {
            newBlankAction('New Action');
            useSessionStore.getState().setStatusMessage('Actions: new blank action');
            setActionsTick((n) => n + 1);
          }}
          onExportAction={(setName, actionName) => {
            const json = exportActionJson(setName, actionName);
            if (!json) {
              useSessionStore.getState().setStatusMessage('Export action: not found');
              return;
            }
            void import('../export/rasterExport.js').then(({ downloadBytes, baseName }) => {
              const bytes = new TextEncoder().encode(json);
              downloadBytes(
                bytes,
                `${baseName(actionName)}.action.json`,
                'application/json',
              );
              useSessionStore
                .getState()
                .setStatusMessage(`Exported action “${actionName}” JSON`);
            });
          }}
          onImportAction={() => {
            const raw =
              typeof window !== 'undefined'
                ? window.prompt(
                    'Paste action JSON ({ "name"?, "steps": [ { "commandId", "params?" } ] })',
                    '',
                  )
                : null;
            if (raw == null) return;
            const r = importActionJson(raw);
            useSessionStore.getState().setStatusMessage(
              r.ok ? r.message : `Import failed: ${r.message}`,
            );
            setActionsTick((n) => n + 1);
          }}
          onClearSteps={(setName, actionName) => {
            if (clearActionSteps(setName, actionName)) {
              useSessionStore
                .getState()
                .setStatusMessage(`Cleared steps: ${actionName}`);
              setActionsTick((n) => n + 1);
            }
          }}
          onDeleteAction={(setName, actionName) => {
            if (deleteAction(setName, actionName)) {
              useSessionStore
                .getState()
                .setStatusMessage(`Deleted action: ${actionName}`);
              setActionsTick((n) => n + 1);
            }
          }}
          onPlay={(setName, actionName) => {
            setCurrentAction(setName, actionName);
            void playNamedAction(setName, actionName).then((r) => {
              useSessionStore.getState().setStatusMessage(r.message);
              setActionsTick((n) => n + 1);
            });
          }}
          onToggleStep={(stepId, enabled) => {
            toggleActionStep(stepId, enabled);
            setActionsTick((n) => n + 1);
          }}
        />
      ),
    },
    {
      id: 'comps',
      title: t('panel.comps'),
      render: () => (
        <CompsPanel
          comps={listComps()}
          lastApplied={compsLastApplied()}
          onNew={(name) => {
            const st = useSessionStore.getState();
            const vis = new Map<string, boolean>();
            for (const [id, L] of Object.entries(st.document.layers)) {
              vis.set(id, L.visible !== false);
            }
            const id = newComp(name, vis);
            st.setStatusMessage(`Layer Comp “${name}” (#${id}) captured visibility`);
            // P6-01/P6-02: panel New is recordable (same command as script newLayerComp).
            if (isActionsRecording()) {
              recordActionStep('newLayerComp', `New Comp “${name}”`, {
                name,
                compId: id,
              });
            }
            setCompsTick((n) => n + 1);
          }}
          onApply={(id) => {
            const map = applyComp(id);
            if (!map) {
              useSessionStore.getState().setStatusMessage('Layer Comp: not found');
              return;
            }
            const st = useSessionStore.getState();
            // Record apply before async core dual-write (play uses applyLayerComp).
            if (isActionsRecording()) {
              recordActionStep('applyLayerComp', `Apply Comp #${id}`, {
                compId: id,
              });
            }
            void (async () => {
              const {
                coreSetLayerVisible,
                isCorePaintAvailable,
                coreFlattenToCanvas,
              } = await import('../viewport/corePaint.js');
              for (const [layerId, visible] of map) {
                st.setLayerVisible(layerId, visible);
                if (isCorePaintAvailable()) {
                  await coreSetLayerVisible(layerId, visible);
                }
              }
              const d = st.document;
              const v = st.view;
              const canvas = document.querySelector<HTMLCanvasElement>(
                '[data-testid="document-canvas"]',
              );
              if (canvas && isCorePaintAvailable() && d.width > 0) {
                await coreFlattenToCanvas(
                  canvas,
                  d.width,
                  d.height,
                  v.zoom,
                  v.panX,
                  v.panY,
                  { preferDirty: false },
                );
              }
              st.setStatusMessage(`Applied Layer Comp #${id}`);
              setCompsTick((n) => n + 1);
            })();
          }}
          onUpdate={(id) => {
            const st = useSessionStore.getState();
            const vis = new Map<string, boolean>();
            for (const [lid, L] of Object.entries(st.document.layers)) {
              vis.set(lid, L.visible !== false);
            }
            if (updateComp(id, vis)) {
              st.setStatusMessage(`Updated Layer Comp #${id}`);
              setCompsTick((n) => n + 1);
            }
          }}
          onDelete={(id) => {
            if (deleteComp(id)) {
              useSessionStore.getState().setStatusMessage(`Deleted Layer Comp #${id}`);
              setCompsTick((n) => n + 1);
            }
          }}
          onToggleFlag={(id, flag) => {
            const row = listComps().find((c) => c.id === id);
            if (!row) return;
            const next = !row[flag];
            if (setCompCaptureFlags(id, { [flag]: next })) {
              useSessionStore
                .getState()
                .setStatusMessage(
                  `Comp #${id} ${flag}: ${next ? 'on' : 'off'}`,
                );
              setCompsTick((n) => n + 1);
            }
          }}
        />
      ),
    },
    {
      id: 'artboards',
      title: t('panel.artboards'),
      render: () => (
        <ArtboardsPanel
          boards={listArtboards()}
          activeId={activeArtboardId()}
          onNew={(preset) => {
            const id = newArtboard(
              preset ? { presetName: preset, name: preset } : undefined,
            );
            const full = getArtboards().find((b) => b.id === id);
            // Dual-write core DocTree artboard list when wasm is up (**P6-15**).
            if (full) {
              void import('../viewport/corePaint.js').then(({ coreArtboardOp }) => {
                void coreArtboardOp({
                  op: 'new',
                  artboardId: id,
                  name: full.name,
                  x: full.x,
                  y: full.y,
                  width: full.width,
                  height: full.height,
                });
              });
            }
            // P6-01: newArtboard is on the recordability seed list.
            if (isActionsRecording()) {
              recordActionStep(
                'newArtboard',
                full
                  ? `New Artboard “${full.name}” ${full.width}×${full.height}`
                  : `New Artboard ${id}`,
                {
                  artboardId: id,
                  name: full?.name ?? preset ?? 'Artboard',
                  width: full?.width,
                  height: full?.height,
                  presetName: preset ?? undefined,
                },
              );
            }
            useSessionStore
              .getState()
              .setStatusMessage(
                full
                  ? `Artboard “${full.name}” ${full.width}×${full.height}`
                  : 'Artboard created',
              );
            setArtboardsTick((n) => n + 1);
            notifyArtboardsOverlay();
          }}
          onSelect={(id) => {
            setActiveArtboard(id);
            useSessionStore.getState().setStatusMessage(`Artboard active: ${id}`);
            setArtboardsTick((n) => n + 1);
            notifyArtboardsOverlay();
          }}
          onDelete={(id) => {
            if (deleteArtboard(id)) {
              void import('../viewport/corePaint.js').then(({ coreArtboardOp }) => {
                void coreArtboardOp({ op: 'delete', artboardId: id });
              });
              useSessionStore.getState().setStatusMessage('Artboard deleted');
              setArtboardsTick((n) => n + 1);
              notifyArtboardsOverlay();
            }
          }}
          onRename={(id, name) => {
            if (renameArtboard(id, name)) {
              void import('../viewport/corePaint.js').then(({ coreArtboardOp }) => {
                void coreArtboardOp({ op: 'rename', artboardId: id, name });
              });
              useSessionStore.getState().setStatusMessage(`Artboard renamed: ${name}`);
              setArtboardsTick((n) => n + 1);
              notifyArtboardsOverlay();
            }
          }}
          onBackground={(id, bg) => {
            if (setArtboardBackground(id, bg)) {
              void import('../viewport/corePaint.js').then(({ coreArtboardOp }) => {
                void coreArtboardOp({ op: 'setBackground', artboardId: id, background: bg });
              });
              useSessionStore
                .getState()
                .setStatusMessage(`Artboard background: ${bg}`);
              setArtboardsTick((n) => n + 1);
              notifyArtboardsOverlay();
            }
          }}
          onTogglePreventNest={(id) => {
            const b = getArtboards().find((x) => x.id === id);
            if (!b) return;
            const next = !b.preventAutoNest;
            setPreventAutoNest(id, next);
            void import('../viewport/corePaint.js').then(({ coreArtboardOp }) => {
              void coreArtboardOp({
                op: 'setPreventNest',
                artboardId: id,
                preventAutoNest: next,
              });
            });
            useSessionStore
              .getState()
              .setStatusMessage(
                next ? 'Prevent auto-nesting' : 'Auto-nest enabled',
              );
            setArtboardsTick((n) => n + 1);
            notifyArtboardsOverlay();
          }}
        />
      ),
    },
    { id: 'type', title: 'Type', render: () => <TypePanel /> },
    {
      id: 'properties',
      title: t('panel.properties'),
      render: () => <PropertiesPanel />,
    },
    {
      id: 'cloneSource',
      title: 'Clone Source',
      render: () => <CloneSourcePanel />,
    },
    {
      id: 'paths',
      title: 'Paths',
      render: () => (
        <PathsPanel
          paths={paths}
          activeId={activePathId}
          onSelect={setActivePathId}
          onToggleVisible={(id) => {
            setPaths((prev) =>
              prev.map((p) =>
                p.id === id ? { ...p, visible: !p.visible } : p,
              ),
            );
          }}
          onMakeWorkPath={() => {
            const d = useSessionStore.getState().document;
            const margin = Math.max(8, Math.floor(Math.min(d.width, d.height) * 0.1));
            const w = Math.max(1, d.width - margin * 2);
            const h = Math.max(1, d.height - margin * 2);
            void import('../viewport/corePaint.js').then(
              async ({ coreSetWorkPathRect, isCorePaintAvailable }) => {
                if (!isCorePaintAvailable()) {
                  useSessionStore.getState().setStatusMessage('Core not ready for Work Path');
                  return;
                }
                const ok = await coreSetWorkPathRect(margin, margin, w, h);
                if (ok) {
                  const id = 'work-path';
                  setPaths([{ id, name: 'Work Path', visible: true }]);
                  setActivePathId(id);
                  useSessionStore
                    .getState()
                    .setStatusMessage(`Work Path rect ${w}×${h} @ ${margin},${margin}`);
                } else {
                  useSessionStore.getState().setStatusMessage('Work Path failed');
                }
              },
            );
          }}
          onPathToSelection={() => {
            void import('../viewport/corePaint.js').then(
              async ({
                coreWorkPathToSelection,
                coreSelectionBounds,
                isCorePaintAvailable,
              }) => {
                if (!isCorePaintAvailable()) return;
                const ok = await coreWorkPathToSelection(0);
                if (ok) {
                  const b = await coreSelectionBounds();
                  if (b?.has && b.bounds) {
                    useSessionStore.getState().setSelection(b.bounds);
                  }
                  useSessionStore.getState().setStatusMessage('Path → Selection');
                } else {
                  useSessionStore.getState().setStatusMessage('Path → Selection failed (no work path?)');
                }
              },
            );
          }}
          onSelectionToPath={() => {
            void import('../viewport/corePaint.js').then(
              async ({ coreSelectionToWorkPath, isCorePaintAvailable }) => {
                if (!isCorePaintAvailable()) return;
                const ok = await coreSelectionToWorkPath();
                if (ok) {
                  const id = 'work-path';
                  setPaths([{ id, name: 'Work Path', visible: true }]);
                  setActivePathId(id);
                  useSessionStore.getState().setStatusMessage('Selection → Work Path');
                } else {
                  useSessionStore
                    .getState()
                    .setStatusMessage('Selection → Path failed (empty selection?)');
                }
              },
            );
          }}
          onStrokePath={() => {
            void import('../viewport/usePathSelectTool.js').then(
              async ({ strokeCommittedPath }) => {
                const {
                  coreFlattenToCanvas,
                  isCorePaintAvailable,
                } = await import('../viewport/corePaint.js');
                if (!isCorePaintAvailable()) {
                  useSessionStore.getState().setStatusMessage('Stroke: core not ready');
                  return;
                }
                const { promptSelectAmount } = await import(
                  '../tools/type/selectAmount.js'
                );
                const strokeW =
                  promptSelectAmount('Stroke width', 3, {
                    min: 1,
                    max: 200,
                    integer: true,
                  }) ?? 3;
                const ok = await strokeCommittedPath(strokeW);
                const d = useSessionStore.getState().document;
                const canvas = document.querySelector<HTMLCanvasElement>(
                  '[data-testid="document-canvas"]',
                );
                const v = useSessionStore.getState().view;
                if (ok && canvas) {
                  await coreFlattenToCanvas(
                    canvas,
                    d.width,
                    d.height,
                    v.zoom,
                    v.panX,
                    v.panY,
                  );
                  useSessionStore.getState().markDirty();
                  useSessionStore
                    .getState()
                    .setStatusMessage('Path stroke (FG) on active layer');
                } else {
                  useSessionStore
                    .getState()
                    .setStatusMessage('Stroke failed — close a Pen path first');
                }
              },
            );
          }}
          onFillPath={() => {
            void import('../viewport/usePathSelectTool.js').then(
              async ({ fillCommittedPath }) => {
                const {
                  coreFlattenToCanvas,
                  isCorePaintAvailable,
                } = await import('../viewport/corePaint.js');
                if (!isCorePaintAvailable()) {
                  useSessionStore.getState().setStatusMessage('Fill: core not ready');
                  return;
                }
                const ok = await fillCommittedPath();
                const d = useSessionStore.getState().document;
                const canvas = document.querySelector<HTMLCanvasElement>(
                  '[data-testid="document-canvas"]',
                );
                const v = useSessionStore.getState().view;
                if (ok && canvas) {
                  await coreFlattenToCanvas(
                    canvas,
                    d.width,
                    d.height,
                    v.zoom,
                    v.panX,
                    v.panY,
                  );
                  useSessionStore.getState().markDirty();
                  useSessionStore
                    .getState()
                    .setStatusMessage('Path fill (FG) on active layer');
                } else {
                  useSessionStore
                    .getState()
                    .setStatusMessage('Fill failed — close a Pen path first');
                }
              },
            );
          }}
          onWorkPathAsLayerMask={() => {
            void runCommand(asCommandId('layer.workPathToLayerMask'));
          }}
          stashAReady={pathStashAReady}
          onSaveNamedPath={() => {
            void import('../viewport/pathSession.js').then(
              ({ saveCommittedAsNamedPath, listNamedPaths }) => {
                const name = `Path ${listNamedPaths().length + 1}`;
                const entry = saveCommittedAsNamedPath(name);
                if (entry) {
                  setPaths((prev) => [
                    ...prev.filter((p) => p.id !== entry.id),
                    { id: entry.id, name: entry.name, visible: true },
                  ]);
                  setActivePathId(entry.id);
                  useSessionStore
                    .getState()
                    .setStatusMessage(`Saved “${entry.name}” (${entry.anchors.length} anchors)`);
                } else {
                  useSessionStore
                    .getState()
                    .setStatusMessage('Save Path: close a Pen path first');
                }
              },
            );
          }}
          onLoadNamedPath={() => {
            if (!activePathId || activePathId === 'work-path') {
              useSessionStore
                .getState()
                .setStatusMessage('Load: select a named path first');
              return;
            }
            void import('../viewport/pathSession.js').then(
              ({ loadNamedPathToCommitted }) => {
                const ok = loadNamedPathToCommitted(activePathId);
                useSessionStore
                  .getState()
                  .setStatusMessage(
                    ok
                      ? `Loaded named path as work path`
                      : 'Load failed — unknown path',
                  );
              },
            );
          }}
          onDeleteNamedPath={() => {
            if (!activePathId || activePathId === 'work-path') {
              useSessionStore
                .getState()
                .setStatusMessage('Delete: select a named path first');
              return;
            }
            void import('../viewport/pathSession.js').then(
              ({ deleteNamedPath }) => {
                const ok = deleteNamedPath(activePathId);
                if (ok) {
                  setPaths((prev) => prev.filter((p) => p.id !== activePathId));
                  setActivePathId(null);
                }
                useSessionStore
                  .getState()
                  .setStatusMessage(
                    ok ? 'Named path deleted' : 'Delete failed',
                  );
              },
            );
          }}
          onStashPathA={() => {
            void import('../viewport/pathSession.js').then(({ stashCommittedAsOperandA }) => {
              const ok = stashCommittedAsOperandA();
              setPathStashAReady(ok);
              useSessionStore
                .getState()
                .setStatusMessage(
                  ok
                    ? 'Path A stashed — close a second path, then Union/Subtract/Intersect'
                    : 'Stash A failed — close a Pen path first',
                );
            });
          }}
          onStashNamedAsA={() => {
            if (!activePathId || activePathId === 'work-path') {
              useSessionStore
                .getState()
                .setStatusMessage('Named → A: select a named path');
              return;
            }
            void import('../viewport/pathSession.js').then(
              ({ stashNamedPathAsOperandA }) => {
                const ok = stashNamedPathAsOperandA(activePathId);
                setPathStashAReady(ok);
                useSessionStore
                  .getState()
                  .setStatusMessage(
                    ok
                      ? 'Named path stashed as A — close B, then boolean'
                      : 'Named → A failed',
                  );
              },
            );
          }}
          onPathBoolean={(op) => {
            void (async () => {
              const {
                getCommittedPath,
                getStashedOperandA,
                flattenPenAnchors,
                commitPath,
              } = await import('../viewport/pathSession.js');
              const {
                coreSetWorkPathPolyline,
                coreWorkPathBoolean,
                coreWorkPathToSelection,
                coreSelectionBounds,
                coreFlattenToCanvas,
                isCorePaintAvailable,
              } = await import('../viewport/corePaint.js');
              if (!isCorePaintAvailable()) return;
              const a = getStashedOperandA();
              const b = getCommittedPath();
              if (!a || !b) {
                useSessionStore
                  .getState()
                  .setStatusMessage('Boolean: need Stash A + current closed path');
                return;
              }
              // Work path = A, boolean with B
              const aCoords = flattenPenAnchors(a.anchors, a.closed, 0.75);
              const bCoords = flattenPenAnchors(b.anchors, b.closed, 0.75);
              const okA = await coreSetWorkPathPolyline(aCoords, a.closed);
              if (!okA) {
                useSessionStore.getState().setStatusMessage('Boolean: set A failed');
                return;
              }
              const ok = await coreWorkPathBoolean(bCoords, b.closed, op);
              if (ok) {
                await coreWorkPathToSelection(0);
                const bounds = await coreSelectionBounds();
                if (bounds?.has && bounds.bounds) {
                  useSessionStore.getState().setSelection(bounds.bounds);
                }
                // Keep B as committed client path; result is in core work path
                commitPath(b.anchors, b.closed);
                const d = useSessionStore.getState().document;
                const canvas = document.querySelector<HTMLCanvasElement>(
                  '[data-testid="document-canvas"]',
                );
                const v = useSessionStore.getState().view;
                if (canvas) {
                  await coreFlattenToCanvas(
                    canvas,
                    d.width,
                    d.height,
                    v.zoom,
                    v.panX,
                    v.panY,
                  );
                }
                useSessionStore
                  .getState()
                  .setStatusMessage(`Path boolean ${op} → selection`);
              } else {
                useSessionStore.getState().setStatusMessage(`Path boolean ${op} failed`);
              }
            })();
          }}
        />
      ),
    },
  ];

  const applyAdjustFilter = async (
    filter: string,
    label: string,
    extraJson: string,
  ): Promise<void> => {
    const id = useSessionStore.getState().document.activeLayerId;
    if (!id || !isCorePaintAvailable()) {
      useSessionStore
        .getState()
        .setStatusMessage(`${label}: need active layer + core`);
      return;
    }
    try {
      const { notePaintUndoLabel } = await import(
        '../history/paintUndoLabels.js'
      );
      notePaintUndoLabel(label);
    } catch {
      /* */
    }
    const { coreApplyPaintFilter, coreFlattenToCanvas } = await import(
      '../viewport/corePaint.js'
    );
    const ok = await coreApplyPaintFilter(
      id,
      filter as import('../viewport/corePaint.js').PaintFilterName,
      0,
      extraJson,
    );
    const d = useSessionStore.getState().document;
    const v = useSessionStore.getState().view;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (canvas) {
      await coreFlattenToCanvas(
        canvas,
        d.width,
        d.height,
        v.zoom,
        v.panX,
        v.panY,
        { preferDirty: false },
      );
    }
    useSessionStore.getState().markDirty();
    useSessionStore
      .getState()
      .setStatusMessage(ok ? `${label} applied` : `${label} failed`);
  };

  const a11y = a11yLabelsFromI18n(t);

  return (
    <div className="psy-app" data-core-status={status} data-testid="app-shell">
      <header className="psy-titlebar" role="banner" aria-label={a11y.mainNav}>
        <span className="psy-wordmark">
          <img
            className="psy-wordmark-logo"
            src={logoMark}
            width={28}
            height={28}
            alt=""
            draggable={false}
          />
          Psyclone
        </span>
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
              const d = useSessionStore.getState().document;
              if (isCorePaintAvailable() && d.activeLayerId) {
                void coreSyncNewDocument(
                  d.documentId,
                  d.width,
                  d.height,
                  d.activeLayerId,
                ).then((ok) => {
                  if (ok) {
                    const canvas = document.querySelector<HTMLCanvasElement>(
                      '[data-testid="document-canvas"]',
                    );
                    if (canvas) {
                      void coreFlattenToCanvas(
                        canvas,
                        d.width,
                        d.height,
                        useSessionStore.getState().view.zoom,
                      );
                    }
                    useSessionStore
                      .getState()
                      .setStatusMessage(
                        `Created ${d.title} (${d.width}×${d.height}) · core tiles ready`,
                      );
                  }
                });
              }
            }}
          >
            New
          </button>
          <button
            type="button"
            data-testid="btn-add-layer"
            onClick={() => {
              addLayer();
              const d = useSessionStore.getState().document;
              if (isCorePaintAvailable() && d.activeLayerId) {
                void coreEnsureLayer(d.activeLayerId, false).then((ok) => {
                  if (ok) {
                    useSessionStore
                      .getState()
                      .setStatusMessage('Added layer · core tile store ready');
                  }
                });
              }
            }}
          >
            + Layer
          </button>
          <button
            type="button"
            data-testid="btn-open"
            onClick={() => {
              // Same path as File ▸ Open (PSD/PNG → core tiles when available).
              void runCommand(asCommandId('file.open'));
            }}
          >
            Open…
          </button>
          <button
            type="button"
            data-testid="btn-layer-style"
            onClick={() => {
              setStyleOpen(true);
            }}
          >
            Layer Style…
          </button>
          <button
            type="button"
            data-testid="btn-gaussian-blur"
            title={t('cmd.filter.gaussianBlur')}
            onClick={() => {
              void runCommand(asCommandId('filter.gaussianBlur'));
            }}
          >
            {t('quick.blur')}
          </button>
          <button
            type="button"
            data-testid="btn-unsharp"
            title={t('cmd.filter.unsharpMask')}
            onClick={() => {
              void runCommand(asCommandId('filter.unsharpMask'));
            }}
          >
            {t('quick.sharpen')}
          </button>
          <button
            type="button"
            data-testid="btn-fill-fg"
            title={t('quick.fillTitle')}
            onClick={() => {
              void runCommand(asCommandId('edit.fillForeground'));
            }}
          >
            {t('shape.fill')}
          </button>
          <button
            type="button"
            data-testid="btn-dup-layer"
            title={t('cmd.layer.duplicate')}
            onClick={() => {
              void runCommand(asCommandId('layer.duplicate'));
            }}
          >
            {t('channels.dup')}
          </button>
          <button
            type="button"
            data-testid="btn-crop"
            title={t('quick.cropTitle')}
            onClick={() => {
              void runCommand(asCommandId('image.cropToSelection'));
            }}
          >
            {t('quick.crop')}
          </button>
          <button
            type="button"
            data-testid="btn-undo"
            title={t('quick.undoTitle')}
            onClick={() => {
              void runCommand(asCommandId('edit.undo'));
            }}
          >
            {t('cmd.edit.undo')}
          </button>
          <button
            type="button"
            data-testid="btn-redo"
            title={t('cmd.edit.redo')}
            onClick={() => {
              void runCommand(asCommandId('edit.redo'));
            }}
          >
            {t('cmd.edit.redo')}
          </button>
          <button
            type="button"
            data-testid="btn-merge-down"
            title={t('cmd.layer.mergeDown')}
            onClick={() => {
              void runCommand(asCommandId('layer.mergeDown'));
            }}
          >
            {t('channels.merge')}
          </button>
        </div>
      </header>

      {isElectronShell() ? null : <MenuBar />}

      <DocumentTabs />

      {optionsBarVisible ? <OptionsBar /> : null}

      <div className="psy-body">
        <Toolbar />
        <PanelHost
          edge="left"
          panels={panels}
          widthPx={260}
          leftWidthPx={260}
          dock={ensureDockPanels(
            dock,
            panels.map((p) => p.id),
          )}
          onDockChange={onDockChange}
        />
        <div className="psy-center-column">
          <main
            className="psy-canvas-region"
            data-testid="canvas-region"
            aria-label={a11y.canvas}
          >
            <div className="psy-viewport-wrap" ref={viewportWrapRef}>
              <ViewportHost
                width={viewportSize.width}
                height={viewportSize.height}
                transferToOffscreen={false}
                onSurfaceReady={onSurfaceReady}
                className="psy-document-canvas"
                data-testid="document-canvas"
              />
              <GridGuidesOverlay />
              <ArtboardsOverlay />
              <RulersOverlay />
              <ProxyViewBadge
                view={proxySnap.view}
                forceFullResolution={proxySnap.forceFullResolution}
                onRequestFullResolution={() => {
                  requestProxyFullResolution();
                  setProxySnap(getProxySession());
                  useSessionStore
                    .getState()
                    .setStatusMessage(
                      'Proxy View: rendering this viewport at full resolution',
                    );
                  // Re-blit so override takes effect immediately.
                  const canvas = document.querySelector(
                    '[data-testid="document-canvas"]',
                  ) as HTMLCanvasElement | null;
                  if (canvas && doc.width > 0) {
                    void import('../viewport/viewPresent.js').then((m) => {
                      m.blitDocCacheToViewport(
                        canvas,
                        doc.width,
                        doc.height,
                        view.zoom,
                        view.panX,
                        view.panY,
                      );
                    });
                  }
                }}
              />
              <div
                className="psy-core-chip"
                aria-live="polite"
                role="status"
                aria-label={a11y.statusBar}
              >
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
          <PanelHost
            edge="bottom"
            panels={panels}
            widthPx={rightDockPx}
            bottomHeightPx={180}
            dock={ensureDockPanels(
              dock,
              panels.map((p) => p.id),
            )}
            onDockChange={onDockChange}
          />
        </div>
        <PanelHost
          edge="right"
          panels={panels}
          initialActive="layers"
          widthPx={rightDockPx}
          dock={ensureDockPanels(
            dock,
            panels.map((p) => p.id),
          )}
          onDockChange={onDockChange}
        />
        <PanelHost
          edge="float"
          panels={panels}
          widthPx={rightDockPx}
          dock={ensureDockPanels(
            dock,
            panels.map((p) => p.id),
          )}
          onDockChange={onDockChange}
        />
      </div>

      <PerfHudHost />

      <footer className="psy-statusbar">
        <span className="psy-scrubby" data-testid="status-zoom">
          <button
            type="button"
            aria-label={t('a11y.zoomOut')}
            onClick={() => {
              setView(zoomAt(view, 1 / 1.25, doc.width / 2, doc.height / 2));
            }}
          >
            −
          </button>
          <span>{Math.round(view.zoom * 100)}%</span>
          <button
            type="button"
            aria-label={t('a11y.zoomIn')}
            onClick={() => {
              setView(zoomAt(view, 1.25, doc.width / 2, doc.height / 2));
            }}
          >
            +
          </button>
          <button
            type="button"
            aria-label={t('a11y.zoomReset')}
            onClick={() => {
              setView({ ...view, zoom: 1, panX: 0, panY: 0 });
            }}
          >
            100%
          </button>
        </span>
        <span data-testid="status-doc-size" title={t('status.docSize')}>
          {doc.width}×{doc.height}
          {doc.dirty ? ' •' : ''}
        </span>
        <span data-testid="status-profile" title={t('status.profile')}>
          {doc.colorSpace ?? 'srgb'}
        </span>
        <span
          data-testid="status-proof"
          title={t('status.proofTitle')}
        >
          {proofSnap.enabled
            ? `proof${proofSnap.gamutWarning ? '+gamut' : ''}${
                proofSnap.simulatePaperWhite ? '+paper' : ''
              }`
            : t('status.proofOff')}
        </span>
        <span data-testid="status-bit-depth" title={t('status.bitDepth')}>
          {doc.bitDepth ?? 8}-bit
        </span>
        <span data-testid="status-pointer" title={t('status.pointer')}>
          {pointerDoc
            ? `${pointerDoc.x}, ${pointerDoc.y}`
            : '—, —'}
        </span>
        <span data-testid="status-selection" title={t('status.selection')}>
          {selection && selection.width > 0
            ? `sel ${selection.width}×${selection.height}`
            : 'sel —'}
        </span>
        <span data-testid="status-active-layer">
          {doc.layers[doc.activeLayerId ?? '']?.name ?? '—'}
        </span>
        <span data-testid="status-tool">{tool}</span>
        <span data-testid="status-message">{statusMessage}</span>
        <span className="psy-status-hud">
          HUD {perfHudOpen ? 'on' : 'off'} · Ctrl/⌘+Alt+P
        </span>
      </footer>

      {recoveryOffer ? (
        <RecoveryOfferDialog
          offer={recoveryOffer}
          onDismiss={() => {
            setRecoveryOffer(null);
            (
              globalThis as unknown as { __psyRecoveryOffer?: RecoveryOffer }
            ).__psyRecoveryOffer = undefined;
            useSessionStore
              .getState()
              .setStatusMessage('Recovery dismissed — continue editing');
          }}
          onRestore={() => {
            setRecoveryOffer(null);
            (
              globalThis as unknown as { __psyRecoveryOffer?: RecoveryOffer }
            ).__psyRecoveryOffer = undefined;
            void runCommand(asCommandId('file.journalRecover'));
          }}
        />
      ) : null}

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />

      <VariablesDialogHost
        open={variablesOpen}
        onClose={() => setVariablesOpen(false)}
      />

      <BatchDialog
        open={batchOpen}
        sourceFolder={batchSource}
        destFolder={batchDest}
        actionName={batchAction}
        fileNameTemplate={batchTemplate}
        status={batchStatus}
        actionSuggestions={getActionSets()
          .flatMap((s) => s.actions.map((a) => a.name))
          .filter((n, i, arr) => arr.indexOf(n) === i)}
        onSource={setBatchSource}
        onDest={setBatchDest}
        onAction={setBatchAction}
        onTemplate={setBatchTemplate}
        onCancel={() => setBatchOpen(false)}
        onRun={() => {
          void (async () => {
            const { destPath, runBatch } = await import('../dialogs/batchRunner.js');
            // Prefer File System Access multi-pick when available; else demo plan.
            let names: string[] = ['photo1.psd', 'photo2.psd', 'photo3.psd'];
            let picked = false;
            try {
              const w = window as unknown as {
                showOpenFilePicker?: (opts: {
                  multiple: boolean;
                  types?: { description: string; accept: Record<string, string[]> }[];
                }) => Promise<FileSystemFileHandle[]>;
              };
              if (typeof w.showOpenFilePicker === 'function') {
                const handles = await w.showOpenFilePicker({
                  multiple: true,
                  types: [
                    {
                      description: 'Images / PSD',
                      accept: {
                        'image/*': ['.png', '.jpg', '.jpeg', '.tif', '.tiff', '.bmp', '.tga', '.hdr'],
                        'application/octet-stream': ['.psd', '.psb'],
                      },
                    },
                  ],
                });
                if (handles.length > 0) {
                  names = handles.map((h) => h.name);
                  picked = true;
                }
              }
            } catch {
              /* user cancel or unsupported */
            }
            const dest = batchDest || 'out';
            const actionLabel = batchAction || 'Default';
            const planned = names.map((f, i) =>
              destPath(batchTemplate, dest, f, i, actionLabel),
            );
            // Pure runner: O(1) retain — only log destinations (no pixel buffers).
            // When an action exists by name, play it once on the active document
            // after planning (web has no multi-doc FS; CLI owns folder throughput).
            await runBatch(
              {
                sourceFiles: names,
                destDir: dest,
                actionName: actionLabel,
                fileNameTemplate: batchTemplate,
              },
              async () => {
                /* plan-only on web; Electron/CLI own real FS write */
              },
            );
            let playNote = '';
            try {
              const {
                getActionSetsRaw,
                playNamedAction,
                getCurrentActionNames,
              } = await import('../panels/actions/actionsSession.js');
              const sets = getActionSetsRaw();
              let setName = getCurrentActionNames().setName;
              let found = false;
              for (const s of sets) {
                if (s.actions.some((a) => a.name === actionLabel)) {
                  setName = s.name;
                  found = true;
                  break;
                }
              }
              if (found) {
                const pr = await playNamedAction(setName, actionLabel);
                playNote = pr.ok
                  ? ` · played “${actionLabel}” on active doc`
                  : ` · play skipped: ${pr.message}`;
              }
            } catch {
              /* optional */
            }
            const msg =
              `Batch ${picked ? 'picked' : 'plan'}: action “${actionLabel}” · ` +
              `${names.length} file(s) → ${planned[0] ?? dest}` +
              playNote +
              (picked
                ? ' (dest paths planned; use CLI --input for unattended FS write)'
                : ' (demo names — pick files or use CLI)');
            setBatchStatus(msg);
            useSessionStore.getState().setStatusMessage(msg);
          })();
        }}
      />

      <ImageProcessorDialog
        open={ipOpen}
        sourceFolder={ipSource}
        saveAsJpeg={ipJpeg}
        jpegQuality={ipQuality}
        status={ipStatus}
        onSource={setIpSource}
        onJpeg={setIpJpeg}
        onQuality={setIpQuality}
        onCancel={() => setIpOpen(false)}
        onRun={() => {
          const fmt = ipJpeg ? `JPEG q${ipQuality}` : 'PNG';
          const msg = `Image Processor plan: ${ipSource || '(source)'} → ${fmt} (use Export for active doc; CLI for folders)`;
          setIpStatus(msg);
          useSessionStore.getState().setStatusMessage(msg);
        }}
      />

      <ColourRangeDialog
        open={colourRangeOpen}
        onClose={() => setColourRangeOpen(false)}
      />

      <LevelsDialog
        open={adjustKind === 'levels'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('levels', 'Levels', extraJson);
        }}
      />
      <CurvesDialog
        open={adjustKind === 'curves'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('curves', 'Curves', extraJson);
        }}
      />
      <BrightnessContrastDialog
        open={adjustKind === 'brightnessContrast'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter(
            'brightnessContrast',
            'Brightness/Contrast',
            extraJson,
          );
        }}
      />
      <ExposureDialog
        open={adjustKind === 'exposure'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('exposure', 'Exposure', extraJson);
        }}
      />
      <HueSaturationDialog
        open={adjustKind === 'hueSaturation'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('hueSaturation', 'Hue/Saturation', extraJson);
        }}
      />
      <ShadowsHighlightsDialog
        open={adjustKind === 'shadowsHighlights'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter(
            'shadowsHighlights',
            'Shadows/Highlights',
            extraJson,
          );
        }}
      />
      <ColorBalanceDialog
        open={adjustKind === 'colorBalance'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('colorBalance', 'Color Balance', extraJson);
        }}
      />
      <SmartSharpenDialog
        open={adjustKind === 'smartSharpen'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('smartSharpen', 'Smart Sharpen', extraJson);
        }}
      />
      <ReplaceColorDialog
        open={adjustKind === 'replaceColor'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('replaceColor', 'Replace Color', extraJson);
        }}
      />
      <PhotoFilterDialog
        open={adjustKind === 'photoFilter'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('photoFilter', 'Photo Filter', extraJson);
        }}
      />
      <VibranceDialog
        open={adjustKind === 'vibrance'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('vibrance', 'Vibrance', extraJson);
        }}
      />
      <BlackAndWhiteDialog
        open={adjustKind === 'blackAndWhite'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter(
            'blackAndWhite',
            'Black & White',
            extraJson,
          );
        }}
      />
      <ChannelMixerDialog
        open={adjustKind === 'channelMixer'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('channelMixer', 'Channel Mixer', extraJson);
        }}
      />
      <SelectiveColorDialog
        open={adjustKind === 'selectiveColor'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter(
            'selectiveColor',
            'Selective Color',
            extraJson,
          );
        }}
      />
      <SurfaceBlurDialog
        open={adjustKind === 'surfaceBlur'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('surfaceBlur', 'Surface Blur', extraJson);
        }}
      />
      <MotionBlurDialog
        open={adjustKind === 'motionBlur'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('motionBlur', 'Motion Blur', extraJson);
        }}
      />
      <UnsharpMaskDialog
        open={adjustKind === 'unsharpMask'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('unsharpMask', 'Unsharp Mask', extraJson);
        }}
      />
      <OffsetFilterDialog
        open={adjustKind === 'offsetFilter'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('offset', 'Offset', extraJson);
        }}
      />
      <GradientMapDialog
        open={adjustKind === 'gradientMap'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('gradientMap', 'Gradient Map', extraJson);
        }}
      />
      <CustomFilterDialog
        open={adjustKind === 'customFilter'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('custom', 'Custom Filter', extraJson);
        }}
      />
      <AddNoiseDialog
        open={adjustKind === 'addNoise'}
        onCancel={() => setAdjustKind(null)}
        onApply={(extraJson) => {
          setAdjustKind(null);
          void applyAdjustFilter('addNoise', 'Add Noise', extraJson);
        }}
      />

      <IndexedColorDialog
        open={indexedOpen}
        onCancel={() => setIndexedOpen(false)}
        onApply={(opts) => {
          setIndexedOpen(false);
          void (async () => {
            const {
              applyIndexed,
              setLastIndexedOptions,
            } = await import('../color/indexedHost.js');
            setLastIndexedOptions(opts);
            const id = useSessionStore.getState().document.activeLayerId;
            if (!id) return;
            try {
              const {
                coreLayerRgba,
                coreLoadLayerPixels,
                isCorePaintAvailable: online,
              } = await import('../viewport/corePaint.js');
              if (!online()) {
                useSessionStore
                  .getState()
                  .setStatusMessage('Indexed Color: core offline');
                return;
              }
              const exp = await coreLayerRgba(id, false);
              if (!exp || exp.width < 1) {
                useSessionStore
                  .getState()
                  .setStatusMessage('Indexed Color: empty layer');
                return;
              }
              try {
                const { notePaintUndoLabel } = await import(
                  '../history/paintUndoLabels.js'
                );
                notePaintUndoLabel(
                  `Indexed Color ${opts.colors} ${opts.dither}`,
                );
              } catch {
                /* */
              }
              const { rgba: out, colors } = applyIndexed(
                exp.rgba,
                exp.width,
                exp.height,
                opts,
              );
              await coreLoadLayerPixels(
                id,
                exp.left,
                exp.top,
                exp.width,
                exp.height,
                out,
              );
              const d = useSessionStore.getState().document;
              const canvas = document.querySelector<HTMLCanvasElement>(
                '[data-testid="document-canvas"]',
              );
              if (canvas) {
                const { coreFlattenToCanvas } = await import(
                  '../viewport/corePaint.js'
                );
                const v = useSessionStore.getState().view;
                await coreFlattenToCanvas(
                  canvas,
                  d.width,
                  d.height,
                  v.zoom,
                  v.panX,
                  v.panY,
                  { preferDirty: false },
                );
              }
              useSessionStore.getState().markDirty();
              useSessionStore
                .getState()
                .setStatusMessage(
                  `Image Mode: Indexed Color (${colors} colors · ${opts.source} · ${opts.dither})`,
                );
            } catch (e) {
              useSessionStore
                .getState()
                .setStatusMessage(
                  `Indexed Color failed: ${e instanceof Error ? e.message : String(e)}`,
                );
            }
          })();
        }}
      />

      <BitmapDialog
        open={bitmapOpen}
        onCancel={() => setBitmapOpen(false)}
        onApply={(opts) => {
          setBitmapOpen(false);
          void (async () => {
            const { applyBitmap, setLastBitmapOptions } = await import(
              '../color/indexedHost.js'
            );
            setLastBitmapOptions(opts);
            const id = useSessionStore.getState().document.activeLayerId;
            if (!id) return;
            try {
              const {
                coreLayerRgba,
                coreLoadLayerPixels,
                isCorePaintAvailable: online,
              } = await import('../viewport/corePaint.js');
              if (!online()) {
                useSessionStore
                  .getState()
                  .setStatusMessage('Bitmap: core offline');
                return;
              }
              const exp = await coreLayerRgba(id, false);
              if (!exp || exp.width < 1) {
                useSessionStore
                  .getState()
                  .setStatusMessage('Bitmap: empty layer');
                return;
              }
              try {
                const { notePaintUndoLabel } = await import(
                  '../history/paintUndoLabels.js'
                );
                notePaintUndoLabel(`Bitmap ${opts.method} ${opts.threshold}`);
              } catch {
                /* */
              }
              const out = applyBitmap(
                exp.rgba,
                exp.width,
                exp.height,
                opts,
              );
              await coreLoadLayerPixels(
                id,
                exp.left,
                exp.top,
                exp.width,
                exp.height,
                out,
              );
              const d = useSessionStore.getState().document;
              const canvas = document.querySelector<HTMLCanvasElement>(
                '[data-testid="document-canvas"]',
              );
              if (canvas) {
                const { coreFlattenToCanvas } = await import(
                  '../viewport/corePaint.js'
                );
                const v = useSessionStore.getState().view;
                await coreFlattenToCanvas(
                  canvas,
                  d.width,
                  d.height,
                  v.zoom,
                  v.panX,
                  v.panY,
                  { preferDirty: false },
                );
              }
              useSessionStore.getState().markDirty();
              useSessionStore
                .getState()
                .setStatusMessage(
                  `Image Mode: Bitmap (${opts.method} · thr ${opts.threshold})`,
                );
            } catch (e) {
              useSessionStore
                .getState()
                .setStatusMessage(
                  `Bitmap failed: ${e instanceof Error ? e.message : String(e)}`,
                );
            }
          })();
        }}
      />

      <FilterParamDialog
        open={filterParam != null}
        title={filterParam?.title ?? 'Filter'}
        paramLabel={filterParam?.paramLabel ?? 'Parameter'}
        initial={filterParam?.initial ?? 1}
        min={filterParam?.min ?? 0}
        max={filterParam?.max ?? 100}
        step={filterParam?.step ?? 1}
        onCancel={() => setFilterParam(null)}
        onApply={(param) => {
          const spec = filterParam;
          setFilterParam(null);
          if (!spec) return;
          void (async () => {
            const id = useSessionStore.getState().document.activeLayerId;
            if (!id || !isCorePaintAvailable()) return;
            try {
              const { notePaintUndoLabel } = await import(
                '../history/paintUndoLabels.js'
              );
              notePaintUndoLabel(`${spec.title} ${param}`);
            } catch {
              /* */
            }
            const { coreApplyPaintFilter, coreFlattenToCanvas } = await import(
              '../viewport/corePaint.js'
            );
            const ok = await coreApplyPaintFilter(
              id,
              spec.filter as import('../viewport/corePaint.js').PaintFilterName,
              param,
            );
            const d = useSessionStore.getState().document;
            const v = useSessionStore.getState().view;
            const canvas = document.querySelector<HTMLCanvasElement>(
              '[data-testid="document-canvas"]',
            );
            if (canvas) {
              await coreFlattenToCanvas(
                canvas,
                d.width,
                d.height,
                v.zoom,
                v.panX,
                v.panY,
                { preferDirty: false },
              );
            }
            useSessionStore.getState().markDirty();
            useSessionStore
              .getState()
              .setStatusMessage(
                ok
                  ? `${spec.title}: ${param}`
                  : `${spec.title} failed`,
              );
          })();
        }}
      />

      <BlurGalleryWorkspace
        open={blurGalleryOpen}
        kind={blurGalleryKind}
        blurRadius={blurGalleryRadius}
        onKind={setBlurGalleryKind}
        onBlurRadius={setBlurGalleryRadius}
        onCancel={() => {
          setBlurGalleryOpen(false);
          useSessionStore.getState().setStatusMessage('Blur Gallery cancelled');
        }}
        onOk={() => {
          void (async () => {
            const id = useSessionStore.getState().document.activeLayerId;
            setBlurGalleryOpen(false);
            if (!id || !isCorePaintAvailable()) {
              useSessionStore
                .getState()
                .setStatusMessage('Blur Gallery: need active layer + core');
              return;
            }
            const filter = blurGalleryToPaintFilter(blurGalleryKind);
            const { coreApplyPaintFilter, coreFlattenToCanvas } = await import(
              '../viewport/corePaint.js'
            );
            try {
              const { notePaintUndoLabel } = await import(
                '../history/paintUndoLabels.js'
              );
              notePaintUndoLabel(`Blur Gallery ${blurGalleryKind}`);
            } catch {
              /* optional */
            }
            const ok = await coreApplyPaintFilter(
              id,
              filter,
              blurGalleryRadius,
            );
            const d = useSessionStore.getState().document;
            const v = useSessionStore.getState().view;
            const canvas = document.querySelector<HTMLCanvasElement>(
              '[data-testid="document-canvas"]',
            );
            if (canvas) {
              await coreFlattenToCanvas(
                canvas,
                d.width,
                d.height,
                v.zoom,
                v.panX,
                v.panY,
                { preferDirty: false },
              );
            }
            useSessionStore.getState().markDirty();
            useSessionStore
              .getState()
              .setStatusMessage(
                ok
                  ? `Blur Gallery ${blurGalleryKind} (${filter}) r=${blurGalleryRadius}`
                  : 'Blur Gallery failed',
              );
          })();
        }}
      />

      <LiquifyWorkspace
        open={liquifyOpen}
        tool={liquifyUi.tool}
        size={liquifyUi.size}
        density={liquifyUi.density}
        pressure={liquifyUi.pressure}
        docW={doc.width}
        docH={doc.height}
        hasDisplacement={liquifyUi.hasDisplacement}
        onTool={(t: LiquifyTool) => {
          setLiquifyTool(t);
          setLiquifyUi(getLiquifySession());
        }}
        onSize={(n) => {
          setLiquifySize(n);
          setLiquifyUi(getLiquifySession());
        }}
        onDensity={(n) => {
          setLiquifyDensity(n);
          setLiquifyUi(getLiquifySession());
        }}
        onPressure={(n) => {
          setLiquifyPressure(n);
          setLiquifyUi(getLiquifySession());
        }}
        onDab={(x, y) => {
          liquifyDabAtDoc(x, y, 0);
          setLiquifyUi(getLiquifySession());
        }}
        onReconstructAll={() => {
          liquifyReconstructAll();
          setLiquifyUi(getLiquifySession());
        }}
        onCancel={() => {
          endLiquifySession();
          setLiquifyOpen(false);
          setLiquifyUi(getLiquifySession());
          useSessionStore.getState().setStatusMessage('Liquify cancelled');
        }}
        onOk={() => {
          void (async () => {
            const id = useSessionStore.getState().document.activeLayerId;
            const mesh = takeLiquifyMesh();
            endLiquifySession();
            setLiquifyOpen(false);
            setLiquifyUi(getLiquifySession());
            if (!id || !mesh || !isCorePaintAvailable()) {
              useSessionStore
                .getState()
                .setStatusMessage('Liquify: need active layer + core');
              return;
            }
            const { coreApplyLiquifyMesh, coreFlattenToCanvas } = await import(
              '../viewport/corePaint.js'
            );
            const ok = await coreApplyLiquifyMesh(id, mesh);
            const d = useSessionStore.getState().document;
            const v = useSessionStore.getState().view;
            const canvas = document.querySelector<HTMLCanvasElement>(
              '[data-testid="document-canvas"]',
            );
            if (canvas) {
              await coreFlattenToCanvas(
                canvas,
                d.width,
                d.height,
                v.zoom,
                v.panX,
                v.panY,
                { preferDirty: false },
              );
            }
            useSessionStore.getState().markDirty();
            useSessionStore
              .getState()
              .setStatusMessage(ok ? 'Liquify applied' : 'Liquify failed');
          })();
        }}
      />

      <FilterGalleryDialog
        open={filterGalleryOpen}
        onClose={() => setFilterGalleryOpen(false)}
        onApply={(item: FilterGalleryItem, param: number) => {
          void (async () => {
            const id = useSessionStore.getState().document.activeLayerId;
            if (!id || !isCorePaintAvailable()) {
              useSessionStore
                .getState()
                .setStatusMessage('Filter Gallery: need active layer + core');
              return;
            }
            try {
              const { notePaintUndoLabel } = await import(
                '../history/paintUndoLabels.js'
              );
              notePaintUndoLabel(item.label);
            } catch {
              /* */
            }
            const { coreApplyPaintFilter, coreFlattenToCanvas } = await import(
              '../viewport/corePaint.js'
            );
            const ok = await coreApplyPaintFilter(
              id,
              item.filter as import('../viewport/corePaint.js').PaintFilterName,
              param,
              null,
              'galleryFilter',
            );
            const d = useSessionStore.getState().document;
            const v = useSessionStore.getState().view;
            const canvas = document.querySelector<HTMLCanvasElement>(
              '[data-testid="document-canvas"]',
            );
            if (canvas) {
              await coreFlattenToCanvas(
                canvas,
                d.width,
                d.height,
                v.zoom,
                v.panX,
                v.panY,
                { preferDirty: false },
              );
            }
            useSessionStore.getState().markDirty();
            useSessionStore
              .getState()
              .setStatusMessage(
                ok
                  ? `Filter Gallery: ${item.label} (p=${param})`
                  : `Filter Gallery failed: ${item.label}`,
              );
          })();
        }}
      />

      <MissingFontsDialog
        open={missingFonts.length > 0}
        fonts={missingFonts}
        onReplace={(original, replacement) => {
          setFontReplacements((prev) => {
            const next = { ...prev, [original]: replacement };
            (
              globalThis as unknown as {
                __psyFontReplacements?: Record<string, string>;
              }
            ).__psyFontReplacements = next;
            return next;
          });
          setMissingFonts((prev) =>
            prev.map((f) =>
              f.originalName === original
                ? { ...f, replacementName: replacement }
                : f,
            ),
          );
          useSessionStore
            .getState()
            .setStatusMessage(
              `Font display: “${original}” → “${replacement}” (original preserved)`,
            );
        }}
        onContinue={() => {
          setMissingFonts([]);
          useSessionStore
            .getState()
            .setStatusMessage(
              'Missing fonts dismissed — original names preserved for PSD',
            );
        }}
      />

      <LayerStyleDialog
        open={styleOpen}
        onClose={() => {
          setStyleOpen(false);
        }}
        onApply={(effect, enabled, params) => {
          const d = useSessionStore.getState().document;
          const layerId = d.activeLayerId;
          if (!layerId || !isCorePaintAvailable()) {
            useSessionStore
              .getState()
              .setStatusMessage('Layer Style: need active layer + core paint');
            return;
          }
          const styleParams =
            enabled && params
              ? {
                  distance: params.distance,
                  size: params.size,
                  opacity: Math.round((params.opacityPct / 100) * 255),
                  merge: params.merge === true,
                  color: (() => {
                    const h = params.colorHex.replace('#', '');
                    if (h.length !== 6) return undefined;
                    const n = parseInt(h, 16);
                    return [
                      (n >> 16) & 255,
                      (n >> 8) & 255,
                      n & 255,
                    ] as [number, number, number];
                  })(),
                  spread: params.spread,
                  choke: params.choke,
                  noise: params.noise,
                  angleDeg: params.angleDeg,
                  useGlobalLight: params.useGlobalLight,
                }
              : undefined;
          void (async () => {
            // Pattern Overlay: push chosen/last defined pattern into paint host so flatten can tile it.
            let patternNote = '';
            if (enabled && effect === 'patternOverlay') {
              const { listPatterns, getPatternPixels } = await import(
                '../patterns/patternStore.js'
              );
              const list = listPatterns();
              const wantId = params?.patternId;
              const chosen =
                (wantId ? list.find((p) => p.id === wantId) : undefined) ??
                list[list.length - 1];
              if (chosen) {
                const px = getPatternPixels(chosen.id);
                if (px) {
                  const okDef = await coreDefinePaintPattern(
                    chosen.id,
                    chosen.name,
                    chosen.width,
                    chosen.height,
                    px,
                  );
                  patternNote = okDef
                    ? ` · pattern “${chosen.name}”`
                    : ' · pattern define failed';
                } else {
                  patternNote = ' · pattern has no pixel tile';
                }
              } else {
                patternNote = ' · no defined pattern (Edit ▸ Define Pattern first)';
              }
            }
            const before = useSessionStore.getState().document;
            const { withStructuralSnapshot } = await import(
              '../history/structuralHistory.js'
            );
            const resolvedPatternId =
              effect === 'patternOverlay'
                ? params?.patternId ??
                  (
                    await import('../patterns/patternStore.js')
                  ).resolveFillPatternId() ??
                  undefined
                : styleParams?.patternId;
            const ok = await withStructuralSnapshot('Layer Style', before, () =>
              coreSetPaintLayerStyle(
                layerId,
                effect,
                enabled,
                {
                  ...styleParams,
                  patternId: resolvedPatternId,
                },
              ),
            );
            const canvas = document.querySelector<HTMLCanvasElement>(
              '[data-testid="document-canvas"]',
            );
            if (ok && canvas && coreDocumentHasPixels()) {
              const v = useSessionStore.getState().view;
              // Style changes can expand exterior — force full flatten and
              // drop the doc-cache so the ROI patcher can't paper over the
              // new shadow with the pre-style composite (handoff item 3).
              const vp = await import('../viewport/viewPresent.js');
              vp.clearDocCache();
              void coreFlattenToCanvas(
                canvas,
                d.width,
                d.height,
                v.zoom,
                v.panX,
                v.panY,
                { preferDirty: false },
              );
            }
            useSessionStore.getState().setStatusMessage(
              ok
                ? enabled
                  ? `Layer Style: ${effect} (d=${params?.distance ?? '—'} s=${params?.size ?? '—'})${patternNote}`
                  : 'Layer Style cleared'
                : 'Layer Style failed',
            );
          })();
        }}
        onCommand={(cmd) => {
          if (cmd.type === 'SetGlobalLight') {
            const p = cmd.payload as { angleDeg?: number; altitudeDeg?: number };
            const angle = typeof p.angleDeg === 'number' ? p.angleDeg : 30;
            const alt = typeof p.altitudeDeg === 'number' ? p.altitudeDeg : 30;
            if (!isCorePaintAvailable()) {
              useSessionStore
                .getState()
                .setStatusMessage('Global Light: core paint unavailable');
              return;
            }
            void coreSetGlobalLight(angle, alt).then((ok) => {
              const d = useSessionStore.getState().document;
              const canvas = document.querySelector<HTMLCanvasElement>(
                '[data-testid="document-canvas"]',
              );
              if (ok && canvas && coreDocumentHasPixels()) {
                const v = useSessionStore.getState().view;
                void coreFlattenToCanvas(
                  canvas,
                  d.width,
                  d.height,
                  v.zoom,
                  v.panX,
                  v.panY,
                  { preferDirty: false },
                );
              }
              useSessionStore
                .getState()
                .setStatusMessage(
                  ok
                    ? `Global Light ${angle}° / ${alt}°`
                    : 'Global Light failed',
                );
            });
            return;
          }
          useSessionStore
            .getState()
            .setStatusMessage(`Layer Style: ${cmd.type}`);
        }}
      />
    </div>
  );
}