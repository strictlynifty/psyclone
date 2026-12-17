/**
 * Type tool — **P3-17** modal place + edit (point type MVP).
 *
 * Click canvas → modal session with live caret preview (basemap + overlay).
 * Type characters; Enter = newline; Ctrl+Enter / Esc cancel; Backspace edits.
 * Commit stamps host-face-aware canvas raster onto a paint layer (LoadLayerPixels).
 * Prefers Local Font Access face registration so measureText/fillText match OS
 * metrics (**P3-16**); falls back to CSS family stack. Core rustybuzz owns
 * offline shaping when a font blob is supplied — canvas bake is the interactive path.
 */

import { useEffect, useRef } from 'react';

import { typePreviewFontStack } from '@psyclone/platform';
import { useSessionStore } from '@psyclone/ui-state';

import {
  beginType,
  cancelModal,
  commitModal,
  finishModal,
  idleModal,
  type ModalSession,
} from '../modal/ModalSession.js';
import {
  coreClearLayerRect,
  coreEnsureLayer,
  coreFlattenToCanvas,
  coreLayerContentBounds,
  coreLoadLayerPixels,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';

import {
  safeWarpRgba,
  typeMaskSelectionFromRaster,
  type WarpStyle,
} from '../tools/type/textWarp.js';
import { applySoftTypeMaskFromRaster } from '../tools/type/typeMaskSelect.js';
import {
  wrapTextByWidthFn,
  wrapTextWithAdvances,
} from '../tools/type/textLayout.js';
import {
  applyAntiAliasRgba,
  type AntiAliasMethod,
} from '../tools/type/typeConvert.js';
import {
  applyTypeToolIdToSettings,
  isTypeToolId,
} from '../tools/typeToolIds.js';
import {
  coerceRunsForText,
  primaryRunStyle,
} from '../tools/type/typeStyleRuns.js';

/**
 * Justify a single line by distributing extra width across word gaps
 * (`06` §4.12 greedy justify). Pure helper — unit-tested.
 */
export function justifiedWordPositions(
  words: readonly string[],
  wordWidths: readonly number[],
  targetWidth: number,
  letterSpacing = 0,
): number[] {
  if (words.length === 0) return [];
  if (words.length === 1) return [0];
  const natural =
    wordWidths.reduce((a, b) => a + b, 0) + letterSpacing * (words.length - 1);
  const extra = Math.max(0, targetWidth - natural);
  const gap = letterSpacing + extra / (words.length - 1);
  const xs: number[] = [0];
  let x = 0;
  for (let i = 0; i < words.length - 1; i++) {
    x += (wordWidths[i] ?? 0) + gap;
    xs.push(x);
  }
  return xs;
}

// Re-export warp types for panels.
export type { WarpStyle };

/** Shared with Type / Character / Paragraph panels — last type settings. */
export const typeToolSettings = {
  family: 'Segoe UI',
  sizePx: 48,
  sample: 'Psyclone',
  /** When true, commit seeds text from sample if user typed nothing. */
  seedFromSample: true,
  /** Character (**P3-18** / `02` §4 Character). */
  leading: 0,
  tracking: 0,
  fauxBold: false,
  fauxItalic: false,
  allCaps: false,
  smallCaps: false,
  underline: false,
  strikethrough: false,
  /** Baseline shift in document px (positive = up). */
  baselineShift: 0,
  /** Horizontal / vertical scale percent (100 = 1:1). */
  scaleX: 100,
  scaleY: 100,
  antiAlias: 'smooth' as 'none' | 'sharp' | 'crisp' | 'strong' | 'smooth',
  /** Paragraph (**P3-18** / `02` §4 Paragraph). */
  align: 'left' as 'left' | 'center' | 'right' | 'justify',
  firstLineIndent: 0,
  leftIndent: 0,
  rightIndent: 0,
  spaceBefore: 0,
  spaceAfter: 0,
  /** Soft-hyphen / opportunity breaks only (no dictionary) — **P3-18**. */
  hyphenate: false,
  /**
   * Character fill colour (hex). When null, use session foreground
   * (`02` §4 Character · **P3-18**).
   */
  fillHex: null as string | null,
  /** Warp Text (**P3-18**). */
  warpStyle: 'none' as WarpStyle,
  warpBend: 50,
  /** Horizontal / vertical distortion (−100…100), PS Warp subset. */
  warpDistortH: 0,
  warpDistortV: 0,
  /** Type Mask: commit glyph alpha → selection, no new layer (**P3-18**). */
  typeMask: false,
  /**
   * Vertical type: stack characters top→bottom within each line
   * (lines still separate with horizontal advance) — **P3-18**.
   */
  vertical: false,
  /**
   * Pending multi-style runs for next commit / live edit (**P3-15**).
   * Module singleton — not React state (no pixels).
   */
  styleRuns: null as
    | readonly {
        readonly start: number;
        readonly len: number;
        readonly family: string;
        readonly sizePx: number;
        readonly bold?: boolean;
        readonly italic?: boolean;
      }[]
    | null,
};

export type RasterizedText = {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  /** Baseline of first line relative to top of buffer. */
  baseline: number;
};

function hexToRgba(hex: string): [number, number, number, number] {
  const h = hex.replace('#', '');
  if (h.length !== 6) return [0, 202, 227, 255];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

function fontCss(
  family: string,
  sizePx: number,
  opts?: { bold?: boolean; italic?: boolean },
): string {
  const w =
    opts?.bold !== undefined
      ? opts.bold
        ? '700'
        : '600'
      : typeToolSettings.fauxBold
        ? '700'
        : '600';
  const style =
    opts?.italic !== undefined
      ? opts.italic
        ? 'italic'
        : 'normal'
      : typeToolSettings.fauxItalic
        ? 'italic'
        : 'normal';
  // Multi-script CSS stack (emoji/CJK/Hangul) for host canvas preview/commit.
  // Core policy faces remain separate; this only affects browser fillText.
  return `${style} ${w} ${sizePx}px ${typePreviewFontStack(family)}`;
}

function applyTracking(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  trackingEm: number,
  sizePx: number,
): void {
  if (!trackingEm || Math.abs(trackingEm) < 0.001) {
    ctx.fillText(text, x, y);
    return;
  }
  // Tracking is 1/1000 em per unit (PS convention, simplified).
  const extra = (trackingEm / 1000) * sizePx;
  let cx = x;
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + extra;
  }
}

/** Draw a line with optional multi-style runs (UTF-16 global offsets). */
function drawStyledLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  x0: number,
  y: number,
  trackingEm: number,
  globalStart: number,
  runs: readonly {
    start: number;
    len: number;
    family: string;
    sizePx: number;
    bold?: boolean;
    italic?: boolean;
  }[],
  defaultFamily: string,
  defaultSize: number,
): void {
  const runAt = (gi: number) => {
    for (const r of runs) {
      if (gi >= r.start && gi < r.start + r.len) return r;
    }
    return {
      start: 0,
      len: 1,
      family: defaultFamily,
      sizePx: defaultSize,
    };
  };
  let cx = x0;
  let gi = globalStart;
  for (const ch of line) {
    const r = runAt(gi);
    ctx.font = fontCss(r.family, r.sizePx, { bold: r.bold, italic: r.italic });
    const extra = (trackingEm / 1000) * r.sizePx;
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + extra;
    gi += ch.length; // UTF-16 code units for surrogate pairs
  }
}

