/**
 * Curves editor — **P2-10**, `01` §5.1.
 *
 * Editable polyline → 256 LUT. Histogram backdrop optional.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RE, type ReactNode } from 'react';

export interface CurvePoint {
  readonly x: number; // 0..1
  readonly y: number; // 0..1
}

export interface CurveEditorProps {
  readonly width?: number;
  readonly height?: number;
  readonly points?: readonly CurvePoint[];
  /** Optional histogram 256 bins, normalized 0..1. */
  readonly histogram?: readonly number[];
  readonly onChange?: (lut: Uint8Array, points: readonly CurvePoint[]) => void;
}

const DEFAULT_POINTS: CurvePoint[] = [
  { x: 0, y: 0 },
  { x: 1, y: 1 },
];

/** Sample polyline as 256-entry LUT. */
export function pointsToLut(points: readonly CurvePoint[]): Uint8Array {
  const pts = [...points].sort((a, b) => a.x - b.x);
  if (pts.length === 0) {
    return Uint8Array.from({ length: 256 }, (_, i) => i);
  }
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let y = pts[0]!.y;
    if (t <= pts[0]!.x) y = pts[0]!.y;
    else if (t >= pts[pts.length - 1]!.x) y = pts[pts.length - 1]!.y;
    else {
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k]!;
        const b = pts[k + 1]!;
        if (t >= a.x && t <= b.x) {
          const u = (t - a.x) / Math.max(1e-9, b.x - a.x);
          y = a.y + (b.y - a.y) * u;
          break;
        }
      }
    }
    lut[i] = Math.round(Math.min(1, Math.max(0, y)) * 255);
  }
  return lut;
}

export function CurveEditor(props: CurveEditorProps): ReactNode {
  const w = props.width ?? 256;
  const h = props.height ?? 256;
  const [points, setPoints] = useState<CurvePoint[]>(
    () => [...(props.points ?? DEFAULT_POINTS)],
  );
  const drag = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const lut = useMemo(() => pointsToLut(points), [points]);

  const redraw = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, w, h);
    // histogram
    if (props.histogram && props.histogram.length === 256) {
      ctx.fillStyle = 'rgba(80,80,120,0.5)';
      for (let i = 0; i < 256; i++) {
        const bh = (props.histogram[i] ?? 0) * h;
        ctx.fillRect((i / 255) * w, h - bh, w / 256 + 0.5, bh);
      }
    }
    // grid
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const p = (i / 4) * w;
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
    }
    ctx.stroke();
    // curve
    ctx.strokeStyle = '#8cf';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 256; i++) {
      const x = (i / 255) * w;
      const y = h - ((lut[i] ?? 0) / 255) * h;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // handles
    for (const p of points) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(p.x * w, h - p.y * h, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [h, lut, points, props.histogram, w]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  const toNorm = (e: RE<HTMLCanvasElement>): CurvePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, 1 - (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  return (
    <canvas
      ref={canvasRef}
      data-testid="curve-editor"
      className="psy-curve-editor"
      width={w}
      height={h}
      style={{ width: w, height: h, touchAction: 'none', cursor: 'crosshair' }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const p = toNorm(e);
        // hit existing
        let idx = points.findIndex(
          (q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.05,
        );
        if (idx < 0) {
          const next = [...points, p].sort((a, b) => a.x - b.x);
          setPoints(next);
          idx = next.findIndex((q) => q.x === p.x && q.y === p.y);
          props.onChange?.(pointsToLut(next), next);
        }
        drag.current = idx;
      }}
      onPointerMove={(e) => {
        if (drag.current === null) return;
        const p = toNorm(e);
        const next = points.map((q, i) => (i === drag.current ? p : q));
        next.sort((a, b) => a.x - b.x);
        setPoints(next);
        props.onChange?.(pointsToLut(next), next);
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
    />
  );
}