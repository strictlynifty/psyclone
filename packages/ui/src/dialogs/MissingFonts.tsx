/**
 * Missing font handling — **P4-13**.
 * Preserve original font name for round-trip even when substituting.
 */

import type { ReactNode } from 'react';

export interface MissingFontEntry {
  readonly originalName: string;
  readonly replacementName: string | null;
}

export interface MissingFontsProps {
  open: boolean;
  fonts: readonly MissingFontEntry[];
  onReplace: (original: string, replacement: string) => void;
  onContinue: () => void;
}

export function MissingFontsDialog({
  open,
  fonts,
  onReplace,
  onContinue,
}: MissingFontsProps): ReactNode {
  if (!open || fonts.length === 0) return null;
  return (
    <div role="dialog" aria-label="Missing fonts" data-testid="missing-fonts">
      <h2>Missing fonts</h2>
      <p style={{ fontSize: 12 }}>
        Original font names are preserved for PSD round-trip. Choose a replacement for display
        only.
      </p>
      <ul>
        {fonts.map((f) => (
          <li key={f.originalName}>
            <code>{f.originalName}</code>
            <input
              aria-label={`Replace ${f.originalName}`}
              placeholder="Replacement family"
              defaultValue={f.replacementName ?? ''}
              onBlur={(e) => {
                if (e.target.value) onReplace(f.originalName, e.target.value);
              }}
            />
          </li>
        ))}
      </ul>
      <button type="button" data-testid="missing-fonts-continue" onClick={onContinue}>
        Continue
      </button>
    </div>
  );
}

/** Pure helper: map never drops original names. */
export function mergeFontMap(
  originals: readonly string[],
  replacements: Readonly<Record<string, string>>,
): MissingFontEntry[] {
  return originals.map((originalName) => ({
    originalName,
    replacementName: replacements[originalName] ?? null,
  }));
}