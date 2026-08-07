/**
 * ViewportHost — **P1-22**, C18 (`03` §4), `02` §6.
 *
 * Owns the document `<canvas>`, DPR/backing-store sizing, and optional
 * `transferControlToOffscreen`. **React never touches pixels** — only the
 * canvas element and geometry CSS.
 */

import { useEffect, useRef, useState, type CSSProperties } from 'react';

export interface ViewportGeometry {
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly deviceWidth: number;
  readonly deviceHeight: number;
  readonly dpr: number;
}

export interface ViewportHostProps {
  /** CSS size of the viewport host. */
  readonly width: number;
  readonly height: number;
  /**
   * When true (default in Electron worker path), transfer the canvas to an
   * OffscreenCanvas once and never touch it again from React.
   */
  readonly transferToOffscreen?: boolean;
  /** Called once with the OffscreenCanvas (or the canvas itself if not transferring). */
  readonly onSurfaceReady?: (surface: OffscreenCanvas | HTMLCanvasElement, geometry: ViewportGeometry) => void;
  /** Geometry change (resize / DPR). */
  readonly onGeometry?: (geometry: ViewportGeometry) => void;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly 'data-testid'?: string;
}

function measure(_el: HTMLCanvasElement, cssW: number, cssH: number): ViewportGeometry {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const deviceWidth = Math.max(1, Math.round(cssW * dpr));
  const deviceHeight = Math.max(1, Math.round(cssH * dpr));
  return {
    cssWidth: cssW,
    cssHeight: cssH,
    deviceWidth,
    deviceHeight,
    dpr,
  };
}

/**
 * Mount-only canvas host. After Offscreen transfer, the React tree must not
 * call `getContext` on this canvas.
 */
export function ViewportHost(props: ViewportHostProps): React.ReactElement {
  const {
    width,
    height,
    transferToOffscreen = false,
    onSurfaceReady,
    onGeometry,
    className,
    style,
    'data-testid': dataTestId = 'document-canvas',
  } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  /** True once control was handed to OffscreenCanvas (main canvas is then frozen). */
  const transferred = useRef(false);
  /** True once `onSurfaceReady` has fired for this mount. */
  const readyNotified = useRef(false);
  const [geometry, setGeometry] = useState<ViewportGeometry>(() =>
    measure(document.createElement('canvas'), width, height),
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const geo = measure(canvas, width, height);
    // After Offscreen transfer the main-thread canvas is detached — only the
    // OffscreenCanvas can be resized. Until then, keep CSS size and backing
    // store in lockstep (shell ResizeObserver changes width/height often).
    if (!transferred.current) {
      if (canvas.width !== geo.deviceWidth) canvas.width = geo.deviceWidth;
      if (canvas.height !== geo.deviceHeight) canvas.height = geo.deviceHeight;
    }
    setGeometry(geo);
    onGeometry?.(geo);

    if (!readyNotified.current) {
      readyNotified.current = true;
      if (
        transferToOffscreen &&
        typeof canvas.transferControlToOffscreen === 'function'
      ) {
        transferred.current = true;
        const off = canvas.transferControlToOffscreen();
        off.width = geo.deviceWidth;
        off.height = geo.deviceHeight;
        onSurfaceReady?.(off, geo);
      } else {
        onSurfaceReady?.(canvas, geo);
      }
    }
  }, [width, height, transferToOffscreen, onSurfaceReady, onGeometry]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{
        display: 'block',
        width,
        height,
        touchAction: 'none',
        ...style,
      }}
      width={geometry.deviceWidth}
      height={geometry.deviceHeight}
      data-psyclone-viewport="1"
      data-testid={dataTestId}
      data-dpr={String(geometry.dpr)}
    />
  );
}