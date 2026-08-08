/**
 * Vector mask from work path — **P3-14**.
 * Host sequence: work path → selection → layer mask (no pixels in React).
 */

export type VectorMaskPlan = {
  readonly ok: boolean;
  readonly steps: readonly string[];
  readonly reason?: string;
};

/**
 * Plan applying current work path as a user layer mask on the active layer.
 * Soft > 0 softens path→selection edge (feather-ish).
 */
export function planWorkPathAsVectorMask(opts: {
  hasActiveLayer: boolean;
  hasWorkPath: boolean;
  soft?: number;
}): VectorMaskPlan {
  if (!opts.hasActiveLayer) {
    return { ok: false, steps: [], reason: 'no active layer' };
  }
  if (!opts.hasWorkPath) {
    return {
      ok: false,
      steps: [],
      reason: 'no work path — close a pen path or Sel→Path first',
    };
  }
  const soft = opts.soft ?? 0;
  return {
    ok: true,
    steps: [
      'WorkPathToSelection' + (soft > 0 ? `(soft=${soft})` : ''),
      'SelectionToLayerMask',
    ],
  };
}