/**
 * Word-wrap a paragraph to `maxWidth` using canvas metrics (**P3-15** paragraph).
 * Explicit `\n` still force breaks. Honours `typeToolSettings.hyphenate`.
 * Exported for unit tests.
 */
export function wrapTextLines(
  text: string,
  family: string,
  sizePx: number,
  maxWidth: number,
  hyphenate = typeToolSettings.hyphenate,
): string[] {
  if (!text) return [];
  const measure = document.createElement('canvas');
  const mctx = measure.getContext('2d');
  if (!mctx || maxWidth < 8) {
    return text.split('\n');
  }
  mctx.font = fontCss(family, sizePx);
  const measureFn = (s: string): number => mctx.measureText(s).width;
  return wrapTextByWidthFn(text, maxWidth, measureFn, hyphenate);
}

/**
 * Rasterize multi-line text (\n) to a tight RGBA buffer (straight alpha).
 * When `maxWidth` is set, word-wraps paragraphs to that box width.
 * Honours Character/Paragraph settings on `typeToolSettings` (**P3-18**).
 * `cssFamily` — optional FontFace-registered name from ensureHostFontRegistered.
 */
export function rasterizeTextRgba(
  text: string,
  family: string,
  sizePx: number,
  rgba: [number, number, number, number],
  maxWidth?: number,
  cssFamily?: string | null,
  /** Optional per-codepoint advances for wrap (core rustybuzz / host). */
  wrapAdvances?: readonly number[] | null,
): RasterizedText | null {
  if (!text) return null;
  // Caps / small-caps (host bake approximation — full OT Small Caps is FreeType/Phase 4).
  let body = text;
  if (typeToolSettings.allCaps || typeToolSettings.smallCaps) {
    body = text.toUpperCase();
  }
  const measure = document.createElement('canvas');
  const mctx = measure.getContext('2d');
  if (!mctx) return null;
  const useFamily = cssFamily || family;
  const scaleX = Math.max(1, typeToolSettings.scaleX) / 100;
  const scaleY = Math.max(1, typeToolSettings.scaleY) / 100;
  // Small Caps: slightly reduced size vs full caps (honest host approximation).
  const sizeEff =
    typeToolSettings.smallCaps && !typeToolSettings.allCaps
      ? sizePx * 0.88
      : sizePx;
  const font = fontCss(useFamily, sizeEff);
  mctx.font = font;
  const leftInd = Math.max(0, typeToolSettings.leftIndent);
  const rightInd = Math.max(0, typeToolSettings.rightIndent);
  const firstInd = Math.max(0, typeToolSettings.firstLineIndent);
  const wrapW =
    maxWidth !== undefined && maxWidth > 0
      ? Math.max(8, maxWidth - leftInd - rightInd)
      : undefined;
  let lines: string[];
  if (wrapW !== undefined) {
    if (wrapAdvances && wrapAdvances.length === [...body].length) {
      lines = wrapTextWithAdvances(body, wrapAdvances, wrapW);
    } else {
      lines = wrapTextLines(body, useFamily, sizeEff, wrapW);
    }
  } else {
    lines = body.split('\n');
  }
  const lead =
    typeToolSettings.leading > 0
      ? typeToolSettings.leading
      : sizeEff * 1.25;
  const lineH = Math.ceil(lead * scaleY);
  const spaceBefore = Math.max(0, typeToolSettings.spaceBefore);
  const spaceAfter = Math.max(0, typeToolSettings.spaceAfter);
  const tracking = typeToolSettings.tracking;
  const vertical = typeToolSettings.vertical;
  const baselineShift = typeToolSettings.baselineShift;
  const measureLine = (line: string): number => {
    if (!tracking) return mctx.measureText(line || ' ').width * scaleX;
    let w = 0;
    for (const ch of line || ' ') {
      w += mctx.measureText(ch).width + (tracking / 1000) * sizeEff;
    }
    return w * scaleX;
  };
  const pad = Math.ceil(sizeEff * 0.25);
  const indent = leftInd + firstInd;
  let w: number;
  let h: number;
  let baseline0: number;
  if (vertical) {
    // Each "line" is a vertical column of characters; columns advance by lineH.
    let maxChars = 1;
    let maxCharW = sizeEff;
    for (const line of lines) {
      maxChars = Math.max(maxChars, [...(line || ' ')].length);
      for (const ch of line || ' ') {
        maxCharW = Math.max(maxCharW, mctx.measureText(ch).width);
      }
    }
    const colW = Math.ceil(maxCharW + (tracking / 1000) * sizeEff + pad);
    w = Math.max(1, colW * lines.length + pad * 2 + indent);
    h = Math.max(1, Math.ceil(lineH * maxChars) + pad * 2);
    baseline0 = pad + sizeEff;
  } else {
    let maxW = 0;
    for (const line of lines) {
      const lw = measureLine(line || ' ');
      if (lw > maxW) maxW = lw;
    }
    if (maxWidth !== undefined && maxWidth > 0) {
      maxW = Math.max(maxW, maxWidth);
    }
    maxW = Math.max(maxW, maxW + indent + rightInd);
    w = Math.max(1, Math.ceil(maxW) + pad * 2);
    // Paragraph space before/after is applied once (block spacing), not per line.
    // Extra pad for underline / baseline shift.
    const decoPad = typeToolSettings.underline ? Math.ceil(sizeEff * 0.25) : 0;
    const shiftPad = Math.ceil(Math.abs(baselineShift));
    h = Math.max(
      1,
      lineH * lines.length +
        pad * 2 +
        spaceBefore +
        spaceAfter +
        decoPad +
        shiftPad,
    );
    baseline0 = pad + sizeEff + spaceBefore + Math.max(0, -baselineShift);
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, w, h);
  ctx.font = font;
  ctx.textBaseline = 'alphabetic';
  // Anti-alias hint via imageSmoothing (CSS canvas always AA glyphs except none).
  ctx.imageSmoothingEnabled = typeToolSettings.antiAlias !== 'none';
  ctx.fillStyle = `rgba(${rgba[0]},${rgba[1]},${rgba[2]},${rgba[3]! / 255})`;
  ctx.strokeStyle = ctx.fillStyle;
  const align = typeToolSettings.align;
  const drawDecor = (x0: number, yBase: number, lineW: number): void => {
    if (typeToolSettings.underline) {
      const uy = yBase + Math.max(1, sizeEff * 0.12);
      ctx.lineWidth = Math.max(1, sizeEff * 0.06);
      ctx.beginPath();
      ctx.moveTo(x0, uy);
      ctx.lineTo(x0 + lineW, uy);
      ctx.stroke();
    }
    if (typeToolSettings.strikethrough) {
      const sy = yBase - sizeEff * 0.35;
      ctx.lineWidth = Math.max(1, sizeEff * 0.06);
      ctx.beginPath();
      ctx.moveTo(x0, sy);
      ctx.lineTo(x0 + lineW, sy);
      ctx.stroke();
    }
  };
  if (vertical) {
    const colW = Math.floor((w - pad * 2 - indent) / Math.max(1, lines.length));
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? '';
      const chars = [...(line || ' ')];
      let colX = pad + indent + i * colW + colW * 0.5;
      if (align === 'right') {
        colX = pad + (lines.length - 1 - i) * colW + colW * 0.5;
      }
      for (let cIdx = 0; cIdx < chars.length; cIdx++) {
        const ch = chars[cIdx]!;
        const y = baseline0 + cIdx * lineH - baselineShift;
        ctx.fillText(ch, colX - mctx.measureText(ch).width * 0.5, y);
      }
    }
  } else {
    const contentW = w - pad * 2 - leftInd - rightInd;
    const styleRuns = coerceRunsForText(
      body,
      typeToolSettings.styleRuns ?? undefined,
      useFamily,
      sizeEff,
    );
    const multi = styleRuns.length > 1;
    // Map line starts → UTF-16 offsets in `body` (split by \n only for offset map).
    // Word-wrap lines may not match original newlines; fall back to sequential consume.
    let globalCursor = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? '';
      const lw = measureLine(line || ' ');
      let x = pad + leftInd;
      if (i === 0) x += firstInd;
      if (align === 'center') x = pad + leftInd + (contentW - lw) / 2;
      else if (align === 'right') x = pad + leftInd + contentW - lw;
      const y = baseline0 + i * lineH - baselineShift;
      const justifyLine =
        align === 'justify' &&
        i < lines.length - 1 &&
        line.trim().length > 1 &&
        wrapW !== undefined;
      ctx.save();
      if (scaleX !== 1 || scaleY !== 1) {
        // Scale around baseline origin of this line.
        ctx.translate(x, y);
        ctx.scale(scaleX, scaleY);
        ctx.translate(-x, -y);
      }
      if (justifyLine && !multi) {
        // Real word-gap justify (`06` §4.12), not tracking bump.
        const words = line.trim().split(/\s+/);
        if (words.length > 1) {
          const letterSp = (tracking / 1000) * sizeEff;
          const widths = words.map((wd) => mctx.measureText(wd).width);
          const target =
            contentW / Math.max(0.01, scaleX) - (i === 0 ? firstInd : 0);
          const xs = justifiedWordPositions(words, widths, target, letterSp);
          const baseX = pad + leftInd + (i === 0 ? firstInd : 0);
          for (let wi = 0; wi < words.length; wi++) {
            ctx.fillText(words[wi]!, baseX + (xs[wi] ?? 0), y);
          }
          ctx.restore();
          drawDecor(baseX * scaleX + x * (1 - scaleX), y, lw);
          continue;
        }
      }
      if (multi) {
        // Align globalCursor to first occurrence of line in remaining body.
        const rest = body.slice(globalCursor);
        const at = rest.indexOf(line);
        const g0 = at >= 0 ? globalCursor + at : globalCursor;
        drawStyledLine(ctx, line, x, y, tracking, g0, styleRuns, useFamily, sizeEff);
        globalCursor = g0 + line.length;
      } else {
        applyTracking(ctx, line, x, y, tracking, sizeEff);
      }
      ctx.restore();
      drawDecor(x, y, lw);
    }
  }
  const img = ctx.getImageData(0, 0, w, h);
  let width = w;
  let height = h;
  let pixels: Uint8ClampedArray = img.data;
  // Warp Text (**P3-18**) — mesh remap after glyph rasterization.
  if (
    (typeToolSettings.warpStyle !== 'none' && typeToolSettings.warpBend !== 0) ||
    typeToolSettings.warpDistortH !== 0 ||
    typeToolSettings.warpDistortV !== 0
  ) {
    const warped = safeWarpRgba(
      pixels,
      width,
      height,
      typeToolSettings.warpStyle,
      typeToolSettings.warpBend,
      typeToolSettings.warpDistortH,
      typeToolSettings.warpDistortV,
    );
    width = warped.width;
    height = warped.height;
    pixels = warped.pixels;
  }
  // Character anti-alias methods (**P3-18**) — distinct kernels after bake.
  const aa = typeToolSettings.antiAlias as AntiAliasMethod;
  if (aa !== 'none') {
    applyAntiAliasRgba(pixels, width, height, aa);
  }
  return { width, height, pixels, baseline: baseline0 };
}

