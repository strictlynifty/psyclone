/**
 * Character / Type panel — **P3-18** shell half.
 * Lists host fonts (P3-16); core owns shaping (rustybuzz). No glyph pixels in React.
 */

import { useEffect, useState, type ReactNode } from 'react';

import {
  canLoadHostFontData,
  listHostFontFamilies,
  type HostFontFamily,
} from '@psyclone/platform';
import { useSessionStore } from '@psyclone/ui-state';

export function TypePanel(): ReactNode {
  const [fonts, setFonts] = useState<HostFontFamily[]>([]);
  const [family, setFamily] = useState('Segoe UI');
  const [size, setSize] = useState(24);
  const [sample, setSample] = useState('Psyclone');
  const [status, setStatus] = useState('Loading fonts…');
  const setStatusMessage = useSessionStore((s) => s.setStatusMessage);

  useEffect(() => {
    let cancelled = false;
    void listHostFontFamilies().then((list) => {
      if (cancelled) return;
      setFonts(list);
      if (list[0]) setFamily(list[0].family);
      const lfa = canLoadHostFontData();
      setStatus(
        lfa
          ? `${list.length} faces (Local Font Access)`
          : `${list.length} standard families · enable font access for face bytes`,
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="psy-type-panel" data-testid="type-panel">
      <div className="psy-layers-header">
        <span>Type</span>
        <span className="psy-layers-doc">{status}</span>
      </div>
      <div className="psy-type-body">
        <label className="psy-options-control">
          <span className="psy-options-label">Family</span>
          <select
            className="psy-layer-blend"
            style={{ maxWidth: '100%', width: '100%' }}
            value={family}
            data-testid="type-family"
            onChange={(e) => {
              setFamily(e.target.value);
            }}
          >
            {fonts.map((f) => (
              <option key={f.family + (f.postscriptName ?? '')} value={f.family}>
                {f.family}
              </option>
            ))}
          </select>
        </label>
        <label className="psy-options-control">
          <span className="psy-options-label">Size</span>
          <input
            type="number"
            className="psy-options-number"
            min={4}
            max={512}
            value={size}
            data-testid="type-size"
            onChange={(e) => {
              setSize(Number(e.target.value) || 12);
            }}
          />
        </label>
        <label className="psy-options-control" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <span className="psy-options-label">Sample</span>
          <input
            type="text"
            value={sample}
            data-testid="type-sample"
            style={{
              width: '100%',
              background: 'var(--psy-bg-control)',
              border: '1px solid var(--psy-border-subtle)',
              color: 'var(--psy-text-primary)',
              borderRadius: 'var(--psy-radius-sm)',
              padding: '4px 6px',
              fontFamily: family,
              fontSize: Math.min(18, size),
            }}
            onChange={(e) => {
              setSample(e.target.value);
            }}
          />
        </label>
        <p className="psy-panel-hint">
          Preview uses CSS metrics. Core shaping (rustybuzz) applies when a face
          blob is loaded (P3-16 LFA / P3-17 on-canvas Type).
        </p>
        <button
          type="button"
          className="psy-type-apply"
          data-testid="type-apply-stub"
          onClick={() => {
            setStatusMessage(
              `Type: “${sample}” · ${family} ${size}pt (shaping scaffold — on-canvas P3-17)`,
            );
          }}
        >
          Note in status
        </button>
      </div>
    </div>
  );
}
