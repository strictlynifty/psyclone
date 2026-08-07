/**
 * Paint undo/redo UI policy — **do not** rebuild the document mirror.
 *
 * A previous bug called `mirrorFromCoreLayers` + `openDocument` after every
 * UndoPaint, which reset every layer to blend "norm", generic names, and
 * replaced mirror keys with ULIDs — looking like a "resize" and blend wipe.
 */

export type SizeInfo = { readonly width: number; readonly height: number };

/**
 * If canvas size changed (crop/resize undo), return patched width/height.
 * Otherwise null — caller should only re-present, not rewrite structure.
 */
export function paintHistorySizePatch(
  current: SizeInfo,
  restored: SizeInfo | null | undefined,
): SizeInfo | null {
  if (!restored) return null;
  if (restored.width < 1 || restored.height < 1) return null;
  if (restored.width === current.width && restored.height === current.height) {
    return null;
  }
  return { width: restored.width, height: restored.height };
}
