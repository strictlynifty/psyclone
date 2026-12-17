/**
 * `@psyclone/ui` — layer 5 of `03` §2's cake.
 *
 * Panels, menus, options bar, dialogs, viewport host, overlay renderer, tool UI, input
 * capture. Phase 0 ships the app shell and nothing else (`09` §4 Phase 0 scope-out:
 * "Any panel other than an empty shell").
 *
 * `03` §2.1: **React components may not import from `apps/desktop`. The UI cannot know
 * it is inside Electron.**
 */

export { AppShell } from './app/AppShell.js';
export { PerfHudHost } from './perf/PerfHudHost.js';
export { createPerfHud } from './perf/hud/perfHud.js';
export type {
  CrossingCounts,
  PerfHud,
  PerfHudOptions,
  PerfHudSources,
  TileCacheReadout,
} from './perf/hud/perfHud.js';
export { createHudSources, resetBackendProbe } from './perf/hud/hudSources.js';
export {
  DEFAULT_PROXY_VIEW_THRESHOLD,
  estimatePinnedAtZoom,
  evaluateProxyView,
  fullResolutionActionLabel,
  proxyModeIsProxy,
  proxyModeScale,
  proxyViewBadgeText,
  suggestProxyMode,
} from './services/proxyView.js';
export type { ProxyMode, ProxyViewState } from './services/proxyView.js';
export {
  clearProxyFullResolution,
  getProxySession,
  proxyPresentReduced,
  requestProxyFullResolution,
  setProxyBudgetBytes,
  setProxyMode,
  setProxyPinnedBytes,
  setProxyThreshold,
  subscribeProxySession,
} from './services/proxySession.js';
export type { ProxySessionSnapshot } from './services/proxySession.js';
export { ProxyViewBadge } from './viewport/ProxyViewBadge.js';
export {
  DEFAULT_SPARKLINE_PALETTE,
  drawSparkline,
  FRAME_BUDGET_US,
  FRAME_WARN_US,
  resolveSparklinePalette,
  SPARKLINE_FRAMES,
} from './perf/hud/sparkline.js';
export type { Sparkline2D, SparklineOptions, SparklinePalette } from './perf/hud/sparkline.js';
export {
  connectCore,
  coreGeneration,
  coreHandle,
  disconnectCore,
  onCoreReloaded,
  reloadCore,
} from './app/coreConnection.js';
export type { CoreConnection } from './app/coreConnection.js';
export { ViewportHost } from './viewport/ViewportHost.js';
export type { ViewportGeometry, ViewportHostProps } from './viewport/ViewportHost.js';
export { InputRouter, BUILTIN_TOOLS } from './tools/framework.js';
export type {
  PointerPhase,
  PointerSample,
  ToolDescriptor,
  ToolId,
  ToolIntent,
  ToolSession,
} from './tools/framework.js';
export { OverlayRenderer } from './viewport/overlay/OverlayRenderer.js';
export type { OverlayBounds, OverlayScene } from './viewport/overlay/OverlayRenderer.js';

export { openBySignature, sniffFormat } from './commands/file/open.js';
export type { OpenFormat, OpenResult } from './commands/file/open.js';
export { PanelHost } from './app/PanelHost.js';
export { OptionsBar } from './app/OptionsBar.js';
export { LayersPanel } from './panels/layers/LayersPanel.js';
export { paintLayerThumbnail } from './services/thumbnail.js';
export { useBucketTool } from './viewport/useBucketTool.js';
export { useMagicWandTool } from './viewport/useMagicWandTool.js';
export { registerDefaultKeymap, DEFAULT_KEYMAP } from './keymap/default.js';
export {
  parseAccelerator,
  matchesAccelerator,
  matchesParsed,
  formatAccelerator,
} from './keymap/accelerator.js';
export type { ParsedAccelerator } from './keymap/accelerator.js';
export {
  findMatchingCommand,
  useAcceleratorDispatcher,
} from './keymap/useAcceleratorDispatcher.js';
export { MenuBar } from './app/MenuBar.js';
export type { MenuBarProps } from './app/MenuBar.js';
export { isElectronShell } from './app/shellEnv.js';
export { ScrubbySlider } from './widgets/ScrubbySlider.js';
export { parseNumericExpression } from './widgets/numeric.js';
export { PreferencesPanel } from './panels/preferences/PreferencesPanel.js';
export * from './modal/ModalSession.js';
export {
  t,
  setLocale,
  getLocale,
  initLocale,
  formatNumber,
  formatUnit,
  SUPPORTED_LOCALES,
  catalogCoverage,
  englishKeys,
} from './i18n/index.js';
export type { LocaleId, MessageCatalog } from './i18n/index.js';
export { antsMode, drawAnts, ANTS_SEGMENT_BUDGET } from './viewport/overlay/ants.js';
export { CurveEditor, pointsToLut } from './widgets/CurveEditor.js';
export type { CurvePoint, CurveEditorProps } from './widgets/CurveEditor.js';
export { GradientEditor } from './widgets/GradientEditor.js';
export { ColorPicker, SAMPLE_SIZES } from './widgets/ColorPicker.js';
export { PAINT_TOOLS, paintTool } from './tools/paint/index.js';
export { clampCrop, DEFAULT_CROP } from './tools/crop/index.js';
export type { CropOptions, CropRect } from './tools/crop/index.js';
export { defaultTransform, handlePositions, transformMatrix } from './tools/transform/index.js';
export { registerSelectCommands } from './commands/select/index.js';
export { backingStoreSize, onDisplayMetricsChanged, resizeCanvasBacking } from './viewport/dpr.js';
export { assessInkHealth, coalescedSamples } from './viewport/input/pen.js';
