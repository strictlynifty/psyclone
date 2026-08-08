/**
 * Patch tool options + pure offset helpers (**P3-22**, `06` §4.4 Normal mode).
 * Module singleton — not React state (Rule 2).
 */

export type PatchMode = 'source' | 'destination';

let heal = true;
let sampleAll = false;
let feather = 4;
let mode: PatchMode = 'source';
let diffusion = 5;
let transparent = false;
let usePattern = false;

export function getPatchHeal(): boolean {
  return heal;
}

export function setPatchHeal(v: boolean): void {
  heal = v;
}

export function getPatchSampleAll(): boolean {
  return sampleAll;
}

export function setPatchSampleAll(v: boolean): void {
  sampleAll = v;
}

export function getPatchFeather(): number {
  return feather;
}

export function setPatchFeather(px: number): void {
  feather = Math.max(0, Math.min(64, Math.round(px)));
}

export function getPatchMode(): PatchMode {
  return mode;
}

export function setPatchMode(m: PatchMode): void {
  mode = m;
}

export function getPatchDiffusion(): number {
  return diffusion;
}

export function setPatchDiffusion(d: number): void {
  diffusion = Math.max(1, Math.min(7, Math.round(d)));
}

export function getPatchTransparent(): boolean {
  return transparent;
}

export function setPatchTransparent(v: boolean): void {
  transparent = v;
}

export function getPatchUsePattern(): boolean {
  return usePattern;
}

export function setPatchUsePattern(v: boolean): void {
  usePattern = v;
}

/**
 * Compute `(off_x, off_y)` for `PatchSelection`.
 *
 * - **Source:** drag end is the source origin; selection is destination.
 *   `off = dragEnd − selectionOrigin` → core samples selection+off into selection.
 * - **Destination:** drag end is where the selection patch is placed.
 *   `off = dragEnd − selectionOrigin` → core copies selection into selection+off.
 */
export function patchOffsetFromDrag(
  selectionOrigin: { x: number; y: number },
  dragEnd: { x: number; y: number },
): { offX: number; offY: number } {
  return {
    offX: Math.round(dragEnd.x - selectionOrigin.x),
    offY: Math.round(dragEnd.y - selectionOrigin.y),
  };
}

/** Status line after a successful patch. */
export function patchStatusLabel(
  offX: number,
  offY: number,
  healBlend: boolean,
  sampleAllLayers: boolean,
  destination: boolean,
): string {
  const parts = [
    healBlend ? 'Heal Patch' : 'Patch',
    destination ? 'dest' : 'src',
    `offset ${offX},${offY}`,
  ];
  if (sampleAllLayers) parts.push('sample all');
  return parts.join(' · ');
}
