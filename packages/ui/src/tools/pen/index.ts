/**
 * Pen tool family — **P3-12**, `06` section 4.11 / 4.13.
 * Path editing is driven by core vector::PathData; React holds no pixels.
 */
import type { ToolId } from '../framework';

export type PenMode =
  | 'pen'
  | 'freeform'
  | 'curvature'
  | 'addAnchor'
  | 'deleteAnchor'
  | 'convertAnchor'
  | 'pathSelect'
  | 'directSelect';

export interface PenToolState {
  mode: PenMode;
  /** Core path id or null when creating. */
  activePathId: string | null;
  rubberBand: boolean;
}

export const DEFAULT_PEN_STATE: PenToolState = {
  mode: 'pen',
  activePathId: null,
  rubberBand: true,
};

export const PEN_TOOL_IDS: readonly ToolId[] = [
  'pen',
  'freeformPen',
  'curvaturePen',
  'addAnchor',
  'deleteAnchor',
  'convertAnchor',
  'pathSelect',
  'directSelect',
] as const;

export function penModeFromToolId(id: string): PenMode | null {
  switch (id) {
    case 'pen':
      return 'pen';
    case 'freeformPen':
      return 'freeform';
    case 'curvaturePen':
      return 'curvature';
    case 'addAnchor':
      return 'addAnchor';
    case 'deleteAnchor':
      return 'deleteAnchor';
    case 'convertAnchor':
      return 'convertAnchor';
    case 'pathSelect':
      return 'pathSelect';
    case 'directSelect':
      return 'directSelect';
    default:
      return null;
  }
}
