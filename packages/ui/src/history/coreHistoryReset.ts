/**
 * Tiny signal fired when the core drops its paint history (ResetPaintWorkspace,
 * ImportPsy). UI-side history mirrors (structuralHistory) subscribe so they can
 * clear themselves, without viewport/corePaint importing them back (which made
 * an import cycle for dependency-cruiser).
 */

type Listener = () => void;
const listeners = new Set<Listener>();

/** Subscribe to core history resets. Returns an unsubscribe function. */
export function onCoreHistoryReset(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Notify every subscriber that the core paint history was dropped. */
export function emitCoreHistoryReset(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* a listener failing must not break the core reset path */
    }
  }
}
