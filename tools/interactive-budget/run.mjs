/**
 * Interactive 60-layer cost model harness — Phase 3 exit #3 documentation.
 * Not a product wall-clock gate (needs ref-machine wasm flatten).
 *
 * Usage: node tools/interactive-budget/run.mjs
 */
const layers = 60;
const adjustments = 20;
const canvas = 2048 * 2048;
const roi = 256 * 256;
const nsPerLayerPixel = 0.05;

function msFull(layersN, pixels) {
  return (layersN * pixels * nsPerLayerPixel) / 1e6;
}
function msRoiSparse(layersN, roiPx, emptyFrac = 0.75) {
  const effective = Math.max(1, Math.ceil(layersN * (1 - emptyFrac)));
  return (effective * roiPx * nsPerLayerPixel) / 1e6;
}

const full = msFull(layers + adjustments, canvas);
const roiMs = msRoiSparse(layers + adjustments, roi);
const report = {
  suite: 'interactive_budget_exit3',
  model: 'synthetic-cost (not wall-clock)',
  layers,
  adjustments,
  canvasPx: canvas,
  dirtyRoiPx: roi,
  estimateFullMs: Number(full.toFixed(2)),
  estimateRoiSparseMs: Number(roiMs.toFixed(2)),
  productGateMs: 100,
  roiUnderGate: roiMs < 100,
  fullUnderGate: full < 100,
  note:
    'ROI + empty-layer skip path is the interactive path. Full canvas 60L not claimed under 100ms without measurement.',
  related: [
    'packages/ui/test/interactiveWallClock.test.ts',
    'crates/psyclone-core paint empty-layer skip',
  ],
};
console.log(JSON.stringify(report, null, 2));
if (!report.roiUnderGate) process.exit(1);
