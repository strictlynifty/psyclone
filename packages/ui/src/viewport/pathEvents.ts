/**
 * Lightweight work-path list notifications (Paths panel ↔ Pen tool).
 * Structure only in React — no pixels (Spine Rule 2).
 */

type Listener = (info: { id: string; name: string }) => void;

const listeners = new Set<Listener>();

export function onWorkPathChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function emitWorkPathChanged(name = 'Work Path'): void {
  const id = `work-${Date.now().toString(36)}`;
  const info = { id, name };
  for (const fn of listeners) fn(info);
}
