/**
 * File commands that mutate session state — testable shell actions.
 */

import {
  asCommandId,
  collectMirrorPixelIds,
  mirrorFromCoreLayers,
  mirrorFromPsdIngest,
  registerCommand,
  registerOrReplaceCommand,
  runCommand,
  useSessionStore,
  type MirrorIngestNode,
} from '@psyclone/ui-state';
import type { IngestedNode } from '@psyclone/psd-ts';

import {
  collectPixelLayers,
  coreCropWorkspace,
  coreDodgeBurn,
  coreDuplicateLayer,
  coreReorderLayer,
  coreEnsureLayer,
  coreExportPsy,
  coreFillLayer,
  coreFlattenRgbaBytes,
  coreFlattenToCanvas,
  coreFlattenVisible,
  coreFlip,
  coreImportPsy,
  coreLoadFullCanvas,
  coreLoadIngestedDocument,
  coreLoadLayerPixels,
  coreLayerContentBounds,
  coreLayerRgba,
  coreLayerStyleJson,
  coreRasterizeLayerStyle,
  coreClearLayerRect,
  coreApplyPaintFilter,
  coreMergeDown,
  corePatchSelection,
  coreClearSmartSource,
  coreReevalSmartFilters,
  coreRestoreSmartSource,
  coreSnapshotSmartSource,
  coreRedoPaint,
  coreRemoveLayer,
  coreResize,
  coreRotate90,
  coreSetDisplayInvert,
  coreSetDisplayLut,
  coreSyncNewDocument,
  coreUndoPaint,
  coreWorkspaceInfo,
  isCorePaintAvailable,
  setPaintDocumentId,
  type PaintFilterName,
} from '../../viewport/corePaint.js';
import { clampCrop } from '../../tools/crop/index.js';
import {
  assignProfile,
  convertRgba8Profile,
  getDocumentProfile,
  noteConvert,
  profileStatusLine,
  type WorkingSpace,
} from '../../color/profileSession.js';
import {
  setPresentDisplayInvert,
  setPresentDisplayLut,
} from '../../viewport/presentSession.js';
import { openBySignature } from './open.js';
import { readPsyLayerNames } from './psyManifest.js';
import { registerFileCommands } from './save.js';

function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      resolve(input.files?.[0] ?? null);
    };
    input.click();
  });
}

function presentCore(docW: number, docH: number): void {
  const canvas = document.querySelector<HTMLCanvasElement>(
    '[data-testid="document-canvas"]',
  );
  if (!canvas) return;
  const v = useSessionStore.getState().view;
  void coreFlattenToCanvas(canvas, docW, docH, v.zoom, v.panX, v.panY);
}

/** Map ingested PSD tree → mirror tree (groups preserved). */
function ingestTreeToMirror(nodes: readonly IngestedNode[]): MirrorIngestNode[] {
  return nodes.map((n): MirrorIngestNode => {
    if (n.kind === 'group') {
      return {
        kind: 'group',
        name: n.name,
        blendMode: n.blendMode,
        opacity: n.opacity,
        open: n.open,
        children: ingestTreeToMirror(n.children),
      };
    }
    return {
      name: n.name,
      blendMode: n.blendMode,
      opacity: n.opacity,
      visible: n.visible,
      clipping: n.clipping,
    };
  });
}

