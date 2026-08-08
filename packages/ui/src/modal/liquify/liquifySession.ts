/**
 * Liquify session state — **P6-16**. Mesh only (Rule 2); pixels warped at commit.
 */

import type { LiquifyTool } from './Liquify.js';
import {
  applyMeshDab,
  identityMesh,
  meshHasDisplacement,
  reconstructAll,
  type LiquifyMode,
  type WarpMesh,
} from './warpMesh.js';

export interface LiquifySessionState {
  readonly active: boolean;
  readonly tool: LiquifyTool;
  readonly size: number;
  readonly density: number;
  readonly pressure: number;
  readonly meshCols: number;
  readonly meshRows: number;
  readonly hasDisplacement: boolean;
}

let active = false;
let tool: LiquifyTool = 'forwardWarp';
let size = 64;
let density = 50;
let pressure = 50;
let mesh: WarpMesh | null = null;
let docW = 0;
let docH = 0;

function toolToMode(t: LiquifyTool): LiquifyMode {
  return t;
}

export function beginLiquifySession(docWidth: number, docHeight: number): void {
  docW = Math.max(1, docWidth);
  docH = Math.max(1, docHeight);
  // Mesh ~16–64 cells on the long side.
  const long = Math.max(docW, docH);
  const cells = Math.min(64, Math.max(16, Math.round(long / 32)));
  const aspect = docW / docH;
  let cols: number;
  let rows: number;
  if (aspect >= 1) {
    cols = cells;
    rows = Math.max(2, Math.round(cells / aspect));
  } else {
    rows = cells;
    cols = Math.max(2, Math.round(cells * aspect));
  }
  mesh = identityMesh(cols, rows);
  active = true;
  tool = 'forwardWarp';
  size = Math.min(500, Math.max(8, Math.round(long / 8)));
  density = 50;
  pressure = 50;
}

export function endLiquifySession(): void {
  active = false;
  mesh = null;
  docW = 0;
  docH = 0;
}

export function isLiquifyActive(): boolean {
  return active;
}

export function getLiquifySession(): LiquifySessionState {
  return {
    active,
    tool,
    size,
    density,
    pressure,
    meshCols: mesh?.cols ?? 0,
    meshRows: mesh?.rows ?? 0,
    hasDisplacement: mesh ? meshHasDisplacement(mesh) : false,
  };
}

export function setLiquifyTool(t: LiquifyTool): void {
  tool = t;
}

export function setLiquifySize(n: number): void {
  size = Math.min(500, Math.max(1, Math.floor(n)));
}

export function setLiquifyDensity(n: number): void {
  density = Math.min(100, Math.max(0, Math.floor(n)));
}

export function setLiquifyPressure(n: number): void {
  pressure = Math.min(100, Math.max(0, Math.floor(n)));
}

/**
 * Apply a dab at document-space point. Mesh coords scale with doc size.
 * angleRad is stroke direction (0 = +x).
 */
export function liquifyDabAtDoc(
  docX: number,
  docY: number,
  angleRad = 0,
): void {
  if (!mesh || !active || docW < 1 || docH < 1) return;
  const cx = (docX / docW) * (mesh.cols - 1);
  const cy = (docY / docH) * (mesh.rows - 1);
  const radiusMesh =
    (size / Math.max(docW, docH)) * Math.max(mesh.cols, mesh.rows) * 0.5;
  const strength = (pressure / 100) * (0.35 + (density / 100) * 0.65);
  applyMeshDab(mesh, toolToMode(tool), cx, cy, radiusMesh, strength, angleRad);
}

export function liquifyReconstructAll(): void {
  if (mesh) reconstructAll(mesh);
}

/** Snapshot mesh for commit (copy). */
export function takeLiquifyMesh(): WarpMesh | null {
  if (!mesh) return null;
  return {
    cols: mesh.cols,
    rows: mesh.rows,
    dx: new Float32Array(mesh.dx),
    dy: new Float32Array(mesh.dy),
  };
}
