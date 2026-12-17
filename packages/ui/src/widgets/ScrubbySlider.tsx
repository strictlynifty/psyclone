/**
 * Scrubby slider — **P2-06**, `02` §11.
 *
 * Drag horizontally on the label to scrub the value.
 */

import { useCallback, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

export interface ScrubbySliderProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly onChange: (v: number) => void;
}

export function ScrubbySlider(props: ScrubbySliderProps): ReactNode {
  const { label, value, min, max, step = 1, onChange } = props;
  const start = useRef<{ x: number; v: number } | null>(null);

  const onPointerDown = useCallback(
    (e: ReactPointerEvent) => {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      start.current = { x: e.clientX, v: value };
    },
    [value],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent) => {
      if (!start.current) return;
      const dx = e.clientX - start.current.x;
      const raw = start.current.v + dx * step;
      const snapped = Math.round(raw / step) * step;
      onChange(Math.min(max, Math.max(min, snapped)));
    },
    [max, min, onChange, step],
  );

  const onPointerUp = useCallback(() => {
    start.current = null;
  }, []);

  return (
    <span className="psy-scrubby" data-testid="scrubby">
      <span
        className="psy-scrubby-label"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        {label}
      </span>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        aria-label={label}
        onChange={(e) => {
          onChange(Number(e.target.value));
        }}
      />
    </span>
  );
}
