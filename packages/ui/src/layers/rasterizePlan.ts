/**
 * Rasterize plan for mirror layers — **P3-31**.
 * Photopea-style warnings; host applies structural kind→pixel.
 * No pixels here (Spine Rule 2).
 */

export type MirrorRasterizeKind =
  | 'pixel'
  | 'type'
  | 'shape'
  | 'fill'
  | 'smartObject'
  | 'group'
  | 'adjustment'
  | 'vectorMask'
  | 'layerStyle'
  | 'all';

export type MirrorLayerLike = {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly hasLayerMask?: boolean;
  readonly typeMeta?: unknown;
  readonly shapeMeta?: unknown;
  readonly smartFilters?: readonly unknown[];
  /** Paint-host layer style present (drop shadow, etc.). */
  readonly hasLayerStyle?: boolean;
};

export type RasterizePlanUI = {
  readonly target: MirrorRasterizeKind;
  readonly canProceed: boolean;
  readonly warnings: readonly string[];
  readonly summary: string;
};

export function planMirrorRasterize(
  layer: MirrorLayerLike | null | undefined,
  target: MirrorRasterizeKind,
): RasterizePlanUI {
  if (!layer) {
    return {
      target,
      canProceed: false,
      warnings: ['No active layer.'],
      summary: 'Rasterize: no layer',
    };
  }
  const warnings: string[] = [];
  let canProceed = true;
  const k = layer.kind;

  if (k === 'group') {
    return {
      target,
      canProceed: false,
      warnings: ['Cannot rasterize a group; rasterize members or merge first.'],
      summary: 'Rasterize blocked: group',
    };
  }

  if (target === 'layerStyle') {
    if (!layer.hasLayerStyle) {
      return {
        target,
        canProceed: false,
        warnings: [`“${layer.name}” has no layer style to rasterize.`],
        summary: 'No layer style',
      };
    }
    warnings.push(
      'Flattening layer style bakes effects into pixels; style parameters will be cleared.',
    );
    return {
      target,
      canProceed: true,
      warnings,
      summary: 'OK: bake layer style',
    };
  }

  if (k === 'pixel' && target !== 'vectorMask' && target !== 'all') {
    if (target === 'vectorMask' || layer.hasLayerMask) {
      // fall through for mask-only ops
    } else {
      return {
        target,
        canProceed: false,
        warnings: [`“${layer.name}” is already a pixel layer.`],
        summary: 'Already raster',
      };
    }
  }

  if (target === 'type' && k !== 'type') {
    warnings.push('Active layer is not type; rasterize will clear type meta if present.');
  }
  if (target === 'shape' && k !== 'shape') {
    warnings.push('Active layer is not shape; rasterize will clear shape meta if present.');
  }
  if (target === 'fill' && k !== 'fill') {
    warnings.push('Active layer is not a fill; proceeding as generic rasterize.');
  }
  if (target === 'smartObject' || k === 'smartObject') {
    warnings.push(
      'Rasterizing a smart object discards transform editability and smart filters.',
    );
    if ((layer.smartFilters?.length ?? 0) > 0) {
      warnings.push(
        `${layer.smartFilters!.length} smart filter(s) will be baked into pixels or dropped.`,
      );
    }
  }
  if (target === 'type' || k === 'type') {
    warnings.push('Type becomes a pixel layer; live text parameters are discarded.');
  }
  if (target === 'shape' || k === 'shape') {
    warnings.push('Shape becomes a pixel layer; live shape properties are discarded.');
  }
  if (target === 'vectorMask' || target === 'fill') {
    if (target === 'vectorMask') {
      if (!layer.hasLayerMask) {
        warnings.push('No user/vector mask on this layer.');
        canProceed = false;
      } else {
        warnings.push('Rasterize Vector Mask: mask is already raster A8 in paint host; link may clear.');
      }
    }
    if (target === 'fill' && k === 'fill') {
      warnings.push('Fill layer becomes ordinary pixels; fill params discarded.');
    }
  }
  if (k === 'adjustment') {
    // Honest block: empty-shell “success” was a product lie (**P3-31**).
    warnings.push(
      'Adjustment layer rasterize is not implemented — bake via Merge or Flatten first.',
    );
    canProceed = false;
  }

  if (canProceed && warnings.length === 0 && k !== 'pixel') {
    warnings.push(`Rasterize “${layer.name}” (${k}) → pixel; live params cleared.`);
  }

  return {
    target,
    canProceed,
    warnings,
    summary: canProceed
      ? `OK: ${warnings.length} warning(s)`
      : `Blocked: ${warnings[0] ?? 'cannot proceed'}`,
  };
}

export function formatRasterizeWarnings(plan: RasterizePlanUI): string {
  if (plan.warnings.length === 0) return plan.summary;
  return plan.warnings.join(' · ');
}
