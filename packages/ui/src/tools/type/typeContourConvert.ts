/**
 * Type → work path via host raster + core selection contour (**P3-18**).
 * No FreeType — uses canvas bake + SelectLayerTransparency + SelectionToWorkPath.
 */

import { applySoftTypeMaskFromRaster } from './typeMaskSelect.js';
import {
  countOpaquePixels,
  convertTypeToShape,
  convertTypeToWorkPath,
  opaqueBounds,
  rasterizeTypeAlpha,
  type TypeConvertSource,
} from './typeConvert.js';

export type ContourConvertResult = {
  readonly ok: boolean;
  readonly note: string;
  readonly bounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  } | null;
  readonly opaquePixels: number;
  readonly usedContour: boolean;
};

function hexToRgbaTuple(hex: string): [number, number, number, number] {
  const h = hex.replace('#', '');
  if (h.length >= 6) {
    return [
      parseInt(h.slice(0, 2), 16) || 0,
      parseInt(h.slice(2, 4), 16) || 0,
      parseInt(h.slice(4, 6), 16) || 0,
      255,
    ];
  }
  return [0, 0, 0, 255];
}

/**
 * Bake type alpha at origin, load soft selection, convert selection → work path.
 * Prefers full type-tool bake (tracking/AA/warp/align) so convert matches visible
 * type (**P3-18** honesty); falls back to simple alpha raster headless.
 */
export async function typeToWorkPathFromContour(args: {
  text: string;
  family: string;
  sizePx: number;
  originX: number;
  originY: number;
  layerId: string;
  fillCss?: string;
  boxW?: number;
  coreSelectionToWorkPath: () => Promise<boolean>;
}): Promise<ContourConvertResult> {
  let baked: {
    width: number;
    height: number;
    pixels: Uint8ClampedArray;
    pad: number;
  } | null = null;
  try {
    const { rasterizeTextRgba } = await import('../../viewport/useTypeTool.js');
    const full = rasterizeTextRgba(
      args.text,
      args.family,
      args.sizePx,
      hexToRgbaTuple(args.fillCss ?? '#000000'),
      args.boxW,
      null,
      null,
    );
    if (full) {
      baked = {
        width: full.width,
        height: full.height,
        pixels: full.pixels,
        pad: 0,
      };
    }
  } catch {
    /* fall through */
  }
  if (!baked) {
    baked = rasterizeTypeAlpha(
      args.text,
      args.family,
      args.sizePx,
      args.fillCss ?? '#000000',
    );
  }
  if (!baked) {
    // Headless fallback plan (rect only).
    const plan = convertTypeToWorkPath({
      layerId: args.layerId,
      text: args.text,
      fontFamily: args.family,
      fontSize: args.sizePx,
      point: true,
      originX: args.originX,
      originY: args.originY,
    });
    return {
      ok: false,
      note: `no canvas bake · ${plan.note}`,
      bounds: plan.rect,
      opaquePixels: 0,
      usedContour: false,
    };
  }
  const opaque = countOpaquePixels(baked.pixels);
  if (opaque < 1) {
    return {
      ok: false,
      note: 'type bake produced no ink (tofu?)',
      bounds: null,
      opaquePixels: 0,
      usedContour: false,
    };
  }
  const local = opaqueBounds(baked.pixels, baked.width, baked.height);
  const mask = await applySoftTypeMaskFromRaster(
    baked.pixels,
    baked.width,
    baked.height,
    args.originX,
    args.originY,
  );
  if (!mask.ok) {
    return {
      ok: false,
      note: `type mask failed: ${mask.note}`,
      bounds: mask.bounds,
      opaquePixels: opaque,
      usedContour: false,
    };
  }
  const pathOk = await args.coreSelectionToWorkPath();
  const docBounds = mask.bounds
    ? mask.bounds
    : local
      ? {
          x: args.originX + local.x,
          y: args.originY + local.y,
          width: local.width,
          height: local.height,
        }
      : null;
  return {
    ok: pathOk,
    note: pathOk
      ? `work path from type contour · ${opaque} ink px · ${mask.note}`
      : 'SelectionToWorkPath failed after soft mask',
    bounds: docBounds,
    opaquePixels: opaque,
    usedContour: pathOk,
  };
}

/** Plan-only shape convert (mirror rename) after contour path is set. */
export function planShapeFromTypeContour(src: TypeConvertSource): ReturnType<
  typeof convertTypeToShape
> {
  return convertTypeToShape(src);
}
