/**
 * Modal-state framework — **P2-27**, `02` §9.
 *
 * Transform / Crop / Type / Liquify share: commit / Esc cancels,
 * tool switch commits (except Type, which commits on Ctrl+Enter).
 * Panels stay live (not app-modal).
 */

export type ModalKind = 'transform' | 'crop' | 'type' | 'liquify' | 'none';

export type ModalPhase = 'idle' | 'active' | 'committing' | 'cancelling';

export interface ModalSession {
  readonly kind: ModalKind;
  readonly phase: ModalPhase;
  /** Command ids blocked while active (`02` §9). */
  readonly blockedCommands: readonly string[];
}

const TRANSFORM_BLOCKS = [
  'file.close',
  'image.mode',
  'layer.mergeDown',
  'layer.flatten',
] as const;

export function idleModal(): ModalSession {
  return { kind: 'none', phase: 'idle', blockedCommands: [] };
}

export function beginTransform(): ModalSession {
  return {
    kind: 'transform',
    phase: 'active',
    blockedCommands: [...TRANSFORM_BLOCKS],
  };
}

export function beginCrop(): ModalSession {
  return {
    kind: 'crop',
    phase: 'active',
    blockedCommands: [...TRANSFORM_BLOCKS, 'select.all'],
  };
}

/** On-canvas Type edit session — **P3-17**. */
export function beginType(): ModalSession {
  return {
    kind: 'type',
    phase: 'active',
    blockedCommands: [...TRANSFORM_BLOCKS, 'file.close'],
  };
}

/** Liquify modal — **P6-16**. */
export function beginLiquify(): ModalSession {
  return {
    kind: 'liquify',
    phase: 'active',
    blockedCommands: [...TRANSFORM_BLOCKS, 'file.close', 'filter.gallery'],
  };
}

/** Enter / Ctrl+Enter → commit (tool decides which key). */
export function commitModal(s: ModalSession): ModalSession {
  if (s.phase !== 'active') return s;
  return { ...s, phase: 'committing' };
}

/** Esc → cancel. */
export function cancelModal(s: ModalSession): ModalSession {
  if (s.phase !== 'active') return s;
  return { ...s, phase: 'cancelling' };
}

/** Tool switch while active → commit (Photoshop-like). */
export function onToolSwitch(s: ModalSession): ModalSession {
  return commitModal(s);
}

export function isCommandBlocked(s: ModalSession, commandId: string): boolean {
  return s.phase === 'active' && s.blockedCommands.includes(commandId);
}

export function finishModal(_s: ModalSession): ModalSession {
  return idleModal();
}