/** Source-over composite `src` onto transparent dest (straight alpha). */
export function cropRgba(
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  maxW: number,
  maxH: number,
): { width: number; height: number; pixels: Uint8ClampedArray } {
  const tw = Math.min(sw, maxW);
  const th = Math.min(sh, maxH);
  if (tw === sw && th === sh) return { width: sw, height: sh, pixels: src };
  const cropped = new Uint8ClampedArray(tw * th * 4);
  for (let row = 0; row < th; row++) {
    for (let col = 0; col < tw; col++) {
      const si = (row * sw + col) * 4;
      const di = (row * tw + col) * 4;
      cropped[di] = src[si]!;
      cropped[di + 1] = src[si + 1]!;
      cropped[di + 2] = src[si + 2]!;
      cropped[di + 3] = src[si + 3]!;
    }
  }
  return { width: tw, height: th, pixels: cropped };
}

type Session = {
  /** Document-space click — first baseline origin. */
  originX: number;
  originY: number;
  text: string;
  /** Caret index (UTF-16 code units — matches JS string). */
  caret: number;
  /** Selection anchor; when ≠ caret a range is selected. */
  anchor: number;
  /** IME composition buffer (empty when not composing). */
  composing: string;
  /** Paragraph box width in doc px (undefined = point type). */
  boxW?: number;
  /** Paragraph box height (visual only for clip; wrap uses boxW). */
  boxH?: number;
  /**
   * When set, commit replaces this live type layer (clears old tiles first)
   * instead of addLayer. **P3-17 re-edit**.
   */
  editLayerId?: string;
};

/** Pending re-edit seed consumed when Type tool mounts. */
let pendingReedit: Session | null = null;

/**
 * Host FontFace CSS family for live type preview (**P3-16**).
 * Set after `ensureHostFontRegistered` + `document.fonts.ready`.
 */
let previewCssFamily: string | null = null;

/** Cached per-codepoint advances for paragraph preview wrap (**P3-15**). */
let previewWrapAdvances: number[] | null = null;
let previewWrapKey = '';
let previewWrapGen = 0;

/** Test/export: current preview face (host CSS name or null). */
export function getTypePreviewCssFamily(): string | null {
  return previewCssFamily;
}

