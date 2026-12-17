/**
 * Tool framework skeleton — **P1-24**, `06` §1.
 *
 * TypeScript owns gesture/tool machines (Spine Rule 4c). Tools emit intents;
 * they never touch tiles (Rule 2).
 */

export type ToolId = 'move' | 'hand' | 'zoom' | 'rotateView' | string;

export interface ToolDescriptor {
  readonly id: ToolId;
  readonly label: string;
  readonly cursor: string;
  readonly mutatesPixels: boolean;
  readonly mutatesPaths: boolean;
}

export const BUILTIN_TOOLS: readonly ToolDescriptor[] = [
  { id: 'move', label: 'Move', cursor: 'default', mutatesPixels: false, mutatesPaths: false },
  { id: 'hand', label: 'Hand', cursor: 'grab', mutatesPixels: false, mutatesPaths: false },
  { id: 'zoom', label: 'Zoom', cursor: 'zoom-in', mutatesPixels: false, mutatesPaths: false },
  {
    id: 'rotateView',
    label: 'Rotate View',
    cursor: 'crosshair',
    mutatesPixels: false,
    mutatesPaths: false,
  },
];

export type PointerPhase = 'down' | 'move' | 'up' | 'cancel';

export interface PointerSample {
  readonly phase: PointerPhase;
  readonly viewX: number;
  readonly viewY: number;
  readonly pressure: number;
  readonly buttons: number;
  readonly timeStamp: number;
  readonly pointerId: number;
  readonly pointerType: string;
}

export interface ToolSession {
  readonly toolId: ToolId;
  readonly active: boolean;
}

export type ToolIntent =
  | { readonly kind: 'pan'; readonly dx: number; readonly dy: number }
  | {
      readonly kind: 'zoom';
      readonly factor: number;
      readonly anchorX: number;
      readonly anchorY: number;
    }
  | { readonly kind: 'rotateView'; readonly degrees: number }
  | { readonly kind: 'noop' };

/**
 * Minimal input router: maps pointer samples + active tool → intents.
 * Full XState machines land as tools grow (P1-25).
 */
export class InputRouter {
  #tool: ToolId = 'move';
  #last: PointerSample | null = null;

  get tool(): ToolId {
    return this.#tool;
  }

  setTool(id: ToolId): void {
    this.#tool = id;
    this.#last = null;
  }

  onPointer(sample: PointerSample): ToolIntent {
    const prev = this.#last;
    this.#last = sample;
    if (this.#tool === 'hand' && sample.phase === 'move' && prev && sample.buttons & 1) {
      return {
        kind: 'pan',
        dx: prev.viewX - sample.viewX,
        dy: prev.viewY - sample.viewY,
      };
    }
    if (this.#tool === 'zoom' && sample.phase === 'down') {
      const factor = sample.buttons === 2 ? 1 / 1.25 : 1.25;
      return {
        kind: 'zoom',
        factor,
        anchorX: sample.viewX,
        anchorY: sample.viewY,
      };
    }
    return { kind: 'noop' };
  }
}
