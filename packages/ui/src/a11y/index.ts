/**
 * Accessibility helpers — **P6-22**.
 * Keyboard-complete chrome; honest canvas statement (canvas is not fully SR-described).
 */

/** Documented limitation: raster canvas is not a fully accessible document tree. */
export const CANVAS_A11Y_STATEMENT =
  'The image canvas is a visual editing surface. Screen readers announce chrome and ' +
  'document structure (layers, tools, dialogs) but not individual pixels. Prefer ' +
  'named layers and the Layers panel for structural navigation.';

export interface A11yChromeLabels {
  readonly mainNav: string;
  readonly layersPanel: string;
  readonly optionsBar: string;
  readonly canvas: string;
  readonly statusBar: string;
}

export const DEFAULT_A11Y_LABELS: A11yChromeLabels = {
  mainNav: 'Application menu',
  layersPanel: 'Layers',
  optionsBar: 'Tool options',
  canvas: 'Document canvas',
  statusBar: 'Status',
};

/** Focus trap for modal dialogs (simple). */
export function getFocusable(root: ParentNode): HTMLElement[] {
  const sel =
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(root.querySelectorAll<HTMLElement>(sel)).filter(
    (el) => !el.hasAttribute('disabled') && el.offsetParent !== null,
  );
}

export function cycleFocus(root: ParentNode, e: KeyboardEvent): void {
  if (e.key !== 'Tab') return;
  const list = getFocusable(root);
  if (list.length === 0) return;
  const first = list[0]!;
  const last = list[list.length - 1]!;
  const active = document.activeElement as HTMLElement | null;
  if (e.shiftKey && active === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  }
}