/** Pure seed builder for re-edit (unit-tested). */
export function typeReeditSessionFromMeta(
  layerId: string,
  meta: {
    text: string;
    family: string;
    sizePx: number;
    boxW?: number;
    boxH?: number;
    originX: number;
    originY: number;
    styleRuns?: readonly {
      readonly start: number;
      readonly len: number;
      readonly family: string;
      readonly sizePx: number;
      readonly bold?: boolean;
      readonly italic?: boolean;
    }[];
    leading?: number;
    tracking?: number;
    align?: 'left' | 'center' | 'right' | 'justify';
    firstLineIndent?: number;
    leftIndent?: number;
    rightIndent?: number;
    spaceBefore?: number;
    spaceAfter?: number;
    antiAlias?: 'none' | 'sharp' | 'crisp' | 'strong' | 'smooth';
    allCaps?: boolean;
    smallCaps?: boolean;
    underline?: boolean;
    strikethrough?: boolean;
    baselineShift?: number;
    scaleX?: number;
    scaleY?: number;
    fauxBold?: boolean;
    fauxItalic?: boolean;
    vertical?: boolean;
    warpStyle?: string;
    warpBend?: number;
    warpDistortH?: number;
    warpDistortV?: number;
    fillHex?: string;
  },
): Session {
  // Seed pending multi-style runs for Character panel apply-to-range.
  if (meta.styleRuns && meta.styleRuns.length > 0) {
    typeToolSettings.styleRuns = meta.styleRuns.map((r) => ({ ...r }));
  } else {
    typeToolSettings.styleRuns = [
      {
        start: 0,
        len: meta.text.length,
        family: meta.family,
        sizePx: meta.sizePx,
      },
    ];
  }
  typeToolSettings.family = meta.family;
  typeToolSettings.sizePx = meta.sizePx;
  // Restore full chrome so re-edit matches committed look (**P3-17/18**).
  if (meta.leading !== undefined) typeToolSettings.leading = meta.leading;
  if (meta.tracking !== undefined) typeToolSettings.tracking = meta.tracking;
  if (meta.align !== undefined) typeToolSettings.align = meta.align;
  if (meta.firstLineIndent !== undefined) {
    typeToolSettings.firstLineIndent = meta.firstLineIndent;
  }
  if (meta.leftIndent !== undefined) typeToolSettings.leftIndent = meta.leftIndent;
  if (meta.rightIndent !== undefined) {
    typeToolSettings.rightIndent = meta.rightIndent;
  }
  if (meta.spaceBefore !== undefined) {
    typeToolSettings.spaceBefore = meta.spaceBefore;
  }
  if (meta.spaceAfter !== undefined) {
    typeToolSettings.spaceAfter = meta.spaceAfter;
  }
  if (meta.antiAlias !== undefined) typeToolSettings.antiAlias = meta.antiAlias;
  if (meta.allCaps !== undefined) typeToolSettings.allCaps = meta.allCaps;
  if (meta.smallCaps !== undefined) typeToolSettings.smallCaps = meta.smallCaps;
  if (meta.underline !== undefined) typeToolSettings.underline = meta.underline;
  if (meta.strikethrough !== undefined) {
    typeToolSettings.strikethrough = meta.strikethrough;
  }
  if (meta.baselineShift !== undefined) {
    typeToolSettings.baselineShift = meta.baselineShift;
  }
  if (meta.scaleX !== undefined) typeToolSettings.scaleX = meta.scaleX;
  if (meta.scaleY !== undefined) typeToolSettings.scaleY = meta.scaleY;
  if (meta.fauxBold !== undefined) typeToolSettings.fauxBold = meta.fauxBold;
  if (meta.fauxItalic !== undefined) typeToolSettings.fauxItalic = meta.fauxItalic;
  if (meta.vertical !== undefined) typeToolSettings.vertical = meta.vertical;
  if (meta.warpStyle !== undefined && meta.warpStyle) {
    typeToolSettings.warpStyle = meta.warpStyle as WarpStyle;
  }
  if (meta.warpBend !== undefined) typeToolSettings.warpBend = meta.warpBend;
  if (meta.warpDistortH !== undefined) {
    typeToolSettings.warpDistortH = meta.warpDistortH;
  }
  if (meta.warpDistortV !== undefined) {
    typeToolSettings.warpDistortV = meta.warpDistortV;
  }
  if (meta.fillHex !== undefined) {
    typeToolSettings.fillHex = meta.fillHex ?? null;
  }
  return {
    originX: meta.originX,
    originY: meta.originY,
    text: meta.text,
    caret: meta.text.length,
    anchor: meta.text.length,
    composing: '',
    boxW: meta.boxW,
    boxH: meta.boxH,
    editLayerId: layerId,
  };
}

/**
 * Begin re-edit of a live type layer from `typeMeta` (**P3-15/17**).
 * Switches to Type tool; next mount seeds the modal session.
 */
export async function beginTypeReedit(layerId: string): Promise<boolean> {
  const d = useSessionStore.getState().document;
  const L = d.layers[layerId];
  if (!L || L.kind !== 'type' || !L.typeMeta) {
    useSessionStore
      .getState()
      .setStatusMessage('Type re-edit: need a live type layer (kind=type + meta)');
    return false;
  }
  const meta = L.typeMeta;
  // Clear previous baked glyphs so replace does not double-draw.
  if (isCorePaintAvailable()) {
    const bounds = await coreLayerContentBounds(layerId);
    if (bounds && bounds.width > 0 && bounds.height > 0) {
      await coreClearLayerRect(layerId, bounds.x, bounds.y, bounds.width, bounds.height);
    } else {
      // Fallback: clear estimated box using core/host advances when available (**P3-15**).
      let w = Math.max(8, meta.boxW ?? meta.text.length * meta.sizePx * 0.6);
      let h = Math.max(8, meta.boxH ?? meta.sizePx * 1.5);
      try {
        const { estimateTypeBoxResolved } = await import(
          '../tools/type/textLayout.js'
        );
        const est = await estimateTypeBoxResolved(
          meta.text,
          meta.family,
          meta.sizePx,
          meta.boxW,
        );
        w = Math.max(w, est.width);
        h = Math.max(h, est.height);
      } catch {
        /* */
      }
      await coreClearLayerRect(
        layerId,
        Math.max(0, Math.floor(meta.originX - 4)),
        Math.max(0, Math.floor(meta.originY - meta.sizePx)),
        Math.ceil(w + 8),
        Math.ceil(h + 8),
      );
    }
  }
  typeToolSettings.family = meta.family;
  typeToolSettings.sizePx = meta.sizePx;
  typeToolSettings.sample = meta.text.split('\n')[0] || meta.text;
  pendingReedit = typeReeditSessionFromMeta(layerId, meta);
  useSessionStore.getState().setActiveLayer(layerId);
  useSessionStore.getState().setActiveTool('type');
  useSessionStore
    .getState()
    .setStatusMessage(
      `Type re-edit “${meta.text.slice(0, 24)}” · edit · Ctrl+Enter recommit`,
    );
  // Force present after clear
  const canvas = document.querySelector<HTMLCanvasElement>(
    '[data-testid="document-canvas"]',
  );
  if (canvas) {
    const v = useSessionStore.getState().view;
    await coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY, {
      preferDirty: false,
    });
  }
  return true;
}

export function takePendingTypeReedit(): Session | null {
  const s = pendingReedit;
  pendingReedit = null;
  return s;
}

function selRange(s: Session): { start: number; end: number } {
  const start = Math.min(s.anchor, s.caret);
  const end = Math.max(s.anchor, s.caret);
  return { start, end };
}

function replaceSelection(s: Session, insert: string): Session {
  const { start, end } = selRange(s);
  const text = s.text.slice(0, start) + insert + s.text.slice(end);
  const caret = start + insert.length;
  return { ...s, text, caret, anchor: caret, composing: '' };
}

let basemap: HTMLCanvasElement | null = null;
let modal: ModalSession = idleModal();

function captureBasemap(canvas: HTMLCanvasElement): void {
  const snap = document.createElement('canvas');
  snap.width = canvas.width;
  snap.height = canvas.height;
  const ctx = snap.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(canvas, 0, 0);
  basemap = snap;
}

function restoreBasemap(canvas: HTMLCanvasElement): void {
  if (!basemap) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(basemap, 0, 0);
}

function publishTypeEditGlobals(session: Session): void {
  const g = globalThis as unknown as {
    __psyTypeEditText?: string;
    __psyTypeSelStart?: number;
    __psyTypeSelEnd?: number;
  };
  g.__psyTypeEditText = session.text;
  g.__psyTypeSelStart = Math.min(session.anchor, session.caret);
  g.__psyTypeSelEnd = Math.max(session.anchor, session.caret);
}

/**
 * Clip bake height for paragraph box overset (`06` §4.12).
 * Pure — unit-tested. Returns whether content was clipped.
 */
