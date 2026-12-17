/**
 * Gradient editor — **P2-25**, `06` §4.8.
 */

import { useState, type ReactNode } from 'react';

export interface GradStop {
  readonly t: number;
  readonly color: string;
}

export interface GradientEditorProps {
  readonly stops?: readonly GradStop[];
  readonly onChange?: (stops: readonly GradStop[]) => void;
}

const DEFAULT: GradStop[] = [
  { t: 0, color: '#000000' },
  { t: 1, color: '#ffffff' },
];

export function GradientEditor(props: GradientEditorProps): ReactNode {
  const [stops, setStops] = useState<GradStop[]>(() => [...(props.stops ?? DEFAULT)]);
  const css = `linear-gradient(90deg, ${stops.map((s) => `${s.color} ${s.t * 100}%`).join(', ')})`;

  return (
    <div className="psy-grad-editor" data-testid="gradient-editor">
      <div
        className="psy-grad-bar"
        style={{ height: 24, borderRadius: 4, background: css, border: '1px solid #444' }}
      />
      <div className="psy-grad-stops">
        {stops.map((s, i) => (
          <label key={i} style={{ marginRight: 8, fontSize: 12 }}>
            {Math.round(s.t * 100)}%
            <input
              type="color"
              value={s.color}
              onChange={(e) => {
                const next = stops.map((st, j) =>
                  j === i ? { ...st, color: e.target.value } : st,
                );
                setStops(next);
                props.onChange?.(next);
              }}
            />
          </label>
        ))}
      </div>
    </div>
  );
}
