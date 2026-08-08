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
    tools: [{ id: 'brush', kind: 'tool', label: 'Brush' }],
    panels: [{ id: 'layers', kind: 'panel', label: 'Layers' }],
    filters: [
      { id: 'gaussian', kind: 'filter', label: 'Gaussian Blur' },
      { id: 'hdrToning', kind: 'filter', label: 'HDR Toning' },
    ],
    formats: [
      { id: 'psd', kind: 'format', label: 'Photoshop' },
      { id: 'png', kind: 'format', label: 'PNG' },
      { id: 'hdr', kind: 'format', label: 'Radiance HDR' },
      { id: 'bmp', kind: 'format', label: 'BMP' },
    ],
  };
}

/** External plugins cannot register — always returns false. */
export function tryRegisterExternal(_entry: RegistryEntry): boolean {
  return false;
}
