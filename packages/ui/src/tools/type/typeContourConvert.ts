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

/**
 * Bake type alpha at origin, load soft selection, convert selection → work path.
 */
export async function typeToWorkPathFromContour(args: {
  text: string;
  family: string;
  sizePx: number;
  originX: number;
  originY: number;
  layerId: string;
  fillCss?: string;
  coreSelectionToWorkPath: () => Promise<boolean>;
}): Promise<ContourConvertResult> {
  const baked = rasterizeTypeAlpha(
    args.text,
    args.family,
    args.sizePx,
    args.fillCss ?? '#000000',
  );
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
