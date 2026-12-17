/**
 * Painting tools registry — **P2-24**, `06` §4.
 *
 * UI descriptors; core paint engine does dabs.
 */

export type PaintToolId =
  | 'brush'
  | 'pencil'
  | 'eraser'
  | 'clone'
  | 'dodge'
  | 'burn'
  | 'sponge'
  | 'blur'
  | 'sharpen'
  | 'smudge';

export interface PaintToolDesc {
  readonly id: PaintToolId;
  readonly label: string;
  readonly shortcut: string;
  readonly usesFlow: boolean;
  readonly usesOpacity: boolean;
  readonly defaultMode: string;
}

export const PAINT_TOOLS: readonly PaintToolDesc[] = [
  {
    id: 'brush',
    label: 'Brush',
    shortcut: 'B',
    usesFlow: true,
    usesOpacity: true,
    defaultMode: 'norm',
  },
  {
    id: 'pencil',
    label: 'Pencil',
    shortcut: 'B',
    usesFlow: false,
    usesOpacity: true,
    defaultMode: 'norm',
  },
  {
    id: 'eraser',
    label: 'Eraser',
    shortcut: 'E',
    usesFlow: true,
    usesOpacity: true,
    defaultMode: 'clear',
  },
  {
    id: 'clone',
    label: 'Clone Stamp',
    shortcut: 'S',
    usesFlow: true,
    usesOpacity: true,
    defaultMode: 'norm',
  },
  {
    id: 'dodge',
    label: 'Dodge',
    shortcut: 'O',
    usesFlow: false,
    usesOpacity: true,
    defaultMode: 'dodge',
  },
  {
    id: 'burn',
    label: 'Burn',
    shortcut: 'O',
    usesFlow: false,
    usesOpacity: true,
    defaultMode: 'burn',
  },
  {
    id: 'sponge',
    label: 'Sponge',
    shortcut: 'O',
    usesFlow: false,
    usesOpacity: true,
    defaultMode: 'sat',
  },
  {
    id: 'blur',
    label: 'Blur',
    shortcut: 'R',
    usesFlow: false,
    usesOpacity: true,
    defaultMode: 'blur',
  },
  {
    id: 'sharpen',
    label: 'Sharpen',
    shortcut: 'R',
    usesFlow: false,
    usesOpacity: true,
    defaultMode: 'sharp',
  },
  {
    id: 'smudge',
    label: 'Smudge',
    shortcut: 'R',
    usesFlow: false,
    usesOpacity: false,
    defaultMode: 'smudge',
  },
];

export function paintTool(id: string): PaintToolDesc | undefined {
  return PAINT_TOOLS.find((t) => t.id === id);
}
