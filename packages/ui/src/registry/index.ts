/**
 * Plugin registry seams — **P6-09** host mirror.
 * Four registries, built-in only. External registration is closed (no marketplace).
 */

export type RegistryKind = 'tool' | 'panel' | 'filter' | 'format';

export interface RegistryEntry {
  readonly id: string;
  readonly kind: RegistryKind;
  readonly label: string;
}

export interface Registries {
  readonly tools: readonly RegistryEntry[];
  readonly panels: readonly RegistryEntry[];
  readonly filters: readonly RegistryEntry[];
  readonly formats: readonly RegistryEntry[];
}

/** Built-in slots only — mirrors `psyclone_core::registry::Registries::builtins`. */
export function builtinRegistries(): Registries {
  return {
    tools: [
      { id: 'move', kind: 'tool', label: 'Move' },
      { id: 'brush', kind: 'tool', label: 'Brush' },
      { id: 'eraser', kind: 'tool', label: 'Eraser' },
      { id: 'type', kind: 'tool', label: 'Type' },
      { id: 'shape', kind: 'tool', label: 'Shape' },
      { id: 'hand', kind: 'tool', label: 'Hand' },
      { id: 'zoom', kind: 'tool', label: 'Zoom' },
    ],
    panels: [
      { id: 'layers', kind: 'panel', label: 'Layers' },
      { id: 'history', kind: 'panel', label: 'History' },
      { id: 'actions', kind: 'panel', label: 'Actions' },
      { id: 'comps', kind: 'panel', label: 'Layer Comps' },
      { id: 'artboards', kind: 'panel', label: 'Artboards' },
    ],
    filters: [
      { id: 'gaussian', kind: 'filter', label: 'Gaussian Blur' },
      { id: 'unsharp', kind: 'filter', label: 'Unsharp Mask' },
      { id: 'hdrToning', kind: 'filter', label: 'HDR Toning' },
      { id: 'liquify', kind: 'filter', label: 'Liquify' },
      { id: 'blurGallery', kind: 'filter', label: 'Blur Gallery' },
    ],
    formats: [
      { id: 'psd', kind: 'format', label: 'Photoshop' },
      { id: 'png', kind: 'format', label: 'PNG' },
      { id: 'tiff', kind: 'format', label: 'TIFF' },
      { id: 'bmp', kind: 'format', label: 'BMP' },
      { id: 'tga', kind: 'format', label: 'TGA' },
      { id: 'ico', kind: 'format', label: 'ICO' },
      { id: 'hdr', kind: 'format', label: 'Radiance HDR' },
      { id: 'svg', kind: 'format', label: 'SVG (paths)' },
    ],
  };
}

export function registryCounts(r: Registries = builtinRegistries()): {
  tools: number;
  panels: number;
  filters: number;
  formats: number;
} {
  return {
    tools: r.tools.length,
    panels: r.panels.length,
    filters: r.filters.length,
    formats: r.formats.length,
  };
}

/** External plugins cannot register — always returns false. */
export function tryRegisterExternal(_entry: RegistryEntry): boolean {
  return false;
}

/** One-line inventory for About / status. */
export function registrySummary(): string {
  const c = registryCounts();
  return `Registries (built-in only): ${c.tools} tools · ${c.panels} panels · ${c.filters} filters · ${c.formats} formats · external closed`;
}
