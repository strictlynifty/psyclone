/**
 * Liquify WarpMesh — **P6-16** host half, mirrors `filters/liquify.rs`.
 * Numbers only (Rule 2). Pixels are warped outside React via sampleWarpedRgba8.
 */

export type LiquifyMode =
  | 'forwardWarp'
  | 'reconstruct'
  | 'smooth'
  | 'twirlCw'
  | 'twirlCcw'
  | 'pucker'
  | 'bloat'
  | 'pushLeft';

export interface WarpMesh {
  readonly cols: number;
  readonly rows: number;
  dx: Float32Array;
  dy: Float32Array;
}

export function identityMesh(cols: number, rows: number): WarpMesh {
  const c = Math.max(2, Math.floor(cols));
  const r = Math.max(2, Math.floor(rows));
  const n = c * r;
  return { cols: c, rows: r, dx: new Float32Array(n), dy: new Float32Array(n) };
}

function meshIndex(m: WarpMesh, c: number, r: number): number | null {
  if (c < 0 || r < 0 || c >= m.cols || r >= m.rows) return null;
  return r * m.cols + c;
}

/** Apply a dab at mesh-space centre (cell units). */
export function applyMeshDab(
  mesh: WarpMesh,
  mode: LiquifyMode,
  cx: number,
  cy: number,
  radius: number,
  strength: number,
  angleRad: number,
): void {
  if (radius <= 0 || strength === 0) return;
  const r2 = radius * radius;
  for (let ry = 0; ry < mesh.rows; ry++) {
    for (let cxI = 0; cxI < mesh.cols; cxI++) {
      const ddx = cxI - cx;
      const ddy = ry - cy;
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 > r2) continue;
      const t = 1 - Math.min(1, Math.max(0, Math.sqrt(d2) / radius));
      const w = t * t * strength;
      const i = meshIndex(mesh, cxI, ry);
      if (i === null) continue;
      switch (mode) {
        case 'forwardWarp':
          mesh.dx[i]! += Math.cos(angleRad) * w;
          mesh.dy[i]! += Math.sin(angleRad) * w;
          break;
        case 'reconstruct':
          mesh.dx[i]! *= 1 - Math.min(1, Math.max(0, w));
          mesh.dy[i]! *= 1 - Math.min(1, Math.max(0, w));
          break;
        case 'smooth':
          mesh.dx[i]! *= 1 - 0.25 * Math.min(1, Math.max(0, w));
          mesh.dy[i]! *= 1 - 0.25 * Math.min(1, Math.max(0, w));
          break;
        case 'twirlCw':
        case 'twirlCcw': {
          const sign = mode === 'twirlCw' ? 1 : -1;
          const a = sign * w * 0.2;
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          const ox = mesh.dx[i]! + ddx;
          const oy = mesh.dy[i]! + ddy;
          mesh.dx[i] = ox * cos - oy * sin - ddx;
          mesh.dy[i] = ox * sin + oy * cos - ddy;
          break;
        }
        case 'pucker':
          mesh.dx[i]! -= ddx * w * 0.15;
          mesh.dy[i]! -= ddy * w * 0.15;
          break;
        case 'bloat':
          mesh.dx[i]! += ddx * w * 0.15;
          mesh.dy[i]! += ddy * w * 0.15;
          break;
        case 'pushLeft': {
          const px = -Math.sin(angleRad);
          const py = Math.cos(angleRad);
          mesh.dx[i]! += px * w;
          mesh.dy[i]! += py * w;
          break;
        }
        default: {
          const _e: never = mode;
          return _e;
        }
      }
    }
  }
}

export function reconstructAll(mesh: WarpMesh): void {
  mesh.dx.fill(0);
  mesh.dy.fill(0);
}

/** True when any displacement is non-zero. */
export function meshHasDisplacement(mesh: WarpMesh): boolean {
  for (let i = 0; i < mesh.dx.length; i++) {
    if (mesh.dx[i] !== 0 || mesh.dy[i] !== 0) return true;
  }
  return false;
}

function sampleMeshDisp(
  mesh: WarpMesh,
  u: number,
  v: number,
): { dx: number; dy: number } {
  const cols = mesh.cols;
  const rows = mesh.rows;
  const x = Math.min(cols - 1.001, Math.max(0, u * (cols - 1)));
  const y = Math.min(rows - 1.001, Math.max(0, v * (rows - 1)));
  const c0 = Math.floor(x);
  const r0 = Math.floor(y);
  const c1 = Math.min(cols - 1, c0 + 1);
  const r1 = Math.min(rows - 1, r0 + 1);
  const fx = x - c0;
  const fy = y - r0;
  const i00 = r0 * cols + c0;
  const i10 = r0 * cols + c1;
  const i01 = r1 * cols + c0;
  const i11 = r1 * cols + c1;
  const dx =
    mesh.dx[i00]! * (1 - fx) * (1 - fy) +
    mesh.dx[i10]! * fx * (1 - fy) +
    mesh.dx[i01]! * (1 - fx) * fy +
    mesh.dx[i11]! * fx * fy;
  const dy =
    mesh.dy[i00]! * (1 - fx) * (1 - fy) +
    mesh.dy[i10]! * fx * (1 - fy) +
    mesh.dy[i01]! * (1 - fx) * fy +
    mesh.dy[i11]! * fx * fy;
  return { dx, dy };
}

function bilinearSample(
  src: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  x: number,
  y: number,
  out: Uint8ClampedArray,
  oi: number,
): void {
  const x0 = Math.min(w - 1, Math.max(0, Math.floor(x)));
  const y0 = Math.min(h - 1, Math.max(0, Math.floor(y)));
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;
  for (let c = 0; c < 4; c++) {
    const v =
      src[i00 + c]! * (1 - fx) * (1 - fy) +
      src[i10 + c]! * fx * (1 - fy) +
      src[i01 + c]! * (1 - fx) * fy +
      src[i11 + c]! * fx * fy;
    out[oi + c] = Math.round(Math.min(255, Math.max(0, v)));
  }
}

/**
 * Sample warped source into dest (same size). Mesh covers [0,w)×[0,h).
 * Short buffers no-op.
 */
export function sampleWarpedRgba8(
  src: Uint8ClampedArray | Uint8Array,
  dst: Uint8ClampedArray,
  width: number,
  height: number,
  mesh: WarpMesh,
): void {
  const w = width | 0;
  const h = height | 0;
  const n = w * h;
  if (src.length < n * 4 || dst.length < n * 4 || mesh.cols < 2 || mesh.rows < 2) {
    return;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = w <= 1 ? 0 : x / (w - 1);
      const v = h <= 1 ? 0 : y / (h - 1);
      const { dx, dy } = sampleMeshDisp(mesh, u, v);
      const sx = x + dx;
      const sy = y + dy;
      bilinearSample(src, w, h, sx, sy, dst, (y * w + x) * 4);
    }
  }
}
