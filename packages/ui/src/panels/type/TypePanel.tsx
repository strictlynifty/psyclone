/**
 * Character / Type panel — **P3-18**.
 * Settings feed the Type **tool** (toolbar “T”): click canvas → modal edit →
 * Ctrl+Enter commits a new raster type layer (P3-17).
 */

import { useEffect, useState, type ReactNode } from 'react';

import {
  canLoadHostFontData,
  listHostFontFamilies,
  type HostFontFamily,
} from '@psyclone/platform';
import { useSessionStore } from '@psyclone/ui-state';

import { typeToolSettings } from '../../viewport/useTypeTool.js';

export function TypePanel(): ReactNode {
  const [fonts, setFonts] = useState<HostFontFamily[]>([]);
  const [family, setFamily] = useState(typeToolSettings.family);
  const [size, setSize] = useState(typeToolSettings.sizePx);
  const [sample, setSample] = useState(typeToolSettings.sample);
  const [status, setStatus] = useState('Loading fonts…');
  const setActiveTool = useSessionStore((s) => s.setActiveTool);
  const setStatusMessage = useSessionStore((s) => s.setStatusMessage);

  useEffect(() => {
    let cancelled = false;
    void listHostFontFamilies().then((list) => {
      if (cancelled) return;
      setFonts(list);
      if (list[0] && !list.some((f) => f.family === family)) {
        setFamily(list[0].family);
        typeToolSettings.family = list[0].family;
      }
      const lfa = canLoadHostFontData();
      setStatus(
        lfa
          ? `${list.length} faces (Local Font Access)`
          : `${list.length} standard families`,
      );
    });
    return () => {
      cancelled = true;
    };
  }, [family]);

  const syncSettings = (next: {
    family?: string;
    size?: number;
    sample?: string;
  }): void => {
    if (next.family !== undefined) {
      setFamily(next.family);
      typeToolSettings.family = next.family;
    }
    if (next.size !== undefined) {
      setSize(next.size);
      typeToolSettings.sizePx = next.size;
    }
    if (next.sample !== undefined) {
      setSample(next.sample);
      typeToolSettings.sample = next.sample;
    }
  };

  return (
    <div className="psy-type-panel" data-testid="type-panel">
      <div className="psy-layers-header">
        <span>Type</span>
        <span className="psy-layers-doc">{status}</span>
      </div>
      <div className="psy-type-body">
        <p className="psy-panel-hint">
          Set family/size (and optional seed text), activate the{' '}
          <strong>Type tool (T)</strong>, <strong>click the canvas</strong> to place
          a caret, type (Enter = new line), then <strong>Ctrl+Enter</strong> to
          commit a new raster layer. Esc cancels. Not a live type layer yet.
        </p>
        <label className="psy-options-control">
          <span className="psy-options-label">Family</span>
          <select
            className="psy-layer-blend"
            style={{ maxWidth: '100%', width: '100%' }}
            value={family}
            data-testid="type-family"
            onChange={(e) => {
              syncSettings({ family: e.target.value });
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
              syncSettings({ size: Number(e.target.value) || 12 });
            }}
          />
        </label>
        <label
          className="psy-options-control"
          style={{ flexDirection: 'column', alignItems: 'stretch' }}
        >
          <span className="psy-options-label">Sample text</span>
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
              syncSettings({ sample: e.target.value });
            }}
          />
        </label>
        <button
          type="button"
          className="psy-type-apply"
          data-testid="type-activate-tool"
          onClick={() => {
            syncSettings({});
            setActiveTool('type');
            setStatusMessage(
              `Type tool — click canvas · type · Ctrl+Enter commit (seed: “${typeToolSettings.sample}”)`,
            );
          }}
        >
          Activate Type tool
        </button>
      </div>
    </div>
  );
}