export function registerShellFileCommands(): void {
  const run = () => useSessionStore.getState();

  // Native Electron menu dispatches these shell ids (apps/desktop menu/buildMenu).
  try {
    registerOrReplaceCommand({
      id: asCommandId('ShowAbout'),
      label: 'About Psyclone',
      menuPath: ['Help'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        void import('../../registry/index.js').then(({ registrySummary }) => {
          run().setStatusMessage(
            `Psyclone — raster editor · ps.strictlynifty.xyz · ${registrySummary()}`,
          );
        });
      },
    });
  } catch {
    /* already */
  }
  try {
    registerOrReplaceCommand({
      id: asCommandId('help.about'),
      label: 'Psyclone Help',
      menuPath: ['Help'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        run().setStatusMessage(
          'Help: menus · paint · Export · Automate · human gates: docs/human-required.md · https://ps.strictlynifty.xyz',
        );
      },
    });
  } catch {
    /* already */
  }
  try {
    registerOrReplaceCommand({
      id: asCommandId('help.humanRequired'),
      label: 'Human-required gates…',
      menuPath: ['Help'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        // Status-only pointer: agents must not self-bless goldens (see docs/human-required.md).
        run().setStatusMessage(
          'Human-required: A style goldens · B 3-OS glyphs · C packaged kill · D B.1 laptop · E ADR-025 codecs · F PS open · G iPad — see docs/human-required.md',
        );
        if (typeof window !== 'undefined') {
          try {
            window.open(
              'https://github.com/strictlynifty/psyclone/blob/main/docs/human-required.md',
              '_blank',
              'noopener,noreferrer',
            );
          } catch {
            /* popup blocked */
          }
        }
      },
    });
  } catch {
    /* already */
  }

  // **02 § keyboard-first** command palette (`Ctrl/⌘+P`).
  try {
    registerOrReplaceCommand({
      id: asCommandId('edit.commandPalette'),
      label: 'Command Palette…',
      menuPath: ['Edit'],
      accelerator: 'CmdOrCtrl+P',
      isEnabled: () => true,
      run: () => {
        globalThis.dispatchEvent(new CustomEvent('psy:open-command-palette'));
      },
    });
  } catch {
    /* already */
  }
  try {
    registerOrReplaceCommand({
      id: asCommandId('TogglePerformanceHud'),
      label: 'Performance HUD',
      menuPath: ['View'],
      accelerator: 'CmdOrCtrl+Alt+P',
      isEnabled: () => true,
      run: () => {
        run().togglePerfHud();
      },
    });
  } catch {
    /* already */
  }
  try {
    registerOrReplaceCommand({
      id: asCommandId('window.perfHud'),
      label: 'Toggle Perf HUD',
      menuPath: ['Window'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        run().togglePerfHud();
      },
    });
  } catch {
    /* already */
  }

  /**
   * Apply a paint filter. On smart objects with a retained source (**P3-09**),
   * push onto the smart-filter stack and re-evaluate from source (**P3-10**).
   * Pixel layers stay destructive single-shot.
   */
  async function applyFilterOnActive(
    filter: PaintFilterName,
    param: number,
    label: string,
  ): Promise<void> {
    const d = run().document;
    const id = d.activeLayerId;
    if (!id) return;
    const layer = d.layers[id];
    if (!layer) return;

    try {
      const { notePaintUndoLabel } = await import(
        '../../history/paintUndoLabels.js'
      );
      notePaintUndoLabel(label);
    } catch {
      /* optional */
    }

    if (layer.kind === 'smartObject') {
      const { pushSmartFilter } = await import('../../layers/smartFilters.js');
      const stack = pushSmartFilter(layer.smartFilters ?? [], filter, param);
      const enabled = stack.filter((f) => f.enabled);
      const entries = enabled.map((f) => ({
        filter: f.filterType,
        param: f.param,
      }));
      // Re-eval from retained source — never re-snapshot (that would bake filters in).
      let ok = await coreReevalSmartFilters(id, entries);
      if (!ok) {
        // Rescue: SO converted without a source snap (legacy sessions).
        await coreSnapshotSmartSource(id);
        ok = await coreReevalSmartFilters(id, entries);
      }
      if (ok) {
        const cur = run().document;
        const L = cur.layers[id];
        if (L) {
          run().setDocument({
            ...cur,
            layers: {
              ...cur.layers,
              [id]: { ...L, smartFilters: stack },
            },
            revision: cur.revision + 1,
            dirty: true,
          });
        }
      }
      presentCore(d.width, d.height);
      run().setStatusMessage(
        ok
          ? `${label} · smart filter #${stack.length} re-eval from source`
          : `${label} failed (SO re-eval)`,
      );
      return;
    }

    const ok = await coreApplyPaintFilter(id, filter, param);
    presentCore(d.width, d.height);
    run().setStatusMessage(
      ok ? `${label} on ${layer.name}` : `${label} failed`,
    );
  }

  try {
    registerCommand({
      id: asCommandId('file.new'),
      label: 'New…',
      menuPath: ['File'],
      accelerator: 'CmdOrCtrl+N',
      isEnabled: () => true,
      run: async () => {
        run().newDocument(800, 600, 'Untitled');
        try {
          const { clearSessionPreserve } = await import('../../preserve/sessionPreserve.js');
          clearSessionPreserve();
        } catch {
          /* optional */
        }
        try {
          const { clearCompsSession } = await import(
            '../../panels/comps/compsSession.js'
          );
          clearCompsSession();
        } catch {
          /* optional */
        }
        try {
          const { clearArtboardsSession } = await import(
            '../../panels/artboards/artboardsSession.js'
          );
          clearArtboardsSession();
          globalThis.dispatchEvent(new CustomEvent('psy:artboards-changed'));
        } catch {
          /* optional */
        }
        const d = run().document;
        if (isCorePaintAvailable() && d.activeLayerId) {
          const ok = await coreSyncNewDocument(
            d.documentId,
            d.width,
            d.height,
            d.activeLayerId,
          );
          presentCore(d.width, d.height);
          run().setStatusMessage(
            ok
              ? `Created ${d.title} (${d.width}×${d.height}) · core tiles ready`
              : `Created ${d.title} (mirror only; core sync failed)`,
          );
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('file.open'),
      label: 'Open…',
      menuPath: ['File'],
      accelerator: 'CmdOrCtrl+O',
      isEnabled: () => true,
      run: async () => {
        const file = await pickFile(
          '.psd,.psb,.png,.jpg,.jpeg,.webp,.gif,.tif,.tiff,.bmp,.hdr,.tga,.ico,.svg,image/png,image/jpeg,image/webp,image/gif,image/tiff,image/bmp,image/vnd.radiance,image/x-targa,image/x-tga,image/x-icon,image/svg+xml',
        );
        if (!file) return;
        /** Record open once per successful path (P6-01 seed openDocument). */
        const recordOpen = async (format: string): Promise<void> => {
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep('openDocument', `Open “${file.name}”`, {
                path: file.name,
                format,
              });
            }
          } catch {
            /* optional */
          }
        };
        const buf = new Uint8Array(await file.arrayBuffer());
        const result = openBySignature(buf);
        if (result.format === 'psd' && result.psd) {
          const tree = ingestTreeToMirror(result.psd.roots);
          const pixels = collectPixelLayers(result.psd.roots);
          const doc = mirrorFromPsdIngest({
            title: file.name,
            width: result.psd.width || 800,
            height: result.psd.height || 600,
            tree:
              tree.length > 0
                ? tree
                : result.psd.compositeRgba
                  ? [{ name: 'Background' }]
                  : [{ name: 'Background' }],
          });
          if (doc.documentId) setPaintDocumentId(doc.documentId);
          run().openDocument(doc);
          // P4-01: hold opaque tagged blocks for Export PSD re-emit.
          try {
            const { setSessionPreserve, sessionPreserveStatusLine } = await import(
              '../../preserve/sessionPreserve.js'
            );
            setSessionPreserve(result.psd.preserve, file.name);
            void sessionPreserveStatusLine;
          } catch {
            /* optional */
          }
          // P6-14: seed Layer Comps panel from IR 1065 + cmls enables when present.
          try {
            const { seedCompsFromIngest, clearCompsSession } = await import(
              '../../panels/comps/compsSession.js'
            );
            if (result.psd.layerComps && result.psd.layerComps.length > 0) {
              const mirrorIds = collectMirrorPixelIds(doc);
              const n = seedCompsFromIngest(result.psd.layerComps, {
                mirrorPixelIds: mirrorIds,
                layerEnables: result.psd.layerCompEnables,
              });
              run().setStatusMessage(
                `Layer Comps: ${n} from PSD` +
                  (result.psd.layerCompEnables?.length
                    ? ` · ${result.psd.layerCompEnables.length} cmls layer(s)`
                    : ''),
              );
              globalThis.dispatchEvent(new CustomEvent('psy:comps-changed'));
            } else {
              clearCompsSession();
            }
          } catch {
            /* optional */
          }
          // P6-15: seed Artboards panel from artb/artd + nest membership + core dual-write.
          try {
            const {
              seedArtboardsFromIngest,
              clearArtboardsSession,
              listMembers,
              getArtboardsForExport,
              getMembershipForExport,
            } = await import('../../panels/artboards/artboardsSession.js');
            if (result.psd.artboards && result.psd.artboards.length > 0) {
              const nameToMirror = new Map<string, string>();
              for (const [id, L] of Object.entries(doc.layers)) {
                if (L.name) nameToMirror.set(L.name, id);
              }
              const n = seedArtboardsFromIngest(result.psd.artboards, {
                membershipByName: result.psd.artboardMembershipByName,
                nameToMirrorId: nameToMirror,
              });
              let memberN = 0;
              for (const b of result.psd.artboards) {
                memberN += listMembers(b.id).length;
              }
              // Dual-write DocTree (seed + optional arena reparent).
              try {
                const { coreArtboardOp, isCorePaintAvailable } = await import(
                  '../../viewport/corePaint.js'
                );
                if (isCorePaintAvailable()) {
                  const boards = getArtboardsForExport().map((b) => ({
                    id: b.id,
                    name: b.name,
                    x: b.x,
                    y: b.y,
                    width: b.width,
                    height: b.height,
                    preventAutoNest: b.preventAutoNest,
                  }));
                  const membership: Record<string, string> = {};
                  for (const [k, v] of getMembershipForExport()) {
                    membership[k] = v;
                  }
                  await coreArtboardOp({
                    op: 'seed',
                    boards,
                    membership,
                    activeId: boards[0]?.id,
                  });
                  await coreArtboardOp({ op: 'reparent' });
                }
              } catch {
                /* core optional */
              }
              run().setStatusMessage(
                `Artboards: ${n} from PSD` +
                  (memberN > 0 ? ` · ${memberN} nested member(s)` : ''),
              );
              globalThis.dispatchEvent(new CustomEvent('psy:artboards-changed'));
            } else {
              clearArtboardsSession();
              try {
                const { coreArtboardOp, isCorePaintAvailable } = await import(
                  '../../viewport/corePaint.js'
                );
                if (isCorePaintAvailable()) {
                  await coreArtboardOp({ op: 'clear' });
                }
              } catch {
                /* */
              }
              globalThis.dispatchEvent(new CustomEvent('psy:artboards-changed'));
            }
          } catch {
            /* optional */
          }
          let pixelNote = 'structure only';
          if (isCorePaintAvailable()) {
            const pixelIds = collectMirrorPixelIds(doc);
            const { loaded, failed } = await coreLoadIngestedDocument(
              result.psd,
              pixelIds,
            );
            const skipped = Math.max(0, pixels.length - loaded - failed);
            pixelNote =
              loaded > 0
                ? `${loaded} raster layer(s) → tiles` +
                  (failed ? `, ${failed} failed` : '') +
                  (skipped ? `, ${skipped} empty/vector skipped` : '')
                : 'no raster pixels (vectors/empty channels skipped; try composite)';
            presentCore(doc.width, doc.height);
          }
          const preserveNote =
            result.psd.preserveCount > 0
              ? `; preserve ${result.psd.preserveCount} opaque`
              : '';
          const extraN = result.psd.extraChannels?.length ?? 0;
          const extraNote =
            extraN > 0 ? `; ${extraN} alpha/spot plane(s)` : '';
          try {
            const { pushRecent } = await import('../../file/recentDocuments.js');
            pushRecent({
              title: file.name,
              format: 'psd',
              width: result.psd.width || doc.width,
              height: result.psd.height || doc.height,
            });
          } catch {
            /* optional */
          }
          run().setStatusMessage(
            `Opened PSD: ${file.name} (${result.psd.width}×${result.psd.height}; ${pixelNote}${preserveNote}${extraNote}; groups in panel)`,
          );
          try {
            const { journalOpen, loadJournal, clearJournalStorage } = await import(
              '../../history/crashJournal.js'
            );
            // New document session: start journal open after open.
            clearJournalStorage();
            journalOpen(loadJournal(), doc.documentId ?? file.name, doc.revision);
          } catch {
            /* optional */
          }
          await recordOpen('psd');
          return;
        }
        if (result.coreDecode && result.format === 'hdr') {
          try {
            const { decodeHdrRgba8 } = await import('../../file/hdrDecode.js');
            const dec = decodeHdrRgba8(buf);
            const doc = mirrorFromPsdIngest({
              title: file.name,
              width: dec.width,
              height: dec.height,
              layerNames: ['Background'],
            });
            if (doc.documentId) setPaintDocumentId(doc.documentId);
            run().openDocument(doc);
            if (isCorePaintAvailable() && doc.roots[0]) {
              const { coreLoadLayerPixels, coreResetWorkspace } = await import(
                '../../viewport/corePaint.js'
              );
              await coreResetWorkspace(dec.width, dec.height);
              const layerId = doc.roots[0];
              if (layerId) {
                await coreLoadLayerPixels(
                  layerId,
                  0,
                  0,
                  dec.width,
                  dec.height,
                  dec.rgba,
                );
              }
              presentCore(dec.width, dec.height);
            }
            try {
              const { pushRecent } = await import('../../file/recentDocuments.js');
              pushRecent({
                title: file.name,
                format: 'hdr',
                width: dec.width,
                height: dec.height,
              });
            } catch {
              /* optional */
            }
            run().setStatusMessage(
              `Opened HDR: ${file.name} (${dec.width}×${dec.height}; Radiance RGBE → RGBA8 present)`,
            );
            await recordOpen('hdr');
          } catch (e) {
            run().setStatusMessage(
              `HDR open failed: ${e instanceof Error ? e.message : String(e)}`,
            );
          }
          return;
        }
        if (result.coreDecode && result.format === 'tga') {
          try {
            const { decodeTgaRgba8 } = await import('../../file/tgaDecode.js');
            const dec = decodeTgaRgba8(buf);
            if (!dec) {
              run().setStatusMessage('TGA open failed: decode null');
              return;
            }
            const doc = mirrorFromPsdIngest({
              title: file.name,
              width: dec.width,
              height: dec.height,
              layerNames: ['Background'],
            });
            if (doc.documentId) setPaintDocumentId(doc.documentId);
            run().openDocument(doc);
            if (isCorePaintAvailable() && doc.roots[0]) {
              const { coreLoadLayerPixels, coreResetWorkspace } = await import(
                '../../viewport/corePaint.js'
              );
              await coreResetWorkspace(dec.width, dec.height);
              const layerId = doc.roots[0];
              if (layerId) {
                await coreLoadLayerPixels(
                  layerId,
                  0,
                  0,
                  dec.width,
                  dec.height,
                  dec.rgba,
                );
              }
              presentCore(dec.width, dec.height);
            }
            run().setStatusMessage(
              `Opened TGA: ${file.name} (${dec.width}×${dec.height})`,
            );
            await recordOpen('tga');
          } catch (e) {
            run().setStatusMessage(
              `TGA open failed: ${e instanceof Error ? e.message : String(e)}`,
            );
          }
          return;
        }
        if (result.coreDecode && result.format === 'ico') {
          try {
            const { decodeIcoRgba8Async } = await import('../../file/icoDecode.js');
            const dec = await decodeIcoRgba8Async(buf);
            if (!dec) {
              run().setStatusMessage(
                'ICO open failed: need 32-bpp BITMAP or PNG-in-ICO entry',
              );
              return;
            }
            const doc = mirrorFromPsdIngest({
              title: file.name,
              width: dec.width,
              height: dec.height,
              layerNames: ['Background'],
            });
            if (doc.documentId) setPaintDocumentId(doc.documentId);
            run().openDocument(doc);
            if (isCorePaintAvailable() && doc.roots[0]) {
              const { coreLoadLayerPixels, coreResetWorkspace } = await import(
                '../../viewport/corePaint.js'
              );
              await coreResetWorkspace(dec.width, dec.height);
              const layerId = doc.roots[0];
              if (layerId) {
                await coreLoadLayerPixels(
                  layerId,
                  0,
                  0,
                  dec.width,
                  dec.height,
                  dec.rgba,
                );
              }
              presentCore(dec.width, dec.height);
            }
            run().setStatusMessage(
              `Opened ICO: ${file.name} (${dec.width}×${dec.height})`,
            );
            await recordOpen('ico');
          } catch (e) {
            run().setStatusMessage(
              `ICO open failed: ${e instanceof Error ? e.message : String(e)}`,
            );
          }
          return;
        }
        // **P6-12** SVG → shape layers (geometry; host stroke bake for present).
        if (result.svgImport && result.format === 'svg') {
          try {
            const text = new TextDecoder().decode(buf);
            const { importSvgDocument, rasterizeSvgPaths } = await import(
              '../../file/svgImport.js'
            );
            const imp = importSvgDocument(text);
            if (!imp || imp.paths.length === 0) {
              run().setStatusMessage('SVG open failed: no path data');
              return;
            }
            const layerNames = imp.paths.map((_, i) => `Path ${i + 1}`);
            const doc = mirrorFromPsdIngest({
              title: file.name,
              width: imp.width,
              height: imp.height,
              layerNames,
            });
            // Attach path metas (shapeKind=path + pathD).
            const layers = { ...doc.layers };
            const rootIds = [...doc.roots];
            for (let i = 0; i < imp.paths.length; i++) {
              const id = rootIds[i];
              const p = imp.paths[i]!;
              if (!id || !layers[id]) continue;
              layers[id] = {
                ...layers[id]!,
                kind: 'shape',
                name: layerNames[i] ?? `Path ${i + 1}`,
                shapeMeta: {
                  shapeKind: 'path',
                  x: p.bounds.x,
                  y: p.bounds.y,
                  width: p.bounds.width,
                  height: p.bounds.height,
                  fill: false,
                  stroke: true,
                  strokeWidth: 1,
                  pathD: p.d,
                },
              };
            }
            const withMeta = { ...doc, layers };
            if (doc.documentId) setPaintDocumentId(doc.documentId);
            run().openDocument(withMeta);
            if (isCorePaintAvailable() && rootIds[0]) {
              const { coreLoadLayerPixels, coreResetWorkspace } = await import(
                '../../viewport/corePaint.js'
              );
              await coreResetWorkspace(imp.width, imp.height);
              // Flattened stroke bake on first layer for present (Rule 2: temp canvas only).
              const rgba = rasterizeSvgPaths(imp.width, imp.height, imp.paths);
              await coreLoadLayerPixels(
                rootIds[0],
                0,
                0,
                imp.width,
                imp.height,
                rgba,
              );
              presentCore(imp.width, imp.height);
            }
            run().setStatusMessage(
              `Opened SVG: ${file.name} (${imp.width}×${imp.height}; ${imp.paths.length} path(s) → shape layers)`,
            );
            await recordOpen('svg');
          } catch (e) {
            run().setStatusMessage(
              `SVG open failed: ${e instanceof Error ? e.message : String(e)}`,
            );
          }
          return;
        }
        if (result.browserDecode) {
          const mime =
            result.format === 'png'
              ? 'image/png'
              : result.format === 'jpeg'
                ? 'image/jpeg'
                : result.format === 'webp'
                  ? 'image/webp'
                  : result.format === 'gif'
                    ? 'image/gif'
                    : result.format === 'bmp'
                      ? 'image/bmp'
                      : file.type || 'application/octet-stream';
          try {
            const blob = new Blob([buf], { type: mime });
            const bmp = await createImageBitmap(blob);
            const doc = mirrorFromPsdIngest({
              title: file.name,
              width: bmp.width,
              height: bmp.height,
              layerNames: ['Background'],
            });
            if (doc.documentId) setPaintDocumentId(doc.documentId);
            run().openDocument(doc);
            if (isCorePaintAvailable() && doc.roots[0]) {
              const c = document.createElement('canvas');
              c.width = bmp.width;
              c.height = bmp.height;
              const ctx = c.getContext('2d');
              if (ctx) {
                ctx.drawImage(bmp, 0, 0);
                const img = ctx.getImageData(0, 0, bmp.width, bmp.height);
                const ok = await coreLoadFullCanvas(
                  doc.roots[0],
                  bmp.width,
                  bmp.height,
                  img.data,
                );
                presentCore(doc.width, doc.height);
                try {
                  const { pushRecent } = await import(
                    '../../file/recentDocuments.js'
                  );
                  pushRecent({
                    title: file.name,
                    format: result.format,
                    width: bmp.width,
                    height: bmp.height,
                  });
                } catch {
                  /* optional */
                }
                run().setStatusMessage(
                  ok
                    ? `Opened ${result.format.toUpperCase()} → core tiles: ${file.name} (${bmp.width}×${bmp.height})`
                    : `Opened ${result.format.toUpperCase()} (structure; tile load failed): ${file.name}`,
                );
                bmp.close();
                await recordOpen(result.format);
                return;
              }
            }
            try {
              const { pushRecent } = await import(
                '../../file/recentDocuments.js'
              );
              pushRecent({
                title: file.name,
                format: result.format,
                width: bmp.width,
                height: bmp.height,
              });
            } catch {
              /* optional */
            }
            run().setStatusMessage(
              `Opened ${result.format.toUpperCase()}: ${file.name} (${bmp.width}×${bmp.height})`,
            );
            bmp.close();
            await recordOpen(result.format);
            return;
          } catch (e) {
            // TIFF: browser often cannot ImageBitmap — hand-rolled LE decoder (**P3-30**).
            if (result.format === 'tiff' || result.tiffManual) {
              const { decodeTiffRgb8 } = await import('../../export/rasterExport.js');
              const decoded = decodeTiffRgb8(buf);
              if (decoded) {
                const doc = mirrorFromPsdIngest({
                  title: file.name,
                  width: decoded.width,
                  height: decoded.height,
                  layerNames: ['Background'],
                });
                if (doc.documentId) setPaintDocumentId(doc.documentId);
                run().openDocument(doc);
                if (isCorePaintAvailable() && doc.roots[0]) {
                  const ok = await coreLoadFullCanvas(
                    doc.roots[0],
                    decoded.width,
                    decoded.height,
                    decoded.rgba,
                  );
                  presentCore(doc.width, doc.height);
                  run().setStatusMessage(
                    ok
                      ? `Opened TIFF → core tiles: ${file.name} (${decoded.width}×${decoded.height})`
                      : `Opened TIFF structure; tile load failed: ${file.name}`,
                  );
                } else {
                  run().setStatusMessage(
                    `Opened TIFF: ${file.name} (${decoded.width}×${decoded.height})`,
                  );
                }
                try {
                  const { journalOpen, loadJournal } = await import(
                    '../../history/crashJournal.js'
                  );
                  journalOpen(loadJournal(), doc.documentId ?? file.name, doc.revision);
                } catch {
                  /* optional */
                }
                await recordOpen('tiff');
                return;
              }
            }
            run().setStatusMessage(
              `Open ${result.format} failed: ${e instanceof Error ? e.message : String(e)}`,
            );
            return;
          }
        }
        run().setStatusMessage(result.error ?? 'Could not open file');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.purgeHistory'),
      label: 'Purge History',
      menuPath: ['Edit'],
      accelerator: null,
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        // Clear paint undo/redo by re-exporting current as sole checkpoint identity.
        // Host stacks clear only on document identity change — force via max=5 trim
        // then restore max, after undoing all is unsafe; instead re-import self.
        const { coreExportPsy, coreImportPsy, coreSetPaintUndoMax, corePaintUndoInfo } =
          await import('../../viewport/corePaint.js');
        const info = await corePaintUndoInfo();
        if (info && info.undoDepth < 1 && info.redoDepth < 1) {
          run().setStatusMessage('Purge History: already empty');
          return;
        }
        const psy = await coreExportPsy();
        if (!psy || psy.byteLength < 8) {
          run().setStatusMessage('Purge History: export failed');
          return;
        }
        // Import clears paint history (clear_paint_history on identity ops).
        // ImportPsy may not clear — set max 5 and we need a clear path.
        // Re-import + SetPaintUndoMax: push path clears redo; to clear undo
        // re-open workspace bytes which wasm ImportPsy should clear history.
        const restored = await coreImportPsy(psy);
        if (!restored) {
          run().setStatusMessage('Purge History: re-import failed');
          return;
        }
        try {
          const { clearPaintUndoLabels } = await import(
            '../../history/paintUndoLabels.js'
          );
          clearPaintUndoLabels();
        } catch {
          /* optional */
        }
        const prefsRaw =
          typeof localStorage !== 'undefined'
            ? localStorage.getItem('psy.prefs.v1')
            : null;
        let max = 50;
        if (prefsRaw) {
          try {
            const j = JSON.parse(prefsRaw) as { historyStates?: number };
            if (typeof j.historyStates === 'number') max = j.historyStates;
          } catch {
            /* */
          }
        }
        await coreSetPaintUndoMax(max);
        presentCore(run().document.width, run().document.height);
        run().setStatusMessage(
          `Purged paint history (was undo ${info?.undoDepth ?? '?'}/redo ${info?.redoDepth ?? '?'})`,
        );
      },
    });
  } catch {
    /* already */
  }

  // History ▸ named paint snapshots (**P3-26**) — same store as History panel.
  try {
    registerCommand({
      id: asCommandId('history.makeSnapshot'),
      label: 'New Snapshot…',
      menuPath: ['History'],
      accelerator: null,
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const { coreExportPsy } = await import('../../viewport/corePaint.js');
        const {
          pinPaintSnapshot,
          formatSnapshotSize,
        } = await import('../../history/paintSnapshots.js');
        const bytes = await coreExportPsy();
        if (!bytes || bytes.length < 8) {
          run().setStatusMessage('Snapshot: export failed');
          return;
        }
        const label =
          typeof globalThis.prompt === 'function'
            ? globalThis.prompt(
                'Snapshot name',
                `Snapshot ${new Date().toLocaleTimeString()}`,
              )
            : `Snapshot ${Date.now()}`;
        if (label == null || !String(label).trim()) {
          run().setStatusMessage('Snapshot cancelled');
          return;
        }
        const meta = pinPaintSnapshot(String(label).trim(), bytes);
        run().setStatusMessage(
          `Pinned “${meta.label}” · ${formatSnapshotSize(meta.byteLength)}`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('history.restoreLatestSnapshot'),
      label: 'Restore Latest Snapshot',
      menuPath: ['History'],
      accelerator: null,
      isEnabled: () => {
        try {
          // Dynamic count without importing if module not loaded — always try.
          return isCorePaintAvailable();
        } catch {
          return false;
        }
      },
      run: async () => {
        const {
          listPaintSnapshots,
          getPaintSnapshotBytes,
        } = await import('../../history/paintSnapshots.js');
        const { coreImportPsy, coreFlattenToCanvas } = await import(
          '../../viewport/corePaint.js'
        );
        const pins = listPaintSnapshots();
        if (pins.length === 0) {
          run().setStatusMessage('No pinned snapshots');
          return;
        }
        const latest = pins[pins.length - 1]!;
        const bytes = getPaintSnapshotBytes(latest.id);
        if (!bytes) {
          run().setStatusMessage('Snapshot bytes missing');
          return;
        }
        const info = await coreImportPsy(bytes);
        const d = run().document;
        if (info && (info.width !== d.width || info.height !== d.height)) {
          run().openDocument({
            ...d,
            width: info.width,
            height: info.height,
            revision: d.revision + 1,
            dirty: true,
          });
        } else {
          run().markDirty();
        }
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        const doc = run().document;
        const v = run().view;
        if (canvas) {
          await coreFlattenToCanvas(
            canvas,
            doc.width,
            doc.height,
            v.zoom,
            v.panX,
            v.panY,
          );
        }
        run().setStatusMessage(`Restored snapshot “${latest.label}”`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('file.place'),
      label: 'Place Embedded…',
      menuPath: ['File'],
      accelerator: null,
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        // Place raster as a new layer (not SO container — P3-09 full SO is separate).
        const file = await pickFile(
          '.png,.jpg,.jpeg,.webp,.gif,.tif,.tiff,image/png,image/jpeg,image/webp,image/gif,image/tiff',
        );
        if (!file) {
          run().setStatusMessage('Place cancelled');
          return;
        }
        const buf = new Uint8Array(await file.arrayBuffer());
        const d = run().document;
        let rgba: Uint8Array | null = null;
        let w = 0;
        let h = 0;
        try {
          const blob = new Blob([buf]);
          const bmp = await createImageBitmap(blob);
          w = bmp.width;
          h = bmp.height;
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.drawImage(bmp, 0, 0);
            rgba = new Uint8Array(ctx.getImageData(0, 0, w, h).data);
          }
          bmp.close();
        } catch {
          const { decodeTiffRgb8 } = await import('../../export/rasterExport.js');
          const decoded = decodeTiffRgb8(buf);
          if (decoded) {
            w = decoded.width;
            h = decoded.height;
            rgba = new Uint8Array(decoded.rgba.buffer, decoded.rgba.byteOffset, decoded.rgba.byteLength);
          }
        }
        if (!rgba || w < 1 || h < 1) {
          run().setStatusMessage(`Place failed: ${file.name}`);
          return;
        }
        // Fit into document: place top-left, clip to canvas.
        const dw = d.width;
        const dh = d.height;
        const pw = Math.min(w, dw);
        const ph = Math.min(h, dh);
        const crop = new Uint8Array(pw * ph * 4);
        for (let y = 0; y < ph; y++) {
          for (let x = 0; x < pw; x++) {
            const si = (y * w + x) * 4;
            const di = (y * pw + x) * 4;
            crop[di] = rgba[si]!;
            crop[di + 1] = rgba[si + 1]!;
            crop[di + 2] = rgba[si + 2]!;
            crop[di + 3] = rgba[si + 3]!;
          }
        }
        run().addLayer(`Place: ${file.name}`, '#88aacc');
        const id = run().document.activeLayerId;
        if (!id) return;
        await coreEnsureLayer(id, false);
        const ok = await coreLoadLayerPixels(id, 0, 0, pw, ph, crop, {
          sourceOver: false,
        });
        presentCore(dw, dh);
        run().markDirty();
        try {
          const { pushRecent } = await import('../../file/recentDocuments.js');
          pushRecent({
            title: file.name,
            format: 'place',
            width: w,
            height: h,
          });
        } catch {
          /* optional */
        }
        run().setStatusMessage(
          ok
            ? `Placed “${file.name}” as layer (${pw}×${ph}${w > dw || h > dh ? ' · clipped to canvas' : ''})`
            : `Place load failed: ${file.name}`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('file.openRecent'),
      label: 'Open Recent…',
      menuPath: ['File'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const { loadRecent, clearRecent } = await import(
          '../../file/recentDocuments.js'
        );
        const list = loadRecent();
        if (list.length === 0) {
          run().setStatusMessage('Open Recent: empty (open a file first)');
          return;
        }
        const lines = list
          .map(
            (e, i) =>
              `${i + 1}. ${e.title} (${e.format} ${e.width}×${e.height})`,
          )
          .join('\n');
        const raw =
          typeof window !== 'undefined'
            ? window.prompt(
                `Recent documents (re-pick via File ▸ Open):\n${lines}\n\nEnter number to highlight, or “clear” to empty list`,
                '1',
              )
            : null;
        if (raw == null) {
          run().setStatusMessage('Open Recent cancelled');
          return;
        }
        if (raw.trim().toLowerCase() === 'clear') {
          clearRecent();
          run().setStatusMessage('Open Recent cleared');
          return;
        }
        const n = Number(raw.trim());
        const pick = list[n - 1];
        if (!pick || !Number.isFinite(n)) {
          run().setStatusMessage('Open Recent: invalid index');
          return;
        }
        // Web cannot reopen by path — prompt File ▸ Open with name hint.
        run().setStatusMessage(
          `Open Recent: re-select “${pick.title}” via File ▸ Open… (${pick.format} ${pick.width}×${pick.height})`,
        );
        await runCommand(asCommandId('file.open'));
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('file.clearRecent'),
      label: 'Clear Recent',
      menuPath: ['File'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const { clearRecent } = await import('../../file/recentDocuments.js');
        clearRecent();
        run().setStatusMessage('Recent documents cleared');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.rename'),
      label: 'Document Title…',
      menuPath: ['Image'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        const d = run().document;
        const raw =
          typeof window !== 'undefined'
            ? window.prompt('Document title', d.title || 'Untitled')
            : null;
        if (raw == null) {
          run().setStatusMessage('Rename cancelled');
          return;
        }
        const title = raw.trim() || 'Untitled';
        run().setDocument({
          ...d,
          title,
          revision: d.revision + 1,
          dirty: true,
        });
        run().setStatusMessage(`Document title: “${title}”`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.modeRgb'),
      label: 'RGB Color',
      menuPath: ['Image', 'Mode'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        const d = run().document;
        run().setDocument({
          ...d,
          colorSpace: d.colorSpace ?? 'srgb',
          revision: d.revision + 1,
        });
        run().setStatusMessage('Image Mode: RGB Color (working space)');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.modeGrayscale'),
      label: 'Grayscale',
      menuPath: ['Image', 'Mode'],
      accelerator: null,
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: async () => {
        // Honest partial: desaturate active layer + tag mode (not multi-channel gray doc).
        const d = run().document;
        const id = d.activeLayerId;
        if (!id) {
          run().setStatusMessage('Grayscale: no active layer');
          return;
        }
        await applyFilterOnActive('blackAndWhite', 1, 'Grayscale (layer)');
        run().setDocument({
          ...run().document,
          colorSpace: 'gray',
          revision: run().document.revision + 1,
        });
        run().setStatusMessage(
          'Image Mode: Grayscale (desaturated active layer · not multi-channel gray)',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.modeCmyk'),
      label: 'CMYK Color',
      menuPath: ['Image', 'Mode'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        run().setStatusMessage(
          'Image Mode: CMYK not available in this build (RGB working space only · Phase 4 colour)',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.mode8Bits'),
      label: '8 Bits/Channel',
      menuPath: ['Image', 'Mode'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const d = run().document;
        if (isCorePaintAvailable()) {
          const { coreConvertPaintBitDepth } = await import(
            '../../viewport/corePaint.js'
          );
          const ok = await coreConvertPaintBitDepth(8);
          if (!ok) {
            run().setStatusMessage('8 Bits/Channel: paint convert failed');
            return;
          }
        }
        run().setDocument({
          ...d,
          bitDepth: 8,
          revision: d.revision + 1,
          dirty: true,
        });
        const { renderTargetFormatForDepth } = await import(
          '../../color/bitDepth.js'
        );
        const { setPresentDocBitDepth } = await import(
          '../../viewport/presentSession.js'
        );
        const { setPresentBlitBitDepth } = await import(
          '../../viewport/viewPresent.js'
        );
        setPresentDocBitDepth(8);
        setPresentBlitBitDepth(8);
        presentCore(run().document.width, run().document.height);
        run().setStatusMessage(
          `Image Mode: 8 Bits/Channel · paint host U8 · composite RT ${renderTargetFormatForDepth(8)} (A6)`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.mode16Bits'),
      label: '16 Bits/Channel',
      menuPath: ['Image', 'Mode'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const d = run().document;
        if (isCorePaintAvailable()) {
          const { coreConvertPaintBitDepth } = await import(
            '../../viewport/corePaint.js'
          );
          const ok = await coreConvertPaintBitDepth(16);
          if (!ok) {
            run().setStatusMessage('16 Bits/Channel: paint convert failed');
            return;
          }
        }
        run().setDocument({
          ...d,
          bitDepth: 16,
          revision: d.revision + 1,
          dirty: true,
        });
        const { renderTargetFormatForDepth } = await import(
          '../../color/bitDepth.js'
        );
        const { setPresentDocBitDepth } = await import(
          '../../viewport/presentSession.js'
        );
        const { setPresentBlitBitDepth } = await import(
          '../../viewport/viewPresent.js'
        );
        setPresentDocBitDepth(16);
        setPresentBlitBitDepth(16);
        presentCore(run().document.width, run().document.height);
        run().setStatusMessage(
          `Image Mode: 16 Bits/Channel · paint host U16 tiles · present still RGBA8 · composite RT ${renderTargetFormatForDepth(16)} (A6)`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.mode32Bits'),
      label: '32 Bits/Channel',
      menuPath: ['Image', 'Mode'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const d = run().document;
        run().setDocument({
          ...d,
          bitDepth: 32,
          revision: d.revision + 1,
          dirty: true,
        });
        const { renderTargetFormatForDepth } = await import(
          '../../color/bitDepth.js'
        );
        const { setPresentDocBitDepth } = await import(
          '../../viewport/presentSession.js'
        );
        const { setPresentBlitBitDepth } = await import(
          '../../viewport/viewPresent.js'
        );
        setPresentDocBitDepth(32);
        setPresentBlitBitDepth(32);
        try {
          const { coreConvertPaintBitDepth } = await import(
            '../../viewport/corePaint.js'
          );
          const ok = await coreConvertPaintBitDepth(32);
          presentCore(run().document.width, run().document.height);
          run().setStatusMessage(
            ok
              ? `Image Mode: 32 Bits/Channel · paint host F32 tiles · linear blend (A2) · present RGBA8 · composite RT ${renderTargetFormatForDepth(32)}`
              : `Image Mode: 32 Bits/Channel · composite RT ${renderTargetFormatForDepth(32)} · paint convert deferred (core offline)`,
          );
        } catch {
          run().setStatusMessage(
            `Image Mode: 32 Bits/Channel · composite RT ${renderTargetFormatForDepth(32)} · linear blend (A2)`,
          );
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.modeIndexed'),
      label: 'Indexed Color…',
      menuPath: ['Image', 'Mode'],
      accelerator: null,
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: () => {
        // P6-13: open palette editor dialog (AppShell listens).
        globalThis.dispatchEvent(new CustomEvent('psy:open-indexed-dialog'));
        run().setStatusMessage('Indexed Color…');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.modeBitmap'),
      label: 'Bitmap…',
      menuPath: ['Image', 'Mode'],
      accelerator: null,
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: () => {
        // P6-13: open Bitmap options dialog (threshold / Bayer).
        globalThis.dispatchEvent(new CustomEvent('psy:open-bitmap-dialog'));
        run().setStatusMessage('Bitmap…');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.new'),
      label: 'New Layer',
      menuPath: ['Layer'],
      accelerator: 'CmdOrCtrl+Shift+N',
      isEnabled: () => true,
      run: async () => {
        const colors = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6'];
        const before = run().document;
        const n = before.roots.length;
        const name = `Layer ${n}`;
        const color = colors[n % colors.length]!;
        run().addLayer(name, color);
        const d = run().document;
        const id = d.activeLayerId;
        if (isCorePaintAvailable() && id) {
          const { withStructuralSnapshot } = await import(
            '../../history/structuralHistory.js'
          );
          const ok = await withStructuralSnapshot('New Layer', before, () =>
            coreEnsureLayer(id, false),
          );
          presentCore(d.width, d.height);
          run().setStatusMessage(
            ok
              ? `Added layer · core tile store ready`
              : `Added layer (mirror only; core ensure failed)`,
          );
        }
        if (id) {
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep('newLayer', `New Layer “${name}”`, {
                layerId: id,
                name,
                previewColor: color,
              });
            }
          } catch {
            /* optional */
          }
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.newSolidFill'),
      label: 'New Fill Layer (Solid)…',
      menuPath: ['Layer', 'New Fill Layer'],
      accelerator: null,
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const hex = (run().foregroundHex ?? '#00cae3').replace('#', '');
        const r = Number.parseInt(hex.slice(0, 2), 16) || 0;
        const g = Number.parseInt(hex.slice(2, 4), 16) || 0;
        const b = Number.parseInt(hex.slice(4, 6), 16) || 0;
        run().addLayer(`Color Fill 1`, `#${hex.padStart(6, '0').slice(0, 6)}`);
        const d = run().document;
        const id = d.activeLayerId;
        if (!id) return;
        await coreEnsureLayer(id, false);
        const ok = await coreFillLayer(id, r, g, b, 255);
        const cur = run().document;
        const L = cur.layers[id];
        if (L) {
          run().setDocument({
            ...cur,
            layers: {
              ...cur.layers,
              [id]: {
                ...L,
                kind: 'fill',
                name: `Color Fill (${r},${g},${b})`,
              },
            },
            revision: cur.revision + 1,
            dirty: true,
          });
        }
        presentCore(cur.width, cur.height);
        run().setStatusMessage(
          ok
            ? `Solid fill layer rgb(${r},${g},${b})`
            : 'Solid fill: layer added, fill failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.newGradientFill'),
      label: 'New Fill Layer (Gradient)…',
      menuPath: ['Layer', 'New Fill Layer'],
      accelerator: null,
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const { fillLinearGradientRgba, hexToRgbaTuple } = await import(
          '../../fills/gradientFill.js'
        );
        const fg = run().foregroundHex ?? '#00cae3';
        const bg = '#1a1a1a';
        const d = run().document;
        run().addLayer('Gradient Fill 1', fg);
        const id = run().document.activeLayerId;
        if (!id) return;
        await coreEnsureLayer(id, false);
        const buf = fillLinearGradientRgba(
          d.width,
          d.height,
          hexToRgbaTuple(fg),
          hexToRgbaTuple(bg),
          0,
        );
        const ok = await coreLoadLayerPixels(id, 0, 0, d.width, d.height, buf);
        const cur = run().document;
        const L = cur.layers[id];
        if (L) {
          run().setDocument({
            ...cur,
            layers: {
              ...cur.layers,
              [id]: {
                ...L,
                kind: 'fill',
                name: 'Gradient Fill',
              },
            },
            revision: cur.revision + 1,
            dirty: true,
          });
        }
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? `Gradient fill layer ${d.width}×${d.height} FG→dark`
            : 'Gradient fill load failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.newGroup'),
      label: 'New Group',
      menuPath: ['Layer'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        const n = Object.values(run().document.layers).filter(
          (L) => L.kind === 'group',
        ).length;
        const name = `Group ${n + 1}`;
        run().addGroup(name);
        const id = run().document.activeLayerId;
        if (id) {
          try {
            void import('../../panels/actions/actionsSession.js').then(
              ({ isActionsRecording, recordActionStep }) => {
                if (isActionsRecording()) {
                  recordActionStep('newGroup', `New Group “${name}”`, {
                    groupId: id,
                    name,
                  });
                }
              },
            );
          } catch {
            /* optional */
          }
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.groupLayers'),
      label: 'Group from Layers',
      menuPath: ['Layer'],
      accelerator: 'CmdOrCtrl+G',
      isEnabled: () => !!run().document.activeLayerId,
      run: () => {
        const n = Object.values(run().document.layers).filter(
          (L) => L.kind === 'group',
        ).length;
        run().groupActive(`Group ${n + 1}`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.ungroup'),
      label: 'Ungroup Layers',
      menuPath: ['Layer'],
      accelerator: 'CmdOrCtrl+Shift+G',
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        return run().document.layers[id]?.kind === 'group';
      },
      run: () => {
        run().ungroupActive();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.toggleLock'),
      label: 'Lock / Unlock Layers',
      menuPath: ['Layer'],
      accelerator: null,
      isEnabled: () => !!run().document.activeLayerId,
      run: () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const L = run().document.layers[id];
        if (!L) return;
        const locked = !L.locked;
        run().setLayerLocked(id, locked);
        try {
          // Dynamic import — record only when Actions Record is on.
          void import('../../panels/actions/actionsSession.js').then(
            ({ isActionsRecording, recordActionStep }) => {
              if (isActionsRecording()) {
                recordActionStep(
                  'setLayerLocked',
                  locked ? 'Lock layer' : 'Unlock layer',
                  { layerId: id, locked },
                );
              }
            },
          );
        } catch {
          /* optional */
        }
        run().setStatusMessage(locked ? 'Layer locked' : 'Layer unlocked');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.solo'),
      label: 'Solo Active Layer',
      menuPath: ['Layer'],
      accelerator: null,
      isEnabled: () => !!run().document.activeLayerId,
      run: async () => {
        run().soloActiveLayer();
        const d = run().document;
        if (isCorePaintAvailable()) {
          const { coreSetLayerVisible } = await import(
            '../../viewport/corePaint.js'
          );
          for (const L of Object.values(d.layers)) {
            if (L.kind === 'group') continue;
            await coreSetLayerVisible(L.id, L.visible);
          }
          presentCore(d.width, d.height);
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.showAll'),
      label: 'Show All Layers',
      menuPath: ['Layer'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        run().showAllLayers();
        const d = run().document;
        if (isCorePaintAvailable()) {
          const { coreSetLayerVisible } = await import(
            '../../viewport/corePaint.js'
          );
          for (const L of Object.values(d.layers)) {
            if (L.kind === 'group') continue;
            await coreSetLayerVisible(L.id, true);
          }
          presentCore(d.width, d.height);
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.bringToFront'),
      label: 'Bring to Front',
      menuPath: ['Layer', 'Arrange'],
      accelerator: null,
      isEnabled: () => !!run().document.activeLayerId,
      run: async () => {
        const before = run().document;
        const id = before.activeLayerId;
        const from = id ? before.roots.indexOf(id) : -1;
        run().bringActiveToFront();
        if (!id || from < 0 || !isCorePaintAvailable()) return;
        const steps = before.roots.length - 1 - from;
        if (steps < 1) return;
        const { withStructuralSnapshot } = await import(
          '../../history/structuralHistory.js'
        );
        const ok = await withStructuralSnapshot(
          'Bring to Front',
          before,
          () => coreReorderLayer(id, true, { steps }),
        );
        presentCore(before.width, before.height);
        if (!ok) run().setStatusMessage('Bring to Front: core reorder failed');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.sendToBack'),
      label: 'Send to Back',
      menuPath: ['Layer', 'Arrange'],
      accelerator: null,
      isEnabled: () => !!run().document.activeLayerId,
      run: async () => {
        const before = run().document;
        const id = before.activeLayerId;
        const from = id ? before.roots.indexOf(id) : -1;
        run().sendActiveToBack();
        if (!id || from < 0 || !isCorePaintAvailable()) return;
        const steps = from;
        if (steps < 1) return;
        const { withStructuralSnapshot } = await import(
          '../../history/structuralHistory.js'
        );
        const ok = await withStructuralSnapshot(
          'Send to Back',
          before,
          () => coreReorderLayer(id, false, { steps }),
        );
        presentCore(before.width, before.height);
        if (!ok) run().setStatusMessage('Send to Back: core reorder failed');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.opacity'),
      label: 'Layer Opacity…',
      menuPath: ['Layer'],
      accelerator: null,
      isEnabled: () => !!run().document.activeLayerId,
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const L = run().document.layers[id];
        if (!L) return;
        const { parseOpacityPercent } = await import(
          '../../layers/blendCycle.js'
        );
        const curPct = Math.round((L.opacity / 255) * 100);
        const raw =
          typeof window !== 'undefined'
            ? window.prompt('Layer opacity 0–100%', String(curPct))
            : null;
        if (raw == null) {
          run().setStatusMessage('Opacity cancelled');
          return;
        }
        const pct = parseOpacityPercent(raw);
        if (pct == null) {
          run().setStatusMessage('Opacity: invalid');
          return;
        }
        const op = Math.round((pct / 100) * 255);
        run().setLayerOpacity(id, op);
        let coreOk = false;
        if (isCorePaintAvailable()) {
          const { coreSetLayerBlend } = await import(
            '../../viewport/corePaint.js'
          );
          coreOk = await coreSetLayerBlend(id, { opacity: op });
          presentCore(run().document.width, run().document.height);
        }
        if (!coreOk) {
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep('setLayerOpacity', `Opacity ${op}`, {
                layerId: id,
                opacity: op,
              });
            }
          } catch {
            /* optional */
          }
        }
        run().setStatusMessage(`Opacity ${pct}%`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.fillOpacity'),
      label: 'Layer Fill Opacity…',
      menuPath: ['Layer'],
      accelerator: null,
      isEnabled: () => !!run().document.activeLayerId,
      run: async () => {
        // Fill scales pixels only; layer styles remain full (`05` §12.2).
        const id = run().document.activeLayerId;
        if (!id) return;
        const L = run().document.layers[id];
        if (!L) return;
        const { parseOpacityPercent } = await import(
          '../../layers/blendCycle.js'
        );
        const cur = L.fillOpacity ?? 255;
        const curPct = Math.round((cur / 255) * 100);
        const raw =
          typeof window !== 'undefined'
            ? window.prompt(
                'Fill opacity 0–100% (pixels only; styles unscaled)',
                String(curPct),
              )
            : null;
        if (raw == null) {
          run().setStatusMessage('Fill opacity cancelled');
          return;
        }
        const pct = parseOpacityPercent(raw);
        if (pct == null) {
          run().setStatusMessage('Fill opacity: invalid');
          return;
        }
        const fo = Math.round((pct / 100) * 255);
        run().setLayerFillOpacity(id, fo);
        let coreOk = false;
        if (isCorePaintAvailable()) {
          const { coreSetLayerBlend } = await import(
            '../../viewport/corePaint.js'
          );
          coreOk = await coreSetLayerBlend(id, { fillOpacity: fo });
          presentCore(run().document.width, run().document.height);
        }
        // Host-only: coreSetLayerBlend records when paint is live.
        if (!coreOk) {
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep('setLayerFillOpacity', `Fill opacity ${fo}`, {
                layerId: id,
                fillOpacity: fo,
              });
            }
          } catch {
            /* optional */
          }
        }
        run().setStatusMessage(`Fill opacity ${pct}%`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.cycleBlend'),
      label: 'Cycle Blend Mode',
      menuPath: ['Layer'],
      accelerator: 'Shift+Plus',
      isEnabled: () => !!run().document.activeLayerId,
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const L = run().document.layers[id];
        if (!L) return;
        const { nextBlendMode } = await import('../../layers/blendCycle.js');
        const mode = nextBlendMode(L.blendMode);
        run().setLayerBlendMode(id, mode);
        try {
          const { setPresentCompositeBlendMode } = await import(
            '../../viewport/presentSession.js'
          );
          setPresentCompositeBlendMode(mode);
        } catch {
          /* optional */
        }
        let coreOk = false;
        if (isCorePaintAvailable()) {
          const { coreSetLayerBlend } = await import(
            '../../viewport/corePaint.js'
          );
          coreOk = await coreSetLayerBlend(id, { blendMode: mode });
          presentCore(run().document.width, run().document.height);
        }
        if (!coreOk) {
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep('setBlendMode', `Blend ${mode}`, {
                layerId: id,
                blendMode: mode,
              });
            }
          } catch {
            /* optional */
          }
        }
        run().setStatusMessage(`Blend mode “${mode.trim()}”`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.newArtboard'),
      label: 'Artboard…',
      menuPath: ['Layer', 'New'],
      accelerator: null,
      isEnabled: () => run().document.width > 0,
      run: () => {
        void (async () => {
          const { newArtboard, listArtboards, getArtboards } = await import(
            '../../panels/artboards/artboardsSession.js'
          );
          const d = run().document;
          const id = newArtboard({
            name: 'Artboard 1',
            width: d.width || 800,
            height: d.height || 600,
            x: 0,
            y: 0,
          });
          const row = listArtboards().find((b) => b.id === id);
          const full = getArtboards().find((b) => b.id === id);
          if (full) {
            try {
              const { coreArtboardOp } = await import(
                '../../viewport/corePaint.js'
              );
              await coreArtboardOp({
                op: 'new',
                artboardId: id,
                name: full.name,
                x: full.x,
                y: full.y,
                width: full.width,
                height: full.height,
              });
            } catch {
              /* optional */
            }
          }
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep(
                'newArtboard',
                row
                  ? `New Artboard ${row.width}×${row.height}`
                  : `New Artboard ${id}`,
                {
                  artboardId: id,
                  name: row?.name ?? 'Artboard 1',
                  width: row?.width ?? (d.width || 800),
                  height: row?.height ?? (d.height || 600),
                },
              );
            }
          } catch {
            /* optional */
          }
          run().setStatusMessage(
            row
              ? `New Artboard ${row.width}×${row.height}`
              : 'New Artboard',
          );
          globalThis.dispatchEvent(new CustomEvent('psy:artboards-changed'));
        })();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.newArtboardPreset'),
      label: 'Artboard from Preset…',
      menuPath: ['Layer', 'New'],
      accelerator: null,
      isEnabled: () => run().document.width > 0,
      run: () => {
        void (async () => {
          const { newArtboard, ARTBOARD_PRESETS, getArtboards } = await import(
            '../../panels/artboards/artboardsSession.js'
          );
          // Default to first web preset (dialog residual = panel preset select).
          const preset = ARTBOARD_PRESETS[0];
          const id = newArtboard({ presetName: preset, name: preset });
          const full = getArtboards().find((b) => b.id === id);
          if (full) {
            try {
              const { coreArtboardOp } = await import(
                '../../viewport/corePaint.js'
              );
              await coreArtboardOp({
                op: 'new',
                artboardId: id,
                name: full.name,
                x: full.x,
                y: full.y,
                width: full.width,
                height: full.height,
              });
            } catch {
              /* optional */
            }
          }
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep(
                'newArtboard',
                `Artboard preset “${preset}”`,
                {
                  artboardId: id,
                  name: preset,
                  presetName: preset,
                },
              );
            }
          } catch {
            /* optional */
          }
          run().setStatusMessage(`Artboard preset “${preset}” (${id})`);
          globalThis.dispatchEvent(new CustomEvent('psy:artboards-changed'));
        })();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.viaCopy'),
      label: 'Layer via Copy (selection)',
      menuPath: ['Layer', 'New'],
      // Photoshop: ⌘J = via copy when selection; else duplicate whole layer.
      accelerator: 'CmdOrCtrl+J',
      isEnabled: () =>
        isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        // If selection exists, copy selection pixels to a new layer; else fall
        // through to whole-layer duplicate (caller also has layer.duplicate).
        const d = run().document;
        const sel = run().selection;
        const srcId = d.activeLayerId;
        if (!srcId || !sel || sel.width < 1) {
          void runCommand(asCommandId('layer.duplicate'));
          return;
        }
        const { coreLayerRgba, coreEnsureLayer, coreLoadLayerPixels } =
          await import('../../viewport/corePaint.js');
        const exp = await coreLayerRgba(srcId, false);
        if (!exp || exp.width < 1 || !exp.rgba) {
          run().setStatusMessage('Layer via Copy: source empty');
          return;
        }
        const sx0 = Math.max(0, Math.floor(sel.x));
        const sy0 = Math.max(0, Math.floor(sel.y));
        const sx1 = Math.min(d.width, sx0 + Math.floor(sel.width));
        const sy1 = Math.min(d.height, sy0 + Math.floor(sel.height));
        // Intersect selection with layer export bounds (doc space).
        const lx0 = exp.left;
        const ly0 = exp.top;
        const lx1 = exp.left + exp.width;
        const ly1 = exp.top + exp.height;
        const ix0 = Math.max(sx0, lx0);
        const iy0 = Math.max(sy0, ly0);
        const ix1 = Math.min(sx1, lx1);
        const iy1 = Math.min(sy1, ly1);
        const w = ix1 - ix0;
        const h = iy1 - iy0;
        if (w < 1 || h < 1) {
          run().setStatusMessage('Layer via Copy: selection misses layer pixels');
          return;
        }
        const crop = new Uint8ClampedArray(w * h * 4);
        const srcW = exp.width;
        for (let row = 0; row < h; row++) {
          for (let col = 0; col < w; col++) {
            const lx = ix0 - lx0 + col;
            const ly = iy0 - ly0 + row;
            const si = (ly * srcW + lx) * 4;
            const di = (row * w + col) * 4;
            crop[di] = exp.rgba[si]!;
            crop[di + 1] = exp.rgba[si + 1]!;
            crop[di + 2] = exp.rgba[si + 2]!;
            crop[di + 3] = exp.rgba[si + 3]!;
          }
        }
        run().addLayer('Layer via Copy', '#cccccc');
        const destId = run().document.activeLayerId;
        if (!destId) return;
        await coreEnsureLayer(destId, false);
        const ok = await coreLoadLayerPixels(destId, ix0, iy0, w, h, crop, {
          sourceOver: true,
        });
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? `Layer via Copy ${w}×${h} @ ${ix0},${iy0}`
            : 'Layer via Copy load failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.rulers'),
      label: 'Rulers',
      menuPath: ['View'],
      accelerator: 'CmdOrCtrl+R',
      isEnabled: () => true,
      run: () => {
        run().toggleRulers();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.grid'),
      label: 'Grid',
      menuPath: ['View'],
      accelerator: "CmdOrCtrl+'",
      isEnabled: () => true,
      run: () => {
        run().toggleGrid();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.guides'),
      label: 'Guides',
      menuPath: ['View'],
      accelerator: 'CmdOrCtrl+;',
      isEnabled: () => true,
      run: () => {
        run().toggleGuidesVisible();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.snap'),
      label: 'Snap',
      menuPath: ['View'],
      accelerator: 'CmdOrCtrl+Shift+;',
      isEnabled: () => true,
      run: () => {
        run().toggleSnap();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.showSelectionEdges'),
      label: 'Selection Edges',
      menuPath: ['View', 'Show'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        // Master Extras toggle also drives ants (useMarchingAnts).
        run().toggleExtras();
        run().setStatusMessage(
          run().extrasVisible
            ? 'Show: Selection Edges on (Extras)'
            : 'Show: Selection Edges off (Extras)',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.showGuides'),
      label: 'Guides',
      menuPath: ['View', 'Show'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        run().toggleGuidesVisible();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.showGrid'),
      label: 'Grid',
      menuPath: ['View', 'Show'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        run().toggleGrid();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.newGuide'),
      label: 'New Guide…',
      menuPath: ['View'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const { parseGuidePrompt } = await import('../../viewport/guidesGrid.js');
        const raw =
          typeof window !== 'undefined'
            ? window.prompt(
                'New guide: v|h POSITION (e.g. v 120 or h 50)',
                'v 100',
              )
            : null;
        if (raw == null) {
          run().setStatusMessage('New Guide cancelled');
          return;
        }
        const g = parseGuidePrompt(raw);
        if (!g) {
          run().setStatusMessage('New Guide: invalid (use “v 120” or “h 50”)');
          return;
        }
        run().addGuide(g.orientation, g.position);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.clearGuides'),
      label: 'Clear Guides',
      menuPath: ['View'],
      accelerator: null,
      isEnabled: () => run().guides.length > 0 && !run().guidesLocked,
      run: () => {
        run().clearGuides();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.guidesFromShape'),
      label: 'Guides From Shape',
      menuPath: ['View'],
      accelerator: null,
      isEnabled: () =>
        !run().guidesLocked &&
        !!run().document.activeLayerId &&
        isCorePaintAvailable(),
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) {
          run().setStatusMessage('Guides From Shape: no active layer');
          return;
        }
        if (run().guidesLocked) {
          run().setStatusMessage('Guides From Shape: unlock guides first');
          return;
        }
        const { coreLayerContentBounds } = await import(
          '../../viewport/corePaint.js'
        );
        const {
          guidesFromBounds,
          mergeGuides,
        } = await import('../../viewport/guidesFromBounds.js');
        const b = await coreLayerContentBounds(id);
        const specs = guidesFromBounds(
          b
            ? { x: b.x, y: b.y, width: b.width, height: b.height }
            : null,
        );
        if (specs.length === 0) {
          run().setStatusMessage(
            'Guides From Shape: empty content bounds on active layer',
          );
          return;
        }
        const existing = run().guides.map((g) => ({
          orientation: g.orientation as 'v' | 'h',
          position: g.position,
        }));
        const before = existing.length;
        const merged = mergeGuides(existing, specs);
        for (const s of specs) {
          const dup = existing.some(
            (e) =>
              e.orientation === s.orientation && e.position === s.position,
          );
          if (!dup) run().addGuide(s.orientation, s.position);
        }
        if (!run().guidesVisible) run().toggleGuidesVisible();
        run().setStatusMessage(
          `Guides From Shape: +${merged.length - before} (layer bounds)`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.guidesFromSelection'),
      label: 'Guides From Selection',
      menuPath: ['View'],
      accelerator: null,
      isEnabled: () => !run().guidesLocked && isCorePaintAvailable(),
      run: async () => {
        if (run().guidesLocked) {
          run().setStatusMessage('Guides From Selection: unlock guides first');
          return;
        }
        const {
          guidesFromBounds,
          mergeGuides,
        } = await import('../../viewport/guidesFromBounds.js');
        // Prefer core selection bounds (ellipse/lasso); fall back to marquee rect.
        const { coreSelectionBounds } = await import(
          '../../viewport/corePaint.js'
        );
        const coreB = await coreSelectionBounds();
        let rect: { x: number; y: number; width: number; height: number } | null =
          null;
        if (coreB?.has && coreB.bounds) {
          rect = coreB.bounds;
        } else {
          const sel = run().selection;
          if (sel && sel.width > 0 && sel.height > 0) {
            rect = {
              x: sel.x,
              y: sel.y,
              width: sel.width,
              height: sel.height,
            };
          }
        }
        const specs = guidesFromBounds(rect);
        if (specs.length === 0) {
          run().setStatusMessage('Guides From Selection: no selection');
          return;
        }
        const existing = run().guides.map((g) => ({
          orientation: g.orientation as 'v' | 'h',
          position: g.position,
        }));
        const before = existing.length;
        const merged = mergeGuides(existing, specs);
        for (const s of specs) {
          const dup = existing.some(
            (e) =>
              e.orientation === s.orientation && e.position === s.position,
          );
          if (!dup) run().addGuide(s.orientation, s.position);
        }
        if (!run().guidesVisible) run().toggleGuidesVisible();
        run().setStatusMessage(
          `Guides From Selection: +${merged.length - before}`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.lockGuides'),
      label: 'Lock Guides',
      menuPath: ['View'],
      accelerator: 'CmdOrCtrl+Alt+;',
      isEnabled: () => true,
      run: () => {
        run().toggleGuidesLocked();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.extras'),
      label: 'Extras',
      menuPath: ['View'],
      accelerator: 'CmdOrCtrl+H',
      isEnabled: () => true,
      run: () => {
        run().toggleExtras();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.info'),
      label: 'Info',
      menuPath: ['Window'],
      accelerator: 'F8',
      isEnabled: () => true,
      run: () => {
        // Focus Info panel tab if present in the dock chrome.
        const tab = document.querySelector<HTMLElement>(
          '[data-panel-id="info"], [data-testid="panel-tab-info"]',
        );
        if (tab) {
          tab.click();
          run().setStatusMessage('Info panel');
          return;
        }
        // Fallback: dispatch custom event PanelHost may listen to later.
        globalThis.dispatchEvent(
          new CustomEvent('psy:focus-panel', { detail: { id: 'info' } }),
        );
        run().setStatusMessage('Info panel — open Info tab in the right dock');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.clearColorSamplers'),
      label: 'Clear Colour Samplers',
      menuPath: ['View'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const { clearColorSamplers, listColorSamplers } = await import(
          '../../color/colorSamplers.js'
        );
        clearColorSamplers();
        run().setStatusMessage(
          listColorSamplers().length === 0
            ? 'Colour Samplers cleared'
            : 'Clear samplers failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.histogram'),
      label: 'Histogram',
      menuPath: ['Window'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        const tab = document.querySelector<HTMLElement>(
          '[data-panel-id="histogram"], [data-testid="panel-tab-histogram"]',
        );
        if (tab) {
          tab.click();
          run().setStatusMessage('Histogram panel');
          return;
        }
        globalThis.dispatchEvent(
          new CustomEvent('psy:focus-panel', { detail: { id: 'histogram' } }),
        );
        run().setStatusMessage('Histogram — open Histogram tab in the right dock');
      },
    });
  } catch {
    /* already */
  }

  const openPrefsSection = (section: 'general' | 'interface' | 'performance'): void => {
    const tab = document.querySelector<HTMLElement>(
      '[data-panel-id="preferences"], [data-testid="panel-tab-preferences"]',
    );
    if (tab) tab.click();
    else {
      globalThis.dispatchEvent(
        new CustomEvent('psy:focus-panel', {
          detail: { id: 'preferences' },
        }),
      );
    }
    globalThis.setTimeout(() => {
      document.getElementById(`prefs-${section}`)?.scrollIntoView({
        block: 'start',
        behavior: 'smooth',
      });
    }, 50);
    run().setStatusMessage(
      `Preferences · ${section[0]!.toUpperCase()}${section.slice(1)}`,
    );
  };

  try {
    registerCommand({
      id: asCommandId('window.preferences'),
      label: 'Preferences…',
      menuPath: ['Edit'],
      accelerator: 'CmdOrCtrl+K',
      isEnabled: () => true,
      run: () => openPrefsSection('interface'),
    });
  } catch {
    /* already */
  }

  for (const [id, label, section] of [
    ['edit.preferencesGeneral', 'General…', 'general'],
    ['edit.preferencesInterface', 'Interface…', 'interface'],
    ['edit.preferencesPerformance', 'Performance…', 'performance'],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(id),
        label,
        menuPath: ['Edit', 'Preferences'],
        accelerator: null,
        isEnabled: () => true,
        run: () => openPrefsSection(section),
      });
    } catch {
      /* already */
    }
  }

  try {
    registerCommand({
      id: asCommandId('window.color'),
      label: 'Color',
      menuPath: ['Window'],
      accelerator: 'F6',
      isEnabled: () => true,
      run: () => {
        const tab = document.querySelector<HTMLElement>(
          '[data-panel-id="color"], [data-testid="panel-tab-color"]',
        );
        if (tab) {
          tab.click();
          run().setStatusMessage('Color panel');
          return;
        }
        globalThis.dispatchEvent(
          new CustomEvent('psy:focus-panel', { detail: { id: 'color' } }),
        );
        run().setStatusMessage('Color panel — open Color tab');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.patterns'),
      label: 'Patterns',
      menuPath: ['Window'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        const tab = document.querySelector<HTMLElement>(
          '[data-panel-id="patterns"], [data-testid="panel-tab-patterns"]',
        );
        if (tab) {
          tab.click();
          run().setStatusMessage('Patterns panel');
          return;
        }
        globalThis.dispatchEvent(
          new CustomEvent('psy:focus-panel', { detail: { id: 'patterns' } }),
        );
        run().setStatusMessage('Patterns panel — open Patterns tab');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.layers'),
      label: 'Layers',
      menuPath: ['Window'],
      accelerator: 'F7',
      isEnabled: () => true,
      run: () => {
        const tab = document.querySelector<HTMLElement>(
          '[data-testid="panel-tab-layers"]',
        );
        if (tab) {
          tab.click();
          run().setStatusMessage('Layers panel');
          return;
        }
        globalThis.dispatchEvent(
          new CustomEvent('psy:focus-panel', { detail: { id: 'layers' } }),
        );
        run().setStatusMessage('Layers panel');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.navigator'),
      label: 'Navigator',
      menuPath: ['Window'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        const tab = document.querySelector<HTMLElement>(
          '[data-testid="panel-tab-navigator"]',
        );
        if (tab) {
          tab.click();
          run().setStatusMessage('Navigator panel');
          return;
        }
        globalThis.dispatchEvent(
          new CustomEvent('psy:focus-panel', { detail: { id: 'navigator' } }),
        );
        run().setStatusMessage('Navigator panel — open Navigator tab');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.history'),
      label: 'History',
      menuPath: ['Window'],
      accelerator: 'Alt+F10',
      isEnabled: () => true,
      run: () => {
        const tab = document.querySelector<HTMLElement>(
          '[data-testid="panel-tab-history"]',
        );
        if (tab) {
          tab.click();
          run().setStatusMessage('History panel');
          return;
        }
        globalThis.dispatchEvent(
          new CustomEvent('psy:focus-panel', { detail: { id: 'history' } }),
        );
        run().setStatusMessage('History panel');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.actions'),
      label: 'Actions',
      menuPath: ['Window'],
      accelerator: 'Alt+F9',
      isEnabled: () => true,
      run: () => {
        const tab = document.querySelector<HTMLElement>(
          '[data-testid="panel-tab-actions"]',
        );
        if (tab) {
          tab.click();
          run().setStatusMessage('Actions panel');
          return;
        }
        globalThis.dispatchEvent(
          new CustomEvent('psy:focus-panel', { detail: { id: 'actions' } }),
        );
        run().setStatusMessage('Actions panel');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.comps'),
      label: 'Layer Comps',
      menuPath: ['Window'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        const tab = document.querySelector<HTMLElement>(
          '[data-testid="panel-tab-comps"]',
        );
        if (tab) {
          tab.click();
          run().setStatusMessage('Layer Comps panel');
          return;
        }
        globalThis.dispatchEvent(
          new CustomEvent('psy:focus-panel', { detail: { id: 'comps' } }),
        );
        run().setStatusMessage('Layer Comps panel — capture visibility (1065+cmls on export)');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.artboards'),
      label: 'Artboards',
      menuPath: ['Window'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        const tab = document.querySelector<HTMLElement>(
          '[data-testid="panel-tab-artboards"], [data-panel-id="artboards"]',
        );
        if (tab) {
          tab.click();
          run().setStatusMessage('Artboards panel');
          return;
        }
        globalThis.dispatchEvent(
          new CustomEvent('psy:focus-panel', { detail: { id: 'artboards' } }),
        );
        run().setStatusMessage('Artboards panel — top-level frames (P6-15)');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.properties'),
      label: 'Properties',
      menuPath: ['Window'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        const tab = document.querySelector<HTMLElement>(
          '[data-panel-id="properties"], [data-testid="panel-tab-properties"]',
        );
        if (tab) {
          tab.click();
          run().setStatusMessage('Properties panel');
          return;
        }
        globalThis.dispatchEvent(
          new CustomEvent('psy:focus-panel', { detail: { id: 'properties' } }),
        );
        run().setStatusMessage('Properties panel — open Properties tab');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.channels'),
      label: 'Channels',
      menuPath: ['Window'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        const tab = document.querySelector<HTMLElement>(
          '[data-panel-id="channels"], [data-testid="panel-tab-channels"]',
        );
        if (tab) {
          tab.click();
          run().setStatusMessage('Channels panel');
          return;
        }
        globalThis.dispatchEvent(
          new CustomEvent('psy:focus-panel', { detail: { id: 'channels' } }),
        );
        run().setStatusMessage('Channels panel — open Channels tab');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.cloneSource'),
      label: 'Clone Source',
      menuPath: ['Window'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        const tab = document.querySelector<HTMLElement>(
          '[data-panel-id="cloneSource"], [data-testid="panel-tab-cloneSource"]',
        );
        if (tab) {
          tab.click();
          run().setStatusMessage('Clone Source panel');
          return;
        }
        globalThis.dispatchEvent(
          new CustomEvent('psy:focus-panel', {
            detail: { id: 'cloneSource' },
          }),
        );
        run().setStatusMessage('Clone Source panel — open tab in right dock');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.newGuideLayout'),
      label: 'New Guide Layout…',
      menuPath: ['View'],
      accelerator: null,
      isEnabled: () => !run().guidesLocked,
      run: async () => {
        const {
          parseGuideLayoutPrompt,
          buildGuideLayout,
        } = await import('../../viewport/guidesGrid.js');
        const raw =
          typeof window !== 'undefined'
            ? window.prompt(
                'Guide layout: COLS ROWS [MARGIN]  e.g. 3 2  or  c:4 r:3 m:16',
                '3 3',
              )
            : null;
        if (raw == null) {
          run().setStatusMessage('Guide layout cancelled');
          return;
        }
        const layout = parseGuideLayoutPrompt(raw);
        if (!layout) {
          run().setStatusMessage(
            'Guide layout: invalid (e.g. “3 2” or “c:4 r:3 m:16”)',
          );
          return;
        }
        const d = run().document;
        const guides = buildGuideLayout(
          d.width,
          d.height,
          layout.cols,
          layout.rows,
          layout.margin,
        );
        run().setGuides(guides);
        if (!run().guidesVisible) run().toggleGuidesVisible();
      },
    });
  } catch {
    /* already */
  }

  // View zoom commands (handlers for keymap + menus).
  for (const [id, label, accel, kind] of [
    ['view.zoomIn', 'Zoom In', 'CmdOrCtrl+=', 'in'],
    ['view.zoomOut', 'Zoom Out', 'CmdOrCtrl+-', 'out'],
    ['view.fit', 'Fit on Screen', 'CmdOrCtrl+0', 'fit'],
    ['view.actualPixels', '100%', 'CmdOrCtrl+1', 'actual'],
    ['view.zoomSelection', 'Zoom to Selection', null, 'sel'],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(id),
        label,
        menuPath: ['View'],
        accelerator: accel,
        isEnabled: () => run().document.width > 0,
        run: async () => {
          const {
            zoomInView,
            zoomOutView,
            actualPixelsView,
            fitDocumentView,
            zoomToSelectionView,
          } = await import('../../view/viewCommands.js');
          const d = run().document;
          const v = run().view;
          const cx = d.width / 2;
          const cy = d.height / 2;
          const canvas = document.querySelector<HTMLCanvasElement>(
            '[data-testid="document-canvas"]',
          );
          const viewW = canvas?.clientWidth ?? 800;
          const viewH = canvas?.clientHeight ?? 600;
          let next = v;
          if (kind === 'in') next = zoomInView(v, cx, cy);
          else if (kind === 'out') next = zoomOutView(v, cx, cy);
          else if (kind === 'actual') next = actualPixelsView(v, cx, cy);
          else if (kind === 'fit')
            next = fitDocumentView(d.width, d.height, viewW, viewH);
          else if (kind === 'sel') {
            const sel = run().selection;
            if (!sel || sel.width < 1) {
              run().setStatusMessage('Zoom to Selection: no selection');
              return;
            }
            next = zoomToSelectionView(v, sel, viewW, viewH);
          }
          run().setView(next);
          if (isCorePaintAvailable() && canvas) {
            presentCore(d.width, d.height);
          }
          run().setStatusMessage(`Zoom ${Math.round(next.zoom * 100)}%`);
        },
      });
    } catch {
      /* already */
    }
  }

  try {
    registerCommand({
      id: asCommandId('view.fitLayers'),
      label: 'Fit Layer(s)',
      menuPath: ['View'],
      accelerator: 'CmdOrCtrl+Alt+0',
      isEnabled: () =>
        isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        // Union content bounds of multi-selected (or active) pixel layers.
        const d = run().document;
        const ids =
          run().selectedLayerIds.length > 0
            ? [...run().selectedLayerIds]
            : d.activeLayerId
              ? [d.activeLayerId]
              : [];
        const rects: {
          x: number;
          y: number;
          width: number;
          height: number;
        }[] = [];
        for (const id of ids) {
          const b = await coreLayerContentBounds(id);
          if (b) rects.push(b);
        }
        const { unionDocRects } = await import('../../layers/canvasSize.js');
        const union = unionDocRects(rects);
        if (!union) {
          run().setStatusMessage('Fit Layer(s): no content bounds');
          return;
        }
        const { fitLayersView } = await import('../../view/viewCommands.js');
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        const viewW = canvas?.clientWidth ?? 800;
        const viewH = canvas?.clientHeight ?? 600;
        const next = fitLayersView(run().view, union, viewW, viewH);
        run().setView(next);
        if (canvas) presentCore(d.width, d.height);
        run().setStatusMessage(
          `Fit Layer(s) ${union.width}×${union.height} · ${Math.round(next.zoom * 100)}%`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('file.exportSelection'),
      label: 'Export Selection as PNG…',
      menuPath: ['File', 'Export'],
      accelerator: null,
      isEnabled: () =>
        isCorePaintAvailable() &&
        !!run().selection &&
        (run().selection?.width ?? 0) > 0,
      run: async () => {
        const d = run().document;
        const sel = run().selection;
        if (!sel || sel.width < 1 || sel.height < 1) {
          run().setStatusMessage('Export Selection: no selection');
          return;
        }
        const { coreFlattenRgbaBytes } = await import(
          '../../viewport/corePaint.js'
        );
        const {
          baseName,
          downloadBytes,
          exportRgbaViaCanvas,
        } = await import('../../export/rasterExport.js');
        const full = await coreFlattenRgbaBytes(d.width, d.height);
        if (!full) {
          run().setStatusMessage('Export Selection: flatten failed');
          return;
        }
        const x = Math.max(0, Math.floor(sel.x));
        const y = Math.max(0, Math.floor(sel.y));
        const w = Math.min(sel.width, d.width - x);
        const h = Math.min(sel.height, d.height - y);
        if (w < 1 || h < 1) {
          run().setStatusMessage('Export Selection: empty crop');
          return;
        }
        const crop = new Uint8ClampedArray(w * h * 4);
        for (let row = 0; row < h; row++) {
          for (let col = 0; col < w; col++) {
            const si = ((y + row) * d.width + (x + col)) * 4;
            const di = (row * w + col) * 4;
            crop[di] = full[si]!;
            crop[di + 1] = full[si + 1]!;
            crop[di + 2] = full[si + 2]!;
            crop[di + 3] = full[si + 3]!;
          }
        }
        const blob = await exportRgbaViaCanvas(w, h, crop, 'png', 1);
        if (!blob) {
          run().setStatusMessage('Export Selection: encode failed');
          return;
        }
        const buf = new Uint8Array(await blob.arrayBuffer());
        downloadBytes(buf, `${baseName(d.title)}-sel.png`, 'image/png');
        run().setStatusMessage(`Exported selection ${w}×${h} PNG`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('file.exportLayers'),
      label: 'Export Layers as PNG…',
      menuPath: ['File', 'Export'],
      accelerator: null,
      isEnabled: () =>
        isCorePaintAvailable() && collectMirrorPixelIds(run().document).length > 0,
      run: async () => {
        // One PNG per pixel-bearing layer (document-sized canvas with layer content).
        const d = run().document;
        const ids = collectMirrorPixelIds(d);
        if (ids.length === 0) {
          run().setStatusMessage('Export Layers: no pixel layers');
          return;
        }
        const {
          baseName,
          downloadBytes,
          exportRgbaViaCanvas,
          safeLayerFilename,
        } = await import('../../export/rasterExport.js');
        const root = baseName(d.title);
        let n = 0;
        for (let i = 0; i < ids.length; i++) {
          const id = ids[i]!;
          const L = d.layers[id];
          if (!L || L.visible === false) continue;
          const exp = await coreLayerRgba(id, false);
          if (!exp || exp.width < 1 || !exp.rgba) continue;
          // Place layer into full document canvas so positions match PSD exports.
          const canvas = new Uint8ClampedArray(d.width * d.height * 4);
          for (let row = 0; row < exp.height; row++) {
            for (let col = 0; col < exp.width; col++) {
              const dx = exp.left + col;
              const dy = exp.top + row;
              if (dx < 0 || dy < 0 || dx >= d.width || dy >= d.height) continue;
              const si = (row * exp.width + col) * 4;
              const di = (dy * d.width + dx) * 4;
              canvas[di] = exp.rgba[si]!;
              canvas[di + 1] = exp.rgba[si + 1]!;
              canvas[di + 2] = exp.rgba[si + 2]!;
              canvas[di + 3] = exp.rgba[si + 3]!;
            }
          }
          const blob = await exportRgbaViaCanvas(
            d.width,
            d.height,
            canvas,
            'png',
            1,
          );
          if (!blob) continue;
          const buf = new Uint8Array(await blob.arrayBuffer());
          const name = safeLayerFilename(L.name, i + 1);
          downloadBytes(buf, `${root}-${name}.png`, 'image/png');
          n++;
          // Yield so the browser can process downloads without stacking.
          await new Promise((r) => setTimeout(r, 40));
        }
        run().setStatusMessage(
          n > 0
            ? `Exported ${n} layer PNG(s)`
            : 'Export Layers: nothing to export',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.colorLabel'),
      label: 'Colour Label…',
      menuPath: ['Layer'],
      accelerator: null,
      isEnabled: () => !!run().document.activeLayerId,
      run: () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const L = run().document.layers[id];
        if (!L) return;
        const raw =
          typeof window !== 'undefined'
            ? window.prompt(
                'Colour label 0–7 (0=none, 1=red … 7=gray)',
                String(L.colorLabel ?? 0),
              )
            : null;
        if (raw == null) {
          run().setStatusMessage('Colour label cancelled');
          return;
        }
        const n = Number.parseInt(raw, 10);
        if (!Number.isFinite(n)) {
          run().setStatusMessage('Colour label: invalid');
          return;
        }
        const label = Math.max(0, Math.min(7, Math.round(n)));
        run().setLayerColorLabel(id, label);
        try {
          void import('../../panels/actions/actionsSession.js').then(
            ({ isActionsRecording, recordActionStep }) => {
              if (isActionsRecording()) {
                recordActionStep(
                  'setLayerColorLabel',
                  `Colour label ${label}`,
                  { layerId: id, colorLabel: label },
                );
              }
            },
          );
        } catch {
          /* optional */
        }
        run().setStatusMessage(
          label === 0 ? 'Colour label cleared' : `Colour label ${label}`,
        );
      },
    });
  } catch {
    /* already */
  }

  // **P6-08** Variables / data-driven graphics dialog.
  try {
    registerCommand({
      id: asCommandId('file.variables'),
      label: 'Variables…',
      menuPath: ['File', 'Automate'],
      accelerator: null,
      isEnabled: () => run().document.width > 0,
      run: () => {
        // Seed a default binding for the active layer so the dialog is useful.
        void import('../../variables/variablesSession.js').then(
          ({ addVariableBinding, getVariableRows, setVariableRows }) => {
            const id = run().document.activeLayerId;
            if (id) {
              if (getVariableRows().length === 0) {
                setVariableRows([{ name: 'name', value: 'Item' }]);
              }
              addVariableBinding({
                variable: 'name',
                target: 'layerName',
                layerId: id,
              });
            }
            globalThis.dispatchEvent(new CustomEvent('psy:open-variables'));
          },
        );
      },
    });
  } catch {
    /* already */
  }

  // **P6-03** Batch.
  try {
    registerCommand({
      id: asCommandId('file.batch'),
      label: 'Batch…',
      menuPath: ['File', 'Automate'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        globalThis.dispatchEvent(new CustomEvent('psy:open-batch'));
      },
    });
  } catch {
    /* already */
  }

  // **P6-04** Image Processor.
  try {
    registerCommand({
      id: asCommandId('file.imageProcessor'),
      label: 'Image Processor…',
      menuPath: ['File', 'Automate'],
      accelerator: null,
      isEnabled: () => true,
      run: () => {
        globalThis.dispatchEvent(new CustomEvent('psy:open-image-processor'));
      },
    });
  } catch {
    /* already */
  }

  // **P6-05** Run JSON script steps through allow-listed ScriptHost + UI bridge.
  try {
    registerCommand({
      id: asCommandId('file.runScript'),
      label: 'Run Script (JSON)…',
      menuPath: ['File', 'Automate'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const sample = JSON.stringify(
          {
            steps: [
              { commandId: 'setLayerVisible', params: { visible: true } },
              { commandId: 'newLayerComp', params: { name: 'From Script' } },
            ],
          },
          null,
          2,
        );
        const raw =
          typeof window !== 'undefined'
            ? window.prompt(
                'Paste JSON script ({ "steps": [ { "commandId", "params?" } ] }). Allow-listed commands only.',
                sample,
              )
            : null;
        if (raw == null) {
          run().setStatusMessage('Run Script cancelled');
          return;
        }
        try {
          const { runUiScriptJson } = await import('../../scripting/uiScriptBridge.js');
          const r = await runUiScriptJson(raw);
          run().setStatusMessage(
            `Script: ${r.ok} ok · ${r.failed} failed` +
              (r.log[0] ? ` · ${r.log.slice(0, 3).join('; ')}` : ''),
          );
        } catch (e) {
          run().setStatusMessage(
            `Script failed: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      },
    });
  } catch {
    /* already */
  }

  // **P6-02** Play the Actions panel's current named action (host bridge).
  try {
    registerCommand({
      id: asCommandId('file.playCurrentAction'),
      label: 'Play Current Action',
      menuPath: ['File', 'Automate'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const {
          playNamedAction,
          getCurrentActionNames,
          getActionSets,
        } = await import('../../panels/actions/actionsSession.js');
        const sets = getActionSets();
        if (sets.length === 0 || !sets[0]?.actions.length) {
          run().setStatusMessage('Play Action: no actions in Default set');
          return;
        }
        const cur = getCurrentActionNames();
        const r = await playNamedAction(cur.setName, cur.actionName);
        run().setStatusMessage(
          r.ok ? `Action: ${r.message}` : `Action failed: ${r.message}`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.rename'),
      label: 'Rename Layer…',
      menuPath: ['Layer'],
      accelerator: null,
      isEnabled: () => !!run().document.activeLayerId,
      run: () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const L = run().document.layers[id];
        if (!L) return;
        const next =
          typeof window !== 'undefined'
            ? window.prompt('Layer name', L.name)
            : null;
        if (next == null) {
          run().setStatusMessage('Rename cancelled');
          return;
        }
        run().renameLayer(id, next);
        void import('../../panels/actions/actionsSession.js').then(
          ({ isActionsRecording, recordActionStep }) => {
            if (isActionsRecording()) {
              recordActionStep('setLayerName', `Rename “${next}”`, {
                layerId: id,
                name: next,
              });
            }
          },
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.newPatternFill'),
      label: 'New Fill Layer (Pattern)…',
      menuPath: ['Layer', 'New Fill Layer'],
      accelerator: null,
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const { listPatterns, getPatternPixels, fillRectWithPattern } =
          await import('../../patterns/patternStore.js');
        const list = listPatterns();
        const last = list[list.length - 1];
        if (!last) {
          run().setStatusMessage(
            'Pattern Fill: Define Pattern first (Edit ▸ Define Pattern)',
          );
          return;
        }
        const d = run().document;
        run().addLayer(`Pattern Fill “${last.name}”`, '#888888');
        const id = run().document.activeLayerId;
        if (!id) return;
        await coreEnsureLayer(id, false);
        const buf = new Uint8ClampedArray(d.width * d.height * 4);
        let ok = false;
        const px = getPatternPixels(last.id);
        if (px) {
          const { coreDefinePaintPattern, coreFillPaintPattern } = await import(
            '../../viewport/corePaint.js'
          );
          await coreDefinePaintPattern(
            last.id,
            last.name,
            last.width,
            last.height,
            px,
          );
          ok = await coreFillPaintPattern(id, last.id, 0, 0, d.width, d.height, {
            define: {
              name: last.name,
              tileWidth: last.width,
              tileHeight: last.height,
              rgba: px,
            },
          });
        }
        if (!ok && fillRectWithPattern(buf, d.width, d.height, last.id)) {
          ok = await coreLoadLayerPixels(id, 0, 0, d.width, d.height, buf);
        }
        const cur = run().document;
        const L = cur.layers[id];
        if (L) {
          run().setDocument({
            ...cur,
            layers: {
              ...cur.layers,
              [id]: { ...L, kind: 'fill', name: `Pattern Fill “${last.name}”` },
            },
            revision: cur.revision + 1,
            dirty: true,
          });
        }
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? `Pattern fill “${last.name}” ${d.width}×${d.height}`
            : 'Pattern fill failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('select.quickMask'),
      label: 'Quick Mask Mode',
      menuPath: ['Select'],
      accelerator: 'Q',
      isEnabled: () => true,
      run: async () => {
        const { toggleQuickMask, quickMaskStatus } = await import(
          '../../viewport/quickMask.js'
        );
        const on = toggleQuickMask();
        run().setStatusMessage(quickMaskStatus(on));
        // Keep toolbar QM chrome in sync (`02` §5.1 footer).
        globalThis.dispatchEvent(
          new CustomEvent('psy:quick-mask', { detail: { on } }),
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('type.glyphInkProbe'),
      label: 'Glyph Ink Probe (exit #6 smoke)',
      menuPath: ['Type'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const { glyphInkSuite } = await import('../../tools/type/glyphInk.js');
        const { hostGlyphInkReport } = await import(
          '../../tools/type/missingFontDetect.js'
        );
        const s = glyphInkSuite();
        const rep = hostGlyphInkReport();
        run().setStatusMessage(
          `Glyph ink · L ${s.latin.ok ? s.latin.opaquePixels : '—'} · CJK ${
            s.cjk.ok ? s.cjk.opaquePixels : '—'
          } · emoji ${s.emoji.ok ? s.emoji.opaquePixels : '—'} · Ko ${
            s.hangul.ok ? s.hangul.opaquePixels : '—'
          } · Cyr ${s.cyrillic.ok ? s.cyrillic.opaquePixels : '—'} · core=${s.coreHaveInk} all=${s.allHaveInk} · ${rep.platform}`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('type.checkMissingFonts'),
      label: 'Check Missing Fonts…',
      menuPath: ['Type'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const { typeToolSettings } = await import(
          '../../viewport/useTypeTool.js'
        );
        const families = [typeToolSettings.family];
        // Also scan type layers' original families (preserve names).
        const d = run().document;
        for (const id of Object.keys(d.layers)) {
          const L = d.layers[id];
          if (L?.kind === 'type' && L.typeMeta?.family) {
            families.push(L.typeMeta.family);
          }
        }
        window.dispatchEvent(
          new CustomEvent('psy:missing-fonts', {
            detail: { families },
          }),
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.duplicate'),
      label: 'Duplicate Layer',
      menuPath: ['Layer'],
      // Accelerator owned by layer.viaCopy (falls through here with no selection).
      accelerator: null,
      isEnabled: () => !!run().document.activeLayerId,
      run: async () => {
        const before = run().document;
        const srcId = before.activeLayerId;
        if (!srcId) return;
        const destId = run().duplicateActiveLayer();
        if (!destId) {
          run().setStatusMessage('Duplicate failed (group or no active layer)');
          return;
        }
        const d = run().document;
        if (isCorePaintAvailable()) {
          const { withStructuralSnapshot } = await import(
            '../../history/structuralHistory.js'
          );
          const ok = await withStructuralSnapshot(
            'Duplicate Layer',
            before,
            () => coreDuplicateLayer(srcId, destId),
          );
          presentCore(d.width, d.height);
          run().setStatusMessage(
            ok
              ? `Duplicated layer → tiles`
              : `Duplicated structure only (core copy failed — empty dest)`,
          );
        } else {
          run().setStatusMessage('Duplicated layer (mirror only)');
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.delete'),
      label: 'Delete Layer',
      menuPath: ['Layer'],
      accelerator: 'CmdOrCtrl+Shift+Delete',
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        return !run().document.layers[id]?.locked;
      },
      run: async () => {
        const before = run().document;
        const id = run().removeActiveLayer();
        if (!id) {
          run().setStatusMessage('Cannot delete (locked or none)');
          return;
        }
        if (isCorePaintAvailable()) {
          // Mirror already dropped; record with captured id before paint remove.
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep('deleteLayer', 'Delete Layer', { layerId: id });
            }
          } catch {
            /* optional */
          }
          const { withStructuralSnapshot } = await import(
            '../../history/structuralHistory.js'
          );
          await withStructuralSnapshot('Delete Layer', before, () =>
            coreRemoveLayer(id, { record: false }),
          );
          const d = run().document;
          presentCore(d.width, d.height);
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.mergeDown'),
      label: 'Merge Down',
      menuPath: ['Layer'],
      accelerator: 'CmdOrCtrl+E',
      isEnabled: () => {
        const d = run().document;
        if (!d.activeLayerId) return false;
        const roots = d.roots;
        const i = roots.indexOf(d.activeLayerId);
        return i > 0;
      },
      run: async () => {
        const d = run().document;
        const upper = d.activeLayerId;
        if (!upper) return;
        const roots = d.roots;
        const i = roots.indexOf(upper);
        if (i <= 0) {
          run().setStatusMessage('Nothing below to merge into');
          return;
        }
        const lower = roots[i - 1]!;
        if (isCorePaintAvailable()) {
          const { withStructuralSnapshot } = await import(
            '../../history/structuralHistory.js'
          );
          // record:false — explicit step below carries intoLayerId.
          const ok = await withStructuralSnapshot('Merge Down', d, () =>
            coreMergeDown(upper, { record: false }),
          );
          if (ok) {
            // Mirror: drop upper, keep lower active.
            run().setActiveLayer(upper);
            run().removeActiveLayer();
            run().setActiveLayer(lower);
            presentCore(d.width, d.height);
            try {
              const { isActionsRecording, recordActionStep } = await import(
                '../../panels/actions/actionsSession.js'
              );
              if (isActionsRecording()) {
                recordActionStep('mergeDown', 'Merge Down', {
                  layerId: upper,
                  intoLayerId: lower,
                });
              }
            } catch {
              /* optional */
            }
            run().setStatusMessage('Merged down');
          } else {
            run().setStatusMessage('Merge Down failed');
          }
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.selectPrevious'),
      label: 'Select Previous Layer',
      menuPath: ['Layer'],
      accelerator: 'Alt+[',
      isEnabled: () => run().document.roots.length > 1,
      run: () => {
        // Roots are bottom-first; “previous” = one step toward bottom.
        const d = run().document;
        const id = d.activeLayerId;
        if (!id) return;
        const i = d.roots.indexOf(id);
        if (i <= 0) {
          run().setStatusMessage('Already bottom layer');
          return;
        }
        const next = d.roots[i - 1]!;
        run().setActiveLayer(next);
        run().setStatusMessage(`Active: ${d.layers[next]?.name ?? next}`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.selectNext'),
      label: 'Select Next Layer',
      menuPath: ['Layer'],
      accelerator: 'Alt+]',
      isEnabled: () => run().document.roots.length > 1,
      run: () => {
        // Roots bottom-first; “next” = one step toward top.
        const d = run().document;
        const id = d.activeLayerId;
        if (!id) return;
        const i = d.roots.indexOf(id);
        if (i < 0 || i >= d.roots.length - 1) {
          run().setStatusMessage('Already top layer');
          return;
        }
        const next = d.roots[i + 1]!;
        run().setActiveLayer(next);
        run().setStatusMessage(`Active: ${d.layers[next]?.name ?? next}`);
      },
    });
  } catch {
    /* already */
  }

  // Select ▸ Save / Load Selection via extra channel planes (**P3-24**).
  try {
    registerCommand({
      id: asCommandId('select.saveSelection'),
      label: 'Save Selection…',
      menuPath: ['Select'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const {
          coreSelectionToExtraChannel,
          isCorePaintAvailable,
        } = await import('../../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          run().setStatusMessage('Save Selection: paint host offline');
          return;
        }
        const name =
          window.prompt('Save selection as channel name', 'Alpha 1')?.trim() ||
          'Alpha 1';
        const id = `ch-a-${Date.now().toString(36)}`;
        const ok = await coreSelectionToExtraChannel(id, name, 'alpha');
        run().setStatusMessage(
          ok
            ? `Saved selection → “${name}” (use Channels panel Load)`
            : 'Save Selection failed',
        );
        // Notify chrome to append row if a listener exists.
        window.dispatchEvent(
          new CustomEvent('psy:extra-channel', {
            detail: { id, name, kind: 'alpha', action: 'save' },
          }),
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('select.loadSelection'),
      label: 'Load Selection…',
      menuPath: ['Select'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const {
          coreExtraChannelToSelection,
          coreSelectionBounds,
          isCorePaintAvailable,
        } = await import('../../viewport/corePaint.js');
        if (!isCorePaintAvailable()) {
          run().setStatusMessage('Load Selection: paint host offline');
          return;
        }
        const raw = window.prompt(
          'Load selection from channel id (prefix ! to invert)',
          '',
        );
        if (raw == null || !raw.trim()) return;
        let id = raw.trim();
        let invert = false;
        if (id.startsWith('!')) {
          invert = true;
          id = id.slice(1).trim();
        }
        if (!id) return;
        const ok = await coreExtraChannelToSelection(id, invert);
        if (ok) {
          const b = await coreSelectionBounds();
          if (b?.has && b.bounds) {
            run().setSelection(b.bounds);
          }
        }
        run().setStatusMessage(
          ok ? `Loaded selection from “${id}”` : `Load Selection failed (“${id}”)`,
        );
      },
    });
  } catch {
    /* already */
  }

  // Select ▸ All Layers / Deselect Layers / Find Layers (**P3-24** / PS Select menu).
  try {
    registerCommand({
      id: asCommandId('select.allLayers'),
      label: 'All Layers',
      menuPath: ['Select'],
      accelerator: 'CmdOrCtrl+Alt+A',
      isEnabled: () => run().document.roots.length > 0,
      run: async () => {
        const { collectSelectableLayerIds } = await import(
          '../../layers/selectLayers.js'
        );
        const d = run().document;
        const ids = collectSelectableLayerIds(d.roots, d.layers);
        if (ids.length === 0) {
          run().setStatusMessage('No selectable layers');
          return;
        }
        run().setSelectedLayerIds(ids);
        run().setStatusMessage(`Selected ${ids.length} layer(s)`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('select.deselectLayers'),
      label: 'Deselect Layers',
      menuPath: ['Select'],
      accelerator: null,
      isEnabled: () => run().selectedLayerIds.length > 0,
      run: () => {
        const id = run().document.activeLayerId;
        run().setSelectedLayerIds(id ? [id] : []);
        run().setStatusMessage(
          id ? 'Deselected multi-layer selection' : 'No active layer',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('select.findLayers'),
      label: 'Find Layers…',
      menuPath: ['Select'],
      accelerator: null,
      isEnabled: () => run().document.roots.length > 0,
      run: async () => {
        const { findLayersByName } = await import('../../layers/selectLayers.js');
        const raw = window.prompt('Find layers (name contains)', '');
        if (raw == null) return;
        const d = run().document;
        const ids = findLayersByName(d.roots, d.layers, raw);
        if (ids.length === 0) {
          run().setStatusMessage(`No layers matching “${raw}”`);
          return;
        }
        run().setSelectedLayerIds(ids);
        run().setStatusMessage(
          `Found ${ids.length}: ${ids.map((id) => d.layers[id]?.name ?? id).join(', ')}`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.deleteHidden'),
      label: 'Delete Hidden Layers',
      menuPath: ['Layer'],
      accelerator: null,
      isEnabled: () => run().document.roots.length > 0,
      run: async () => {
        const d = run().document;
        const hidden = d.roots.filter((id) => {
          const L = d.layers[id];
          return L && !L.visible;
        });
        if (hidden.length === 0) {
          run().setStatusMessage('No hidden layers');
          return;
        }
        for (const id of hidden) {
          if (isCorePaintAvailable()) {
            await coreRemoveLayer(id);
          }
          run().setActiveLayer(id);
          run().removeActiveLayer();
        }
        presentCore(run().document.width, run().document.height);
        run().setStatusMessage(`Deleted ${hidden.length} hidden layer(s)`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.stampVisible'),
      label: 'Stamp Visible',
      menuPath: ['Layer'],
      accelerator: 'CmdOrCtrl+Alt+Shift+E',
      isEnabled: () => isCorePaintAvailable() && run().document.roots.length > 0,
      run: async () => {
        // Photoshop: create a new layer with a flattened snapshot; keep sources.
        const d = run().document;
        const flat = await coreFlattenRgbaBytes(d.width, d.height);
        if (!flat) {
          run().setStatusMessage('Stamp Visible: flatten failed');
          return;
        }
        run().addLayer('Stamp Visible', '#99aabb');
        const destId = run().document.activeLayerId;
        if (!destId) return;
        await coreEnsureLayer(destId, false);
        const ok = await coreLoadLayerPixels(
          destId,
          0,
          0,
          d.width,
          d.height,
          flat,
          { sourceOver: false },
        );
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok ? 'Stamped visible layers' : 'Stamp Visible load failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.mergeVisible'),
      label: 'Merge Visible',
      menuPath: ['Layer'],
      accelerator: 'CmdOrCtrl+Shift+E',
      isEnabled: () => isCorePaintAvailable() && run().document.roots.length > 1,
      run: async () => {
        // Flatten into the bottom-most visible pixel layer; drop other roots.
        const d = run().document;
        const dest =
          d.roots.find((id) => {
            const L = d.layers[id];
            return L && L.visible && L.kind !== 'group';
          }) ?? d.roots[0];
        if (!dest) return;
        const { withStructuralSnapshot } = await import(
          '../../history/structuralHistory.js'
        );
        const ok = await withStructuralSnapshot('Merge Visible', d, () =>
          coreFlattenVisible(dest),
        );
        if (!ok) {
          run().setStatusMessage('Merge Visible failed');
          return;
        }
        // Remove other root layers from mirror (core flatten already collapsed paint).
        const remove = d.roots.filter((id) => id !== dest);
        for (const id of remove) {
          run().setActiveLayer(id);
          run().removeActiveLayer();
        }
        run().setActiveLayer(dest);
        presentCore(d.width, d.height);
        try {
          const { isActionsRecording, recordActionStep } = await import(
            '../../panels/actions/actionsSession.js'
          );
          if (isActionsRecording()) {
            recordActionStep('flattenVisible', 'Merge Visible', {
              destLayerId: dest,
            });
          }
        } catch {
          /* optional */
        }
        run().setStatusMessage('Merged visible layers');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.flatten'),
      label: 'Flatten Image',
      menuPath: ['Layer'],
      isEnabled: () => isCorePaintAvailable() && run().document.roots.length > 0,
      run: async () => {
        const d = run().document;
        const dest = d.roots[0];
        if (!dest) return;
        const { withStructuralSnapshot } = await import(
          '../../history/structuralHistory.js'
        );
        const ok = await withStructuralSnapshot('Flatten Image', d, () =>
          coreFlattenVisible(dest),
        );
        if (ok) {
          const doc = mirrorFromCoreLayers({
            title: d.title,
            width: d.width,
            height: d.height,
            layerIds: [dest],
            layerNames: ['Background'],
          });
          run().openDocument(doc);
          presentCore(d.width, d.height);
          run().setStatusMessage('Flattened image');
        } else {
          run().setStatusMessage('Flatten failed');
        }
      },
    });
  } catch {
    /* already */
  }

  /**
   * After paint undo/redo: restore pixels **and** — when the just-undone entry
   * was a structural op — the paired UI mirror snapshot (handoff item 2). For
   * paint-only ops the mirror isn't touched so the Layers panel keeps names,
   * blend modes, and group collapse state.
   *
   * The paired snapshot lives in `structuralHistory`; its `undoDepthBefore`
   * matches the core's `PaintUndoInfo.undo_depth` *after* a successful
   * `UndoPaint`. If it matches, the pre-op mirror is swapped in; otherwise
   * the pure-paint message is shown.
   */
  async function afterPaintHistory(label: 'Undo' | 'Redo', ok: boolean): Promise<void> {
    if (!ok) {
      run().setStatusMessage(
        label === 'Undo' ? 'Nothing to undo' : 'Nothing to redo',
      );
      return;
    }
    try {
      const {
        notePaintUndo,
        notePaintRedo,
      } = await import('../../history/paintUndoLabels.js');
      if (label === 'Undo') notePaintUndo();
      else notePaintRedo();
    } catch {
      /* optional */
    }
    // Structural pair — swap the mirror to what it was before the structural
    // op, otherwise the Layers panel still shows the post-op stack.
    const {
      onUndo: onStructuralUndo,
      onRedo: onStructuralRedo,
    } = await import('../../history/structuralHistory.js');
    const { corePaintUndoInfo } = await import('../../viewport/corePaint.js');
    const paintInfo = await corePaintUndoInfo();
    let structuralApplied = false;
    if (paintInfo) {
      const currentMirror = run().document;
      const restored =
        label === 'Undo'
          ? onStructuralUndo(paintInfo.undoDepth, currentMirror)
          : onStructuralRedo(paintInfo.undoDepth, currentMirror);
      if (restored) {
        run().setDocument(restored);
        structuralApplied = true;
      }
    }
    // Pixel-only ops: never openDocument / mirrorFromCoreLayers here.
    // Structure (names, blend modes, groups) stays in the UI mirror.
    const d = run().document;
    const info = await coreWorkspaceInfo();
    const { paintHistorySizePatch } = await import('../../history/paintHistory.js');
    const size = paintHistorySizePatch(d, info);
    // Re-apply mirror blend/opacity/vis onto paint host so a bad snapshot
    // cannot leave the composite stuck on all-Normal while the panel still
    // shows PSD modes. Intentional blend undos are rare; structure fidelity wins.
    const { coreSetLayerBlend: setBlend, coreSetLayerVisible: setVis } =
      await import('../../viewport/corePaint.js');
    for (const id of collectMirrorPixelIds(d)) {
      const L = d.layers[id];
      if (!L || (L.kind !== 'pixel' && L.kind !== 'smartObject')) continue;
      await setBlend(id, {
        opacity: L.opacity,
        blendMode: L.blendMode,
        clipping: L.clipping,
      });
      await setVis(id, L.visible);
    }
    if (size) {
      run().setDocument({
        ...d,
        width: size.width,
        height: size.height,
        revision: d.revision + 1,
        dirty: true,
      });
      presentCore(size.width, size.height);
    } else {
      // Structural restore replaces the mirror but doesn't itself invalidate
      // the present cache — drop it so the next flatten rebuilds from core.
      if (structuralApplied) {
        const vp = await import('../../viewport/viewPresent.js');
        vp.clearDocCache();
      }
      presentCore(d.width, d.height);
    }
    run().setStatusMessage(
      structuralApplied
        ? `${label} · layer structure restored`
        : `${label} · paint only (layer structure / blend modes kept)`,
    );
    // Layer thumbnails + histogram watchers refresh on paintTick rather than
    // doc.revision — pixel-only undo/redo must still invalidate them.
    run().bumpPaintTick();
  }

  // Always replace — never leave a no-op stub from keymap registration.
  registerOrReplaceCommand({
    id: asCommandId('edit.undo'),
    label: 'Undo',
    menuPath: ['Edit'],
    accelerator: 'CmdOrCtrl+Z',
    isEnabled: () => isCorePaintAvailable(),
    run: async () => {
      const ok = await coreUndoPaint();
      await afterPaintHistory('Undo', ok);
    },
  });

  registerOrReplaceCommand({
    id: asCommandId('edit.redo'),
    label: 'Redo',
    menuPath: ['Edit'],
    accelerator: 'CmdOrCtrl+Shift+Z',
    isEnabled: () => isCorePaintAvailable(),
    run: async () => {
      const ok = await coreRedoPaint();
      await afterPaintHistory('Redo', ok);
    },
  });

  /** Re-push host marquee into core so FillPaintLayer respects selection. */
  const syncHostSelectionToCore = async (): Promise<void> => {
    const sel = run().selection;
    if (!sel || sel.width < 1) return;
    const { coreSetSelectionRect } = await import('../../viewport/corePaint.js');
    await coreSetSelectionRect(sel.x, sel.y, sel.width, sel.height);
  };

  try {
    registerCommand({
      id: asCommandId('filter.gallery'),
      label: 'Filter Gallery…',
      menuPath: ['Filter'],
      accelerator: null,
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: () => {
        globalThis.dispatchEvent(new CustomEvent('psy:open-filter-gallery'));
        run().setStatusMessage('Filter Gallery');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('filter.liquify'),
      label: 'Liquify…',
      menuPath: ['Filter'],
      accelerator: null,
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: () => {
        globalThis.dispatchEvent(new CustomEvent('psy:open-liquify'));
        run().setStatusMessage('Liquify');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('filter.blurGallery'),
      label: 'Blur Gallery…',
      menuPath: ['Filter'],
      accelerator: null,
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: () => {
        globalThis.dispatchEvent(new CustomEvent('psy:open-blur-gallery'));
        run().setStatusMessage('Blur Gallery');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.fillForeground'),
      label: 'Fill with Foreground…',
      menuPath: ['Edit'],
      accelerator: 'Alt+Backspace',
      isEnabled: () =>
        isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        const d = run().document;
        if (!d.activeLayerId) return;
        const hex = (run().foregroundHex ?? '#000000').replace('#', '');
        if (hex.length !== 6) return;
        const n = parseInt(hex, 16);
        const r = (n >> 16) & 255;
        const g = (n >> 8) & 255;
        const b = n & 255;
        await syncHostSelectionToCore();
        try {
          const { notePaintUndoLabel } = await import(
            '../../history/paintUndoLabels.js'
          );
          notePaintUndoLabel('Fill FG');
        } catch {
          /* */
        }
        const ok = await coreFillLayer(d.activeLayerId, r, g, b, 255);
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok ? `Filled layer with #${hex}` : 'Fill failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.fillBackground'),
      label: 'Fill with Background…',
      menuPath: ['Edit'],
      accelerator: 'CmdOrCtrl+Backspace',
      isEnabled: () =>
        isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        const d = run().document;
        if (!d.activeLayerId) return;
        const hex = (run().backgroundHex ?? '#ffffff').replace('#', '');
        if (hex.length !== 6) return;
        const n = parseInt(hex, 16);
        const r = (n >> 16) & 255;
        const g = (n >> 8) & 255;
        const b = n & 255;
        await syncHostSelectionToCore();
        const ok = await coreFillLayer(d.activeLayerId, r, g, b, 255);
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok ? `Filled layer with BG #${hex}` : 'Fill BG failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.copy'),
      label: 'Copy',
      menuPath: ['Edit'],
      accelerator: 'CmdOrCtrl+C',
      isEnabled: () =>
        isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        const d = run().document;
        const srcId = d.activeLayerId;
        if (!srcId) return;
        const {
          cropRgbaFromExport,
          setPixelClipboard,
        } = await import('../../clipboard/pixelClipboard.js');
        const { coreLayerRgba } = await import('../../viewport/corePaint.js');
        const exp = await coreLayerRgba(srcId, false);
        if (!exp || exp.width < 1 || !exp.rgba) {
          run().setStatusMessage('Copy: source empty');
          return;
        }
        const crop = cropRgbaFromExport(
          exp,
          run().selection,
          d.width,
          d.height,
        );
        if (!crop) {
          run().setStatusMessage('Copy: selection misses layer');
          return;
        }
        setPixelClipboard({
          width: crop.width,
          height: crop.height,
          originX: crop.x,
          originY: crop.y,
          kind: 'layer',
          rgba: crop.rgba,
        });
        run().setStatusMessage(
          `Copied ${crop.width}×${crop.height} @ ${crop.x},${crop.y}`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.copyMerged'),
      label: 'Copy Merged',
      menuPath: ['Edit'],
      accelerator: 'CmdOrCtrl+Shift+C',
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const d = run().document;
        const { coreFlattenRgbaBytes } = await import(
          '../../viewport/corePaint.js'
        );
        const {
          cropRgbaFromExport,
          setPixelClipboard,
        } = await import('../../clipboard/pixelClipboard.js');
        const flat = await coreFlattenRgbaBytes(d.width, d.height);
        if (!flat) {
          run().setStatusMessage('Copy Merged: flatten failed');
          return;
        }
        const crop = cropRgbaFromExport(
          {
            left: 0,
            top: 0,
            width: d.width,
            height: d.height,
            rgba: flat,
          },
          run().selection,
          d.width,
          d.height,
        );
        if (!crop) {
          run().setStatusMessage('Copy Merged: empty crop');
          return;
        }
        setPixelClipboard({
          width: crop.width,
          height: crop.height,
          originX: crop.x,
          originY: crop.y,
          kind: 'merged',
          rgba: crop.rgba,
        });
        run().setStatusMessage(
          `Copy Merged ${crop.width}×${crop.height} @ ${crop.x},${crop.y}`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.paste'),
      label: 'Paste',
      menuPath: ['Edit'],
      accelerator: 'CmdOrCtrl+V',
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const {
          getPixelClipboard,
          hasPixelClipboard,
        } = await import('../../clipboard/pixelClipboard.js');
        if (!hasPixelClipboard()) {
          run().setStatusMessage('Paste: clipboard empty');
          return;
        }
        const clip = getPixelClipboard()!;
        const d = run().document;
        run().addLayer('Pasted Layer', '#88aacc');
        const destId = run().document.activeLayerId;
        if (!destId) return;
        const { coreEnsureLayer, coreLoadLayerPixels } = await import(
          '../../viewport/corePaint.js'
        );
        await coreEnsureLayer(destId, false);
        const ok = await coreLoadLayerPixels(
          destId,
          clip.originX,
          clip.originY,
          clip.width,
          clip.height,
          clip.rgba,
          { sourceOver: true },
        );
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? `Pasted ${clip.width}×${clip.height} @ ${clip.originX},${clip.originY}`
            : 'Paste load failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.pasteInto'),
      label: 'Paste Into',
      menuPath: ['Edit'],
      accelerator: 'CmdOrCtrl+Alt+Shift+V',
      isEnabled: () =>
        isCorePaintAvailable() &&
        !!run().selection &&
        (run().selection?.width ?? 0) > 0,
      run: async () => {
        // Paste clipped to the current selection AABB (Photoshop-ish).
        const {
          getPixelClipboard,
          hasPixelClipboard,
        } = await import('../../clipboard/pixelClipboard.js');
        if (!hasPixelClipboard()) {
          run().setStatusMessage('Paste Into: clipboard empty');
          return;
        }
        const clip = getPixelClipboard()!;
        const sel = run().selection;
        if (!sel || sel.width < 1) return;
        const d = run().document;
        run().addLayer('Pasted Into', '#88aacc');
        const destId = run().document.activeLayerId;
        if (!destId) return;
        // Align clipboard top-left to selection top-left; clip to selection.
        const sx = Math.floor(sel.x);
        const sy = Math.floor(sel.y);
        const sw = Math.floor(sel.width);
        const sh = Math.floor(sel.height);
        const cw = Math.min(sw, clip.width);
        const ch = Math.min(sh, clip.height);
        if (cw < 1 || ch < 1) {
          run().setStatusMessage('Paste Into: empty intersection');
          return;
        }
        const cropped = new Uint8ClampedArray(cw * ch * 4);
        for (let row = 0; row < ch; row++) {
          for (let col = 0; col < cw; col++) {
            const si = (row * clip.width + col) * 4;
            const di = (row * cw + col) * 4;
            cropped[di] = clip.rgba[si]!;
            cropped[di + 1] = clip.rgba[si + 1]!;
            cropped[di + 2] = clip.rgba[si + 2]!;
            cropped[di + 3] = clip.rgba[si + 3]!;
          }
        }
        await coreEnsureLayer(destId, false);
        const ok = await coreLoadLayerPixels(destId, sx, sy, cw, ch, cropped, {
          sourceOver: true,
        });
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? `Paste Into ${cw}×${ch} @ ${sx},${sy}`
            : 'Paste Into load failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.cut'),
      label: 'Cut',
      menuPath: ['Edit'],
      accelerator: 'CmdOrCtrl+X',
      isEnabled: () =>
        isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        // Copy then hole source (selection or whole layer content AABB).
        const srcId = run().document.activeLayerId;
        if (!srcId) return;
        await runCommand(asCommandId('edit.copy'));
        const { hasPixelClipboard, getPixelClipboard } = await import(
          '../../clipboard/pixelClipboard.js'
        );
        if (!hasPixelClipboard()) return;
        const clip = getPixelClipboard()!;
        const ok = await coreClearLayerRect(
          srcId,
          clip.originX,
          clip.originY,
          clip.width,
          clip.height,
        );
        const d = run().document;
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? `Cut ${clip.width}×${clip.height} @ ${clip.originX},${clip.originY}`
            : 'Cut: clear failed (copy kept)',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.strokeSelection'),
      label: 'Stroke Selection…',
      menuPath: ['Edit'],
      accelerator: null,
      isEnabled: () =>
        isCorePaintAvailable() &&
        !!run().document.activeLayerId &&
        !!run().selection &&
        (run().selection?.width ?? 0) > 0,
      run: async () => {
        const d = run().document;
        const sel = run().selection;
        const id = d.activeLayerId;
        if (!id || !sel || sel.width < 1) return;
        const raw = globalThis.prompt?.('Stroke width (px)', '1');
        if (raw === null) return;
        const sw = Math.max(1, Math.min(64, Math.floor(Number(raw) || 1)));
        const hex = (run().foregroundHex ?? '#000000').replace('#', '');
        if (hex.length !== 6) return;
        const n = parseInt(hex, 16);
        const r = (n >> 16) & 255;
        const g = (n >> 8) & 255;
        const b = n & 255;
        const { strokeSelectionRgba } = await import(
          '../../clipboard/pixelClipboard.js'
        );
        const sx = Math.floor(sel.x);
        const sy = Math.floor(sel.y);
        const w = Math.floor(sel.width);
        const h = Math.floor(sel.height);
        const frame = strokeSelectionRgba(w, h, sw, r, g, b, 255);
        const { coreEnsureLayer, coreLoadLayerPixels } = await import(
          '../../viewport/corePaint.js'
        );
        await coreEnsureLayer(id, false);
        const ok = await coreLoadLayerPixels(id, sx, sy, w, h, frame, {
          sourceOver: true,
        });
        if (ok) {
          try {
            void import('../../panels/actions/actionsSession.js').then(
              ({ isActionsRecording, recordActionStep }) => {
                if (isActionsRecording()) {
                  recordActionStep(
                    'strokeSelection',
                    `Stroke ${sw}px #${hex}`,
                    {
                      layerId: id,
                      x: sx,
                      y: sy,
                      width: w,
                      height: h,
                      strokeWidth: sw,
                      r,
                      g,
                      b,
                      a: 255,
                    },
                  );
                }
              },
            );
          } catch {
            /* optional */
          }
        }
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? `Stroked selection ${w}×${h} · ${sw}px · #${hex}`
            : 'Stroke selection failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.swapColors'),
      label: 'Swap Foreground/Background',
      menuPath: ['Edit'],
      accelerator: 'X',
      isEnabled: () => true,
      run: () => {
        run().swapForegroundBackground();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.defaultColors'),
      label: 'Default Colours',
      menuPath: ['Edit'],
      accelerator: 'D',
      isEnabled: () => true,
      run: () => {
        run().resetDefaultColors();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.fillTransparent'),
      label: 'Clear Layer (transparent)',
      menuPath: ['Edit'],
      isEnabled: () =>
        isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        const d = run().document;
        if (!d.activeLayerId) return;
        const ok = await coreFillLayer(d.activeLayerId, 0, 0, 0, 0);
        presentCore(d.width, d.height);
        run().setStatusMessage(ok ? 'Layer cleared' : 'Clear failed');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.viaCut'),
      label: 'Layer via Cut (selection)',
      menuPath: ['Layer', 'New'],
      // Photoshop: ⇧⌘J = cut selection to new layer (source hole).
      accelerator: 'CmdOrCtrl+Shift+J',
      isEnabled: () =>
        isCorePaintAvailable() &&
        !!run().selection &&
        (run().selection?.width ?? 0) > 0 &&
        !!run().document.activeLayerId,
      run: async () => {
        // Capture source + selection *before* viaCopy switches active layer.
        const srcId = run().document.activeLayerId;
        const sel = run().selection;
        if (!srcId || !sel || sel.width < 1) return;
        const sx = Math.floor(sel.x);
        const sy = Math.floor(sel.y);
        const sw = Math.floor(sel.width);
        const sh = Math.floor(sel.height);
        await runCommand(asCommandId('layer.viaCopy'));
        // Hole the source; new layer remains active from viaCopy.
        const ok = await coreClearLayerRect(srcId, sx, sy, sw, sh);
        const d = run().document;
        const destId = d.activeLayerId;
        if (destId && destId !== srcId) {
          run().renameLayer(destId, 'Layer via Cut');
        }
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? `Layer via Cut ${sw}×${sh} @ ${sx},${sy}`
            : 'Layer via Cut: source clear failed (copy may have succeeded)',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.32bitExposureDown'),
      label: '32-bit Exposure −1 stop',
      menuPath: ['View', '32-bit Preview Options'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const { getF32Preview, setF32PreviewExposure } = await import(
          '../../color/f32Preview.js'
        );
        const cur = getF32Preview().exposure;
        setF32PreviewExposure(cur - 1);
        const d = run().document;
        presentCore(d.width, d.height);
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas && d.width > 0) {
          const { blitDocCacheToViewport, setPresentBlitBitDepth } =
            await import('../../viewport/viewPresent.js');
          const bd = d.bitDepth === 32 ? 32 : d.bitDepth === 16 ? 16 : 8;
          setPresentBlitBitDepth(bd);
          const v = run().view;
          blitDocCacheToViewport(canvas, d.width, d.height, v.zoom, v.panX, v.panY);
        }
        run().setStatusMessage(
          `32-bit preview exposure ${getF32Preview().exposure.toFixed(1)} stops (P6-10)`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.32bitExposureUp'),
      label: '32-bit Exposure +1 stop',
      menuPath: ['View', '32-bit Preview Options'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const { getF32Preview, setF32PreviewExposure } = await import(
          '../../color/f32Preview.js'
        );
        const cur = getF32Preview().exposure;
        setF32PreviewExposure(cur + 1);
        const d = run().document;
        presentCore(d.width, d.height);
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas && d.width > 0) {
          const { blitDocCacheToViewport, setPresentBlitBitDepth } =
            await import('../../viewport/viewPresent.js');
          const bd = d.bitDepth === 32 ? 32 : d.bitDepth === 16 ? 16 : 8;
          setPresentBlitBitDepth(bd);
          const v = run().view;
          blitDocCacheToViewport(canvas, d.width, d.height, v.zoom, v.panX, v.panY);
        }
        run().setStatusMessage(
          `32-bit preview exposure ${getF32Preview().exposure.toFixed(1)} stops (P6-10)`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.32bitExposureReset'),
      label: '32-bit Exposure Reset',
      menuPath: ['View', '32-bit Preview Options'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const { setF32PreviewExposure } = await import('../../color/f32Preview.js');
        setF32PreviewExposure(0);
        const d = run().document;
        presentCore(d.width, d.height);
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas && d.width > 0) {
          const { blitDocCacheToViewport } = await import(
            '../../viewport/viewPresent.js'
          );
          const v = run().view;
          blitDocCacheToViewport(canvas, d.width, d.height, v.zoom, v.panX, v.panY);
        }
        run().setStatusMessage('32-bit preview exposure reset (0 stops)');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.proofColors'),
      label: 'Proof Colors',
      menuPath: ['View'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const {
          toggleProofColors,
          softProofNote,
          getProofSettings,
        } = await import('../../color/proofSession.js');
        const s = toggleProofColors();
        const d = run().document;
        presentCore(d.width, d.height);
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas && d.width > 0) {
          const { blitDocCacheToViewport } = await import(
            '../../viewport/viewPresent.js'
          );
          const v = run().view;
          blitDocCacheToViewport(
            canvas,
            d.width,
            d.height,
            v.zoom,
            v.panX,
            v.panY,
          );
        }
        run().setStatusMessage(
          s.enabled
            ? `Proof Colors ON · ${softProofNote()}`
            : `Proof Colors OFF · ${getProofSettings().proofProfileName}`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.gamutWarning'),
      label: 'Gamut Warning',
      menuPath: ['View'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const {
          toggleGamutWarning,
          getProofSettings,
          softProofNote,
        } = await import('../../color/proofSession.js');
        const s = toggleGamutWarning();
        if (s.gamutWarning && !s.enabled) {
          const { setProofSettings } = await import('../../color/proofSession.js');
          setProofSettings({ enabled: true });
        }
        const d = run().document;
        presentCore(d.width, d.height);
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas && d.width > 0) {
          const { blitDocCacheToViewport } = await import(
            '../../viewport/viewPresent.js'
          );
          const v = run().view;
          blitDocCacheToViewport(
            canvas,
            d.width,
            d.height,
            v.zoom,
            v.panX,
            v.panY,
          );
        }
        const st = getProofSettings();
        run().setStatusMessage(
          st.gamutWarning
            ? `Gamut Warning ON · ${softProofNote()}`
            : 'Gamut Warning OFF',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.simulatePaperWhite'),
      label: 'Simulate Paper White',
      menuPath: ['View'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const {
          toggleSimulatePaperWhite,
          getProofSettings,
          setProofSettings,
        } = await import('../../color/proofSession.js');
        const s = toggleSimulatePaperWhite();
        if (s.simulatePaperWhite && !s.enabled) {
          setProofSettings({ enabled: true });
        }
        const d = run().document;
        presentCore(d.width, d.height);
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas && d.width > 0) {
          const { blitDocCacheToViewport } = await import(
            '../../viewport/viewPresent.js'
          );
          const v = run().view;
          blitDocCacheToViewport(
            canvas,
            d.width,
            d.height,
            v.zoom,
            v.panX,
            v.panY,
          );
        }
        run().setStatusMessage(
          getProofSettings().simulatePaperWhite
            ? 'Simulate Paper White ON'
            : 'Simulate Paper White OFF',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('view.displayProfileStatus'),
      label: 'Display Profile Status…',
      menuPath: ['View'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const {
          softProofNote,
          isDisplayProfileAvailable,
          getDisplayIccByteLen,
        } = await import('../../color/proofSession.js');
        const avail = isDisplayProfileAvailable();
        run().setStatusMessage(
          avail
            ? `Display ICC available (${getDisplayIccByteLen()} bytes) · ${softProofNote()}`
            : softProofNote(),
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.invertPreview'),
      label: 'Invert Preview (display LUT)',
      menuPath: ['Image'],
      accelerator: 'CmdOrCtrl+I',
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        // Toggle via status heuristic: re-apply invert each time; second press clears.
        const g = globalThis as unknown as Record<string, boolean | string>;
        const next = !g['__psyInvertOn'];
        g['__psyInvertOn'] = next;
        g['__psyDisplayLut'] = next ? 'invert' : 'none';
        const ok = await coreSetDisplayInvert(next);
        setPresentDisplayInvert(next);
        setPresentDisplayLut(next ? 'invert' : 'none', 0);
        const d = run().document;
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? next
              ? 'Display Invert LUT on (CPU flatten + GPU LUT bind)'
              : 'Display Invert LUT off'
            : 'Invert preview failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.posterizePreview'),
      label: 'Posterize Preview (2 levels)',
      menuPath: ['Image'],
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const g = globalThis as unknown as Record<string, string>;
        const on = g['__psyDisplayLut'] === 'posterize';
        const ok = await coreSetDisplayLut(on ? 'none' : 'posterize', 2);
        g['__psyDisplayLut'] = on ? 'none' : 'posterize';
        setPresentDisplayLut(on ? 'none' : 'posterize', 2);
        const d = run().document;
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? on
              ? 'Posterize preview off'
              : 'Posterize display LUT on (2 levels) · GPU+CPU'
            : 'Posterize preview failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.thresholdPreview'),
      label: 'Threshold Preview (mid)',
      menuPath: ['Image'],
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const g = globalThis as unknown as Record<string, string>;
        const on = g['__psyDisplayLut'] === 'threshold';
        const ok = await coreSetDisplayLut(on ? 'none' : 'threshold', 128);
        g['__psyDisplayLut'] = on ? 'none' : 'threshold';
        setPresentDisplayLut(on ? 'none' : 'threshold', 128);
        const d = run().document;
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? on
              ? 'Threshold preview off'
              : 'Threshold display LUT on (128) · GPU+CPU'
            : 'Threshold preview failed',
        );
      },
    });
  } catch {
    /* already */
  }

  for (const [id, label, quarters] of [
    ['edit.rotateLayer90CW', 'Rotate Layer 90° Clockwise', 1],
    ['edit.rotateLayer90CCW', 'Rotate Layer 90° Counter Clockwise', -1],
    ['edit.rotateLayer180', 'Rotate Layer 180°', 2],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(id),
        label,
        menuPath: ['Edit', 'Transform'],
        accelerator: null,
        isEnabled: () =>
          isCorePaintAvailable() && !!run().document.activeLayerId,
        run: async () => {
          const d = run().document;
          const layerId = d.activeLayerId;
          if (!layerId) return;
          const b = await coreLayerContentBounds(layerId);
          if (!b || b.width < 1) {
            run().setStatusMessage(`${label}: empty layer`);
            return;
          }
          const { rotateBoundsAboutCenter } = await import(
            '../../layers/rotateLayer.js'
          );
          const { bounds, rotationDeg } = rotateBoundsAboutCenter(b, quarters);
          const { coreTransformLayer } = await import(
            '../../viewport/corePaint.js'
          );
          const ok = await coreTransformLayer(
            layerId,
            bounds.x,
            bounds.y,
            bounds.width,
            bounds.height,
            rotationDeg,
          );
          presentCore(d.width, d.height);
          run().setStatusMessage(
            ok
              ? `${label} → ${bounds.width}×${bounds.height} @ ${bounds.x},${bounds.y}`
              : `${label} failed`,
          );
        },
      });
    } catch {
      /* already */
    }
  }

  for (const [id, label, dx, dy] of [
    ['edit.nudgeLeft', 'Nudge Left', -1, 0],
    ['edit.nudgeRight', 'Nudge Right', 1, 0],
    ['edit.nudgeUp', 'Nudge Up', 0, -1],
    ['edit.nudgeDown', 'Nudge Down', 0, 1],
    ['edit.nudgeLeft10', 'Nudge Left 10px', -10, 0],
    ['edit.nudgeRight10', 'Nudge Right 10px', 10, 0],
    ['edit.nudgeUp10', 'Nudge Up 10px', 0, -10],
    ['edit.nudgeDown10', 'Nudge Down 10px', 0, 10],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(id),
        label,
        menuPath: ['Edit', 'Transform'],
        accelerator: null,
        isEnabled: () =>
          isCorePaintAvailable() && !!run().document.activeLayerId,
        run: async () => {
          const d = run().document;
          const idLayer = d.activeLayerId;
          if (!idLayer) return;
          const { coreTranslateLayer } = await import(
            '../../viewport/corePaint.js'
          );
          const ok = await coreTranslateLayer(idLayer, dx, dy);
          presentCore(d.width, d.height);
          run().setStatusMessage(
            ok ? `Nudged ${dx},${dy}` : 'Nudge failed',
          );
        },
      });
    } catch {
      /* already */
    }
  }

  for (const [id, label, horiz, vert] of [
    ['edit.flipLayerH', 'Flip Layer Horizontal', true, false],
    ['edit.flipLayerV', 'Flip Layer Vertical', false, true],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(id),
        label,
        menuPath: ['Edit', 'Transform'],
        accelerator: null,
        isEnabled: () =>
          isCorePaintAvailable() && !!run().document.activeLayerId,
        run: async () => {
          const d = run().document;
          const layerId = d.activeLayerId;
          if (!layerId) return;
          const { flipRgbaBuffer } = await import('../../layers/flipLayer.js');
          const exp = await coreLayerRgba(layerId, true);
          if (!exp || exp.width < 1 || !exp.rgba) {
            run().setStatusMessage(`${label}: empty layer`);
            return;
          }
          const flipped = flipRgbaBuffer(
            exp.width,
            exp.height,
            exp.rgba,
            horiz,
            vert,
          );
          // Transform flip: same content AABB, pixels mirrored about centre.
          // (Image ▸ Flip Horizontal/Vertical still flips the whole canvas.)
          // Skip clearLayerRect record — whole op records as flipLayer below.
          await coreClearLayerRect(
            layerId,
            exp.left,
            exp.top,
            exp.width,
            exp.height,
            { record: false },
          );
          const ok = await coreLoadLayerPixels(
            layerId,
            exp.left,
            exp.top,
            exp.width,
            exp.height,
            flipped,
            { sourceOver: false },
          );
          presentCore(d.width, d.height);
          run().setStatusMessage(
            ok
              ? `${label} ${exp.width}×${exp.height} @ ${exp.left},${exp.top}`
              : `${label} failed`,
          );
          if (ok) {
            try {
              void import('../../panels/actions/actionsSession.js').then(
                ({ isActionsRecording, recordActionStep }) => {
                  if (isActionsRecording()) {
                    recordActionStep(
                      'flipLayer',
                      `${label}`,
                      {
                        layerId,
                        horizontal: horiz,
                        vertical: vert,
                      },
                    );
                  }
                },
              );
            } catch {
              /* optional */
            }
          }
        },
      });
    } catch {
      /* already */
    }
  }

  try {
    registerCommand({
      id: asCommandId('image.cropToSelection'),
      label: 'Crop to Selection',
      menuPath: ['Image'],
      isEnabled: () =>
        isCorePaintAvailable() && !!run().selection && run().selection!.width > 0,
      run: async () => {
        const sel = run().selection;
        const d = run().document;
        if (!sel) {
          run().setStatusMessage('Crop needs a marquee selection');
          return;
        }
        const rect = clampCrop(sel, d.width, d.height);
        const ok = await coreCropWorkspace(rect.x, rect.y, rect.width, rect.height);
        if (ok) {
          // Mirror canvas size must match core after crop.
          run().setDocument({
            ...d,
            width: rect.width,
            height: rect.height,
            revision: d.revision + 1,
            dirty: true,
          });
          run().setSelection(null);
          presentCore(rect.width, rect.height);
          run().setStatusMessage(
            `Cropped to ${rect.width}×${rect.height} @ (${rect.x},${rect.y})`,
          );
        } else {
          run().setStatusMessage('Crop failed');
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('filter.gaussianBlur'),
      label: 'Gaussian Blur…',
      menuPath: ['Filter', 'Blur'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: () => {
        globalThis.dispatchEvent(
          new CustomEvent('psy:open-filter-param', {
            detail: {
              filter: 'gaussianBlur',
              title: 'Gaussian Blur',
              paramLabel: 'Radius',
              initial: 2,
              min: 0.1,
              max: 100,
              step: 0.1,
            },
          }),
        );
        run().setStatusMessage('Gaussian Blur…');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('filter.boxBlur'),
      label: 'Box Blur…',
      menuPath: ['Filter', 'Blur'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: () => {
        globalThis.dispatchEvent(
          new CustomEvent('psy:open-filter-param', {
            detail: {
              filter: 'boxBlur',
              title: 'Box Blur',
              paramLabel: 'Radius',
              initial: 2,
              min: 1,
              max: 50,
              step: 1,
            },
          }),
        );
      },
    });
  } catch {
    /* already */
  }

  /** Filters with a meaningful numeric param → dialog; others apply immediately. */
  type ParamFilter = {
    id: string;
    label: string;
    filter: PaintFilterName;
    menu: string[];
    paramLabel: string;
    initial: number;
    min: number;
    max: number;
    step: number;
  };
  const paramFilters: ParamFilter[] = [
    {
      id: 'filter.addNoise',
      label: 'Add Noise…',
      filter: 'addNoise',
      menu: ['Filter', 'Noise'],
      paramLabel: 'Amount',
      initial: 15,
      min: 1,
      max: 100,
      step: 1,
    },
    {
      id: 'filter.unsharpMask',
      label: 'Unsharp Mask…',
      filter: 'unsharpMask',
      menu: ['Filter', 'Sharpen'],
      paramLabel: 'Amount',
      initial: 1.5,
      min: 0.1,
      max: 10,
      step: 0.1,
    },
    {
      id: 'filter.highPass',
      label: 'High Pass…',
      filter: 'highPass',
      menu: ['Filter', 'Other'],
      paramLabel: 'Radius',
      initial: 3,
      min: 0.1,
      max: 100,
      step: 0.1,
    },
    {
      id: 'filter.motionBlur',
      label: 'Motion Blur…',
      filter: 'motionBlur',
      menu: ['Filter', 'Blur'],
      paramLabel: 'Distance',
      initial: 8,
      min: 1,
      max: 200,
      step: 1,
    },
    {
      id: 'filter.median',
      label: 'Median…',
      filter: 'median',
      menu: ['Filter', 'Noise'],
      paramLabel: 'Radius',
      initial: 1,
      min: 1,
      max: 20,
      step: 1,
    },
    {
      id: 'filter.mosaic',
      label: 'Mosaic…',
      filter: 'mosaic',
      menu: ['Filter', 'Pixelate'],
      paramLabel: 'Cell size',
      initial: 8,
      min: 2,
      max: 200,
      step: 1,
    },
    {
      id: 'filter.photoFilter',
      label: 'Photo Filter…',
      filter: 'photoFilter',
      menu: ['Filter'],
      paramLabel: 'Density',
      initial: 25,
      min: 1,
      max: 100,
      step: 1,
    },
    {
      id: 'filter.vibrance',
      label: 'Vibrance…',
      filter: 'vibrance',
      menu: ['Filter'],
      paramLabel: 'Vibrance',
      initial: 35,
      min: -100,
      max: 100,
      step: 1,
    },
    {
      id: 'filter.hueSaturation',
      label: 'Hue/Saturation…',
      filter: 'hueSaturation',
      menu: ['Filter'],
      paramLabel: 'Hue shift',
      initial: 25,
      min: -180,
      max: 180,
      step: 1,
    },
    {
      id: 'filter.maximum',
      label: 'Maximum…',
      filter: 'maximum',
      menu: ['Filter', 'Other'],
      paramLabel: 'Radius',
      initial: 1,
      min: 1,
      max: 20,
      step: 1,
    },
    {
      id: 'filter.minimum',
      label: 'Minimum…',
      filter: 'minimum',
      menu: ['Filter', 'Other'],
      paramLabel: 'Radius',
      initial: 1,
      min: 1,
      max: 20,
      step: 1,
    },
    {
      id: 'filter.surfaceBlur',
      label: 'Surface Blur…',
      filter: 'surfaceBlur',
      menu: ['Filter', 'Blur'],
      paramLabel: 'Radius',
      initial: 2,
      min: 1,
      max: 50,
      step: 1,
    },
    {
      id: 'filter.radialBlur',
      label: 'Radial Blur…',
      filter: 'radialBlur',
      menu: ['Filter', 'Blur'],
      paramLabel: 'Amount',
      initial: 12,
      min: 1,
      max: 100,
      step: 1,
    },
    {
      id: 'filter.dustAndScratches',
      label: 'Dust & Scratches…',
      filter: 'dustAndScratches',
      menu: ['Filter', 'Noise'],
      paramLabel: 'Radius',
      initial: 1,
      min: 1,
      max: 20,
      step: 1,
    },
    {
      id: 'filter.smartSharpen',
      label: 'Smart Sharpen…',
      filter: 'smartSharpen',
      menu: ['Filter', 'Sharpen'],
      paramLabel: 'Amount',
      initial: 1.5,
      min: 0.1,
      max: 10,
      step: 0.1,
    },
    {
      id: 'filter.posterize',
      label: 'Posterize…',
      filter: 'posterize',
      menu: ['Image', 'Adjustments'],
      paramLabel: 'Levels',
      initial: 4,
      min: 2,
      max: 255,
      step: 1,
    },
    {
      id: 'filter.threshold',
      label: 'Threshold…',
      filter: 'threshold',
      menu: ['Image', 'Adjustments'],
      paramLabel: 'Level',
      initial: 128,
      min: 1,
      max: 255,
      step: 1,
    },
    {
      id: 'filter.offset',
      label: 'Offset…',
      filter: 'offset',
      menu: ['Filter', 'Other'],
      paramLabel: 'Horizontal',
      initial: 16,
      min: -500,
      max: 500,
      step: 1,
    },
    {
      id: 'filter.reduceNoise',
      label: 'Reduce Noise…',
      filter: 'reduceNoise',
      menu: ['Filter', 'Noise'],
      paramLabel: 'Strength',
      initial: 1,
      min: 1,
      max: 10,
      step: 1,
    },
  ];
  for (const f of paramFilters) {
    try {
      registerCommand({
        id: asCommandId(f.id),
        label: f.label,
        menuPath: f.menu,
        isEnabled: () =>
          isCorePaintAvailable() && !!run().document.activeLayerId,
        run: () => {
          globalThis.dispatchEvent(
            new CustomEvent('psy:open-filter-param', {
              detail: {
                filter: f.filter,
                title: f.label.replace(/…$/, ''),
                paramLabel: f.paramLabel,
                initial: f.initial,
                min: f.min,
                max: f.max,
                step: f.step,
              },
            }),
          );
        },
      });
    } catch {
      /* already */
    }
  }

  const instantFilters: Array<{
    id: string;
    label: string;
    filter: PaintFilterName;
    param: number;
    menu?: string[];
  }> = [
    { id: 'filter.emboss', label: 'Emboss', filter: 'emboss', param: 1 },
    { id: 'filter.findEdges', label: 'Find Edges', filter: 'findEdges', param: 1 },
    { id: 'filter.solarize', label: 'Solarize', filter: 'solarize', param: 1 },
    { id: 'filter.equalize', label: 'Equalize', filter: 'equalize', param: 1 },
    {
      id: 'filter.gradientMap',
      label: 'Gradient Map',
      filter: 'gradientMap',
      param: 1,
    },
    {
      id: 'filter.blackAndWhite',
      label: 'Black & White',
      filter: 'blackAndWhite',
      param: 1,
    },
    { id: 'filter.clouds', label: 'Clouds', filter: 'clouds', param: 1 },
    {
      id: 'filter.custom',
      label: 'Custom… (identity 3×3)',
      filter: 'custom',
      param: 1,
    },
    { id: 'filter.invert', label: 'Invert', filter: 'invert', param: 1 },
    {
      id: 'filter.channelMixer',
      label: 'Channel Mixer',
      filter: 'channelMixer',
      param: 1,
    },
  ];
  for (const f of instantFilters) {
    try {
      registerCommand({
        id: asCommandId(f.id),
        label: f.label,
        menuPath: f.menu ?? ['Filter'],
        isEnabled: () =>
          isCorePaintAvailable() && !!run().document.activeLayerId,
        run: async () => {
          await applyFilterOnActive(f.filter, f.param, f.label);
        },
      });
    } catch {
      /* already */
    }
  }

  try {
    registerCommand({
      id: asCommandId('file.exportPsy'),
      label: 'Export .psy…',
      menuPath: ['File'],
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const bytes = await coreExportPsy();
        if (!bytes || bytes.length === 0) {
          run().setStatusMessage('Export .psy failed (no workspace?)');
          return;
        }
        const blob = new Blob([new Uint8Array(bytes)], {
          type: 'application/octet-stream',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${run().document.title || 'document'}.psy`;
        a.click();
        URL.revokeObjectURL(url);
        run().setStatusMessage(`Exported .psy (${bytes.length} bytes, P2-33 tile archive)`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('file.importPsy'),
      label: 'Open .psy…',
      menuPath: ['File'],
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const file = await pickFile('.psy,application/octet-stream');
        if (!file) return;
        const buf = new Uint8Array(await file.arrayBuffer());
        const info = await coreImportPsy(buf);
        const psyNames = readPsyLayerNames(buf);
        if (!info) {
          run().setStatusMessage('Open .psy failed (corrupt or empty archive)');
          return;
        }
        // Layer keys must be the core ULIDs so brush/ensure target the imported tiles.
        const doc = mirrorFromCoreLayers({
          title: file.name.replace(/\.psy$/i, '') || 'Imported',
          width: info.width,
          height: info.height,
          layerIds: info.layerIds,
          // Saved names live in the archive manifest (core keeps them too).
          layerNames: info.layerIds.map(
            (lid, i) => psyNames.get(lid) ?? `Layer ${i + 1}`,
          ),
        });
        if (doc.documentId) setPaintDocumentId(doc.documentId);
        run().openDocument(doc);
        presentCore(info.width, info.height);
        run().setStatusMessage(
          `Opened .psy: ${file.name} (${info.width}×${info.height}, ${info.layerIds.length} paint layers, rev ${info.revision})`,
        );
      },
    });
  } catch {
    /* already */
  }

  const imageOps: Array<{
    id: string;
    label: string;
    run: () => Promise<void>;
  }> = [
    {
      id: 'image.flipHorizontal',
      label: 'Flip Horizontal',
      run: async () => {
        const ok = await coreFlip(true, false);
        const d = run().document;
        presentCore(d.width, d.height);
        run().setStatusMessage(ok ? 'Flipped horizontal' : 'Flip failed');
      },
    },
    {
      id: 'image.flipVertical',
      label: 'Flip Vertical',
      run: async () => {
        const ok = await coreFlip(false, true);
        const d = run().document;
        presentCore(d.width, d.height);
        run().setStatusMessage(ok ? 'Flipped vertical' : 'Flip failed');
      },
    },
    {
      id: 'image.rotate90cw',
      label: 'Rotate 90° CW',
      run: async () => {
        const ok = await coreRotate90(1);
        if (ok) {
          const info = await coreWorkspaceInfo();
          if (info) {
            const d = run().document;
            run().setDocument({
              ...d,
              width: info.width,
              height: info.height,
              revision: d.revision + 1,
              dirty: true,
            });
            presentCore(info.width, info.height);
          }
          run().setStatusMessage('Rotated 90° CW');
        } else {
          run().setStatusMessage('Rotate failed');
        }
      },
    },
    {
      id: 'image.rotate180',
      label: 'Rotate 180°',
      run: async () => {
        const ok = await coreRotate90(2);
        const d = run().document;
        presentCore(d.width, d.height);
        run().setStatusMessage(ok ? 'Rotated 180°' : 'Rotate failed');
      },
    },
    {
      id: 'image.resizeHalf',
      label: 'Image Size 50%…',
      run: async () => {
        const d = run().document;
        const nw = Math.max(1, Math.floor(d.width / 2));
        const nh = Math.max(1, Math.floor(d.height / 2));
        const ok = await coreResize(nw, nh, 'bilinear');
        if (ok) {
          run().setDocument({
            ...d,
            width: nw,
            height: nh,
            revision: d.revision + 1,
            dirty: true,
          });
          presentCore(nw, nh);
          run().setStatusMessage(`Resized to ${nw}×${nh}`);
        } else {
          run().setStatusMessage('Resize failed');
        }
      },
    },
    {
      id: 'image.imageSize',
      label: 'Image Size…',
      run: async () => {
        const d = run().document;
        const raw =
          typeof window !== 'undefined'
            ? window.prompt(
                'New size WIDTH×HEIGHT (px)',
                `${d.width}×${d.height}`,
              )
            : null;
        if (raw == null) {
          run().setStatusMessage('Image Size cancelled');
          return;
        }
        const { parseDimensionPair } = await import('@psyclone/ui-state');
        const dims = parseDimensionPair(raw);
        if (!dims) {
          run().setStatusMessage('Image Size: invalid size (e.g. 1920×1080)');
          return;
        }
        // coreResize auto-records resizeDocument when Actions Record is on.
        const ok = await coreResize(dims.width, dims.height, 'bilinear');
        if (ok) {
          run().setDocument({
            ...d,
            width: dims.width,
            height: dims.height,
            revision: d.revision + 1,
            dirty: true,
          });
          presentCore(dims.width, dims.height);
          run().setStatusMessage(`Resized to ${dims.width}×${dims.height}`);
        } else {
          run().setStatusMessage('Image Size failed');
        }
      },
    },
    {
      id: 'image.canvasSize',
      label: 'Canvas Size…',
      run: async () => {
        const d = run().document;
        const raw =
          typeof window !== 'undefined'
            ? window.prompt(
                'Canvas size WIDTH×HEIGHT (px) — does not scale pixels',
                `${d.width}×${d.height}`,
              )
            : null;
        if (raw == null) {
          run().setStatusMessage('Canvas Size cancelled');
          return;
        }
        const { parseDimensionPair } = await import('@psyclone/ui-state');
        const dims = parseDimensionPair(raw);
        if (!dims) {
          run().setStatusMessage('Canvas Size: invalid size');
          return;
        }
        const anchorRaw =
          typeof window !== 'undefined'
            ? window.prompt(
                'Anchor: c / nw / n / ne / w / e / sw / s / se',
                'c',
              )
            : 'c';
        if (anchorRaw === null) {
          run().setStatusMessage('Canvas Size cancelled');
          return;
        }
        const {
          parseCanvasAnchor,
          canvasShrinkCrop,
          canvasContentOffset,
        } = await import('../../layers/canvasSize.js');
        const anchor = parseCanvasAnchor(anchorRaw);
        const { width: nw, height: nh } = dims;
        // Pure shrink → crop path.
        const crop = canvasShrinkCrop(d.width, d.height, nw, nh, anchor);
        if (crop) {
          const ok = await coreCropWorkspace(crop.x, crop.y, crop.width, crop.height);
          if (ok) {
            run().setDocument({
              ...d,
              width: nw,
              height: nh,
              revision: d.revision + 1,
              dirty: true,
            });
            presentCore(nw, nh);
            run().setStatusMessage(
              `Canvas Size ${nw}×${nh} (crop @ ${crop.x},${crop.y} · ${anchor})`,
            );
          } else {
            run().setStatusMessage('Canvas Size crop failed');
          }
          return;
        }
        // Expand (or mixed): export pixels → reset workspace → reload with offset.
        if (nw < d.width || nh < d.height) {
          // Mixed shrink on one axis + expand on other: crop first to min, then expand.
          const midW = Math.min(d.width, nw);
          const midH = Math.min(d.height, nh);
          const midCrop = canvasShrinkCrop(d.width, d.height, midW, midH, anchor);
          if (midCrop) {
            const okMid = await coreCropWorkspace(
              midCrop.x,
              midCrop.y,
              midCrop.width,
              midCrop.height,
            );
            if (!okMid) {
              run().setStatusMessage('Canvas Size mixed crop failed');
              return;
            }
            run().setDocument({
              ...run().document,
              width: midW,
              height: midH,
              revision: run().document.revision + 1,
              dirty: true,
            });
          }
        }
        const cur = run().document;
        const { dx, dy } = canvasContentOffset(cur.width, cur.height, nw, nh, anchor);
        const pixelIds = collectMirrorPixelIds(cur);
        const snaps: {
          id: string;
          left: number;
          top: number;
          width: number;
          height: number;
          rgba: Uint8Array;
        }[] = [];
        for (const id of pixelIds) {
          const exp = await coreLayerRgba(id, false);
          if (exp && exp.width > 0 && exp.rgba) {
            snaps.push({
              id,
              left: exp.left,
              top: exp.top,
              width: exp.width,
              height: exp.height,
              rgba: exp.rgba,
            });
          }
        }
        const bgId = cur.roots[0] ?? cur.activeLayerId;
        if (!bgId) {
          run().setStatusMessage('Canvas Size: no layers');
          return;
        }
        const resetOk = await coreSyncNewDocument(null, nw, nh, bgId);
        if (!resetOk) {
          run().setStatusMessage('Canvas Size: reset workspace failed');
          return;
        }
        // Reload all captured layers (including bg) at offset.
        for (const s of snaps) {
          await coreEnsureLayer(s.id, false);
          await coreLoadLayerPixels(
            s.id,
            s.left + dx,
            s.top + dy,
            s.width,
            s.height,
            s.rgba,
            { sourceOver: true },
          );
        }
        // Ensure mirror-only layers still have tile stores.
        for (const id of pixelIds) {
          if (!snaps.some((s) => s.id === id)) {
            await coreEnsureLayer(id, false);
          }
        }
        run().setDocument({
          ...cur,
          width: nw,
          height: nh,
          revision: cur.revision + 1,
          dirty: true,
        });
        presentCore(nw, nh);
        run().setStatusMessage(
          `Canvas Size ${nw}×${nh} (expand Δ${dx},${dy} · ${anchor})`,
        );
      },
    },
  ];
  for (const cmd of imageOps) {
    try {
      registerCommand({
        id: asCommandId(cmd.id),
        label: cmd.label,
        menuPath: ['Image'],
        accelerator: null,
        isEnabled: () => isCorePaintAvailable(),
        run: cmd.run,
      });
    } catch {
      /* already */
    }
  }

  async function runChannelMath(opts: {
    writeToNewLayer: boolean;
    label: string;
  }): Promise<void> {
    const d = run().document;
    const destId = d.activeLayerId;
    if (!destId) {
      run().setStatusMessage(`${opts.label}: no active layer`);
      return;
    }
    // Source: next lower visible pixel layer, else composite flatten.
    const order = collectMirrorPixelIds(d);
    const destIdx = order.indexOf(destId);
    let sourceId: string | null = null;
    for (let i = destIdx - 1; i >= 0; i--) {
      const id = order[i]!;
      const L = d.layers[id];
      if (L && L.visible !== false) {
        sourceId = id;
        break;
      }
    }
    const raw =
      typeof window !== 'undefined'
        ? window.prompt(
            `${opts.label}: blending normal|multiply|screen|add|subtract|difference, channel rgb|r|g|b|gray, opacity 0–100, invert 0|1\n(source = layer below active, or composite)`,
            'multiply,rgb,100,0',
          )
        : null;
    if (raw == null) {
      run().setStatusMessage(`${opts.label} cancelled`);
      return;
    }
    const parts = raw.split(/[,\s]+/).map((s) => s.trim().toLowerCase());
    const blending = (parts[0] ?? 'multiply') as
      | 'normal'
      | 'multiply'
      | 'screen'
      | 'add'
      | 'subtract'
      | 'difference';
    const channel = (parts[1] ?? 'rgb') as 'rgb' | 'r' | 'g' | 'b' | 'gray';
    const opacity = Number(parts[2] ?? 100);
    const invert = (parts[3] ?? '0') === '1' || parts[3] === 'true';
    const allowedBlend = new Set([
      'normal',
      'multiply',
      'screen',
      'add',
      'subtract',
      'difference',
    ]);
    const allowedCh = new Set(['rgb', 'r', 'g', 'b', 'gray']);
    if (!allowedBlend.has(blending) || !allowedCh.has(channel)) {
      run().setStatusMessage(`${opts.label}: invalid blending/channel`);
      return;
    }
    const w = d.width;
    const h = d.height;
    const need = w * h * 4;
    const pad = async (id: string | null): Promise<Uint8Array | null> => {
      if (!id) {
        return coreFlattenRgbaBytes(w, h);
      }
      const exp = await coreLayerRgba(id, false);
      if (!exp) return null;
      if (exp.rgba.length >= need && exp.left === 0 && exp.top === 0) {
        return exp.rgba.subarray(0, need);
      }
      const full = new Uint8Array(need);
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
    const destPx = await pad(destId);
    const srcPx = await pad(sourceId);
    if (!destPx || !srcPx || destPx.length < need || srcPx.length < need) {
      run().setStatusMessage(`${opts.label}: could not read layers`);
      return;
    }
    const { applyImageRgba } = await import('../../export/applyImage.js');
    const out = applyImageRgba(destPx, srcPx, {
      channel,
      blending,
      opacity: Number.isFinite(opacity) ? opacity : 100,
      invert,
    });
    if (out.length < need) {
      run().setStatusMessage(`${opts.label}: empty result`);
      return;
    }
    let writeId = destId;
    if (opts.writeToNewLayer) {
      run().addLayer(`${opts.label} Result`, '#aabbcc');
      writeId = run().document.activeLayerId ?? destId;
    }
    await coreEnsureLayer(writeId, false);
    const ok = await coreLoadLayerPixels(writeId, 0, 0, w, h, out, {
      sourceOver: false,
    });
    presentCore(w, h);
    run().markDirty();
    run().setStatusMessage(
      ok
        ? `${opts.label} ${blending}/${channel} @${Math.round(opacity)}%${invert ? ' invert' : ''}${opts.writeToNewLayer ? ' → new layer' : ''} ← ${sourceId ? 'layer below' : 'composite'}`
        : `${opts.label} load failed`,
    );
  }

  try {
    registerCommand({
      id: asCommandId('image.duplicate'),
      label: 'Duplicate…',
      menuPath: ['Image'],
      accelerator: null,
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        // Clone paint host + mirror structure into a new tab (tab paint cache).
        const {
          stashActiveTabPaint,
          restoreTabPaint,
        } = await import('../../app/DocumentTabs.js');
        const { storeTabPaint } = await import('../../viewport/tabPaintCache.js');
        await stashActiveTabPaint();
        const psy = await coreExportPsy();
        if (!psy || psy.byteLength < 8) {
          run().setStatusMessage('Duplicate: export failed');
          return;
        }
        const src = run().document;
        const title = `${src.title} copy`;
        const newId = `dup-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        // Keep layer ids — ImportPsy restores paint with those keys.
        const clone = {
          ...src,
          documentId: newId,
          title,
          revision: 0,
          dirty: true,
        };
        run().openDocument(clone);
        const tabId = run().activeTabId;
        if (!tabId) {
          run().setStatusMessage('Duplicate: no tab');
          return;
        }
        storeTabPaint(tabId, psy);
        await restoreTabPaint(tabId);
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        const d = run().document;
        const v = run().view;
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
        run().setStatusMessage(`Duplicated “${src.title}” → “${d.title}”`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.applyImage'),
      label: 'Apply Image…',
      menuPath: ['Image'],
      accelerator: null,
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: async () => {
        await runChannelMath({ writeToNewLayer: false, label: 'Apply Image' });
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.calculations'),
      label: 'Calculations…',
      menuPath: ['Image'],
      accelerator: null,
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: async () => {
        // Photoshop Calculations typically makes a new channel/doc; we write a new layer.
        await runChannelMath({ writeToNewLayer: true, label: 'Calculations' });
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.trim'),
      label: 'Trim…',
      menuPath: ['Image'],
      accelerator: null,
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        // Crop canvas to union of visible layer content bounds (Photoshop Trim).
        const d = run().document;
        const { unionDocRects, clampDocRect } = await import(
          '../../layers/canvasSize.js'
        );
        const rects: { x: number; y: number; width: number; height: number }[] =
          [];
        for (const id of collectMirrorPixelIds(d)) {
          const L = d.layers[id];
          if (L && L.visible === false) continue;
          const b = await coreLayerContentBounds(id);
          if (b) rects.push(b);
        }
        const union = unionDocRects(rects);
        if (!union) {
          run().setStatusMessage('Trim: no opaque content');
          return;
        }
        const crop = clampDocRect(union, d.width, d.height);
        if (!crop) {
          run().setStatusMessage('Trim: empty after clamp');
          return;
        }
        if (crop.width === d.width && crop.height === d.height && crop.x === 0 && crop.y === 0) {
          run().setStatusMessage('Trim: already tight');
          return;
        }
        const ok = await coreCropWorkspace(crop.x, crop.y, crop.width, crop.height);
        if (ok) {
          run().setDocument({
            ...d,
            width: crop.width,
            height: crop.height,
            revision: d.revision + 1,
            dirty: true,
          });
          presentCore(crop.width, crop.height);
          run().setStatusMessage(
            `Trimmed to ${crop.width}×${crop.height} @ ${crop.x},${crop.y}`,
          );
        } else {
          run().setStatusMessage('Trim failed');
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.trimActiveLayer'),
      label: 'Trim to Active Layer',
      menuPath: ['Image'],
      accelerator: null,
      isEnabled: () =>
        isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        const d = run().document;
        const id = d.activeLayerId;
        if (!id) return;
        const { clampDocRect } = await import('../../layers/canvasSize.js');
        const b = await coreLayerContentBounds(id);
        if (!b) {
          run().setStatusMessage('Trim Active: no content');
          return;
        }
        const crop = clampDocRect(b, d.width, d.height);
        if (!crop) {
          run().setStatusMessage('Trim Active: empty');
          return;
        }
        const ok = await coreCropWorkspace(crop.x, crop.y, crop.width, crop.height);
        if (ok) {
          run().setDocument({
            ...d,
            width: crop.width,
            height: crop.height,
            revision: d.revision + 1,
            dirty: true,
          });
          presentCore(crop.width, crop.height);
          run().setStatusMessage(
            `Trimmed to active layer ${crop.width}×${crop.height}`,
          );
        } else {
          run().setStatusMessage('Trim Active failed');
        }
      },
    });
  } catch {
    /* already */
  }

  for (const [id, label, burn] of [
    ['edit.dodge', 'Dodge (selection)', false],
    ['edit.burn', 'Burn (selection)', true],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(id),
        label,
        menuPath: ['Image'],
        isEnabled: () =>
          isCorePaintAvailable() && !!run().document.activeLayerId,
        run: async () => {
          const d = run().document;
          if (!d.activeLayerId) return;
          const ok = await coreDodgeBurn(d.activeLayerId, burn, 0.35);
          presentCore(d.width, d.height);
          run().setStatusMessage(ok ? label : `${label} failed`);
        },
      });
    } catch {
      /* already */
    }
  }

  // Patch Normal: fill selection from nearby source (P3-22).
  try {
    registerCommand({
      id: asCommandId('edit.patchCustom'),
      label: 'Patch Selection…',
      menuPath: ['Edit'],
      isEnabled: () =>
        isCorePaintAvailable() &&
        !!run().document.activeLayerId &&
        !!run().selection,
      run: async () => {
        const d = run().document;
        if (!d.activeLayerId) return;
        const rawOff = window.prompt(
          'Source offset as dx,dy (e.g. -40,0 or 0,-32)',
          '-32,0',
        );
        if (rawOff == null) return;
        const parts = rawOff.split(/[, ]+/).map((s) => Number(s.trim()));
        const offX = Number.isFinite(parts[0]) ? parts[0]! : -32;
        const offY = Number.isFinite(parts[1]) ? parts[1]! : 0;
        const rawF = window.prompt('Edge feather (px)', '2');
        if (rawF == null) return;
        const feather = Math.max(0, Math.round(Number(rawF) || 0));
        const ok = await corePatchSelection(
          d.activeLayerId,
          offX,
          offY,
          feather,
          false,
          false,
        );
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? `Patch Selection offset ${offX},${offY} · feather ${feather}`
            : 'Patch failed — need active selection in core',
        );
        if (ok) run().markDirty();
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.patchHeal'),
      label: 'Patch Selection (Heal)…',
      menuPath: ['Edit'],
      isEnabled: () =>
        isCorePaintAvailable() &&
        !!run().document.activeLayerId &&
        !!run().selection,
      run: async () => {
        const d = run().document;
        if (!d.activeLayerId) return;
        const rawOff = window.prompt(
          'Heal patch source offset as dx,dy (e.g. -40,0)',
          '-32,0',
        );
        if (rawOff == null) return;
        const parts = rawOff.split(/[, ]+/).map((s) => Number(s.trim()));
        const offX = Number.isFinite(parts[0]) ? parts[0]! : -32;
        const offY = Number.isFinite(parts[1]) ? parts[1]! : 0;
        const rawF = window.prompt('Edge feather (px)', '4');
        if (rawF == null) return;
        const feather = Math.max(0, Math.round(Number(rawF) || 0));
        const sampleAll =
          window.confirm('Sample All Layers for heal patch source?') === true;
        const ok = await corePatchSelection(
          d.activeLayerId,
          offX,
          offY,
          feather,
          true,
          sampleAll,
        );
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? `Heal Patch offset ${offX},${offY} · feather ${feather}${
                sampleAll ? ' · sample all' : ''
              }`
            : 'Heal Patch failed — need active selection in core',
        );
        if (ok) run().markDirty();
      },
    });
  } catch {
    /* already */
  }

  for (const patch of [
    {
      id: 'edit.patchLeft',
      label: 'Patch Selection ←',
      offX: -24,
      offY: 0,
      heal: false,
    },
    {
      id: 'edit.patchUp',
      label: 'Patch Selection ↑',
      offX: 0,
      offY: -24,
      heal: false,
    },
    {
      id: 'edit.patchRight',
      label: 'Patch Selection →',
      offX: 24,
      offY: 0,
      heal: false,
    },
    {
      id: 'edit.patchHealLeft',
      label: 'Heal Patch ←',
      offX: -24,
      offY: 0,
      heal: true,
    },
    {
      id: 'edit.patchHealUp',
      label: 'Heal Patch ↑',
      offX: 0,
      offY: -24,
      heal: true,
    },
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(patch.id),
        label: patch.label,
        menuPath: ['Edit'],
        isEnabled: () =>
          isCorePaintAvailable() &&
          !!run().document.activeLayerId &&
          !!run().selection,
        run: async () => {
          const d = run().document;
          if (!d.activeLayerId) return;
          const ok = await corePatchSelection(
            d.activeLayerId,
            patch.offX,
            patch.offY,
            patch.heal ? 4 : 2,
            patch.heal,
            false,
          );
          presentCore(d.width, d.height);
          run().setStatusMessage(
            ok
              ? `${patch.label} (source offset ${patch.offX},${patch.offY})`
              : `${patch.label} failed — need active selection in core`,
          );
          if (ok) run().markDirty();
        },
      });
    } catch {
      /* already */
    }
  }

  try {
    registerCommand({
      id: asCommandId('edit.freeTransform'),
      label: 'Free Transform',
      menuPath: ['Edit'],
      accelerator: 'CmdOrCtrl+T',
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        const { beginFreeTransformSession } = await import(
          '../../viewport/useFreeTransform.js'
        );
        const ok = await beginFreeTransformSession();
        run().setStatusMessage(
          ok ? 'Free Transform active · Enter commit · Esc cancel' : 'Free Transform failed',
        );
      },
    });
  } catch {
    /* already */
  }

  // Align active layer content to canvas (**P1-25 / 06** align cluster).
  const alignOps: Array<{
    id: string;
    label: string;
    dx: (b: { x: number; width: number }, cw: number) => number;
    dy: (b: { y: number; height: number }, ch: number) => number;
  }> = [
    {
      id: 'layer.alignLeft',
      label: 'Align Left Edges',
      dx: (b) => -b.x,
      dy: () => 0,
    },
    {
      id: 'layer.alignHCenter',
      label: 'Align Horizontal Centers',
      dx: (b, cw) => Math.round((cw - b.width) / 2 - b.x),
      dy: () => 0,
    },
    {
      id: 'layer.alignRight',
      label: 'Align Right Edges',
      dx: (b, cw) => cw - (b.x + b.width),
      dy: () => 0,
    },
    {
      id: 'layer.alignTop',
      label: 'Align Top Edges',
      dx: () => 0,
      dy: (b) => -b.y,
    },
    {
      id: 'layer.alignVCenter',
      label: 'Align Vertical Centers',
      dx: () => 0,
      dy: (b, ch) => Math.round((ch - b.height) / 2 - b.y),
    },
    {
      id: 'layer.alignBottom',
      label: 'Align Bottom Edges',
      dx: () => 0,
      dy: (b, ch) => ch - (b.y + b.height),
    },
  ];
  for (const op of alignOps) {
    try {
      registerCommand({
        id: asCommandId(op.id),
        label: op.label,
        menuPath: ['Layer', 'Align'],
        isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
        run: async () => {
          const d = run().document;
          if (!d.activeLayerId) return;
          const {
            coreLayerContentBounds,
            coreTranslateLayer,
            coreFlattenToCanvas,
          } = await import('../../viewport/corePaint.js');
          // Multi-select: align every selected pixel layer to canvas.
          const ids =
            run().selectedLayerIds.length > 0
              ? [...run().selectedLayerIds]
              : [d.activeLayerId];
          let any = false;
          for (const id of ids) {
            const layer = d.layers[id];
            if (!layer || (layer.kind !== 'pixel' && layer.kind !== 'smartObject')) {
              continue;
            }
            const b = await coreLayerContentBounds(id);
            if (!b) continue;
            const dx = op.dx(b, d.width);
            const dy = op.dy(b, d.height);
            if (dx === 0 && dy === 0) continue;
            const ok = await coreTranslateLayer(id, dx, dy);
            if (ok) any = true;
          }
          const canvas = document.querySelector<HTMLCanvasElement>(
            '[data-testid="document-canvas"]',
          );
          const v = run().view;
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
          if (any) run().markDirty();
          run().setStatusMessage(
            any ? `${op.label} · ${ids.length} layer(s)` : `${op.label}: nothing moved`,
          );
        },
      });
    } catch {
      /* already */
    }
  }

  // Distribute selected layers evenly (needs ≥3 selected pixel layers).
  for (const dist of [
    { id: 'layer.distributeH', label: 'Distribute Horizontal Centers', axis: 'h' as const },
    { id: 'layer.distributeV', label: 'Distribute Vertical Centers', axis: 'v' as const },
  ]) {
    try {
      registerCommand({
        id: asCommandId(dist.id),
        label: dist.label,
        menuPath: ['Layer', 'Align'],
        isEnabled: () =>
          isCorePaintAvailable() && run().selectedLayerIds.length >= 3,
        run: async () => {
          const {
            coreLayerContentBounds,
            coreTranslateLayer,
            coreFlattenToCanvas,
          } = await import('../../viewport/corePaint.js');
          const d = run().document;
          const ids = run().selectedLayerIds.filter((id) => {
            const L = d.layers[id];
            return L && (L.kind === 'pixel' || L.kind === 'smartObject');
          });
          if (ids.length < 3) {
            run().setStatusMessage(`${dist.label}: select ≥3 layers (Ctrl-click)`);
            return;
          }
          type Entry = {
            id: string;
            x: number;
            y: number;
            w: number;
            h: number;
            cx: number;
            cy: number;
          };
          const entries: Entry[] = [];
          for (const id of ids) {
            const b = await coreLayerContentBounds(id);
            if (!b) continue;
            entries.push({
              id,
              x: b.x,
              y: b.y,
              w: b.width,
              h: b.height,
              cx: b.x + b.width / 2,
              cy: b.y + b.height / 2,
            });
          }
          if (entries.length < 3) {
            run().setStatusMessage(`${dist.label}: need ≥3 non-empty layers`);
            return;
          }
          const { distributeCenterDeltas } = await import(
            '../../layers/distribute.js'
          );
          const deltas = distributeCenterDeltas(
            entries.map((e) => ({ id: e.id, cx: e.cx, cy: e.cy })),
            dist.axis,
          );
          for (const dlt of deltas) {
            await coreTranslateLayer(dlt.id, dlt.dx, dlt.dy);
          }
          const canvas = document.querySelector<HTMLCanvasElement>(
            '[data-testid="document-canvas"]',
          );
          const v = run().view;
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
          run().markDirty();
          run().setStatusMessage(`${dist.label} · ${entries.length} layers`);
        },
      });
    } catch {
      /* already */
    }
  }

  try {
    registerCommand({
      id: asCommandId('layer.convertToSmartObject'),
      label: 'Convert to Smart Object',
      menuPath: ['Layer'],
      isEnabled: () =>
        !!run().document.activeLayerId &&
        run().document.layers[run().document.activeLayerId!]?.kind === 'pixel',
      run: async () => {
        const { mintSmartObjectId } = await import('../../layers/smartFilters.js');
        const d = run().document;
        const id = d.activeLayerId;
        if (!id) return;
        const layer = d.layers[id];
        if (!layer || layer.kind !== 'pixel') {
          run().setStatusMessage('Convert SO: need a pixel layer');
          return;
        }
        // Snapshot live tiles as embedded source; live tiles remain the
        // rendered view. Filters re-evaluate from this body (**P3-09**).
        const name = layer.name.startsWith('Smart Object')
          ? layer.name
          : `Smart Object (${layer.name})`;
        const soId = mintSmartObjectId();
        let snapped = false;
        let place:
          | {
              x: number;
              y: number;
              width: number;
              height: number;
              rotationDeg: number;
            }
          | undefined;
        if (isCorePaintAvailable()) {
          snapped = await coreSnapshotSmartSource(id);
          const { coreLayerContentBounds } = await import(
            '../../viewport/corePaint.js'
          );
          const b = await coreLayerContentBounds(id);
          if (b) {
            place = {
              x: b.x,
              y: b.y,
              width: b.width,
              height: b.height,
              rotationDeg: 0,
            };
          }
        }
        run().setDocument({
          ...d,
          layers: {
            ...d.layers,
            [id]: {
              ...layer,
              kind: 'smartObject',
              name,
              locked: false,
              smartObjectId: soId,
              smartFilters: layer.smartFilters ?? [],
              smartPlacement: place,
            },
          },
          revision: d.revision + 1,
          dirty: true,
        });
        run().setStatusMessage(
          snapped
            ? `Converted “${layer.name}” → smart object · source + placement retained`
            : `Converted “${layer.name}” → smart object (mirror only; snapshot failed)`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.convertForSmartFilters'),
      label: 'Convert for Smart Filters',
      menuPath: ['Filter'],
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        const k = run().document.layers[id]?.kind;
        return k === 'pixel' || k === 'smartObject';
      },
      run: async () => {
        const { mintSmartObjectId } = await import('../../layers/smartFilters.js');
        const d = run().document;
        const id = d.activeLayerId;
        if (!id) return;
        const layer = d.layers[id];
        if (!layer || (layer.kind !== 'pixel' && layer.kind !== 'smartObject')) {
          return;
        }
        const soId = layer.smartObjectId ?? mintSmartObjectId();
        const name =
          layer.kind === 'smartObject'
            ? layer.name
            : layer.name.startsWith('Smart Object')
              ? layer.name
              : `Smart Object (${layer.name})`;
        if (isCorePaintAvailable() && layer.kind === 'pixel') {
          await coreSnapshotSmartSource(id);
        }
        run().setDocument({
          ...d,
          layers: {
            ...d.layers,
            [id]: {
              ...layer,
              kind: 'smartObject',
              name,
              smartObjectId: soId,
              smartFilters: layer.smartFilters ?? [],
            },
          },
          revision: d.revision + 1,
          dirty: true,
        });
        run().setStatusMessage(
          `Convert for Smart Filters · source ready · stack ${(layer.smartFilters ?? []).length}`,
        );
      },
    });
  } catch {
    /* already */
  }

  // User layer mask (PSD channel −2) — mockup Layer ▸ Layer Mask submenu.
  try {
    registerCommand({
      id: asCommandId('layer.addLayerMask'),
      label: 'Add Layer Mask from Selection',
      menuPath: ['Layer', 'Layer Mask'],
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const { coreSelectionToLayerMask } = await import(
          '../../viewport/corePaint.js'
        );
        const ok = await coreSelectionToLayerMask(id);
        if (ok) {
          useSessionStore.getState().setLayerMaskMeta(id, { hasLayerMask: true });
          presentCore(run().document.width, run().document.height);
          run().setStatusMessage('Layer mask added (selection → user mask)');
        } else {
          run().setStatusMessage('Add Layer Mask failed');
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.revealAllMask'),
      label: 'Reveal All',
      menuPath: ['Layer', 'Layer Mask'],
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const { coreRevealAllLayerMask } = await import(
          '../../viewport/corePaint.js'
        );
        const ok = await coreRevealAllLayerMask(id);
        if (ok) {
          useSessionStore.getState().setLayerMaskMeta(id, { hasLayerMask: true });
        }
        presentCore(run().document.width, run().document.height);
        run().setStatusMessage(
          ok ? 'Layer mask: Reveal All' : 'Reveal All Layer Mask failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.hideAllMask'),
      label: 'Hide All',
      menuPath: ['Layer', 'Layer Mask'],
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const { coreHideAllLayerMask } = await import(
          '../../viewport/corePaint.js'
        );
        const ok = await coreHideAllLayerMask(id);
        if (ok) {
          useSessionStore.getState().setLayerMaskMeta(id, { hasLayerMask: true });
        }
        presentCore(run().document.width, run().document.height);
        run().setStatusMessage(
          ok ? 'Layer mask: Hide All' : 'Hide All Layer Mask failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.applyLayerMask'),
      label: 'Apply',
      menuPath: ['Layer', 'Layer Mask'],
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const { coreApplyLayerMask } = await import(
          '../../viewport/corePaint.js'
        );
        const ok = await coreApplyLayerMask(id);
        if (ok) {
          useSessionStore
            .getState()
            .setLayerMaskMeta(id, { hasLayerMask: false });
        }
        presentCore(run().document.width, run().document.height);
        run().setStatusMessage(
          ok ? 'Layer mask applied into pixels' : 'Apply Layer Mask failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.deleteLayerMask'),
      label: 'Delete',
      menuPath: ['Layer', 'Layer Mask'],
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const { coreClearLayerMask } = await import('../../viewport/corePaint.js');
        const ok = await coreClearLayerMask(id);
        if (ok) {
          useSessionStore
            .getState()
            .setLayerMaskMeta(id, { hasLayerMask: false });
          presentCore(run().document.width, run().document.height);
          run().setStatusMessage('Layer mask deleted');
        } else {
          run().setStatusMessage('Delete Layer Mask failed');
        }
      },
    });
  } catch {
    /* already */
  }

  for (const [id, label, density, feather] of [
    ['layer.maskDensity100', 'Density 100%', 255, undefined],
    ['layer.maskDensity50', 'Density 50%', 128, undefined],
    ['layer.maskFeather0', 'Feather 0 px', undefined, 0],
    ['layer.maskFeather2', 'Feather 2 px', undefined, 2],
    ['layer.maskFeather8', 'Feather 8 px', undefined, 8],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(id),
        label,
        menuPath: ['Layer', 'Layer Mask'],
        isEnabled: () =>
          isCorePaintAvailable() && Boolean(run().document.activeLayerId),
        run: async () => {
          const lid = run().document.activeLayerId;
          if (!lid) return;
          const { coreSetLayerMaskParams } = await import(
            '../../viewport/corePaint.js'
          );
          const ok = await coreSetLayerMaskParams(lid, {
            density: density as number | undefined,
            feather: feather as number | undefined,
          });
          if (ok) {
            const L = run().document.layers[lid];
            useSessionStore.getState().setLayerMaskMeta(lid, {
              hasLayerMask: L?.hasLayerMask ?? true,
              maskDensity: (density as number | undefined) ?? L?.maskDensity,
              maskFeather: (feather as number | undefined) ?? L?.maskFeather,
            });
            presentCore(run().document.width, run().document.height);
          }
          run().setStatusMessage(ok ? `Mask: ${label}` : `Mask ${label} failed`);
        },
      });
    } catch {
      /* already */
    }
  }

  try {
    registerCommand({
      id: asCommandId('layer.toggleMaskPaint'),
      label: 'Paint on Layer Mask',
      menuPath: ['Layer', 'Layer Mask'],
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const { togglePaintTarget } = await import(
          '../../layers/maskPaintTarget.js'
        );
        const { paintTargetStatusLine } = await import(
          '../../layers/maskPaintTarget.js'
        );
        togglePaintTarget();
        run().setStatusMessage(paintTargetStatusLine());
      },
    });
  } catch {
    /* already */
  }

  // **P3-07** copy / paste / clear layer style (JSON clipboard, no pixels).
  try {
    registerCommand({
      id: asCommandId('layer.copyStyle'),
      label: 'Copy Layer Style',
      menuPath: ['Layer', 'Layer Style'],
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const { coreLayerStyleJson } = await import(
          '../../viewport/corePaint.js'
        );
        const { copyStyleJson, styleClipboardSummary } = await import(
          '../../layers/styleClipboard.js'
        );
        const json = await coreLayerStyleJson(id);
        const ok = copyStyleJson(json);
        run().setStatusMessage(
          ok
            ? `Copied layer style (${styleClipboardSummary()})`
            : 'Copy Layer Style: no style on active layer',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.pasteStyle'),
      label: 'Paste Layer Style',
      menuPath: ['Layer', 'Layer Style'],
      isEnabled: () => {
        // hasStyleClipboard is sync module state
        return (
          isCorePaintAvailable() &&
          Boolean(run().document.activeLayerId)
        );
      },
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const { pasteStyleJson, hasStyleClipboard, styleClipboardSummary } =
          await import('../../layers/styleClipboard.js');
        if (!hasStyleClipboard()) {
          run().setStatusMessage('Paste Layer Style: clipboard empty');
          return;
        }
        const json = pasteStyleJson();
        if (!json) {
          run().setStatusMessage('Paste Layer Style: clipboard empty');
          return;
        }
        const { coreImportLayerStyle } = await import(
          '../../viewport/corePaint.js'
        );
        const ok = await coreImportLayerStyle(id, json);
        if (ok) presentCore(run().document.width, run().document.height);
        run().setStatusMessage(
          ok
            ? `Pasted layer style (${styleClipboardSummary()})`
            : 'Paste Layer Style failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.clearStyle'),
      label: 'Clear Layer Style',
      menuPath: ['Layer', 'Layer Style'],
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const { EMPTY_LAYER_STYLE_JSON } = await import(
          '../../layers/styleClipboard.js'
        );
        const { coreImportLayerStyle } = await import(
          '../../viewport/corePaint.js'
        );
        const ok = await coreImportLayerStyle(id, EMPTY_LAYER_STYLE_JSON);
        if (ok) presentCore(run().document.width, run().document.height);
        run().setStatusMessage(
          ok ? 'Cleared layer style' : 'Clear Layer Style failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.globalLightDefault'),
      label: 'Global Light (Default 30° / 30°)',
      menuPath: ['Layer', 'Layer Style'],
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const { coreSetGlobalLight } = await import(
          '../../viewport/corePaint.js'
        );
        const ok = await coreSetGlobalLight(30, 30);
        if (ok) presentCore(run().document.width, run().document.height);
        run().setStatusMessage(
          ok ? 'Global Light 30° / 30°' : 'Global Light failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.editSmartContents'),
      label: 'Edit Contents',
      menuPath: ['Layer', 'Smart Objects'],
      accelerator: null,
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        return run().document.layers[id]?.kind === 'smartObject';
      },
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id || !isCorePaintAvailable()) {
          run().setStatusMessage('Edit Contents: need smart object + core');
          return;
        }
        const L = run().document.layers[id];
        if (!L || L.kind !== 'smartObject') return;
        // Restore embedded source body (filters off) for paint edit.
        const ok = await coreRestoreSmartSource(id);
        presentCore(run().document.width, run().document.height);
        // Mark layer for update path (status only — paint host holds source).
        (globalThis as unknown as { __psySoEditId?: string }).__psySoEditId = id;
        run().setStatusMessage(
          ok
            ? `Edit Contents “${L.name}” — paint source, then Layer ▸ Smart Objects ▸ Update Contents`
            : 'Edit Contents failed (no source body — Convert for Smart Filters first)',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.updateSmartContents'),
      label: 'Update Contents',
      menuPath: ['Layer', 'Smart Objects'],
      accelerator: null,
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        return run().document.layers[id]?.kind === 'smartObject';
      },
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id || !isCorePaintAvailable()) return;
        const L = run().document.layers[id];
        if (!L || L.kind !== 'smartObject') return;
        const snapped = await coreSnapshotSmartSource(id);
        const stack = (L.smartFilters ?? []).filter((f) => f.enabled);
        let ok = snapped;
        if (snapped && stack.length > 0) {
          ok = await coreReevalSmartFilters(
            id,
            stack.map((f) => ({ filter: f.filterType, param: f.param })),
          );
        }
        presentCore(run().document.width, run().document.height);
        (globalThis as unknown as { __psySoEditId?: string }).__psySoEditId =
          undefined;
        run().setStatusMessage(
          ok
            ? `Updated Smart Object “${L.name}” · ${stack.length} filter(s) re-applied`
            : 'Update Contents failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.newSmartObjectViaCopy'),
      label: 'New Smart Object via Copy',
      menuPath: ['Layer', 'Smart Objects'],
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        return run().document.layers[id]?.kind === 'smartObject';
      },
      run: async () => {
        const { mintSmartObjectId } = await import('../../layers/smartFilters.js');
        const srcId = run().document.activeLayerId;
        if (!srcId) return;
        const src = run().document.layers[srcId];
        if (!src || src.kind !== 'smartObject') {
          run().setStatusMessage('New via Copy: active layer must be a smart object');
          return;
        }
        const destId = run().duplicateActiveLayer();
        if (!destId) {
          run().setStatusMessage('New via Copy failed');
          return;
        }
        const d = run().document;
        const dest = d.layers[destId];
        if (!dest) return;
        const newSo = mintSmartObjectId();
        run().setDocument({
          ...d,
          layers: {
            ...d.layers,
            [destId]: {
              ...dest,
              kind: 'smartObject',
              name: `${src.name} copy`,
              smartObjectId: newSo,
              smartFilters: src.smartFilters ? [...src.smartFilters] : [],
            },
          },
          revision: d.revision + 1,
          dirty: true,
        });
        if (isCorePaintAvailable()) {
          await coreDuplicateLayer(srcId, destId);
          presentCore(d.width, d.height);
        }
        run().setStatusMessage(
          `New Smart Object via Copy · new id ${newSo.slice(0, 12)}… (not linked instance)`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('filter.clearLastSmartFilter'),
      label: 'Clear Last Smart Filter',
      menuPath: ['Filter'],
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        const L = run().document.layers[id];
        return L?.kind === 'smartObject' && (L.smartFilters?.length ?? 0) > 0;
      },
      run: async () => {
        const d = run().document;
        const id = d.activeLayerId;
        if (!id) return;
        const layer = d.layers[id];
        if (!layer || layer.kind !== 'smartObject') return;
        const stack = [...(layer.smartFilters ?? [])];
        const removed = stack.pop();
        if (!removed) return;
        const enabled = stack.filter((f) => f.enabled);
        const ok = await coreReevalSmartFilters(
          id,
          enabled.map((f) => ({ filter: f.filterType, param: f.param })),
        );
        if (ok) {
          const cur = run().document;
          const L = cur.layers[id] ?? layer;
          run().setDocument({
            ...cur,
            layers: {
              ...cur.layers,
              [id]: { ...L, smartFilters: stack },
            },
            revision: cur.revision + 1,
            dirty: true,
          });
          presentCore(d.width, d.height);
          run().setStatusMessage(
            `Removed smart filter “${removed.filterType}” · ${stack.length} remain`,
          );
        } else {
          run().setStatusMessage('Clear last smart filter failed');
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('filter.rebuildSmartFilters'),
      label: 'Rebuild Smart Filters from Source',
      menuPath: ['Filter'],
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        return run().document.layers[id]?.kind === 'smartObject';
      },
      run: async () => {
        const d = run().document;
        const id = d.activeLayerId;
        if (!id) return;
        const layer = d.layers[id];
        if (!layer || layer.kind !== 'smartObject') return;
        const enabled = (layer.smartFilters ?? []).filter((f) => f.enabled);
        const ok = await coreReevalSmartFilters(
          id,
          enabled.map((f) => ({ filter: f.filterType, param: f.param })),
        );
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? `Rebuilt ${enabled.length} smart filter(s) from source`
            : 'Rebuild failed — convert/snapshot SO first',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.rasterizeSmartObject'),
      label: 'Rasterize Smart Object',
      menuPath: ['Layer', 'Rasterize'],
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        return run().document.layers[id]?.kind === 'smartObject';
      },
      run: async () => {
        const d = run().document;
        const id = d.activeLayerId;
        if (!id) return;
        const layer = d.layers[id];
        if (!layer || layer.kind !== 'smartObject') {
          run().setStatusMessage('Rasterize: need a smart object layer');
          return;
        }
        const name = layer.name.replace(/^Smart Object \((.+)\)$/, '$1');
        if (isCorePaintAvailable()) {
          await coreClearSmartSource(id);
        }
        run().setDocument({
          ...d,
          layers: {
            ...d.layers,
            [id]: {
              ...layer,
              kind: 'pixel',
              name,
              smartObjectId: undefined,
              smartFilters: undefined,
              smartFilterMask: undefined,
            },
          },
          revision: d.revision + 1,
          dirty: true,
        });
        run().setStatusMessage(
          `Rasterized “${layer.name}” → pixel (filters baked into tiles if any)`,
        );
      },
    });
  } catch {
    /* already */
  }

  // **P3-31** Rasterize family — mirror-kind → pixel; paint host already holds tiles.
  async function rasterizeActiveToPixel(
    reason: string,
    target:
      | 'all'
      | 'type'
      | 'shape'
      | 'fill'
      | 'smartObject'
      | 'vectorMask' = 'all',
  ): Promise<void> {
    const d = run().document;
    const id = d.activeLayerId;
    if (!id) {
      run().setStatusMessage('Rasterize: no active layer');
      return;
    }
    const layer = d.layers[id];
    if (!layer) return;
    const { planMirrorRasterize, formatRasterizeWarnings } = await import(
      '../../layers/rasterizePlan.js'
    );
    const plan = planMirrorRasterize(
      {
        id,
        name: layer.name,
        kind: layer.kind,
        hasLayerMask: layer.hasLayerMask,
        typeMeta: layer.typeMeta,
        shapeMeta: layer.shapeMeta,
        smartFilters: layer.smartFilters,
      },
      target,
    );
    if (!plan.canProceed) {
      run().setStatusMessage(formatRasterizeWarnings(plan));
      return;
    }
    // Photopea-style confirm when there are non-empty warnings.
    if (plan.warnings.length > 0 && typeof window !== 'undefined') {
      const ok = window.confirm(
        `Rasterize “${layer.name}”?\n\n${plan.warnings.join('\n')}`,
      );
      if (!ok) {
        run().setStatusMessage('Rasterize cancelled');
        return;
      }
    }
    if (layer.kind === 'smartObject' && isCorePaintAvailable()) {
      void coreClearSmartSource(id);
    }
    // Vector mask: already A8 in host — clear mask meta (structural “rasterize”).
    if (target === 'vectorMask') {
      useSessionStore.getState().setLayerMaskMeta(id, { hasLayerMask: false });
      run().setStatusMessage(
        `Rasterized vector/user mask link on “${layer.name}” · A8 retained in paint host until deleted`,
      );
      return;
    }
    const cleanName = layer.name
      .replace(/^Type:\s*/i, '')
      .replace(/^Shape:\s*/i, '')
      .replace(/^Smart Object \((.+)\)$/, '$1');
    run().setDocument({
      ...d,
      layers: {
        ...d.layers,
        [id]: {
          ...layer,
          kind: 'pixel',
          name: cleanName || layer.name,
          smartObjectId: undefined,
          smartFilters: undefined,
          smartFilterMask: undefined,
          typeMeta: undefined,
          shapeMeta: undefined,
        },
      },
      revision: d.revision + 1,
      dirty: true,
    });
    const warn =
      plan.warnings.length > 0 ? ` · ${formatRasterizeWarnings(plan)}` : '';
    run().setStatusMessage(
      `Rasterized “${layer.name}” → pixel (${reason})${warn}`,
    );
  }

  try {
    registerCommand({
      id: asCommandId('layer.rasterize'),
      label: 'Rasterize Layer',
      menuPath: ['Layer', 'Rasterize'],
      isEnabled: () => !!run().document.activeLayerId,
      run: async () => {
        await rasterizeActiveToPixel('layer', 'all');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.rasterizeType'),
      label: 'Rasterize Type',
      menuPath: ['Layer', 'Rasterize'],
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        const L = run().document.layers[id];
        const n = L?.name ?? '';
        return L?.kind === 'type' || /^Type:/i.test(n);
      },
      run: async () => {
        await rasterizeActiveToPixel('type — clear live meta, keep tiles', 'type');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.rasterizeShape'),
      label: 'Rasterize Shape',
      menuPath: ['Layer', 'Rasterize'],
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        const L = run().document.layers[id];
        const n = L?.name ?? '';
        return L?.kind === 'shape' || /^Shape:/i.test(n);
      },
      run: async () => {
        await rasterizeActiveToPixel('shape — clear live meta, keep tiles', 'shape');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.rasterizeFill'),
      label: 'Rasterize Fill Content',
      menuPath: ['Layer', 'Rasterize'],
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        return run().document.layers[id]?.kind === 'fill';
      },
      run: async () => {
        await rasterizeActiveToPixel('fill content', 'fill');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.rasterizeVectorMask'),
      label: 'Rasterize Layer Mask',
      menuPath: ['Layer', 'Rasterize'],
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        return Boolean(run().document.layers[id]?.hasLayerMask);
      },
      run: async () => {
        await rasterizeActiveToPixel('layer mask', 'vectorMask');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.rasterizeLayerStyle'),
      label: 'Rasterize Layer Style',
      menuPath: ['Layer', 'Rasterize'],
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id || !isCorePaintAvailable()) return;
        const styleJson = await coreLayerStyleJson(id);
        const { planMirrorRasterize, formatRasterizeWarnings } = await import(
          '../../layers/rasterizePlan.js'
        );
        const layer = run().document.layers[id];
        const plan = planMirrorRasterize(
          {
            id,
            name: layer?.name ?? id,
            kind: layer?.kind ?? 'pixel',
            hasLayerStyle: Boolean(styleJson),
          },
          'layerStyle',
        );
        if (!plan.canProceed) {
          run().setStatusMessage(formatRasterizeWarnings(plan));
          return;
        }
        if (typeof window !== 'undefined') {
          const ok = window.confirm(
            `Rasterize Layer Style on “${layer?.name ?? id}”?\n\n${plan.warnings.join('\n')}`,
          );
          if (!ok) {
            run().setStatusMessage('Rasterize Layer Style cancelled');
            return;
          }
        }
        const baked = await coreRasterizeLayerStyle(id);
        if (!baked) {
          run().setStatusMessage('Rasterize Layer Style failed');
          return;
        }
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-testid="document-canvas"]',
        );
        if (canvas) {
          const { coreFlattenToCanvas } = await import(
            '../../viewport/corePaint.js'
          );
          const d = run().document;
          const v = run().view;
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
        run().setStatusMessage(
          `Rasterized layer style on “${layer?.name ?? id}” · effects baked, style cleared`,
        );
      },
    });
  } catch {
    /* already */
  }

  // **P3-14** Work path → user layer mask (vector mask stand-in).
  try {
    registerCommand({
      id: asCommandId('layer.workPathToLayerMask'),
      label: 'Work Path as Layer Mask',
      menuPath: ['Layer', 'Vector Mask'],
      isEnabled: () =>
        isCorePaintAvailable() && Boolean(run().document.activeLayerId),
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const { planWorkPathAsVectorMask } = await import(
          '../../tools/pen/vectorMask.js'
        );
        const plan = planWorkPathAsVectorMask({
          hasActiveLayer: true,
          hasWorkPath: true,
          soft: 0,
          retainVectorPath: true,
        });
        if (!plan.ok) {
          run().setStatusMessage(`Vector Mask: ${plan.reason}`);
          return;
        }
        const { coreWorkPathToLayerMask } = await import(
          '../../viewport/corePaint.js'
        );
        const ok = await coreWorkPathToLayerMask(id, 0);
        if (ok) {
          useSessionStore.getState().setLayerMaskMeta(id, {
            hasLayerMask: true,
            maskDensity: 255,
            maskFeather: 0,
          });
          presentCore(run().document.width, run().document.height);
        }
        run().setStatusMessage(
          ok
            ? `Vector mask from work path (${plan.steps.join(' → ')})`
            : 'Work Path as Layer Mask failed — close a path first',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.rasterizeAll'),
      label: 'Rasterize All Layers',
      menuPath: ['Layer', 'Rasterize'],
      isEnabled: () => Object.keys(run().document.layers).length > 0,
      run: async () => {
        const d = run().document;
        const layers = { ...d.layers };
        let n = 0;
        for (const [id, layer] of Object.entries(layers)) {
          if (layer.kind === 'pixel') continue;
          if (layer.kind === 'smartObject' && isCorePaintAvailable()) {
            await coreClearSmartSource(id);
          }
          layers[id] = {
            ...layer,
            kind: 'pixel',
            smartObjectId: undefined,
            smartFilters: undefined,
            smartFilterMask: undefined,
          };
          n += 1;
        }
        run().setDocument({
          ...d,
          layers,
          revision: d.revision + 1,
          dirty: true,
        });
        run().setStatusMessage(
          n === 0
            ? 'Rasterize All: every layer already pixel'
            : `Rasterized ${n} non-pixel layer(s)`,
        );
      },
    });
  } catch {
    /* already */
  }

  // **P3-26** journal checkpoint / recover
  try {
    registerCommand({
      id: asCommandId('file.journalCheckpoint'),
      label: 'Journal Checkpoint…',
      menuPath: ['File'],
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const { journalCheckpoint, loadJournal } = await import(
          '../../history/crashJournal.js'
        );
        const bytes = await coreExportPsy();
        const d = run().document;
        const j = journalCheckpoint(
          loadJournal(),
          d.revision,
          bytes,
        );
        run().setStatusMessage(
          `Journal checkpoint @ rev ${d.revision} · ${j.records.length} records` +
            (bytes ? ` · psy ${bytes.byteLength} B` : ''),
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('file.journalRecover'),
      label: 'Recover from Journal Checkpoint',
      menuPath: ['File'],
      isEnabled: () => true,
      run: async () => {
        const {
          loadCheckpointPsy,
          loadJournal,
          journalClose,
          journalSummary,
          planRecovery,
        } = await import('../../history/crashJournal.js');
        const j = loadJournal();
        const sum = journalSummary(j);
        const bytes = loadCheckpointPsy();
        const plan = planRecovery(j, bytes);
        if (plan.kind === 'clean') {
          run().setStatusMessage(
            sum.commits === 0
              ? 'Journal: nothing to recover'
              : 'Journal clean (closed) — no recovery needed',
          );
          return;
        }
        if (plan.kind === 'journalOnly' || !bytes || !isCorePaintAvailable()) {
          run().setStatusMessage(
            `Journal needs recovery (${sum.commits} commits` +
              (sum.lastLabel ? ` · last “${sum.lastLabel}”` : '') +
              (plan.kind === 'journalOnly'
                ? ') but no psy checkpoint stored'
                : '; core paint unavailable'),
          );
          return;
        }
        const info = await coreImportPsy(bytes);
        const d = run().document;
        if (info && (info.width !== d.width || info.height !== d.height)) {
          run().openDocument({
            ...d,
            width: info.width,
            height: info.height,
            revision: d.revision + 1,
            dirty: true,
          });
        } else {
          run().markDirty();
        }
        presentCore(
          useSessionStore.getState().document.width,
          useSessionStore.getState().document.height,
        );
        journalClose(j, useSessionStore.getState().document.revision);
        run().setStatusMessage(
          `Recovered journal checkpoint · ${bytes.byteLength} B psy` +
            (sum.lastLabel ? ` · after “${sum.lastLabel}”` : ''),
        );
      },
    });
  } catch {
    /* already */
  }

  // Workspace capture / apply — **P3-25** (live dock via persistDockModel).
  for (const [id, label, wsId] of [
    ['window.workspaceEssentials', 'Essentials (Default)', 'ws-builtin-essentials'],
    ['window.workspacePainting', 'Painting', 'ws-builtin-painting'],
    ['window.workspaceTypography', 'Typography', 'ws-builtin-typography'],
    ['window.workspacePhotography', 'Photography', 'ws-builtin-photography'],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(id),
        label,
        menuPath: ['Window', 'Workspace'],
        accelerator: null,
        isEnabled: () => true,
        run: async () => {
          const {
            applyWorkspace,
            ensureBuiltinWorkspaces,
            loadDockModel,
            persistDockModel,
          } = await import('../../app/docking/DockModel.js');
          let model = ensureBuiltinWorkspaces(loadDockModel());
          model = applyWorkspace(model, wsId);
          persistDockModel(model);
          run().setStatusMessage(`Workspace “${label}”`);
        },
      });
    } catch {
      /* already */
    }
  }

  try {
    registerCommand({
      id: asCommandId('window.resetWorkspace'),
      label: 'Reset Essentials Workspace',
      menuPath: ['Window', 'Workspace'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const {
          resetToBuiltinWorkspace,
          persistDockModel,
          loadDockModel,
        } = await import('../../app/docking/DockModel.js');
        const next = resetToBuiltinWorkspace(loadDockModel());
        persistDockModel(next);
        run().setStatusMessage('Workspace reset to Essentials');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.captureWorkspace'),
      label: 'New Workspace from Current Dock…',
      menuPath: ['Window', 'Workspace'],
      isEnabled: () => true,
      run: async () => {
        const {
          captureWorkspace,
          loadDockModel,
          persistDockModel,
        } = await import('../../app/docking/DockModel.js');
        const nameRaw = window.prompt('Workspace name', `Workspace ${new Date().toLocaleTimeString()}`);
        if (nameRaw == null) return;
        const name = nameRaw.trim() || `Workspace ${new Date().toLocaleTimeString()}`;
        const id = `ws-${Date.now().toString(36)}`;
        const model = loadDockModel();
        const next = captureWorkspace(model, id, name, Date.now(), {
          includeFloating: true,
          includePanelSizes: true,
        });
        persistDockModel(next);
        run().setStatusMessage(
          `Workspace “${name}” captured · ${next.workspaces.length} saved`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.captureWorkspaceDockedOnly'),
      label: 'New Workspace (Docked Panels Only)…',
      menuPath: ['Window', 'Workspace'],
      isEnabled: () => true,
      run: async () => {
        const {
          captureWorkspace,
          loadDockModel,
          persistDockModel,
        } = await import('../../app/docking/DockModel.js');
        const nameRaw = window.prompt('Workspace name', `Docked ${new Date().toLocaleTimeString()}`);
        if (nameRaw == null) return;
        const name = nameRaw.trim() || `Docked ${new Date().toLocaleTimeString()}`;
        const id = `ws-d-${Date.now().toString(36)}`;
        const model = loadDockModel();
        const next = captureWorkspace(model, id, name, Date.now(), {
          includeFloating: false,
          includePanelSizes: true,
        });
        persistDockModel(next);
        run().setStatusMessage(
          `Workspace “${name}” (floats re-docked) · ${next.workspaces.length} saved`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.applyLastWorkspace'),
      label: 'Apply Last Workspace',
      menuPath: ['Window', 'Workspace'],
      isEnabled: () => true,
      run: async () => {
        const {
          applyWorkspace,
          listWorkspacesNewestFirst,
          loadDockModel,
          persistDockModel,
        } = await import('../../app/docking/DockModel.js');
        const model = loadDockModel();
        const list = listWorkspacesNewestFirst(model);
        const last = list[0];
        if (!last) {
          run().setStatusMessage('No saved workspace to apply');
          return;
        }
        const next = applyWorkspace(model, last.id);
        persistDockModel(next);
        run().setStatusMessage(`Applied workspace “${last.name}”`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.applyWorkspaceByName'),
      label: 'Apply Workspace…',
      menuPath: ['Window', 'Workspace'],
      isEnabled: () => true,
      run: async () => {
        const {
          applyWorkspace,
          findWorkspace,
          listWorkspacesNewestFirst,
          loadDockModel,
          persistDockModel,
        } = await import('../../app/docking/DockModel.js');
        const model = loadDockModel();
        const list = listWorkspacesNewestFirst(model);
        if (list.length === 0) {
          run().setStatusMessage('No saved workspaces');
          return;
        }
        const menu = list.map((w, i) => `${i + 1}. ${w.name}`).join('\n');
        const raw = window.prompt(`Apply workspace (name or #):\n${menu}`, list[0]?.name ?? '');
        if (raw == null) return;
        const trimmed = raw.trim();
        const asNum = Number.parseInt(trimmed, 10);
        let ws =
          Number.isFinite(asNum) && asNum >= 1 && asNum <= list.length
            ? list[asNum - 1] ?? null
            : findWorkspace(model, trimmed);
        if (!ws) {
          run().setStatusMessage(`No workspace matching “${trimmed}”`);
          return;
        }
        const next = applyWorkspace(model, ws.id);
        persistDockModel(next);
        run().setStatusMessage(`Applied workspace “${ws.name}”`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.renameLastWorkspace'),
      label: 'Rename Last Workspace…',
      menuPath: ['Window', 'Workspace'],
      isEnabled: () => true,
      run: async () => {
        const {
          listWorkspacesNewestFirst,
          loadDockModel,
          persistDockModel,
          renameWorkspace,
        } = await import('../../app/docking/DockModel.js');
        const model = loadDockModel();
        const last = listWorkspacesNewestFirst(model)[0];
        if (!last) {
          run().setStatusMessage('No workspace to rename');
          return;
        }
        const raw = window.prompt('Rename workspace', last.name);
        if (raw == null) return;
        const name = raw.trim();
        if (!name) {
          run().setStatusMessage('Rename cancelled (empty)');
          return;
        }
        const next = renameWorkspace(model, last.id, name);
        persistDockModel(next);
        run().setStatusMessage(`Renamed workspace to “${name}”`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.listWorkspaces'),
      label: 'List Workspaces',
      menuPath: ['Window', 'Workspace'],
      isEnabled: () => true,
      run: async () => {
        const {
          listWorkspacesNewestFirst,
          loadDockModel,
        } = await import('../../app/docking/DockModel.js');
        const list = listWorkspacesNewestFirst(loadDockModel());
        if (list.length === 0) {
          run().setStatusMessage('No saved workspaces');
          return;
        }
        run().setStatusMessage(
          `Workspaces (${list.length}): ${list.map((w) => w.name).join(' · ')}`,
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.deleteLastWorkspace'),
      label: 'Delete Last Workspace',
      menuPath: ['Window', 'Workspace'],
      isEnabled: () => true,
      run: async () => {
        const {
          deleteWorkspace,
          listWorkspacesNewestFirst,
          loadDockModel,
          persistDockModel,
        } = await import('../../app/docking/DockModel.js');
        const model = loadDockModel();
        const last = listWorkspacesNewestFirst(model)[0];
        if (!last) {
          run().setStatusMessage('No workspace to delete');
          return;
        }
        const next = deleteWorkspace(model, last.id);
        persistDockModel(next);
        run().setStatusMessage(`Deleted workspace “${last.name}”`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.resetWorkspace'),
      label: 'Reset Dock to Default',
      menuPath: ['Window', 'Workspace'],
      isEnabled: () => true,
      run: async () => {
        const { DEFAULT_DOCK, persistDockModel } = await import(
          '../../app/docking/DockModel.js'
        );
        // Keep named workspaces; only reset panel layout.
        const model = await import('../../app/docking/DockModel.js').then((m) =>
          m.loadDockModel(),
        );
        persistDockModel({
          ...DEFAULT_DOCK,
          workspaces: model.workspaces,
          activeWorkspaceId: null,
          lockDocking: model.lockDocking,
        });
        run().setStatusMessage('Dock layout reset to default (workspaces kept)');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.lockWorkspace'),
      label: 'Lock Workspace',
      menuPath: ['Window', 'Workspace'],
      isEnabled: () => true,
      run: async () => {
        const { loadDockModel, persistDockModel, setLockDocking } = await import(
          '../../app/docking/DockModel.js'
        );
        const model = loadDockModel();
        const next = setLockDocking(model, true);
        persistDockModel(next);
        run().setStatusMessage('Workspace locked — drag-dock disabled');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('window.unlockWorkspace'),
      label: 'Unlock Workspace',
      menuPath: ['Window', 'Workspace'],
      isEnabled: () => true,
      run: async () => {
        const { loadDockModel, persistDockModel, setLockDocking } = await import(
          '../../app/docking/DockModel.js'
        );
        const model = loadDockModel();
        const next = setLockDocking(model, false);
        persistDockModel(next);
        run().setStatusMessage('Workspace unlocked — drag-dock enabled');
      },
    });
  } catch {
    /* already */
  }

  for (const zone of ['left', 'right', 'bottom'] as const) {
    try {
      registerCommand({
        id: asCommandId(`window.collapse${zone[0]!.toUpperCase()}${zone.slice(1)}Dock`),
        label: `Collapse ${zone[0]!.toUpperCase()}${zone.slice(1)} Dock`,
        menuPath: ['Window', 'Arrange'],
        isEnabled: () => true,
        run: async () => {
          const { loadDockModel, persistDockModel, setRailCollapsed } =
            await import('../../app/docking/DockModel.js');
          const next = setRailCollapsed(loadDockModel(), zone, true);
          persistDockModel(next);
          run().setStatusMessage(`${zone} dock → icon rail`);
        },
      });
    } catch {
      /* already */
    }
    try {
      registerCommand({
        id: asCommandId(`window.expand${zone[0]!.toUpperCase()}${zone.slice(1)}Dock`),
        label: `Expand ${zone[0]!.toUpperCase()}${zone.slice(1)} Dock`,
        menuPath: ['Window', 'Arrange'],
        isEnabled: () => true,
        run: async () => {
          const { loadDockModel, persistDockModel, setRailCollapsed } =
            await import('../../app/docking/DockModel.js');
          const next = setRailCollapsed(loadDockModel(), zone, false);
          persistDockModel(next);
          run().setStatusMessage(`${zone} dock expanded`);
        },
      });
    } catch {
      /* already */
    }
  }

  // **P3-25** dock edge targets — left / bottom columns (`02` §3).
  for (const [zone, label] of [
    ['left', 'Dock Panel Left'],
    ['bottom', 'Dock Panel Bottom'],
    ['right', 'Dock Panel Right'],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(`window.dock${zone[0]!.toUpperCase()}${zone.slice(1)}`),
        label,
        menuPath: ['Window', 'Arrange'],
        isEnabled: () => true,
        run: async () => {
          const {
            loadDockModel,
            persistDockModel,
            redockPanel,
          } = await import('../../app/docking/DockModel.js');
          // Prefer last focused panel via custom event payload; else layers.
          let panelId = 'layers';
          try {
            const last = sessionStorage.getItem('psy.dock.lastPanel');
            if (last) panelId = last;
          } catch {
            /* ignore */
          }
          const model = loadDockModel();
          const next = redockPanel(model, panelId, zone);
          persistDockModel(next);
          run().setStatusMessage(`Docked “${panelId}” to ${zone}`);
        },
      });
    } catch {
      /* already */
    }
  }

  try {
    registerCommand({
      id: asCommandId('type.createWorkPath'),
      label: 'Create Work Path from Type Sample',
      menuPath: ['Type'],
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const { typeToolSettings } = await import('../../viewport/useTypeTool.js');
        const { typeSampleWorkPathCoords } = await import(
          '../../tools/shape/shapeRaster.js'
        );
        const { coreSetWorkPathPolyline } = await import(
          '../../viewport/corePaint.js'
        );
        const d = run().document;
        const size = typeToolSettings.sizePx;
        const sample = typeToolSettings.sample || 'Text';
        // Approximate sample block at document centre.
        const w = Math.min(d.width * 0.6, Math.max(80, sample.length * size * 0.55));
        const h = size * 1.4;
        const ox = (d.width - w) / 2;
        const oy = d.height / 2;
        const coords = typeSampleWorkPathCoords(ox, oy, w, h);
        const ok = await coreSetWorkPathPolyline(coords, true);
        run().setStatusMessage(
          ok
            ? `Type → Work Path · sample “${sample.slice(0, 24)}” box`
            : 'Type → Work Path failed',
        );
        if (ok) {
          try {
            const { emitWorkPathChanged } = await import(
              '../../viewport/pathEvents.js'
            );
            emitWorkPathChanged('Type Sample');
          } catch {
            /* optional */
          }
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('type.warpText'),
      label: 'Warp Text… (cycle style)',
      menuPath: ['Type'],
      isEnabled: () => true,
      run: async () => {
        const { typeToolSettings } = await import('../../viewport/useTypeTool.js');
        const { cycleWarpStyle, optionsWarpLabel, syncWarpGlobals } = await import(
          '../../tools/type/textWarp.js'
        );
        typeToolSettings.warpStyle = cycleWarpStyle(typeToolSettings.warpStyle);
        if (typeToolSettings.warpStyle !== 'none' && typeToolSettings.warpBend === 0) {
          typeToolSettings.warpBend = 50;
        }
        syncWarpGlobals(typeToolSettings.warpStyle, typeToolSettings.warpBend);
        run().setStatusMessage(
          optionsWarpLabel(typeToolSettings.warpStyle, typeToolSettings.warpBend),
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('type.verticalMode'),
      label: 'Vertical Type',
      menuPath: ['Type'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const { typeToolSettings } = await import('../../viewport/useTypeTool.js');
        typeToolSettings.vertical = !typeToolSettings.vertical;
        run().setStatusMessage(
          typeToolSettings.vertical
            ? 'Vertical Type ON (columns of characters)'
            : 'Vertical Type OFF',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('type.typeMaskMode'),
      label: 'Type Mask Mode',
      menuPath: ['Type'],
      isEnabled: () => true,
      run: async () => {
        const { typeToolSettings } = await import('../../viewport/useTypeTool.js');
        const { optionsTypeMaskLabel, syncTypeMaskGlobal } = await import(
          '../../tools/type/textWarp.js'
        );
        typeToolSettings.typeMask = !typeToolSettings.typeMask;
        syncTypeMaskGlobal(typeToolSettings.typeMask);
        run().setActiveTool('type');
        run().setStatusMessage(optionsTypeMaskLabel(typeToolSettings.typeMask));
      },
    });
  } catch {
    /* already */
  }

  // **P3-18** Convert type → shape / work path via host alpha contour (no FreeType).
  try {
    registerCommand({
      id: asCommandId('type.convertToShape'),
      label: 'Convert to Shape',
      menuPath: ['Type'],
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        return run().document.layers[id]?.kind === 'type';
      },
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const L = run().document.layers[id];
        if (!L || L.kind !== 'type') {
          run().setStatusMessage('Convert to Shape: active layer must be type');
          return;
        }
        const { convertTypeToShape, estimateTypeBounds } = await import(
          '../../tools/type/typeConvert.js'
        );
        const { typeToWorkPathFromContour } = await import(
          '../../tools/type/typeContourConvert.js'
        );
        const { typeToolSettings } = await import('../../viewport/useTypeTool.js');
        const {
          coreSelectionToWorkPath,
          isCorePaintAvailable,
        } = await import('../../viewport/corePaint.js');
        const meta = L.typeMeta as {
          text?: string;
          family?: string;
          sizePx?: number;
          originX?: number;
          originY?: number;
          boxW?: number;
          fillHex?: string;
        } | undefined;
        const text = meta?.text ?? typeToolSettings.sample ?? 'Type';
        const family = meta?.family ?? typeToolSettings.family;
        const sizePx = meta?.sizePx ?? typeToolSettings.sizePx;
        const ox = meta?.originX ?? 0;
        const oy = meta?.originY ?? 0;
        let b = estimateTypeBounds(text, sizePx, {
          x: ox,
          y: oy,
        });
        let contourNote = 'rect fallback';
        if (isCorePaintAvailable()) {
          const cont = await typeToWorkPathFromContour({
            text,
            family,
            sizePx,
            originX: ox,
            originY: oy,
            layerId: id,
            fillCss:
              meta?.fillHex ??
              typeToolSettings.fillHex ??
              run().foregroundHex ??
              '#000000',
            boxW: meta?.boxW,
            coreSelectionToWorkPath,
          });
          if (cont.bounds) b = cont.bounds;
          contourNote = cont.note;
        }
        const result = convertTypeToShape({
          layerId: id,
          text,
          fontFamily: family,
          fontSize: sizePx,
          point: true,
          bounds: b,
          originX: ox,
          originY: oy,
        });
        // Mirror: mark as shape; work path holds real contour when available.
        const d = run().document;
        run().setDocument({
          ...d,
          layers: {
            ...d.layers,
            [id]: {
              ...L,
              kind: 'shape',
              name: result.name,
              shapeMeta: {
                shapeKind: 'fromType',
                x: b.x,
                y: b.y,
                width: b.width,
                height: b.height,
                fill: true,
                stroke: false,
              },
              typeMeta: undefined,
            },
          },
          revision: d.revision + 1,
          dirty: true,
        });
        run().setStatusMessage(`${result.note} · ${contourNote} · “${result.name}”`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('type.typeOnPath'),
      label: 'Type on Path…',
      menuPath: ['Type'],
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const { rasterizeTypeOnPath, planTypeOnPath } = await import(
          '../../tools/type/typeOnPath.js'
        );
        const { flattenPenAnchors, getCommittedPath } = await import(
          '../../viewport/pathSession.js'
        );
        const { typeToolSettings } = await import('../../viewport/useTypeTool.js');
        const {
          coreEnsureLayer,
          coreLoadLayerPixels,
        } = await import('../../viewport/corePaint.js');
        const d = run().document;
        let coords: number[];
        const committed = getCommittedPath();
        if (committed && committed.anchors.length >= 2) {
          coords = flattenPenAnchors(
            committed.anchors,
            committed.closed,
            0.75,
          );
        } else {
          const margin = Math.max(
            8,
            Math.floor(Math.min(d.width, d.height) * 0.15),
          );
          coords = [
            margin,
            d.height / 2,
            d.width - margin,
            d.height / 2,
          ];
        }
        const text =
          typeToolSettings.sample?.trim() ||
          typeToolSettings.sample ||
          'Psyclone';
        const fg = run().foregroundHex ?? '#00cae3';
        const hex = fg.replace('#', '');
        const rgba: [number, number, number, number] =
          hex.length === 6
            ? [
                parseInt(hex.slice(0, 2), 16),
                parseInt(hex.slice(2, 4), 16),
                parseInt(hex.slice(4, 6), 16),
                255,
              ]
            : [0, 202, 227, 255];
        const baked = rasterizeTypeOnPath(
          coords,
          text,
          typeToolSettings.family,
          typeToolSettings.sizePx,
          rgba,
          {
            antiAlias: typeToolSettings.antiAlias,
            tracking: typeToolSettings.tracking,
            fauxBold: typeToolSettings.fauxBold,
            fauxItalic: typeToolSettings.fauxItalic,
            allCaps: typeToolSettings.allCaps,
          },
        );
        if (!baked) {
          const plan = planTypeOnPath(coords, Math.max(2, text.length));
          run().setStatusMessage(
            plan.ok
              ? `Type on Path: ${plan.samples.length} samples (raster unavailable in this host)`
              : `Type on Path: ${plan.reason}`,
          );
          return;
        }
        // Post-raster anti-alias (**P3-18** Character panel methods).
        if (typeToolSettings.antiAlias !== 'none') {
          const { applyAntiAliasRgba } = await import(
            '../../tools/type/typeConvert.js'
          );
          applyAntiAliasRgba(
            baked.pixels,
            baked.width,
            baked.height,
            typeToolSettings.antiAlias,
          );
        }
        // Type Mask mode: soft A8 selection from glyph alpha (temp layer + SelectLayerTransparency).
        if (typeToolSettings.typeMask) {
          const { applySoftTypeMaskFromRaster } = await import(
            '../../tools/type/typeMaskSelect.js'
          );
          const { typeMaskStatus } = await import('../../tools/type/textWarp.js');
          const soft = await applySoftTypeMaskFromRaster(
            baked.pixels,
            baked.width,
            baked.height,
            baked.x,
            baked.y,
          );
          if (soft.ok && soft.bounds) {
            run().setSelection(soft.bounds);
          }
          run().setStatusMessage(
            soft.ok
              ? `Type on Path Mask: ${soft.note} · “${text.slice(0, 24)}”`
              : `Type on Path Mask failed: ${soft.note} · ${typeMaskStatus(soft.bounds)}`,
          );
          return;
        }

        // Match useTypeTool: addLayer → coreEnsureLayer → load pixels → patch typeMeta.
        // Never construct a partial MirrorLayer with `as never` (missing parent/clipping/colorLabel).
        const label = text.slice(0, 16);
        run().addLayer(`Type on Path “${label}”`, '#00cae3');
        const layerId = run().document.activeLayerId;
        if (!layerId) {
          run().setStatusMessage('Type on Path: no layer');
          return;
        }
        await coreEnsureLayer(layerId, false);
        const ok = await coreLoadLayerPixels(
          layerId,
          baked.x,
          baked.y,
          baked.width,
          baked.height,
          baked.pixels,
          { sourceOver: true },
        );
        if (ok) {
          const doc = run().document;
          const L = doc.layers[layerId];
          if (L) {
            run().setDocument({
              ...doc,
              layers: {
                ...doc.layers,
                [layerId]: {
                  ...L,
                  name: `Type on Path “${label}”`,
                  kind: 'type',
                  typeMeta: {
                    text,
                    family: typeToolSettings.family,
                    sizePx: typeToolSettings.sizePx,
                    originX: baked.x,
                    originY: baked.y,
                    boxW: baked.width,
                    boxH: baked.height,
                  },
                },
              },
              revision: doc.revision + 1,
              dirty: true,
            });
          }
          presentCore(doc.width, doc.height);
        }
        run().setStatusMessage(
          ok
            ? `Type on Path: “${text}” · ${baked.width}×${baked.height} @ ${baked.x},${baked.y}`
            : 'Type on Path: load failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('type.convertToWorkPath'),
      label: 'Convert to Work Path',
      menuPath: ['Type'],
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        const k = run().document.layers[id]?.kind;
        return k === 'type' || k === 'shape';
      },
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const L = run().document.layers[id];
        if (!L) return;
        const { convertTypeToWorkPath, estimateTypeBounds } = await import(
          '../../tools/type/typeConvert.js'
        );
        const { typeToWorkPathFromContour } = await import(
          '../../tools/type/typeContourConvert.js'
        );
        const { typeToolSettings } = await import('../../viewport/useTypeTool.js');
        const {
          coreSetWorkPathRect,
          coreSelectionToWorkPath,
          isCorePaintAvailable,
        } = await import('../../viewport/corePaint.js');
        const meta = L.typeMeta as {
          text?: string;
          family?: string;
          sizePx?: number;
          originX?: number;
          originY?: number;
          boxW?: number;
          fillHex?: string;
        } | undefined;
        const text = meta?.text ?? typeToolSettings.sample ?? 'Type';
        const family = meta?.family ?? typeToolSettings.family;
        const sizePx = meta?.sizePx ?? typeToolSettings.sizePx;
        const ox = meta?.originX ?? 0;
        const oy = meta?.originY ?? 0;
        if (L.kind === 'type' && isCorePaintAvailable()) {
          const cont = await typeToWorkPathFromContour({
            text,
            family,
            sizePx,
            originX: ox,
            originY: oy,
            layerId: id,
            fillCss:
              meta?.fillHex ??
              typeToolSettings.fillHex ??
              run().foregroundHex ??
              '#000000',
            boxW: meta?.boxW,
            coreSelectionToWorkPath,
          });
          if (cont.ok) {
            run().setStatusMessage(cont.note);
            return;
          }
          // Fall through to rect if contour path failed.
          run().setStatusMessage(`${cont.note} · falling back to bounds rect`);
        }
        const src = {
          layerId: id,
          text,
          fontFamily: family,
          fontSize: sizePx,
          point: true,
          bounds: estimateTypeBounds(text, sizePx, {
            x: ox,
            y: oy,
          }),
          originX: ox,
          originY: oy,
        };
        const result = convertTypeToWorkPath(src);
        if (isCorePaintAvailable()) {
          await coreSetWorkPathRect(
            result.rect.x,
            result.rect.y,
            result.rect.width,
            result.rect.height,
          );
        }
        run().setStatusMessage(
          `Work path ${result.rect.width}×${result.rect.height} · ${result.note}`,
        );
      },
    });
  } catch {
    /* already */
  }

  // Image ▸ Adjustments / Filter — multi-control dialogs (**P3-19** / **P3-20**).
  for (const [id, label, kind, menuPath] of [
    [
      'image.brightnessContrast',
      'Brightness/Contrast…',
      'brightnessContrast',
      ['Image', 'Adjustments'],
    ],
    ['image.levels', 'Levels…', 'levels', ['Image', 'Adjustments']],
    ['image.curves', 'Curves…', 'curves', ['Image', 'Adjustments']],
    ['image.exposure', 'Exposure…', 'exposure', ['Image', 'Adjustments']],
    [
      'image.hueSaturationDialog',
      'Hue/Saturation…',
      'hueSaturation',
      ['Image', 'Adjustments'],
    ],
    [
      'image.shadowsHighlightsDialog',
      'Shadows/Highlights…',
      'shadowsHighlights',
      ['Image', 'Adjustments'],
    ],
    [
      'image.colorBalance',
      'Color Balance…',
      'colorBalance',
      ['Image', 'Adjustments'],
    ],
    [
      'filter.smartSharpenDialog',
      'Smart Sharpen…',
      'smartSharpen',
      ['Filter', 'Sharpen'],
    ],
    [
      'image.replaceColorDialog',
      'Replace Color…',
      'replaceColor',
      ['Image', 'Adjustments'],
    ],
    [
      'image.photoFilterDialog',
      'Photo Filter…',
      'photoFilter',
      ['Image', 'Adjustments'],
    ],
    [
      'image.vibranceDialog',
      'Vibrance…',
      'vibrance',
      ['Image', 'Adjustments'],
    ],
    [
      'image.blackAndWhiteDialog',
      'Black & White…',
      'blackAndWhite',
      ['Image', 'Adjustments'],
    ],
    [
      'image.channelMixerDialog',
      'Channel Mixer…',
      'channelMixer',
      ['Image', 'Adjustments'],
    ],
    [
      'image.selectiveColorDialog',
      'Selective Color…',
      'selectiveColor',
      ['Image', 'Adjustments'],
    ],
    [
      'filter.surfaceBlurDialog',
      'Surface Blur…',
      'surfaceBlur',
      ['Filter', 'Blur'],
    ],
    [
      'filter.motionBlurDialog',
      'Motion Blur…',
      'motionBlur',
      ['Filter', 'Blur'],
    ],
    [
      'filter.unsharpMaskDialog',
      'Unsharp Mask…',
      'unsharpMask',
      ['Filter', 'Sharpen'],
    ],
    [
      'filter.offsetDialog',
      'Offset…',
      'offsetFilter',
      ['Filter', 'Other'],
    ],
    [
      'image.gradientMapDialog',
      'Gradient Map…',
      'gradientMap',
      ['Image', 'Adjustments'],
    ],
    [
      'filter.customDialog',
      'Custom…',
      'customFilter',
      ['Filter', 'Other'],
    ],
    [
      'filter.addNoiseDialog',
      'Add Noise…',
      'addNoise',
      ['Filter', 'Noise'],
    ],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(id),
        label,
        menuPath: [...menuPath],
        accelerator: null,
        isEnabled: () =>
          isCorePaintAvailable() && !!run().document.activeLayerId,
        run: () => {
          globalThis.dispatchEvent(
            new CustomEvent('psy:open-adjust-dialog', {
              detail: { kind },
            }),
          );
          run().setStatusMessage(label);
        },
      });
    } catch {
      /* already */
    }
  }

  // Image ▸ Adjustments — P3-19 full-res destructive via ApplyPaintFilter kernels.
  for (const [id, label, filter, param] of [
    ['image.applyPhotoFilter', 'Photo Filter… (active layer)', 'photoFilter', 25],
    ['image.applyGradientMap', 'Gradient Map… (active layer)', 'gradientMap', 1],
    // P6-10 HDR Toning (destructive; PS requires flat — we apply to active layer).
    ['image.hdrToning', 'HDR Toning… (active layer)', 'hdrToning', 0],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(id),
        label,
        menuPath: ['Image', 'Adjustments'],
        accelerator: null,
        isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
        run: async () => {
          await applyFilterOnActive(filter, param, label.replace('… (active layer)', ''));
        },
      });
    } catch {
      /* already */
    }
  }

  try {
    registerCommand({
      id: asCommandId('image.applyPosterize'),
      label: 'Posterize… (active layer, 4 levels)',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        await applyFilterOnActive('posterize', 4, 'Posterize');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.applyThreshold'),
      label: 'Threshold… (active layer, mid)',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        await applyFilterOnActive('threshold', 128, 'Threshold');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.invert'),
      label: 'Invert (active layer)',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        await applyFilterOnActive('invert', 1, 'Invert');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.desaturate'),
      label: 'Desaturate (active layer)',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        await applyFilterOnActive('blackAndWhite', 1, 'Desaturate');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.autoEqualize'),
      label: 'Equalize (active layer)',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        await applyFilterOnActive('equalize', 1, 'Equalize');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.autoTone'),
      label: 'Auto Tone',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        await applyFilterOnActive('autoTone', 1, 'Auto Tone');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.autoContrast'),
      label: 'Auto Contrast',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        await applyFilterOnActive('autoContrast', 1, 'Auto Contrast');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.autoColor'),
      label: 'Auto Color',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        await applyFilterOnActive('autoColor', 1, 'Auto Color');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.shadowsHighlights'),
      label: 'Shadows/Highlights…',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        await applyFilterOnActive('shadowsHighlights', 40, 'Shadows/Highlights');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.replaceColor'),
      label: 'Replace Color…',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        await applyFilterOnActive('replaceColor', 40, 'Replace Color');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.colorLookup'),
      label: 'Color Lookup (warm LUT)',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        await applyFilterOnActive('colorLookup', 1, 'Color Lookup');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.colorLookupCube'),
      label: 'Color Lookup from .cube…',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.cube,text/plain';
        const text = await new Promise<string | null>((resolve) => {
          input.onchange = () => {
            const f = input.files?.[0];
            if (!f) {
              resolve(null);
              return;
            }
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? ''));
            reader.onerror = () => resolve(null);
            reader.readAsText(f);
          };
          input.oncancel = () => resolve(null);
          input.click();
        });
        if (!text) {
          run().setStatusMessage('Color Lookup: cancelled');
          return;
        }
        const { inspectCubeText } = await import('../../filters/cubeLut.js');
        const info = inspectCubeText(text);
        if (!info.ok) {
          run().setStatusMessage(`Color Lookup: ${info.reason ?? 'invalid .cube'}`);
          return;
        }
        const extra = JSON.stringify({ cubeText: text });
        const ok = await coreApplyPaintFilter(id, 'colorLookup', 1, extra);
        const d = run().document;
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? `Color Lookup “${info.title}” (${info.size}³) on active layer`
            : 'Color Lookup from .cube failed',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.selectiveColor'),
      label: 'Selective Color…',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        await applyFilterOnActive('selectiveColor', 20, 'Selective Color');
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('image.channelMixer'),
      label: 'Channel Mixer (mono)',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        await applyFilterOnActive('channelMixer', 1, 'Channel Mixer');
      },
    });
  } catch {
    /* already */
  }

  // Keep display LUT previews under Image ▸ Adjustments ▸ Preview…
  try {
    registerCommand({
      id: asCommandId('image.posterizePreview'),
      label: 'Posterize Preview (display LUT)',
      menuPath: ['Image', 'Adjustments'],
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const d = run().document;
        const g = globalThis as unknown as Record<string, string>;
        const on = g['__psyDisplayLut'] === 'posterize';
        const ok = await coreSetDisplayLut(on ? 'none' : 'posterize', 4);
        g['__psyDisplayLut'] = on ? 'none' : 'posterize';
        setPresentDisplayLut(on ? 'none' : 'posterize', 4);
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? on
              ? 'Posterize preview off'
              : 'Posterize preview on (display LUT)'
            : 'Posterize preview failed',
        );
      },
    });
  } catch {
    /* already — may collide with earlier image.posterizePreview */
  }

  // Tool accelerators (V/B/H/…) — live toolbar tools only.
  for (const [id, toolId, label, accel] of [
    ['tool.move', 'move', 'Move Tool', 'V'],
    ['tool.crop', 'crop', 'Crop Tool', 'C'],
    ['tool.hand', 'hand', 'Hand Tool', 'H'],
    ['tool.zoom', 'zoom', 'Zoom Tool', 'Z'],
    ['tool.brush', 'brush', 'Brush Tool', 'B'],
    ['tool.pencil', 'pencil', 'Pencil Tool', 'Y'],
    ['tool.eraser', 'eraser', 'Eraser Tool', 'E'],
    ['tool.magicEraser', 'magicEraser', 'Magic Eraser Tool', null],
    ['tool.spotHeal', 'spotHeal', 'Spot Healing Tool', 'J'],
    ['tool.clone', 'clone', 'Clone Stamp Tool', 'S'],
    ['tool.bucket', 'bucket', 'Paint Bucket', 'G'],
    ['tool.wand', 'wand', 'Magic Wand', 'W'],
    ['tool.marquee', 'marquee', 'Marquee Tool', 'M'],
    ['tool.lasso', 'lasso', 'Lasso Tool', 'L'],
    ['tool.eyedropper', 'eyedropper', 'Eyedropper', 'I'],
    ['tool.colorSampler', 'colorSampler', 'Colour Sampler Tool', null],
    ['tool.pen', 'pen', 'Pen Tool', 'P'],
    ['tool.freeformPen', 'freeformPen', 'Freeform Pen Tool', null],
    ['tool.curvaturePen', 'curvaturePen', 'Curvature Pen Tool', null],
    ['tool.addAnchor', 'addAnchor', 'Add Anchor Tool', null],
    ['tool.deleteAnchor', 'deleteAnchor', 'Delete Anchor Tool', null],
    ['tool.convertAnchor', 'convertAnchor', 'Convert Anchor Tool', null],
    ['tool.pathSelect', 'pathSelect', 'Direct Selection', 'A'],
    ['tool.type', 'type', 'Type Tool', 'T'],
    ['tool.shape', 'shape', 'Shape Tool', 'U'],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(id),
        label,
        menuPath: ['Tools'],
        accelerator: accel,
        isEnabled: () => true,
        run: () => {
          run().setActiveTool(toolId);
        },
      });
    } catch {
      /* already */
    }
  }

  try {
    registerCommand({
      id: asCommandId('brush.sizeDown'),
      label: 'Decrease Brush Size',
      menuPath: ['Tools'],
      accelerator: '[',
      isEnabled: () => true,
      run: async () => {
        const { stepBrushSize } = await import('../../tools/toolKeyboard.js');
        const b = run().brush;
        const s = stepBrushSize(b.sizePx, -1);
        run().setBrush({ sizePx: s });
        run().setStatusMessage(`Size ${s}px`);
      },
    });
  } catch {
    /* already */
  }
  try {
    registerCommand({
      id: asCommandId('brush.sizeUp'),
      label: 'Increase Brush Size',
      menuPath: ['Tools'],
      accelerator: ']',
      isEnabled: () => true,
      run: async () => {
        const { stepBrushSize } = await import('../../tools/toolKeyboard.js');
        const b = run().brush;
        const s = stepBrushSize(b.sizePx, 1);
        run().setBrush({ sizePx: s });
        run().setStatusMessage(`Size ${s}px`);
      },
    });
  } catch {
    /* already */
  }

  async function exportFlattened(
    format:
      | 'png'
      | 'jpeg'
      | 'webp'
      | 'tiff'
      | 'tiffRgba'
      | 'gif'
      | 'bmp'
      | 'tga'
      | 'ico'
      | 'hdr',
  ): Promise<void> {
    const d = run().document;
    if (d.width < 1 || d.height < 1) {
      run().setStatusMessage('Export: empty document');
      return;
    }
    if (!isCorePaintAvailable()) {
      run().setStatusMessage('Export: core not ready');
      return;
    }
    const { coreFlattenRgbaBytes } = await import('../../viewport/corePaint.js');
    const {
      baseName,
      downloadBytes,
      encodeTiffRgb8,
      encodeTiffRgba8,
      exportRgbaViaCanvas,
    } = await import('../../export/rasterExport.js');
    const rgba = await coreFlattenRgbaBytes(d.width, d.height);
    if (!rgba) {
      run().setStatusMessage('Export: flatten failed');
      return;
    }
    const name = baseName(d.title);
    if (format === 'gif') {
      const { encodeGifRgba8 } = await import('../../export/gifEncode.js');
      const gif = encodeGifRgba8(d.width, d.height, rgba);
      if (gif.length < 8) {
        run().setStatusMessage('Export GIF failed');
        return;
      }
      downloadBytes(gif, `${name}.gif`, 'image/gif');
      run().setStatusMessage(
        `Exported GIF ${d.width}×${d.height} (${gif.byteLength} B · ≤256 colours)`,
      );
      return;
    }
    if (format === 'tiff' || format === 'tiffRgba') {
      const tiff =
        format === 'tiffRgba'
          ? encodeTiffRgba8(d.width, d.height, rgba)
          : encodeTiffRgb8(d.width, d.height, rgba);
      downloadBytes(tiff, `${name}.tif`, 'image/tiff');
      run().setStatusMessage(
        `Exported TIFF${format === 'tiffRgba' ? ' RGBA' : ' RGB'} ${d.width}×${d.height} (${tiff.byteLength} B)`,
      );
      return;
    }
    // **P6-11** hand-rolled BMP/TGA/ICO/HDR (no ADR-025 deps).
    if (format === 'bmp' || format === 'tga' || format === 'ico' || format === 'hdr') {
      const {
        encodeBmpRgba8,
        encodeTgaRgba8,
        encodeIcoRgba8,
        encodeHdrRgba8,
      } = await import('../../export/extraFormats.js');
      try {
        if (format === 'ico' && (d.width > 256 || d.height > 256)) {
          run().setStatusMessage('Export ICO: canvas must be ≤256×256');
          return;
        }
        const bytes =
          format === 'bmp'
            ? encodeBmpRgba8(d.width, d.height, rgba)
            : format === 'tga'
              ? encodeTgaRgba8(d.width, d.height, rgba)
              : format === 'ico'
                ? encodeIcoRgba8(d.width, d.height, rgba)
                : encodeHdrRgba8(d.width, d.height, rgba);
        const ext = format;
        const mime =
          format === 'bmp'
            ? 'image/bmp'
            : format === 'tga'
              ? 'image/x-targa'
              : format === 'ico'
                ? 'image/x-icon'
                : 'image/vnd.radiance';
        downloadBytes(bytes, `${name}.${ext}`, mime);
        run().setStatusMessage(
          `Exported ${format.toUpperCase()} ${d.width}×${d.height} (${bytes.byteLength} B)`,
        );
      } catch (e) {
        run().setStatusMessage(`Export ${format.toUpperCase()} failed: ${String(e)}`);
      }
      return;
    }
    let quality = format === 'png' ? 1 : 0.92;
    if (format === 'jpeg' && typeof window !== 'undefined') {
      const raw = window.prompt('JPEG quality 1–100', '92');
      if (raw == null) {
        run().setStatusMessage('Export JPEG cancelled');
        return;
      }
      const q = Number.parseFloat(raw);
      if (Number.isFinite(q)) {
        quality = Math.max(0.01, Math.min(1, q / 100));
      }
    }
    const blob = await exportRgbaViaCanvas(
      d.width,
      d.height,
      rgba,
      format,
      quality,
    );
    if (!blob) {
      run().setStatusMessage(`Export ${format.toUpperCase()} failed (canvas)`);
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}.${format === 'jpeg' ? 'jpg' : format}`;
    a.click();
    URL.revokeObjectURL(url);
    run().setStatusMessage(
      `Exported ${format.toUpperCase()} ${d.width}×${d.height}` +
        (format === 'jpeg' ? ` · q${Math.round(quality * 100)}` : ''),
    );
  }

  registerFileCommands({
    save: () => {
      void runCommand(asCommandId('file.exportPsy'));
    },
    saveAs: () => {
      void runCommand(asCommandId('file.exportPsy'));
    },
    saveACopy: () => {
      void runCommand(asCommandId('file.exportPsy'));
    },
    revert: () => {
      void runCommand(asCommandId('file.journalRecover'));
    },
    close: () => {
      try {
        void import('../../history/crashJournal.js').then(
          ({ journalClose, loadJournal }) => {
            journalClose(loadJournal(), run().document.revision);
          },
        );
      } catch {
        /* */
      }
      try {
        void import('../../panels/actions/actionsSession.js').then(
          ({ isActionsRecording, recordActionStep }) => {
            if (isActionsRecording()) {
              recordActionStep('closeDocument', 'Close Document', {});
            }
          },
        );
      } catch {
        /* optional */
      }
      run().closeActiveDocument();
    },
    exportAs: () => {
      void exportFlattened('png');
    },
    quickExport: () => {
      void exportFlattened('png');
    },
  });

  // **P3-30 / P6-11** explicit export formats
  // Script seed maps only exportPng / exportJpeg / exportTiff (P6-01 recordability).
  const exportScriptCmd: Record<string, string> = {
    png: 'exportPng',
    jpeg: 'exportJpeg',
    tiff: 'exportTiff',
    tiffRgba: 'exportTiff',
  };
  for (const [id, label, fmt] of [
    ['file.exportPng', 'Export as PNG…', 'png'],
    ['file.exportJpeg', 'Export as JPEG…', 'jpeg'],
    ['file.exportWebp', 'Export as WebP…', 'webp'],
    ['file.exportGif', 'Export as GIF…', 'gif'],
    ['file.exportTiff', 'Export as TIFF…', 'tiff'],
    ['file.exportTiffRgba', 'Export as TIFF (RGBA)…', 'tiffRgba'],
    ['file.exportBmp', 'Export as BMP…', 'bmp'],
    ['file.exportTga', 'Export as TGA…', 'tga'],
    ['file.exportIco', 'Export as ICO…', 'ico'],
    ['file.exportHdr', 'Export as HDR…', 'hdr'],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(id),
        label,
        menuPath: ['File', 'Export'],
        accelerator: null,
        isEnabled: () => isCorePaintAvailable() && run().document.width > 0,
        run: async () => {
          await exportFlattened(fmt);
          const scriptId = exportScriptCmd[fmt];
          if (!scriptId) return;
          try {
            const { isActionsRecording, recordActionStep } = await import(
              '../../panels/actions/actionsSession.js'
            );
            if (isActionsRecording()) {
              recordActionStep(scriptId, `Export ${fmt.toUpperCase()}`, {
                format: fmt,
              });
            }
          } catch {
            /* optional */
          }
        },
      });
    } catch {
      /* already */
    }
  }

  // **P6-12** SVG export (shape pathD / parametric → path geometry; no resvg).
  try {
    registerCommand({
      id: asCommandId('file.exportSvg'),
      label: 'Export as SVG…',
      menuPath: ['File', 'Export'],
      accelerator: null,
      isEnabled: () => run().document.width > 0,
      run: async () => {
        const d = run().document;
        const { exportSvgDocument, shapeMetaToPathD } = await import(
          '../../file/svgImport.js'
        );
        const { downloadBytes, baseName } = await import('../../export/rasterExport.js');
        const pathDs: string[] = [];
        for (const id of Object.keys(d.layers)) {
          const L = d.layers[id];
          if (!L || L.kind !== 'shape' || !L.shapeMeta) continue;
          const pd = shapeMetaToPathD(L.shapeMeta);
          if (pd) pathDs.push(pd);
        }
        if (pathDs.length === 0) {
          // Fallback: document bounds as a rect so export is never empty silence.
          pathDs.push(
            `M 0 0 L ${d.width} 0 L ${d.width} ${d.height} L 0 ${d.height} Z`,
          );
        }
        const svg = exportSvgDocument(d.width, d.height, pathDs);
        const bytes = new TextEncoder().encode(svg);
        downloadBytes(bytes, `${baseName(d.title)}.svg`, 'image/svg+xml');
        run().setStatusMessage(
          `Exported SVG ${d.width}×${d.height} (${pathDs.length} path(s))`,
        );
      },
    });
  } catch {
    /* already */
  }

  // **P4-01 / P2-32 / P2-35** Multi-layer Export PSD + groups + preserve bag.
  const runExportPsd = async (): Promise<void> => {
    const d = run().document;
    if (d.width < 1 || d.height < 1) {
      run().setStatusMessage('Export PSD: empty document');
      return;
    }
    const {
      coreLayerRgba,
      coreLayerMask,
      coreLayerStyleJson,
      coreLayerVectorPath,
      coreWorkspaceInfo,
      coreFlattenRgbaBytes,
      coreExtraChannelList,
      coreExtraChannel,
    } = await import('../../viewport/corePaint.js');
    const {
      getSessionPreserve,
      getSessionPreserveCount,
      remapPreserveToExportLayers,
      remapPreserveToLayer0,
    } = await import('../../preserve/sessionPreserve.js');
    const {
      writeModelledPsd,
      encodeVmskPolyline,
      buildCompsPairingFromSession,
      buildArtboardGroupMarkers,
      nestLayersIntoArtboardGroups,
    } = await import('@psyclone/psd-ts');
    const { baseName, downloadBytes } = await import('../../export/rasterExport.js');
    const { flattenMirrorToPsdWriteOrder } = await import(
      '../../export/psdWriteOrder.js'
    );

    type WriteLayer = {
      name: string;
      top: number;
      left: number;
      bottom: number;
      right: number;
      opacity: number;
      blendMode: string;
      visible: boolean;
      clipping: boolean;
      rgba: Uint8Array | null;
      kind: 'pixel' | 'group';
      sectionDivider?: 1 | 2 | 3;
      mask?: {
        top: number;
        left: number;
        bottom: number;
        right: number;
        defaultColor: number;
        a8: Uint8Array;
        density?: number;
        feather?: number;
      } | null;
      extraTagged?: Readonly<Record<string, Uint8Array>>;
    };
    let layers: WriteLayer[] = [];
    let groupMarkers = 0;
    let maskCount = 0;
    let styleCount = 0;
    let vmskCount = 0;

    async function maskFor(mirrorId: string): Promise<WriteLayer['mask']> {
      const m = await coreLayerMask(mirrorId, true);
      if (!m || m.width < 1 || m.height < 1) return null;
      maskCount += 1;
      return {
        top: m.top,
        left: m.left,
        bottom: m.top + m.height,
        right: m.left + m.width,
        defaultColor: 255,
        a8: m.a8,
        density: m.density,
        feather: m.feather,
      };
    }

    /** Psyclone style snapshot + optional retained vector-mask `vmsk`. */
    async function layerTags(
      mirrorId: string,
    ): Promise<Record<string, Uint8Array> | undefined> {
      const tags: Record<string, Uint8Array> = {};
      const json = await coreLayerStyleJson(mirrorId);
      if (json) {
        styleCount += 1;
        tags.psyS = new TextEncoder().encode(json);
      }
      const coords = await coreLayerVectorPath(mirrorId);
      if (coords) {
        const vmsk = encodeVmskPolyline(coords);
        if (vmsk) {
          tags.vmsk = vmsk;
          vmskCount += 1;
        }
      }
      return Object.keys(tags).length > 0 ? tags : undefined;
    }

    // Parallel id list (same length as layers) for artboard membership nesting.
    const layerIds: (string | undefined)[] = [];

    // Prefer mirror tree (includes lsct groups) when present.
    const writeOrder = flattenMirrorToPsdWriteOrder(d);
    if (writeOrder.length > 0) {
      for (const entry of writeOrder) {
        if (entry.kind === 'groupMarker') {
          groupMarkers += 1;
          layers.push({
            name: entry.name,
            top: 0,
            left: 0,
            bottom: 0,
            right: 0,
            opacity: entry.opacity,
            blendMode: entry.blendMode,
            visible: entry.visible,
            clipping: false,
            rgba: null,
            kind: 'group',
            sectionDivider: entry.sectionDivider,
          });
          layerIds.push(undefined);
          continue;
        }
        const exp = await coreLayerRgba(entry.mirrorId, true);
        const empty =
          !exp || exp.width < 1 || exp.height < 1 || exp.rgba.length === 0;
        layers.push({
          name: entry.name,
          top: empty || !exp ? 0 : exp.top,
          left: empty || !exp ? 0 : exp.left,
          bottom: empty || !exp ? 0 : exp.top + exp.height,
          right: empty || !exp ? 0 : exp.left + exp.width,
          opacity: exp?.opacity ?? entry.opacity,
          blendMode: exp
            ? (exp.blendMode + '    ').slice(0, 4)
            : entry.blendMode,
          visible: exp?.visible ?? entry.visible,
          clipping: exp?.clipping ?? entry.clipping,
          rgba: empty || !exp ? null : exp.rgba,
          kind: 'pixel',
          mask: await maskFor(entry.mirrorId),
          extraTagged: await layerTags(entry.mirrorId),
        });
        layerIds.push(entry.mirrorId);
      }
    } else {
      // Flat paint-host order when mirror has no roots.
      const info = await coreWorkspaceInfo();
      for (const pid of info?.layerIds ?? []) {
        const exp = await coreLayerRgba(pid, true);
        if (!exp) continue;
        const empty = exp.width < 1 || exp.height < 1 || exp.rgba.length === 0;
        layers.push({
          name: d.layers[pid]?.name ?? `Layer ${pid.slice(0, 8)}`,
          top: empty ? 0 : exp.top,
          left: empty ? 0 : exp.left,
          bottom: empty ? 0 : exp.top + exp.height,
          right: empty ? 0 : exp.left + exp.width,
          opacity: exp.opacity,
          blendMode: (exp.blendMode + '    ').slice(0, 4),
          visible: exp.visible,
          clipping: exp.clipping,
          rgba: empty ? null : exp.rgba,
          kind: 'pixel',
          mask: await maskFor(pid),
          extraTagged: await layerTags(pid),
        });
        layerIds.push(pid);
      }
    }

    // Fallback: composite single layer when nothing available.
    if (layers.length === 0) {
      const rgba = await coreFlattenRgbaBytes(d.width, d.height);
      if (!rgba) {
        run().setStatusMessage('Export PSD: flatten failed');
        return;
      }
      const flat = new Uint8Array(rgba.length);
      flat.set(rgba);
      layers.push({
        name: 'Background',
        top: 0,
        left: 0,
        bottom: d.height,
        right: d.width,
        opacity: 255,
        blendMode: 'norm',
        visible: true,
        clipping: false,
        rgba: flat,
        kind: 'pixel',
      });
      layerIds.push(undefined);
    }

    const compositeBytes = await coreFlattenRgbaBytes(d.width, d.height);
    const composite =
      compositeBytes != null
        ? (() => {
            const c = new Uint8Array(compositeBytes.length);
            c.set(compositeBytes);
            return c;
          })()
        : null;

    // Document-level alpha/spot planes (**P3-24**).
    const extraChannels: {
      name: string;
      kind: 'alpha' | 'spot';
      a8: Uint8Array;
      solidity?: number;
      colorRgb?: readonly [number, number, number];
    }[] = [];
    const listed = await coreExtraChannelList();
    for (const entry of listed) {
      const plane = await coreExtraChannel(entry.id);
      if (!plane || plane.a8.length < 1) continue;
      extraChannels.push({
        name: plane.name || entry.name,
        kind: plane.channelKind === 'spot' ? 'spot' : 'alpha',
        a8: plane.a8,
        solidity: plane.solidity,
        colorRgb: plane.colorRgb,
      });
    }

    const names = layers.map((L) => L.name);
    const bag =
      layers.length === 1
        ? remapPreserveToLayer0(getSessionPreserve(), names[0] ?? 'Background')
        : remapPreserveToExportLayers(getSessionPreserve(), names);

    // P6-14: Layer comps — write 1065 + per-layer cmls together or neither.
    let compsNote = '';
    let artboardsNote = '';
    let extraImageResources: Uint8Array[] | undefined;
    try {
      const { getCompsForExport } = await import(
        '../../panels/comps/compsSession.js'
      );
      const hostComps = getCompsForExport();
      if (hostComps.length > 0) {
        // Prefer mirror layer ids when present on write entries.
        const ids: string[] = [];
        for (const entry of writeOrder) {
          if (entry.kind === 'pixel' && 'id' in entry && (entry as { id?: string }).id) {
            ids.push(String((entry as { id: string }).id));
          }
        }
        const order = ids.length > 0 ? ids : names;
        const pairing = buildCompsPairingFromSession(hostComps, order);
        if (pairing.pairingOk) {
          extraImageResources = [pairing.resource1065];
          // Attach shmd/cmls onto pixel layers by index order.
          let pi = 0;
          for (let i = 0; i < layers.length; i++) {
            const L = layers[i]!;
            if (L.kind !== 'pixel') continue;
            const lid = order[pi] ?? L.name;
            pi += 1;
            const shmd = pairing.cmlsByLayer.get(lid);
            if (shmd) {
              layers[i] = {
                ...L,
                extraTagged: { ...(L.extraTagged ?? {}), shmd },
              };
            }
          }
          compsNote = ` · ${hostComps.length} layer comp(s) 1065+cmls`;
        } else {
          compsNote = ' · comps skip (pairing incomplete)';
        }
      }
    } catch {
      /* optional */
    }

    // P6-15: Artboards — nest member layers into open/close groups with artb/artd.
    try {
      const { getArtboardsForExport, getMembershipForExport } = await import(
        '../../panels/artboards/artboardsSession.js'
      );
      const hostBoards = getArtboardsForExport();
      if (hostBoards.length > 0) {
        const exportBoards = hostBoards.map((b) => ({
          id: b.id,
          name: b.name,
          x: b.x,
          y: b.y,
          width: b.width,
          height: b.height,
          background: b.background,
          backgroundRgba: b.backgroundRgba,
          preventAutoNest: b.preventAutoNest,
          presetName: b.presetName,
        }));
        const markers = buildArtboardGroupMarkers(exportBoards);
        const membership = getMembershipForExport();
        // Pad layerIds if fallback Background was pushed without id.
        while (layerIds.length < layers.length) layerIds.push(undefined);
        layers = nestLayersIntoArtboardGroups(
          exportBoards,
          layers,
          layerIds,
          membership,
          markers,
        );
        groupMarkers += hostBoards.length * 2;
        let nestedCount = 0;
        for (const bid of membership.values()) {
          if (hostBoards.some((b) => b.id === bid)) nestedCount += 1;
        }
        artboardsNote = ` · ${hostBoards.length} artboard(s) artb/artd · ${nestedCount} nested layer(s)`;
      }
    } catch {
      /* optional */
    }

    const { psd, taggedByLayerIndex } = writeModelledPsd({
      width: d.width,
      height: d.height,
      layers,
      compositeRgba: composite,
      extraChannels,
      preserve: bag,
      extraImageResources,
    });
    const name = baseName(d.title);
    downloadBytes(psd, `${name}.psd`, 'image/vnd.adobe.photoshop');
    let opaqueKeys = 0;
    for (const t of Object.values(taggedByLayerIndex)) {
      opaqueKeys += Object.keys(t).length;
    }
    const pixelCount = layers.filter((L) => L.kind === 'pixel').length;
    run().setStatusMessage(
      `Exported PSD ${d.width}×${d.height} · ${pixelCount} pixel + ${groupMarkers} group + ${maskCount} mask + ${vmskCount} vmsk + ${styleCount} style · ${extraChannels.length} alpha/spot (${psd.byteLength} B)` +
        compsNote +
        artboardsNote +
        (getSessionPreserveCount() > 0
          ? ` · re-emitted ${opaqueKeys} tagged key(s) from preserve bag`
          : ' · empty preserve bag'),
    );
  };

  try {
    registerCommand({
      id: asCommandId('file.exportPsd'),
      label: 'Export as PSD…',
      menuPath: ['File', 'Export'],
      isEnabled: () => isCorePaintAvailable() && run().document.width > 0,
      run: () => runExportPsd(),
    });
  } catch {
    /* already */
  }

  // P2-35 Save As / Save a Copy share multi-layer PSD writer
  try {
    registerCommand({
      id: asCommandId('file.saveAsPsd'),
      label: 'Save As PSD…',
      menuPath: ['File'],
      accelerator: 'CmdOrCtrl+Shift+S',
      isEnabled: () => isCorePaintAvailable() && run().document.width > 0,
      run: () => runExportPsd(),
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('file.saveACopyPsd'),
      label: 'Save a Copy as PSD…',
      menuPath: ['File'],
      isEnabled: () => isCorePaintAvailable() && run().document.width > 0,
      run: () => runExportPsd(),
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('file.preserveStatus'),
      label: 'Preserve Bag Status',
      menuPath: ['File'],
      isEnabled: () => true,
      run: async () => {
        const { sessionPreserveStatusLine } = await import(
          '../../preserve/sessionPreserve.js'
        );
        run().setStatusMessage(sessionPreserveStatusLine());
      },
    });
  } catch {
    /* already */
  }

  // **P3-23** Assign / Convert Profile
  function assignDocProfile(space: WorkingSpace): void {
    assignProfile(space);
    const d = run().document;
    run().setDocument({ ...d, colorSpace: space, revision: d.revision + 1 });
    run().setStatusMessage(profileStatusLine());
  }

  for (const [id, label, space] of [
    ['image.assignProfileSrgb', 'Assign Profile: sRGB', 'srgb'],
    ['image.assignProfileAdobe', 'Assign Profile: Adobe RGB', 'adobeRgb'],
    ['image.assignProfileP3', 'Assign Profile: Display P3', 'displayP3'],
    ['image.assignUntagged', 'Assign Profile: Untagged RGB', 'untagged'],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(id),
        label,
        menuPath: ['Edit', 'Assign Profile'],
        isEnabled: () => true,
        run: () => {
          assignDocProfile(space);
        },
      });
    } catch {
      /* already */
    }
  }

  for (const [id, label, space] of [
    ['image.convertToSrgb', 'Convert to Profile: sRGB', 'srgb'],
    ['image.convertToAdobe', 'Convert to Profile: Adobe RGB', 'adobeRgb'],
    ['image.convertToP3', 'Convert to Profile: Display P3', 'displayP3'],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(id),
        label,
        menuPath: ['Edit', 'Convert to Profile'],
        isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
        run: async () => {
          await convertActiveLayerProfile(space);
        },
      });
    } catch {
      /* already */
    }
  }

  // **P3-30** Define Pattern (+ optional pixel tile cache, not in React state)
  try {
    registerCommand({
      id: asCommandId('edit.definePattern'),
      label: 'Define Pattern…',
      menuPath: ['Edit'],
      isEnabled: () => isCorePaintAvailable() && run().document.width > 0,
      run: async () => {
        const {
          definePattern,
          nextPatternName,
          patternCount,
          MAX_PATTERN_EDGE,
          hasPatternPixels,
        } = await import('../../patterns/patternStore.js');
        const { coreLayerRgba, coreFlattenRgbaBytes } = await import(
          '../../viewport/corePaint.js'
        );
        const d = run().document;
        const sel = run().selection;
        const name = nextPatternName();
        let w = Math.max(1, sel?.width ?? Math.min(d.width, MAX_PATTERN_EDGE));
        let h = Math.max(1, sel?.height ?? Math.min(d.height, MAX_PATTERN_EDGE));
        w = Math.min(w, MAX_PATTERN_EDGE);
        h = Math.min(h, MAX_PATTERN_EDGE);
        let rgba: Uint8Array | null = null;
        // Prefer active layer tight content; fall back to composite crop of selection.
        if (d.activeLayerId) {
          const exp = await coreLayerRgba(d.activeLayerId, true);
          if (exp && exp.width > 0 && exp.height > 0) {
            w = Math.min(exp.width, MAX_PATTERN_EDGE);
            h = Math.min(exp.height, MAX_PATTERN_EDGE);
            // Subsample if oversized.
            if (exp.width === w && exp.height === h) {
              rgba = exp.rgba;
            } else {
              const tile = new Uint8Array(w * h * 4);
              for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                  const sx = Math.floor((x / w) * exp.width);
                  const sy = Math.floor((y / h) * exp.height);
                  const si = (sy * exp.width + sx) * 4;
                  const di = (y * w + x) * 4;
                  tile[di] = exp.rgba[si]!;
                  tile[di + 1] = exp.rgba[si + 1]!;
                  tile[di + 2] = exp.rgba[si + 2]!;
                  tile[di + 3] = exp.rgba[si + 3]!;
                }
              }
              rgba = tile;
            }
          }
        }
        if (!rgba) {
          const flat = await coreFlattenRgbaBytes(d.width, d.height);
          if (flat) {
            const sx0 = sel?.x ?? 0;
            const sy0 = sel?.y ?? 0;
            const tile = new Uint8Array(w * h * 4);
            for (let y = 0; y < h; y++) {
              for (let x = 0; x < w; x++) {
                const sx = Math.min(d.width - 1, sx0 + x);
                const sy = Math.min(d.height - 1, sy0 + y);
                const si = (sy * d.width + sx) * 4;
                const di = (y * w + x) * 4;
                tile[di] = flat[si]!;
                tile[di + 1] = flat[si + 1]!;
                tile[di + 2] = flat[si + 2]!;
                tile[di + 3] = flat[si + 3]!;
              }
            }
            rgba = tile;
          }
        }
        const p = definePattern(
          {
            name,
            width: w,
            height: h,
            sourceRef: d.activeLayerId ?? 'document',
          },
          rgba,
        );
        run().setStatusMessage(
          `Defined “${p.name}” ${p.width}×${p.height} · ${patternCount()} pattern(s)` +
            (hasPatternPixels(p.id) ? ' · pixel tile cached' : ' · structure only'),
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.fillPattern'),
      label: 'Fill with Last Pattern…',
      menuPath: ['Edit', 'Fill'],
      isEnabled: () => isCorePaintAvailable() && !!run().document.activeLayerId,
      run: async () => {
        const {
          listPatterns,
          getPatternPixels,
          resolveFillPatternId,
        } = await import('../../patterns/patternStore.js');
        const {
          coreDefinePaintPattern,
          coreFillPaintPattern,
          coreLoadLayerPixels,
        } = await import('../../viewport/corePaint.js');
        const patId = resolveFillPatternId();
        const list = listPatterns();
        const last = patId
          ? list.find((p) => p.id === patId) ?? list[list.length - 1]
          : list[list.length - 1];
        if (!last || !patId) {
          run().setStatusMessage(
            'Fill Pattern: define a pattern with pixels first (Edit ▸ Define Pattern)',
          );
          return;
        }
        const d = run().document;
        const id = d.activeLayerId;
        if (!id) return;
        const sel = run().selection;
        const x = sel?.x ?? 0;
        const y = sel?.y ?? 0;
        const w = Math.max(1, sel?.width ?? d.width);
        const h = Math.max(1, sel?.height ?? d.height);
        // Prefer paint-host pattern table (survives for Fade); fall back to client tile.
        const px = getPatternPixels(last.id);
        let ok = false;
        if (px) {
          await coreDefinePaintPattern(
            last.id,
            last.name,
            last.width,
            last.height,
            px,
          );
          ok = await coreFillPaintPattern(id, last.id, x, y, w, h, {
            define: {
              name: last.name,
              tileWidth: last.width,
              tileHeight: last.height,
              rgba: px,
            },
          });
        }
        if (!ok && px) {
          const { fillRectWithPattern } = await import(
            '../../patterns/patternStore.js'
          );
          const buf = new Uint8ClampedArray(w * h * 4);
          if (fillRectWithPattern(buf, w, h, last.id)) {
            ok = await coreLoadLayerPixels(id, x, y, w, h, buf, {
              sourceOver: true,
            });
          }
        }
        presentCore(d.width, d.height);
        run().setStatusMessage(
          ok
            ? `Filled ${w}×${h} with “${last.name}”`
            : 'Fill Pattern failed',
        );
      },
    });
  } catch {
    /* already */
  }

  for (const [amt, label, accel] of [
    [25, 'Fade 25%…', null as string | null],
    [50, 'Fade…', 'CmdOrCtrl+Shift+F' as string | null],
    [75, 'Fade 75%…', null as string | null],
  ] as const) {
    try {
      registerCommand({
        id: asCommandId(`edit.fade${amt}`),
        label,
        menuPath: ['Edit'],
        accelerator: accel,
        isEnabled: () => isCorePaintAvailable(),
        run: async () => {
          const { coreFadeLastOp } = await import('../../viewport/corePaint.js');
          const ok = await coreFadeLastOp(amt);
          presentCore(run().document.width, run().document.height);
          run().setStatusMessage(
            ok
              ? `Fade ${amt}% (pre-filter ↔ post-filter)`
              : 'Fade: no prior filter/fill',
          );
        },
      });
    } catch {
      /* already */
    }
  }

  try {
    registerCommand({
      id: asCommandId('edit.fadeCustom'),
      label: 'Fade Amount…',
      menuPath: ['Edit'],
      accelerator: null,
      isEnabled: () => isCorePaintAvailable(),
      run: async () => {
        const { parseFadeAmount } = await import('../../tools/type/fadeAmount.js');
        const raw =
          typeof window !== 'undefined'
            ? window.prompt('Fade amount 0–100% (0 = full undo of last op)', '40')
            : null;
        if (raw == null) {
          run().setStatusMessage('Fade cancelled');
          return;
        }
        const amt = parseFadeAmount(raw);
        if (amt == null) {
          run().setStatusMessage('Fade: invalid amount');
          return;
        }
        const { coreFadeLastOp } = await import('../../viewport/corePaint.js');
        const ok = await coreFadeLastOp(amt);
        presentCore(run().document.width, run().document.height);
        run().setStatusMessage(
          ok
            ? `Fade ${amt}% (pre-filter ↔ post-filter)`
            : 'Fade: no prior filter/fill',
        );
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.deleteLastPattern'),
      label: 'Delete Last Pattern',
      menuPath: ['Edit'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const { listPatterns, deletePattern } = await import(
          '../../patterns/patternStore.js'
        );
        const list = listPatterns();
        const last = list[list.length - 1];
        if (!last) {
          run().setStatusMessage('No patterns defined');
          return;
        }
        deletePattern(last.id);
        run().setStatusMessage(`Deleted pattern “${last.name}”`);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('edit.listPatterns'),
      label: 'List Patterns',
      menuPath: ['Edit'],
      accelerator: null,
      isEnabled: () => true,
      run: async () => {
        const { listPatterns } = await import('../../patterns/patternStore.js');
        const list = listPatterns();
        if (list.length === 0) {
          run().setStatusMessage('Patterns: (none)');
          return;
        }
        const summary = list
          .map((p) => `${p.name} ${p.width}×${p.height}`)
          .join(' · ');
        run().setStatusMessage(`Patterns (${list.length}): ${summary}`);
      },
    });
  } catch {
    /* already */
  }

  async function convertActiveLayerProfile(
    to: 'srgb' | 'adobeRgb' | 'displayP3',
  ): Promise<void> {
    const d = run().document;
    const fromRaw = (d.colorSpace as string | undefined) ?? getDocumentProfile().space;
    const from: WorkingSpace =
      fromRaw === 'adobeRgb' || fromRaw === 'displayP3' || fromRaw === 'untagged'
        ? fromRaw
        : 'srgb';
    const targets = Object.values(d.layers).filter(
      (L) =>
        (L.kind === 'pixel' ||
          L.kind === 'type' ||
          L.kind === 'shape' ||
          L.kind === 'smartObject') &&
        L.visible,
    );
    if (targets.length === 0) {
      run().setStatusMessage('Convert Profile: no visible pixel layers');
      return;
    }
    // Multi-layer: solo each layer, flatten, convert, reload (**P3-23** adversarial).
    // Visibility restored after each pass. Not ΔE-certified (matrix approx).
    const { coreSetLayerVisible } = await import('../../viewport/corePaint.js');
    const visSnap = Object.fromEntries(
      Object.values(d.layers).map((L) => [L.id, L.visible] as const),
    );
    let converted = 0;
    let lastMsg = '';
    for (const layer of targets) {
      // Hide all paint layers, show only target.
      for (const L of Object.values(d.layers)) {
        if (
          L.kind === 'pixel' ||
          L.kind === 'type' ||
          L.kind === 'shape' ||
          L.kind === 'smartObject'
        ) {
          await coreSetLayerVisible(L.id, L.id === layer.id);
        }
      }
      const rgba = await coreFlattenRgbaBytes(d.width, d.height);
      if (!rgba) continue;
      const copy = new Uint8ClampedArray(rgba);
      const result = convertRgba8Profile(copy, from, to);
      lastMsg = result.message;
      if (result.transformed) {
        // Clear then load converted composite as that layer (solo → equals layer pixels).
        const b = await coreLayerContentBounds(layer.id);
        if (b && b.width > 0) {
          await coreClearLayerRect(layer.id, b.x, b.y, b.width, b.height);
        }
        await coreLoadLayerPixels(layer.id, 0, 0, d.width, d.height, copy);
        converted += 1;
      }
    }
    // Restore visibility
    for (const [id, vis] of Object.entries(visSnap)) {
      await coreSetLayerVisible(id, vis);
    }
    noteConvert(
      to,
      converted > 0,
      converted > 0
        ? `Convert ${from}→${to}: ${converted}/${targets.length} layer(s) matrix-converted · ${lastMsg}`
        : lastMsg || `Convert to ${to}: tagged (no pixel change)`,
    );
    presentCore(d.width, d.height);
    run().markDirty();
    run().setDocument({
      ...run().document,
      colorSpace: to,
      revision: run().document.revision + 1,
    });
    try {
      const { isActionsRecording, recordActionStep } = await import(
        '../../panels/actions/actionsSession.js'
      );
      if (isActionsRecording()) {
        recordActionStep('convertProfile', `Convert Profile ${from}→${to}`, {
          profileId: to,
          from,
        });
      }
    } catch {
      /* optional */
    }
    run().setStatusMessage(profileStatusLine());
  }

  try {
    registerCommand({
      id: asCommandId('type.reedit'),
      label: 'Edit Type Layer…',
      menuPath: ['Type'],
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        const L = run().document.layers[id];
        return L?.kind === 'type' && !!L.typeMeta;
      },
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const { beginTypeReedit } = await import('../../viewport/useTypeTool.js');
        await beginTypeReedit(id);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('layer.reeditShape'),
      label: 'Edit Shape Layer…',
      menuPath: ['Layer'],
      isEnabled: () => {
        const id = run().document.activeLayerId;
        if (!id) return false;
        const L = run().document.layers[id];
        return L?.kind === 'shape' && !!L.shapeMeta;
      },
      run: async () => {
        const id = run().document.activeLayerId;
        if (!id) return;
        const { beginShapeReedit } = await import('../../viewport/useShapeTool.js');
        await beginShapeReedit(id);
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('file.recoveryScan'),
      label: 'Scan Crash Journals…',
      menuPath: ['File'],
      isEnabled: () => true,
      run: async () => {
        const {
          hasElectronJournalBridge,
          journalNeedsRecovery,
          loadJournal,
          scanElectronRecovery,
        } = await import('../../history/crashJournal.js');
        const local = loadJournal();
        const localDirty = journalNeedsRecovery(local);
        if (hasElectronJournalBridge()) {
          const r = await scanElectronRecovery();
          run().setStatusMessage(
            `Recovery scan: Electron ${r.needsRecovery} dirty · localStorage ${localDirty ? 'dirty' : 'clean'}` +
              (r.candidates[0] ? ` · e.g. ${r.candidates[0].documentId}` : ''),
          );
        } else {
          run().setStatusMessage(
            `Recovery scan: web shell · localStorage ${localDirty ? 'dirty' : 'clean'} (no Electron journal bridge)`,
          );
        }
      },
    });
  } catch {
    /* already */
  }

  try {
    registerCommand({
      id: asCommandId('type.ensureFontFace'),
      label: 'Load Host Font Face (metrics)',
      menuPath: ['Type'],
      isEnabled: () => true,
      run: async () => {
        const { typeToolSettings } = await import('../../viewport/useTypeTool.js');
        const { ensureHostFontRegistered, canLoadHostFontData } = await import(
          '@psyclone/platform'
        );
        if (!canLoadHostFontData()) {
          run().setStatusMessage(
            'Host font faces unavailable (no Local Font Access) — canvas system fonts only',
          );
          return;
        }
        const css = await ensureHostFontRegistered(typeToolSettings.family);
        const { resolveAdvances } = await import('../../tools/type/textLayout.js');
        const sample = typeToolSettings.sample || 'Psyclone';
        const m = await resolveAdvances(
          sample,
          typeToolSettings.family,
          typeToolSettings.sizePx,
        );
        run().setStatusMessage(
          css
            ? `Font face “${typeToolSettings.family}” registered · advances ${m.source} · sample w≈${m.advances.reduce((a, b) => a + b, 0).toFixed(1)}px`
            : `Font face load failed for “${typeToolSettings.family}” · using stub advances`,
        );
      },
    });
  } catch {
    /* already */
  }
}