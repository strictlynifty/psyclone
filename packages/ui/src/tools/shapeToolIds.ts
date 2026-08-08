/**
 * Shape toolbar flyout tool ids → raster kind (`02` §5.1 Shape slot).
 * Active tool may be `shape` | `shapeEllipse` | `shapePolygon` | `shapeLine`.
 */

import type { ShapeKind } from './shape/shapeRaster.js';

export const SHAPE_TOOL_IDS = [
  'shape',
  'shapeEllipse',
  'shapePolygon',
  'shapeLine',
] as const;

export type ShapeToolId = (typeof SHAPE_TOOL_IDS)[number];

export function isShapeToolId(toolId: string): boolean {
  return (SHAPE_TOOL_IDS as readonly string[]).includes(toolId);
}

export function shapeKindFromToolId(toolId: string): ShapeKind {
  switch (toolId) {
    case 'shapeEllipse':
      return 'ellipse';
    case 'shapePolygon':
      return 'polygon';
    case 'shapeLine':
      return 'line';
    case 'shape':
    default:
      return 'rect';
  }
}

/** Tool id for a kind (primary rect stays `shape` for letter U). */
export function toolIdFromShapeKind(kind: ShapeKind): ShapeToolId {
  switch (kind) {
    case 'ellipse':
      return 'shapeEllipse';
    case 'polygon':
      return 'shapePolygon';
    case 'line':
      return 'shapeLine';
    case 'rect':
    default:
      return 'shape';
  }
}