export function clipTypeBakeToBoxH(
  width: number,
  height: number,
  pixels: Uint8ClampedArray,
  boxH: number | undefined,
): { width: number; height: number; pixels: Uint8ClampedArray; overset: boolean } {
  if (boxH === undefined || !(boxH > 0) || height <= boxH) {
    return { width, height, pixels, overset: false };
  }
  const th = Math.max(1, Math.floor(boxH));
  const cropped = cropRgba(pixels, width, height, width, th);
  return {
    width: cropped.width,
    height: cropped.height,
    pixels: cropped.pixels,
    overset: true,
  };
}

function paintPreview(
  canvas: HTMLCanvasElement,
  docW: number,
  docH: number,
  zoom: number,
  panX: number,
  panY: number,
  session: Session,
): void {
  publishTypeEditGlobals(session);
  restoreBasemap(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const pad = 24 * dpr;
  const { scale, ox, oy } = fitDocumentScale(
    canvas.width,
    canvas.height,
    docW,
    docH,
    zoom,
    pad,
    panX,
    panY,
  );
  const size = typeToolSettings.sizePx;
  const family = previewCssFamily || typeToolSettings.family;
  const fg =
    typeToolSettings.fillHex ??
    useSessionStore.getState().foregroundHex ??
    '#00cae3';
  let displayText =
    session.composing.length > 0
      ? session.text.slice(0, session.caret) +
        session.composing +
        session.text.slice(session.caret)
      : session.text;
  if (typeToolSettings.allCaps) displayText = displayText.toUpperCase();
  const boxW = session.boxW;
  const wrapKey = `${displayText}\0${typeToolSettings.family}\0${size}\0${boxW ?? ''}`;
  // Keep async advance cache warm for wrap (same as before).
  if (boxW !== undefined && boxW > 0 && previewWrapKey !== wrapKey) {
    previewWrapKey = wrapKey;
    const gen = ++previewWrapGen;
    void import('../tools/type/textLayout.js').then(({ resolveAdvances }) =>
      resolveAdvances(displayText, typeToolSettings.family, size).then(
        (shaped) => {
          if (gen !== previewWrapGen) return;
          if (shaped.advances.length === [...displayText].length) {
            previewWrapAdvances = shaped.advances;
            const canvasEl = document.querySelector<HTMLCanvasElement>(
              '[data-testid="document-canvas"]',
            );
            if (canvasEl) {
              canvasEl.dispatchEvent(
                new CustomEvent('psy:type-preview-refresh'),
              );
            }
          }
        },
      ),
    );
  }
  const lineH =
    typeToolSettings.leading > 0 ? typeToolSettings.leading : size * 1.25;
  const spaceBefore = Math.max(0, typeToolSettings.spaceBefore);
  ctx.save();
  // Live bake matches commit path (tracking/warp/AA/align/justify/multi-style).
  const color = hexToRgba(fg);
  const wrapAdv =
    boxW !== undefined &&
    boxW > 0 &&
    previewWrapAdvances &&
    previewWrapAdvances.length === [...displayText].length
      ? previewWrapAdvances
      : null;
  const baked = rasterizeTextRgba(
    displayText || ' ',
    typeToolSettings.family,
    size,
    color,
    boxW,
    family,
    wrapAdv,
  );
  let overset = false;
  if (baked) {
    const clipped = clipTypeBakeToBoxH(
      baked.width,
      baked.height,
      baked.pixels,
      session.boxH,
    );
    overset = clipped.overset;
    const tmp = document.createElement('canvas');
    tmp.width = clipped.width;
    tmp.height = clipped.height;
    const tctx = tmp.getContext('2d');
    if (tctx) {
      tctx.putImageData(
        new ImageData(
          new Uint8ClampedArray(clipped.pixels),
          clipped.width,
          clipped.height,
        ),
        0,
        0,
      );
      const dx = ox + (session.originX - 4) * scale;
      const dy = oy + (session.originY - baked.baseline) * scale;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(
        tmp,
        dx,
        dy,
        clipped.width * scale,
        clipped.height * scale,
      );
    }
  }
  // Paragraph box outline + overset mark (`06` §4.12).
  if (boxW !== undefined && boxW > 0) {
    const bh = session.boxH ?? lineH * 4;
    const boxX = ox + session.originX * scale + 0.5;
    const boxY = oy + (session.originY - size) * scale + 0.5;
    ctx.strokeStyle = overset
      ? 'rgba(255,80,80,0.85)'
      : 'rgba(0,230,255,0.65)';
    ctx.lineWidth = Math.max(1, dpr);
    ctx.setLineDash([4 * dpr, 3 * dpr]);
    ctx.strokeRect(boxX, boxY, boxW * scale, bh * scale);
    ctx.setLineDash([]);
    if (overset) {
      // Red + overset affordance at bottom-right of box.
      const mx = boxX + boxW * scale - 6 * dpr;
      const my = boxY + bh * scale - 6 * dpr;
      ctx.strokeStyle = 'rgba(255,60,60,0.95)';
      ctx.lineWidth = Math.max(1.5, dpr);
      ctx.beginPath();
      ctx.moveTo(mx - 5 * dpr, my);
      ctx.lineTo(mx + 5 * dpr, my);
      ctx.moveTo(mx, my - 5 * dpr);
      ctx.lineTo(mx, my + 5 * dpr);
      ctx.stroke();
    }
  }
  // Caret (approximate on first hard-break lines; still useful for point type).
  const caretIdx =
    session.composing.length > 0
      ? session.caret + session.composing.length
      : session.caret;
  const before = displayText.slice(0, caretIdx);
  const caretLines = before.split('\n');
  const row = caretLines.length - 1;
  const colText = caretLines[row] ?? '';
  ctx.font = fontCss(family, Math.max(8, size * scale));
  const caretX =
    ox + session.originX * scale + ctx.measureText(colText).width;
  const caretY0 =
    oy +
    (session.originY + row * lineH + spaceBefore) * scale;
  const caretH = size * scale;
  ctx.strokeStyle = fg;
  ctx.lineWidth = Math.max(1, dpr);
  ctx.beginPath();
  ctx.moveTo(caretX + 0.5, caretY0 - caretH + 2);
  ctx.lineTo(caretX + 0.5, caretY0 + 2);
  ctx.stroke();
  // Origin crosshair (subtle)
  ctx.strokeStyle = 'rgba(0,230,255,0.45)';
  ctx.setLineDash([3 * dpr, 3 * dpr]);
  const ox0 = ox + session.originX * scale;
  const oy0 = oy + session.originY * scale;
  ctx.beginPath();
  ctx.moveTo(ox0 - 8 * dpr, oy0);
  ctx.lineTo(ox0 + 8 * dpr, oy0);
  ctx.moveTo(ox0, oy0 - 8 * dpr);
  ctx.lineTo(ox0, oy0 + 8 * dpr);
  ctx.stroke();
  ctx.restore();
}

export function useTypeTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  const sessionRef = useRef<Session | null>(null);
  const committing = useRef(false);

  useEffect(() => {
    if (!isTypeToolId(tool)) {
      // Leaving Type: commit if mid-edit (Photoshop tool-switch).
      const s = sessionRef.current;
      sessionRef.current = null;
      basemap = null;
      modal = idleModal();
      if (s && s.text.trim()) {
        // Fire-and-forget commit is hard without canvas; cancel instead.
        useSessionStore
          .getState()
          .setStatusMessage('Type: left tool — unfinished edit discarded');
      }
      return;
    }
    // Toolbar flyout: horizontal / vertical / type-mask variants.
    applyTypeToolIdToSettings(tool, typeToolSettings);
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    // Consume re-edit seed if present.
    const seed = takePendingTypeReedit();
    if (seed) {
      captureBasemap(canvas);
      sessionRef.current = seed;
      modal = beginType();
      paintPreview(canvas, width, height, zoom, panX, panY, seed);
      useSessionStore
        .getState()
        .setStatusMessage(
          `Type re-edit · “${seed.text.slice(0, 32)}” · Ctrl+Enter · Esc`,
        );
    } else {
      useSessionStore
        .getState()
        .setStatusMessage(
          'Type: click point type · drag paragraph box · Ctrl+Enter commit · Esc · dbl-click type layer to re-edit',
        );
    }
    const onPreviewRefresh = (): void => {
      const s = sessionRef.current;
      if (s) paintPreview(canvas, width, height, zoom, panX, panY, s);
    };
    canvas.addEventListener('psy:type-preview-refresh', onPreviewRefresh);

    // Host face registration + fonts.ready so preview metrics match commit (**P3-16**).
    previewCssFamily = null;
    previewWrapAdvances = null;
    previewWrapKey = '';
    void (async () => {
      try {
        const { ensureHostFontRegistered, canLoadHostFontData } = await import(
          '@psyclone/platform'
        );
        if (!canLoadHostFontData()) return;
        const css = await ensureHostFontRegistered(typeToolSettings.family);
        if (css) {
          if (typeof document !== 'undefined' && document.fonts?.ready) {
            await document.fonts.ready;
          }
          // load() the face if available so measureText sees it immediately.
          try {
            if (typeof document !== 'undefined' && document.fonts?.load) {
              await document.fonts.load(
                fontCss(css, typeToolSettings.sizePx),
              );
            }
          } catch {
            /* fonts.load optional */
          }
          previewCssFamily = css;
          if (sessionRef.current) {
            paintPreview(
              canvas,
              width,
              height,
              zoom,
              panX,
              panY,
              sessionRef.current,
            );
          }
          if (!seed) {
            useSessionStore
              .getState()
              .setStatusMessage(
                `Type: face “${typeToolSettings.family}” ready · click · Ctrl+Enter`,
              );
          }
        }
      } catch {
        /* platform / fonts API */
      }
    })();

    const mapEvent = (e: PointerEvent): { x: number; y: number } | null => {
      if (width <= 0 || height <= 0) return null;
      const rect = canvas.getBoundingClientRect();
      const { scale, ox, oy } = fitDocumentScale(
        rect.width,
        rect.height,
        width,
        height,
        zoom,
        24,
        panX,
        panY,
      );
      const x = (e.clientX - rect.left - ox) / scale;
      const y = (e.clientY - rect.top - oy) / scale;
      if (x < 0 || y < 0 || x >= width || y >= height) return null;
      return { x, y };
    };

    let boxDragging = false;
    let boxStart: { x: number; y: number } | null = null;

    const redraw = (): void => {
      const s = sessionRef.current;
      if (!s) return;
      paintPreview(canvas, width, height, zoom, panX, panY, s);
    };

    const commitSession = async (): Promise<void> => {
      if (committing.current) return;
      const s = sessionRef.current;
      if (!s) return;
      let text = s.text;
      if (!text.trim() && typeToolSettings.seedFromSample) {
        text = typeToolSettings.sample;
      }
      if (!text.trim()) {
        sessionRef.current = null;
        modal = cancelModal(modal);
        modal = finishModal(modal);
        restoreBasemap(canvas);
        basemap = null;
        useSessionStore.getState().setStatusMessage('Type: cancelled (empty)');
        return;
      }
      committing.current = true;
      modal = commitModal(modal);
      const fg =
        typeToolSettings.fillHex ??
        useSessionStore.getState().foregroundHex ??
        '#00cae3';
      const color = hexToRgba(fg);
      // Original family for typeMeta / PSD; display may substitute (**P4-13**).
      const originalFamily = typeToolSettings.family;
      const replacements =
        (
          globalThis as unknown as {
            __psyFontReplacements?: Record<string, string>;
          }
        ).__psyFontReplacements ?? {};
      let bakeFamily = originalFamily;
      try {
        const { displayFamilyForBake, isFamilyMissingInk } = await import(
          '../tools/type/missingFontDetect.js'
        );
        bakeFamily = displayFamilyForBake(originalFamily, replacements);
        if (isFamilyMissingInk(originalFamily) && !replacements[originalFamily]) {
          window.dispatchEvent(
            new CustomEvent('psy:missing-fonts', {
              detail: { families: [originalFamily] },
            }),
          );
        }
      } catch {
        /* detect optional */
      }
      // Prefer host face registration so canvas metrics match OS (**P3-16**).
      let cssFamily: string | null = null;
      let faceSource: 'host' | 'css' = 'css';
      try {
        const { ensureHostFontRegistered, canLoadHostFontData } = await import(
          '@psyclone/platform'
        );
        if (canLoadHostFontData()) {
          cssFamily = await ensureHostFontRegistered(bakeFamily);
          if (cssFamily) faceSource = 'host';
        }
        if (typeof document !== 'undefined' && document.fonts?.ready) {
          await document.fonts.ready;
        }
      } catch {
        /* platform / fonts API */
      }
      // Core/host advances for wrap metrics + status (raster still canvas bake).
      let advanceNote: string = faceSource;
      let wrapAdvances: number[] | null = null;
      try {
        const { resolveAdvances, totalAdvance } = await import(
          '../tools/type/textLayout.js'
        );
        const body = typeToolSettings.allCaps ? text.toUpperCase() : text;
        const shaped = await resolveAdvances(
          body,
          bakeFamily,
          typeToolSettings.sizePx,
        );
        if (shaped.advances.length === [...body].length) {
          wrapAdvances = shaped.advances;
        }
        advanceNote = `${faceSource}+${shaped.source}≈${totalAdvance(shaped.advances).toFixed(0)}px`;
      } catch {
        /* */
      }
      let baked = rasterizeTextRgba(
        text,
        bakeFamily,
        typeToolSettings.sizePx,
        color,
        s.boxW,
        cssFamily,
        wrapAdvances,
      );
      if (!baked) {
        committing.current = false;
        useSessionStore.getState().setStatusMessage('Type: rasterize failed');
        return;
      }
      // Paragraph box height clips overset lines (`06` §4.12).
      const clipped = clipTypeBakeToBoxH(
        baked.width,
        baked.height,
        baked.pixels,
        s.boxH,
      );
      baked = {
        width: clipped.width,
        height: clipped.height,
        pixels: clipped.pixels,
        baseline: baked.baseline,
      };
      // Anchor: origin is first baseline; buffer top is originY - baseline.
      const x = Math.max(0, Math.floor(s.originX - 4));
      const y = Math.max(0, Math.floor(s.originY - baked.baseline));
      const maxW = Math.min(baked.width, width - x);
      const maxH = Math.min(baked.height, height - y);
      if (maxW < 1 || maxH < 1) {
        committing.current = false;
        return;
      }
      const cropped = cropRgba(baked.pixels, baked.width, baked.height, maxW, maxH);

      const label =
        text.length > 24 ? `${text.slice(0, 24).replace(/\n/g, ' ')}…` : text.replace(/\n/g, ' ');

      // Type Mask (**P3-18**): soft A8 selection via temp paint layer + SelectLayerTransparency.
      // Falls back to AABB rect only if soft path fails. No permanent layer, no openDocument.
      if (typeToolSettings.typeMask) {
        sessionRef.current = null;
        basemap = null;
        modal = finishModal(modal);
        restoreBasemap(canvas);
        let softNote = '';
        if (isCorePaintAvailable()) {
          const soft = await applySoftTypeMaskFromRaster(
            cropped.pixels,
            cropped.width,
            cropped.height,
            x,
            y,
          );
          if (soft.ok && soft.bounds) {
            useSessionStore.getState().setSelection(soft.bounds);
            softNote = soft.note;
          } else {
            // Fallback AABB if soft path unavailable.
            const maskRect = typeMaskSelectionFromRaster(
              cropped.pixels,
              cropped.width,
              cropped.height,
              x,
              y,
            );
            if (maskRect) {
              const { coreSetSelectionRect } = await import('./corePaint.js');
              await coreSetSelectionRect(
                maskRect.x,
                maskRect.y,
                maskRect.width,
                maskRect.height,
              );
              useSessionStore.getState().setSelection(maskRect);
              softNote = `AABB fallback ${maskRect.width}×${maskRect.height} (${soft.note})`;
            } else {
              softNote = soft.note || 'no opaque pixels';
            }
          }
        } else {
          softNote = 'core paint unavailable';
        }
        useSessionStore
          .getState()
          .setStatusMessage(
            softNote.startsWith('soft') || softNote.startsWith('AABB')
              ? `Type Mask → ${softNote} (“${label}”)`
              : `Type Mask: ${softNote}`,
          );
        committing.current = false;
        return;
      }

      const reeditId = s.editLayerId;
      let layerId = reeditId;
      if (!layerId) {
        // New empty layer so replace load does not wipe existing strokes.
        useSessionStore.getState().addLayer(`Type: ${label}`, '#00cae3');
        layerId = useSessionStore.getState().document.activeLayerId ?? undefined;
      }
      if (!layerId || !isCorePaintAvailable()) {
        committing.current = false;
        useSessionStore.getState().setStatusMessage('Type: no layer / core');
        return;
      }
      await coreEnsureLayer(layerId, false);
      // Re-edit: clear layer fully then paint new glyphs (source-over on empty).
      if (reeditId) {
        const b = await coreLayerContentBounds(layerId);
        if (b && b.width > 0) {
          await coreClearLayerRect(layerId, b.x, b.y, b.width, b.height);
        }
      }
      const ok = await coreLoadLayerPixels(
        layerId,
        x,
        y,
        cropped.width,
        cropped.height,
        cropped.pixels,
        { sourceOver: true },
      );
      sessionRef.current = null;
      basemap = null;
      modal = finishModal(modal);
      if (ok) {
        // Mark live type layer (structure + re-editable meta; tiles already baked).
        const d = useSessionStore.getState().document;
        const L = d.layers[layerId];
        if (L) {
          useSessionStore.getState().setDocument({
            ...d,
            layers: {
              ...d.layers,
              [layerId]: {
                ...L,
                name: reeditId ? `Type: ${label}` : L.name,
                kind: 'type',
                typeMeta: (() => {
                  const runs = coerceRunsForText(
                    text,
                    typeToolSettings.styleRuns ?? undefined,
                    originalFamily,
                    typeToolSettings.sizePx,
                  );
                  const primary = primaryRunStyle(runs);
                  // Full chrome for re-edit truth (**P3-17/18**).
                  // family = original (PSD preserve); bake may use substitute.
                  return {
                    text,
                    family: originalFamily || primary.family,
                    sizePx: primary.sizePx,
                    boxW: s.boxW ?? Math.max(8, baked.width),
                    boxH: s.boxH ?? Math.max(8, baked.height),
                    originX: s.originX,
                    originY: s.originY,
                    styleRuns: runs.length > 1 ? runs : undefined,
                    leading: typeToolSettings.leading,
                    tracking: typeToolSettings.tracking,
                    align: typeToolSettings.align,
                    firstLineIndent: typeToolSettings.firstLineIndent,
                    leftIndent: typeToolSettings.leftIndent,
                    rightIndent: typeToolSettings.rightIndent,
                    spaceBefore: typeToolSettings.spaceBefore,
                    spaceAfter: typeToolSettings.spaceAfter,
                    antiAlias: typeToolSettings.antiAlias,
                    allCaps: typeToolSettings.allCaps,
                    smallCaps: typeToolSettings.smallCaps,
                    underline: typeToolSettings.underline,
                    strikethrough: typeToolSettings.strikethrough,
                    baselineShift: typeToolSettings.baselineShift,
                    scaleX: typeToolSettings.scaleX,
                    scaleY: typeToolSettings.scaleY,
                    fauxBold: typeToolSettings.fauxBold,
                    fauxItalic: typeToolSettings.fauxItalic,
                    vertical: typeToolSettings.vertical,
                    warpStyle: typeToolSettings.warpStyle,
                    warpBend: typeToolSettings.warpBend,
                    warpDistortH: typeToolSettings.warpDistortH,
                    warpDistortV: typeToolSettings.warpDistortV,
                    fillHex: fg,
                  };
                })(),
              },
            },
            revision: d.revision + 1,
            dirty: true,
          });
        } else {
          useSessionStore.getState().markDirty();
        }
        await coreFlattenToCanvas(canvas, width, height, zoom, panX, panY);
        // Keep sample in sync for panel
        typeToolSettings.sample = text.includes('\n')
          ? text.split('\n')[0] || text
          : text;
        const warpNote =
          typeToolSettings.warpStyle !== 'none'
            ? ` · warp ${typeToolSettings.warpStyle}`
            : '';
        const mode = reeditId ? 're-edit' : 'type layer';
        const faceNote = ` · ${advanceNote}`;
        useSessionStore
          .getState()
          .setStatusMessage(
            `Type: committed “${label}” at ${x},${y} (${mode})${faceNote}${warpNote}`,
          );
        try {
          const { journalCommit, loadJournal } = await import('../history/crashJournal.js');
          journalCommit(
            loadJournal(),
            `Type: ${label}`,
            useSessionStore.getState().document.revision,
            { op: reeditId ? 'type-reedit' : 'type' },
          );
        } catch {
          /* optional */
        }
      } else {
        useSessionStore.getState().setStatusMessage('Type: commit failed');
        await coreFlattenToCanvas(canvas, width, height, zoom, panX, panY);
      }
      committing.current = false;
    };

    const onDown = (e: PointerEvent): void => {
      if (committing.current) return;
      // Second click while editing: commit then start new
      if (sessionRef.current) {
        void commitSession();
        return;
      }
      const p = mapEvent(e);
      if (!p || !isCorePaintAvailable()) {
        useSessionStore
          .getState()
          .setStatusMessage('Type: need core ready');
        return;
      }
      e.preventDefault();
      captureBasemap(canvas);
      boxDragging = true;
      boxStart = p;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };

    const onMove = (e: PointerEvent): void => {
      if (!boxDragging || !boxStart) return;
      const p = mapEvent(e);
      if (!p) return;
      const x0 = Math.min(boxStart.x, p.x);
      const y0 = Math.min(boxStart.y, p.y);
      const bw = Math.abs(p.x - boxStart.x);
      const bh = Math.abs(p.y - boxStart.y);
      // Live rubber-band for paragraph box (no session yet)
      restoreBasemap(canvas);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const dpr = window.devicePixelRatio || 1;
      const pad = 24 * dpr;
      const { scale, ox, oy } = fitDocumentScale(
        canvas.width,
        canvas.height,
        width,
        height,
        zoom,
        pad,
        panX,
        panY,
      );
      ctx.save();
      ctx.strokeStyle = 'rgba(0,230,255,0.8)';
      ctx.lineWidth = Math.max(1, dpr);
      ctx.setLineDash([4 * dpr, 3 * dpr]);
      ctx.strokeRect(ox + x0 * scale, oy + y0 * scale, bw * scale, bh * scale);
      ctx.restore();
    };

    const onUp = (e: PointerEvent): void => {
      if (!boxDragging || !boxStart) return;
      boxDragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      const p = mapEvent(e) ?? boxStart;
      const bw = Math.abs(p.x - boxStart.x);
      const bh = Math.abs(p.y - boxStart.y);
      const x0 = Math.min(boxStart.x, p.x);
      const y0 = Math.min(boxStart.y, p.y);
      boxStart = null;
      const seed =
        typeToolSettings.seedFromSample && typeToolSettings.sample
          ? typeToolSettings.sample
          : '';
      const isBox = bw > 12 && bh > 12;
      sessionRef.current = {
        originX: isBox ? x0 : p.x,
        originY: isBox ? y0 + typeToolSettings.sizePx : p.y,
        text: seed,
        caret: seed.length,
        anchor: seed.length,
        composing: '',
        boxW: isBox ? bw : undefined,
        boxH: isBox ? bh : undefined,
      };
      modal = beginType();
      useSessionStore
        .getState()
        .setStatusMessage(
          isBox
            ? `Type: paragraph box ${Math.round(bw)}×${Math.round(bh)} · wrap · Ctrl+Enter`
            : 'Type: point · edit · Ctrl+Enter commit · Esc',
        );
      redraw();
    };

    const onKey = (e: KeyboardEvent): void => {
      const s = sessionRef.current;
      if (!s || committing.current) return;
      // Do not steal keys from panel inputs
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) {
        return;
      }
      // During IME composition, let the browser feed composition events.
      if (s.composing.length > 0 && e.key !== 'Escape') {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        sessionRef.current = null;
        modal = cancelModal(modal);
        modal = finishModal(modal);
        restoreBasemap(canvas);
        basemap = null;
        useSessionStore.getState().setStatusMessage('Type: cancelled');
        return;
      }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        void commitSession();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        sessionRef.current = replaceSelection(s, '\n');
        redraw();
        return;
      }
      if (e.key === 'a' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        sessionRef.current = {
          ...s,
          anchor: 0,
          caret: s.text.length,
        };
        redraw();
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        // Grapheme-aware delete (**P3-17** emoji/CJK honesty).
        const { start, end } = selRange(s);
        if (end > start) {
          sessionRef.current = replaceSelection(s, '');
        } else if (e.key === 'Backspace' && s.caret > 0) {
          void import('../tools/type/index.js').then(
            ({ deleteGraphemeBackward }) => {
              const cur = sessionRef.current;
              if (!cur) return;
              const r = deleteGraphemeBackward(cur.text, cur.caret);
              sessionRef.current = {
                ...cur,
                text: r.text,
                caret: r.offset,
                anchor: r.offset,
              };
              redraw();
            },
          );
          return;
        } else if (e.key === 'Delete' && s.caret < s.text.length) {
          void import('../tools/type/index.js').then(
            ({ deleteGraphemeForward }) => {
              const cur = sessionRef.current;
              if (!cur) return;
              const r = deleteGraphemeForward(cur.text, cur.caret);
              sessionRef.current = {
                ...cur,
                text: r.text,
                caret: r.offset,
                anchor: r.offset,
              };
              redraw();
            },
          );
          return;
        }
        redraw();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const dir = e.key === 'ArrowLeft' ? -1 : 1;
        // Ctrl/Meta: word jump (**P3-17** moveCaretByWord semantics).
        if (e.ctrlKey || e.metaKey) {
          const text = s.text;
          let o = s.caret;
          if (dir < 0) {
            if (o > 0) {
              o -= 1;
              while (o > 0 && /\s/.test(text[o]!)) o -= 1;
              while (o > 0 && !/\s/.test(text[o - 1]!)) o -= 1;
            }
          } else {
            while (o < text.length && !/\s/.test(text[o]!)) o += 1;
            while (o < text.length && /\s/.test(text[o]!)) o += 1;
          }
          sessionRef.current = {
            ...s,
            caret: o,
            anchor: e.shiftKey ? s.anchor : o,
          };
        } else {
          // Grapheme-aware arrow (**P3-17**).
          void import('../tools/type/index.js').then(({ moveCaretGrapheme }) => {
            const cur = sessionRef.current;
            if (!cur) return;
            const nextCaret = moveCaretGrapheme(
              cur.text,
              cur.caret,
              dir < 0 ? -1 : 1,
            );
            sessionRef.current = {
              ...cur,
              caret: nextCaret,
              anchor: e.shiftKey ? cur.anchor : nextCaret,
            };
            redraw();
          });
          return;
        }
        redraw();
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        const lineStart =
          s.text.lastIndexOf('\n', Math.max(0, s.caret - 1)) + 1;
        sessionRef.current = {
          ...s,
          caret: lineStart,
          anchor: e.shiftKey ? s.anchor : lineStart,
        };
        redraw();
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        const nl = s.text.indexOf('\n', s.caret);
        const lineEnd = nl < 0 ? s.text.length : nl;
        sessionRef.current = {
          ...s,
          caret: lineEnd,
          anchor: e.shiftKey ? s.anchor : lineEnd,
        };
        redraw();
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        sessionRef.current = replaceSelection(s, e.key);
        redraw();
      }
    };

    const onCompStart = (e: CompositionEvent): void => {
      const s = sessionRef.current;
      if (!s || committing.current) return;
      e.preventDefault();
      // Collapse selection into insert point for composition.
      if (selRange(s).end > selRange(s).start) {
        sessionRef.current = replaceSelection(s, '');
      }
      const s2 = sessionRef.current!;
      sessionRef.current = { ...s2, composing: '' };
    };

    const onCompUpdate = (e: CompositionEvent): void => {
      const s = sessionRef.current;
      if (!s || committing.current) return;
      sessionRef.current = { ...s, composing: e.data ?? '' };
      redraw();
    };

    const onCompEnd = (e: CompositionEvent): void => {
      const s = sessionRef.current;
      if (!s || committing.current) return;
      const insert = e.data ?? s.composing;
      sessionRef.current = replaceSelection(
        { ...s, composing: '' },
        insert,
      );
      redraw();
    };

    // Hidden editable host so IME composition events fire while tool is active.
    const ime = document.createElement('textarea');
    ime.setAttribute('data-testid', 'type-ime-host');
    ime.setAttribute('aria-label', 'Type IME host');
    ime.style.cssText =
      'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;';
    document.body.appendChild(ime);
    ime.focus();

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    ime.addEventListener('compositionstart', onCompStart);
    ime.addEventListener('compositionupdate', onCompUpdate);
    ime.addEventListener('compositionend', onCompEnd);
    canvas.style.cursor = 'text';
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('psy:type-preview-refresh', onPreviewRefresh);
      window.removeEventListener('keydown', onKey);
      ime.removeEventListener('compositionstart', onCompStart);
      ime.removeEventListener('compositionupdate', onCompUpdate);
      ime.removeEventListener('compositionend', onCompEnd);
      ime.remove();
      canvas.style.cursor = '';
      sessionRef.current = null;
      basemap = null;
      previewWrapAdvances = null;
      previewWrapKey = '';
      modal = idleModal();
    };
  }, [tool, width, height, zoom, panX, panY]);
}
