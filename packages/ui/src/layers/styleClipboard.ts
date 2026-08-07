/**
 * Layer style clipboard ? P3-07 (copy / paste / clear).
 * Holds LayerStyle JSON only ? never pixels (Rule 2).
 */

let clipboardJson: string | null = null;

/** Empty enabled style shell (clears effects when imported). */
export const EMPTY_LAYER_STYLE_JSON = JSON.stringify({
  enabled: true,
  scale: 100,
  dropShadow: [],
  innerShadow: [],
  outerGlow: null,
  innerGlow: null,
  satin: null,
  colorOverlay: [],
  gradientOverlay: [],
  patternOverlay: null,
  stroke: [],
  bevelEmboss: null,
});

export function copyStyleJson(json: string | null | undefined): boolean {
  if (!json || json.length < 2) {
    clipboardJson = null;
    return false;
  }
  try {
    const v = JSON.parse(json) as unknown;
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
    clipboardJson = json;
    return true;
  } catch {
    clipboardJson = null;
    return false;
  }
}

export function pasteStyleJson(): string | null {
  return clipboardJson;
}

export function hasStyleClipboard(): boolean {
  return clipboardJson !== null && clipboardJson.length > 2;
}

export function clearStyleClipboard(): void {
  clipboardJson = null;
}

/** Adversarial: parse clipboard for effect counts (status line). */
export function styleClipboardSummary(): string {
  if (!clipboardJson) return 'empty';
  try {
    const s = JSON.parse(clipboardJson) as {
      dropShadow?: unknown[];
      innerShadow?: unknown[];
      outerGlow?: unknown;
      colorOverlay?: unknown[];
      stroke?: unknown[];
    };
    const n =
      (s.dropShadow?.length ?? 0) +
      (s.innerShadow?.length ?? 0) +
      (s.colorOverlay?.length ?? 0) +
      (s.stroke?.length ?? 0) +
      (s.outerGlow ? 1 : 0);
    return `${n} effect(s)`;
  } catch {
    return 'invalid';
  }
}
