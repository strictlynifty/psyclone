/**
 * PSD export preflight — **P4-04**, `07` section 1.5.
 * Lists invalidation messages from the data table (edit kinds).
 */

import type { ReactNode } from 'react';

export type PreflightEditKind =
  | 'pixelPaint'
  | 'layerStructure'
  | 'blendParams'
  | 'typeEdit'
  | 'vectorEdit'
  | 'smartObjectReplace'
  | 'colourProfile';

/** Mirrors core invalidation_table user messages (keep in sync). */
const TABLE: Record<PreflightEditKind, string> = {
  pixelPaint:
    'Pixel edits invalidate the Photoshop composite and this layer\'s stored channel data.',
  layerStructure: 'Structural layer changes may drop unmodelled layer metadata.',
  blendParams: 'Blend/opacity changes invalidate the stored composite.',
  typeEdit: 'Type edits invalidate EngineData; Photoshop will re-render text.',
  vectorEdit: 'Vector path edits invalidate vector mask payloads.',
  smartObjectReplace: 'Replacing smart-object content invalidates smart filters.',
  colourProfile: 'Profile convert invalidates proofing setup and composite.',
};

export function preflightMessages(edits: readonly PreflightEditKind[]): string[] {
  const set = new Set<string>();
  for (const e of edits) {
    const m = TABLE[e];
    if (m) set.add(m);
  }
  return [...set].sort();
}

export interface PsdPreflightProps {
  open: boolean;
  edits: readonly PreflightEditKind[];
  onCancel: () => void;
  onContinue: () => void;
}

export function PsdPreflight({ open, edits, onCancel, onContinue }: PsdPreflightProps): ReactNode {
  if (!open) return null;
  const messages = preflightMessages(edits);
  return (
    <div
      role="dialog"
      aria-label="PSD export preflight"
      data-testid="psd-preflight"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.45)',
        display: 'grid',
        placeItems: 'center',
        zIndex: 2000,
      }}
    >
      <div
        style={{
          width: 440,
          maxWidth: '90vw',
          background: 'var(--psy-bg-panel, #2a2a2a)',
          color: 'var(--psy-fg, #eee)',
          borderRadius: 8,
          padding: 16,
        }}
      >
        <h2 style={{ margin: '0 0 8px', fontSize: 16 }}>Export to PSD</h2>
        <p style={{ fontSize: 12, opacity: 0.8 }}>
          The following will be invalidated or only preserved (not authored):
        </p>
        {messages.length === 0 ? (
          <p data-testid="preflight-clean">No invalidations — safe structural export.</p>
        ) : (
          <ul data-testid="preflight-list" style={{ fontSize: 12, paddingLeft: 18 }}>
            {messages.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" data-testid="preflight-continue" onClick={onContinue}>
            Export anyway
          </button>
        </div>
      </div>
    </div>
  );
}