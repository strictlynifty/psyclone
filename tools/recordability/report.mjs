/**
 * Recordability report generator — **P6-01** CI gate.
 * Writes docs/command-recordability.md from the seed list mirrored in TS
 * (must stay in sync with crates/psyclone-core/src/history/record.rs).
 *
 * For full fidelity, prefer a cargo-bin later; this TS mirror fails CI if
 * non-recordable lacks a reason.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');

/** Mirror of seed_command_registry — keep aligned with crates/.../history/record.rs. */
const REGISTRY = [
  { id: 'setLayerOpacity', recordable: true, reason: null },
  { id: 'setLayerFillOpacity', recordable: true, reason: null },
  { id: 'setLayerClipping', recordable: true, reason: null },
  { id: 'setLayerVisible', recordable: true, reason: null },
  { id: 'setLayerName', recordable: true, reason: null },
  { id: 'deleteLayer', recordable: true, reason: null },
  { id: 'mergeDown', recordable: true, reason: null },
  { id: 'reorderLayer', recordable: true, reason: null },
  { id: 'flattenVisible', recordable: true, reason: null },
  { id: 'setLayerLocked', recordable: true, reason: null },
  { id: 'translateLayer', recordable: true, reason: null },
  { id: 'setLayerColorLabel', recordable: true, reason: null },
  { id: 'setSmartPlacement', recordable: true, reason: null },
  { id: 'newLayer', recordable: true, reason: null },
  { id: 'newGroup', recordable: true, reason: null },
  { id: 'fillLayer', recordable: true, reason: null },
  { id: 'floodFill', recordable: true, reason: null },
  { id: 'cropDocument', recordable: true, reason: null },
  { id: 'flipDocument', recordable: true, reason: null },
  { id: 'rotateDocument', recordable: true, reason: null },
  { id: 'flipLayer', recordable: true, reason: null },
  { id: 'clearLayerRect', recordable: true, reason: null },
  { id: 'selectAll', recordable: true, reason: null },
  { id: 'deselect', recordable: true, reason: null },
  { id: 'selectRect', recordable: true, reason: null },
  { id: 'selectInverse', recordable: true, reason: null },
  { id: 'selectModify', recordable: true, reason: null },
  { id: 'selectMagicWand', recordable: true, reason: null },
  { id: 'selectTransparency', recordable: true, reason: null },
  { id: 'selectEllipse', recordable: true, reason: null },
  { id: 'selectPolygon', recordable: true, reason: null },
  { id: 'addLayerMask', recordable: true, reason: null },
  { id: 'revealAllLayerMask', recordable: true, reason: null },
  { id: 'hideAllLayerMask', recordable: true, reason: null },
  { id: 'applyLayerMask', recordable: true, reason: null },
  { id: 'deleteLayerMask', recordable: true, reason: null },
  { id: 'applyGradient', recordable: true, reason: null },
  { id: 'strokeSelection', recordable: true, reason: null },
  { id: 'transformLayer', recordable: true, reason: null },
  { id: 'selectionToWorkPath', recordable: true, reason: null },
  { id: 'workPathToSelection', recordable: true, reason: null },
  { id: 'setWorkPathRect', recordable: true, reason: null },
  { id: 'setWorkPathPolyline', recordable: true, reason: null },
  { id: 'fadeLastOp', recordable: true, reason: null },
  { id: 'selectQuick', recordable: true, reason: null },
  { id: 'selectColourRange', recordable: true, reason: null },
  { id: 'workPathBoolean', recordable: true, reason: null },
  { id: 'selectLayerChannel', recordable: true, reason: null },
  { id: 'patchSelection', recordable: true, reason: null },
  { id: 'setGlobalLight', recordable: true, reason: null },
  { id: 'fillPaintPattern', recordable: true, reason: null },
  { id: 'setLayerStyle', recordable: true, reason: null },
  { id: 'rasterizeLayerStyle', recordable: true, reason: null },
  { id: 'selectionToExtraChannel', recordable: true, reason: null },
  { id: 'extraChannelToSelection', recordable: true, reason: null },
  { id: 'cloneStamp', recordable: true, reason: null },
  { id: 'healBrush', recordable: true, reason: null },
  { id: 'spotHeal', recordable: true, reason: null },
  { id: 'smudge', recordable: true, reason: null },
  { id: 'redEye', recordable: true, reason: null },
  { id: 'backgroundEraser', recordable: true, reason: null },
  { id: 'dodgeBurn', recordable: true, reason: null },
  { id: 'definePaintPattern', recordable: true, reason: null },
  { id: 'snapshotSmartSource', recordable: true, reason: null },
  { id: 'clearSmartSource', recordable: true, reason: null },
  { id: 'restoreSmartSource', recordable: true, reason: null },
  { id: 'reevalSmartFilters', recordable: true, reason: null },
  { id: 'setSmartFilterMask', recordable: true, reason: null },
  { id: 'clearSmartFilterMask', recordable: true, reason: null },
  { id: 'paintStroke', recordable: true, reason: null },
  { id: 'setBlendMode', recordable: true, reason: null },
  { id: 'applyFilter', recordable: true, reason: null },
  { id: 'resizeDocument', recordable: true, reason: null },
  { id: 'convertProfile', recordable: true, reason: null },
  { id: 'applyLayerComp', recordable: true, reason: null },
  { id: 'newLayerComp', recordable: true, reason: null },
  { id: 'liquifyCommit', recordable: true, reason: null },
  { id: 'galleryFilter', recordable: true, reason: null },
  { id: 'exportPng', recordable: true, reason: null },
  { id: 'exportJpeg', recordable: true, reason: null },
  { id: 'exportTiff', recordable: true, reason: null },
  { id: 'openDocument', recordable: true, reason: null },
  { id: 'closeDocument', recordable: true, reason: null },
  { id: 'duplicateLayer', recordable: true, reason: null },
  { id: 'newArtboard', recordable: true, reason: null },
  { id: 'setArtboardMembership', recordable: true, reason: null },
  { id: 'setLayerMaskParams', recordable: true, reason: null },
  {
    id: 'viewPan',
    recordable: false,
    reason: 'viewport navigation is session UI, not document state',
  },
  {
    id: 'viewZoom',
    recordable: false,
    reason: 'viewport zoom is session UI, not document state',
  },
  {
    id: 'toolSwitch',
    recordable: false,
    reason: 'tool selection is UI chrome, not a document command',
  },
  {
    id: 'openPreferences',
    recordable: false,
    reason: 'preferences dialog is app chrome',
  },
  {
    id: 'toggleHud',
    recordable: false,
    reason: 'performance HUD is developer chrome',
  },
  {
    id: 'viewProofColors',
    recordable: false,
    reason: 'soft-proof toggle is display chrome (P6-19), not document history',
  },
  {
    id: 'viewGamutWarning',
    recordable: false,
    reason: 'gamut warning is display chrome (P6-19)',
  },
  {
    id: 'viewSimulatePaperWhite',
    recordable: false,
    reason: 'paper white simulation is display chrome (P6-19)',
  },
  {
    id: 'openBatchDialog',
    recordable: false,
    reason: 'Batch dialog is automate chrome; file ops record separately',
  },
  {
    id: 'openVariablesDialog',
    recordable: false,
    reason: 'Variables dialog is automate chrome',
  },
];

const errs = [];
const seen = new Set();
for (const r of REGISTRY) {
  if (seen.has(r.id)) errs.push(`duplicate ${r.id}`);
  seen.add(r.id);
  if (!r.recordable && !r.reason) errs.push(`${r.id} non-recordable without reason`);
  if (r.recordable && r.reason) errs.push(`${r.id} recordable with reason`);
}

let md = `# Command recordability report\n\nGenerated: ${new Date().toISOString()}\n\n`;
md += `| ID | Recordable | Reason |\n|---|---|---|\n`;
for (const r of REGISTRY) {
  md += `| ${r.id} | ${r.recordable ? 'yes' : 'no'} | ${r.reason ?? '—'} |\n`;
}

const out = join(root, 'docs/command-recordability.md');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, md);
console.log('wrote', out, 'commands', REGISTRY.length);
if (errs.length) {
  console.error(errs);
  process.exit(1);
}
console.log('recordability audit OK');
