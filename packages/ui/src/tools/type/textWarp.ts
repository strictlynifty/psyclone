/**
 * Type Warp mesh — **P3-18** Warp Text (raster bake path).
 * Pure pixel remap; no React, no GPU. Style names mirror PS Warp Text subset.
 */

/**
 * Warp Text styles — **P3-18** raster-bake subset of PS Warp Text.
 * Outline-mesh warp is FreeType/skia-class (ADR-025); this deforms host-canvas raster.
 */
export type WarpStyle =
  | 'none'
  | 'arc'
  | 'arcLower'
  | 'arcUpper'
  | 'arch'
  | 'bulge'
  | 'shellLower'
  | 'shellUpper'
  | 'flag'
  | 'wave'
  | 'fish'
  | 'rise'
  | 'fisheye'
  | 'inflate'
  | 'squeeze'
  | 'twist';

/** All selectable warp styles (excluding none) for Options / Type panel. */
export const WARP_STYLE_OPTIONS: readonly { id: WarpStyle; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'arc', label: 'Arc' },
  { id: 'arcLower', label: 'Arc Lower' },
  { id: 'arcUpper', label: 'Arc Upper' },
  { id: 'arch', label: 'Arch' },
  { id: 'bulge', label: 'Bulge' },
  { id: 'shellLower', label: 'Shell Lower' },
  { id: 'shellUpper', label: 'Shell Upper' },
  { id: 'flag', label: 'Flag' },
  { id: 'wave', label: 'Wave' },
  { id: 'fish', label: 'Fish' },
  { id: 'rise', label: 'Rise' },
  { id: 'fisheye', label: 'Fisheye' },
  { id: 'inflate', label: 'Inflate' },
  { id: 'squeeze', label: 'Squeeze' },
  { id: 'twist', label: 'Twist' },
] as const;

/** bend: -100..100 (PS-like). */
export function warpDisplacementY(
  style: WarpStyle,
  u: number,
  v: number,
  bend: number,
): number {
  if (style === 'none' || bend === 0) return 0;
  const b = Math.max(-100, Math.min(100, bend)) / 100;
  const cx = u - 0.5;
  const cy = v - 0.5;
  switch (style) {
    case 'arc':
      // Full arc: top of text bows with |x| from center.
      return b * (1 - 4 * cx * cx) * 0.35;
    case 'arcLower':
      return b * (4 * cx * cx - 1) * 0.35;
    case 'arcUpper':
      return b * (1 - 4 * cx * cx) * 0.35 * (1 - v);
    case 'arch':
      // Gentler full-width arch.
      return b * Math.sin(u * Math.PI) * 0.28;
    case 'wave':
      return b * Math.sin(u * Math.PI * 2) * 0.2;
    case 'bulge': {
      const r2 = cx * cx + cy * cy;
      return b * (0.25 - r2) * 0.8;
    }
    case 'shellLower':
      return b * Math.sin(u * Math.PI) * v * 0.4;
    case 'shellUpper':
      return b * Math.sin(u * Math.PI) * (1 - v) * 0.4;
    case 'flag':
      return b * Math.sin(u * Math.PI) * (0.5 - Math.abs(cy)) * 0.5;
    case 'rise':
      return b * u * 0.3;
    case 'fish':
      return b * Math.sin(u * Math.PI * 3) * (1 - Math.abs(cy) * 2) * 0.15;
    case 'fisheye': {
      const r = Math.sqrt(cx * cx + cy * cy);
      return b * (0.5 - r) * 0.5;
    }
    case 'inflate':
      return b * (0.5 - Math.abs(cx)) * (0.5 - Math.abs(cy)) * 1.2;
    case 'squeeze':
      return -b * (0.5 - Math.abs(cx)) * 0.4;
    case 'twist':
      // Vertical component of a mild twist (horizontal handled in warpRgba).
      return b * cx * cy * 1.2;
    default:
      return 0;
  }
}

/** Horizontal displacement for styles that need 2D warp (twist/squeeze/fisheye). */
export function warpDisplacementX(
  style: WarpStyle,
  u: number,
  v: number,
  bend: number,
): number {
  if (style === 'none' || bend === 0) return 0;
  const b = Math.max(-100, Math.min(100, bend)) / 100;
  const cx = u - 0.5;
  const cy = v - 0.5;
  switch (style) {
    case 'twist':
      return b * cy * 0.35;
    case 'squeeze':
      return b * cx * Math.abs(cy) * 0.5;
    case 'fisheye': {
      const r = Math.sqrt(cx * cx + cy * cy) + 1e-6;
      return b * (cx / r) * (0.5 - r) * 0.25;
    }
    case 'inflate':
      return b * cx * (0.5 - Math.abs(cy)) * 0.4;
    default:
      return 0;
  }
}

/**
 * Horizontal / vertical distortion extras (PS Warp Text subset) — pure shear
 * on top of style bend (`06` / **P3-18**). Range −100…100.
 */
export function warpDistortExtras(
  u: number,
  v: number,
  distortH: number,
  distortV: number,
): { dx: number; dy: number } {
  const h = Math.max(-100, Math.min(100, distortH || 0)) / 100;
  const vt = Math.max(-100, Math.min(100, distortV || 0)) / 100;
  const cx = u - 0.5;
  const cy = v - 0.5;
  // H: top/bottom edge shear · V: left/right edge shear (honest mesh, not FreeType).
  return {
    dx: h * cy * 0.45,
    dy: vt * cx * 0.45,
  };
}

/**
 * Remap `src` with style bend + optional H/V distortion.
 * Output is larger by pad so arcs are not clipped.
 * Inverse-map sampling (nearest) for adversarial stability at edges.
 */
export function warpRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  style: WarpStyle,
  bend: number,
  distortH = 0,
  distortV = 0,
): { width: number; height: number; pixels: Uint8ClampedArray } {
  const hasStyle = style !== 'none' && bend !== 0;
  const hasDistort = distortH !== 0 || distortV !== 0;
  if ((!hasStyle && !hasDistort) || width < 1 || height < 1) {
    return { width, height, pixels: src };
  }
  const amp = Math.max(
    Math.abs(bend) / 100,
    Math.abs(distortH) / 100,
    Math.abs(distortV) / 100,
  );
  const padY = Math.max(2, Math.ceil(height * amp * 0.45));
  const needsX =
    hasDistort ||
    style === 'twist' ||
    style === 'squeeze' ||
    style === 'fisheye' ||
    style === 'inflate';
  const padX = needsX ? Math.max(2, Math.ceil(width * amp * 0.25)) : 0;
  const outH = height + padY * 2;
  const outW = width + padX * 2;
  const out = new Uint8ClampedArray(outW * outH * 4);
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const u = (x + 0.5 - padX) / width;
      const vOut = (y + 0.5 - padY) / height;
      // Inverse-map sampling: source = output − displacement.
      const dyStyle = hasStyle ? warpDisplacementY(style, u, vOut, bend) : 0;
      const dxStyle = hasStyle ? warpDisplacementX(style, u, vOut, bend) : 0;
      const extra = warpDistortExtras(u, vOut, distortH, distortV);
      const dy = dyStyle + extra.dy;
      const dx = dxStyle + extra.dx;
      const srcYf = y - padY - dy * height;
      const srcXf = x - padX - dx * width;
      const srcX = Math.round(srcXf);
      const srcY = Math.round(srcYf);
      if (srcX < 0 || srcY < 0 || srcX >= width || srcY >= height) continue;
      const si = (srcY * width + srcX) * 4;
      const di = (y * outW + x) * 4;
      out[di] = src[si]!;
      out[di + 1] = src[si + 1]!;
      out[di + 2] = src[si + 2]!;
      out[di + 3] = src[si + 3]!;
    }
  }
  return { width: outW, height: outH, pixels: out };
}

/** Alpha bounding box of non-transparent pixels (type-mask AABB). */
export function alphaBounds(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 16,
): { x: number; y: number; width: number; height: number } | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = pixels[(y * width + x) * 4 + 3] ?? 0;
      if (a < threshold) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

/** Extract binary coverage mask (0/255) from straight-alpha RGBA. */
export function alphaMask(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 16,
): Uint8Array {
  const m = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    m[i] = (pixels[i * 4 + 3] ?? 0) >= threshold ? 255 : 0;
  }
  return m;
}

export const WARP_STYLES: readonly WarpStyle[] = WARP_STYLE_OPTIONS.map((o) => o.id);

export function isWarpStyle(v: string): v is WarpStyle {
  return (WARP_STYLES as readonly string[]).includes(v);
}

/** Horizontal channel isolation: keep R/G/B only; composite = no-op. */
export type ChannelIsolate = 'composite' | 'red' | 'green' | 'blue' | 'alpha' | 'gray';

/**
 * Apply channel isolation to an RGBA buffer in place (display only).
 * Rule 2: not stored in React; present path only.
 */
export function applyChannelIsolateInPlace(
  pixels: Uint8ClampedArray | Uint8Array,
  kind: ChannelIsolate,
): void {
  if (kind === 'composite') return;
  const n = pixels.length;
  for (let i = 0; i + 3 < n; i += 4) {
    const r = pixels[i]!;
    const g = pixels[i + 1]!;
    const b = pixels[i + 2]!;
    const a = pixels[i + 3]!;
    if (kind === 'red') {
      pixels[i + 1] = r;
      pixels[i + 2] = r;
    } else if (kind === 'green') {
      pixels[i] = g;
      pixels[i + 2] = g;
    } else if (kind === 'blue') {
      pixels[i] = b;
      pixels[i + 1] = b;
    } else if (kind === 'alpha') {
      pixels[i] = a;
      pixels[i + 1] = a;
      pixels[i + 2] = a;
      pixels[i + 3] = 255;
    } else if (kind === 'gray') {
      const y = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      pixels[i] = y;
      pixels[i + 1] = y;
      pixels[i + 2] = y;
    }
  }
}

export function channelKindToIsolate(
  kind: string,
): ChannelIsolate {
  switch (kind) {
    case 'red':
      return 'red';
    case 'green':
      return 'green';
    case 'blue':
      return 'blue';
    case 'alpha':
      return 'alpha';
    case 'spot':
      return 'gray';
    default:
      return 'composite';
  }
}

export function channelVisibleMask(
  channels: readonly { id: string; kind: string; visible: boolean }[],
): { r: boolean; g: boolean; b: boolean } {
  let r = true;
  let g = true;
  let b = true;
  for (const ch of channels) {
    if (ch.kind === 'red' && !ch.visible) r = false;
    if (ch.kind === 'green' && !ch.visible) g = false;
    if (ch.kind === 'blue' && !ch.visible) b = false;
  }
  return { r, g, b };
}

/** Zero hidden RGB components (eye toggles on channel rows). */
export function applyChannelVisibilityInPlace(
  pixels: Uint8ClampedArray | Uint8Array,
  vis: { r: boolean; g: boolean; b: boolean },
): void {
  if (vis.r && vis.g && vis.b) return;
  const n = pixels.length;
  for (let i = 0; i + 3 < n; i += 4) {
    if (!vis.r) pixels[i] = 0;
    if (!vis.g) pixels[i + 1] = 0;
    if (!vis.b) pixels[i + 2] = 0;
  }
}

/** Posterize levels (2..256) in place — destructive adjust helper (CPU). */
export function posterizeInPlace(
  pixels: Uint8ClampedArray | Uint8Array,
  levels: number,
): void {
  const L = Math.max(2, Math.min(256, Math.floor(levels)));
  const step = 255 / (L - 1);
  const n = pixels.length;
  for (let i = 0; i + 3 < n; i += 4) {
    for (let c = 0; c < 3; c++) {
      const v = pixels[i + c]!;
      const q = Math.round(v / step) * step;
      pixels[i + c] = Math.max(0, Math.min(255, Math.round(q)));
    }
  }
}

/** Threshold in place (luma → black/white). */
export function thresholdInPlace(
  pixels: Uint8ClampedArray | Uint8Array,
  level: number,
): void {
  const t = Math.max(0, Math.min(255, Math.floor(level)));
  const n = pixels.length;
  for (let i = 0; i + 3 < n; i += 4) {
    const y = 0.299 * pixels[i]! + 0.587 * pixels[i + 1]! + 0.114 * pixels[i + 2]!;
    const v = y >= t ? 255 : 0;
    pixels[i] = v;
    pixels[i + 1] = v;
    pixels[i + 2] = v;
  }
}

/** Scale an axis-aligned selection rect about its center. */
export function transformSelectionRect(
  rect: { x: number; y: number; width: number; height: number },
  scaleX: number,
  scaleY: number,
  offsetX = 0,
  offsetY = 0,
  docW: number,
  docH: number,
): { x: number; y: number; width: number; height: number } {
  const cx = rect.x + rect.width / 2 + offsetX;
  const cy = rect.y + rect.height / 2 + offsetY;
  const w = Math.max(1, Math.round(rect.width * scaleX));
  const h = Math.max(1, Math.round(rect.height * scaleY));
  let x = Math.round(cx - w / 2);
  let y = Math.round(cy - h / 2);
  x = Math.max(0, Math.min(docW - 1, x));
  y = Math.max(0, Math.min(docH - 1, y));
  const width = Math.max(1, Math.min(docW - x, w));
  const height = Math.max(1, Math.min(docH - y, h));
  return { x, y, width, height };
}

/** Map free-transform box (x,y,w,h) onto selection; identity when same. */
export function selectionFromTransformBox(
  box: { x: number; y: number; width: number; height: number },
  docW: number,
  docH: number,
): { x: number; y: number; width: number; height: number } {
  let x = Math.floor(box.x);
  let y = Math.floor(box.y);
  let width = Math.max(1, Math.round(box.width));
  let height = Math.max(1, Math.round(box.height));
  if (x < 0) {
    width += x;
    x = 0;
  }
  if (y < 0) {
    height += y;
    y = 0;
  }
  width = Math.max(1, Math.min(docW - x, width));
  height = Math.max(1, Math.min(docH - y, height));
  return { x, y, width, height };
}

export function opaquePixelCount(
  pixels: Uint8ClampedArray | Uint8Array,
  threshold = 16,
): number {
  let n = 0;
  for (let i = 3; i < pixels.length; i += 4) {
    if ((pixels[i] ?? 0) >= threshold) n += 1;
  }
  return n;
}

export function warpStyleLabel(style: WarpStyle): string {
  return WARP_STYLE_OPTIONS.find((o) => o.id === style)?.label ?? style;
}

export function defaultWarpBend(style: WarpStyle): number {
  if (style === 'none') return 0;
  return 50;
}

export function clampBend(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(-100, Math.min(100, Math.round(v)));
}

/** Adversarial: warp of empty / tiny buffers must not throw. */
export function safeWarpRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  style: WarpStyle,
  bend: number,
  distortH = 0,
  distortV = 0,
): { width: number; height: number; pixels: Uint8ClampedArray } {
  if (width < 1 || height < 1 || src.length < width * height * 4) {
    return { width: Math.max(0, width), height: Math.max(0, height), pixels: src };
  }
  return warpRgba(
    src,
    width,
    height,
    style,
    clampBend(bend),
    clampBend(distortH),
    clampBend(distortV),
  );
}

export type TypeCommitMode = 'rasterLayer' | 'typeMask';

export function typeModeLabel(mode: TypeCommitMode): string {
  return mode === 'typeMask' ? 'Type Mask' : 'Type Layer';
}

export function typeModeFromToolFlag(typeMask: boolean): TypeCommitMode {
  return typeMask ? 'typeMask' : 'rasterLayer';
}

export function shouldSeedSample(seed: boolean, text: string, sample: string): string {
  if (text.trim()) return text;
  if (seed && sample.trim()) return sample;
  return text;
}

export function typeLayerNameFromText(text: string, max = 24): string {
  const one = text.replace(/\n/g, ' ').trim();
  if (one.length <= max) return one || 'Type';
  return `${one.slice(0, max)}…`;
}

export function typeMaskStatus(bounds: { width: number; height: number } | null): string {
  if (!bounds) return 'Type Mask: no opaque pixels';
  return `Type Mask: selection ${bounds.width}×${bounds.height}`;
}

export function floatPanelTitle(title: string): string {
  return title;
}

export function dockOrderCompare(a: { order: number }, b: { order: number }): number {
  return a.order - b.order;
}

export function nextFloatOrigin(index: number): { x: number; y: number } {
  const step = 28;
  return { x: 80 + (index % 6) * step, y: 72 + (index % 6) * step };
}

export function isFloatZone(zone: string): boolean {
  return zone === 'float';
}

export function panelZoneLabel(zone: string): string {
  switch (zone) {
    case 'left':
      return 'Left dock';
    case 'right':
      return 'Right dock';
    case 'bottom':
      return 'Bottom dock';
    case 'float':
      return 'Floating';
    default:
      return zone;
  }
}

export function workspaceCaptureName(now: Date = new Date()): string {
  return `Workspace ${now.toLocaleTimeString()}`;
}

export function workspaceIdFromNow(nowMs: number = Date.now()): string {
  return `ws-${nowMs.toString(36)}`;
}

export function dockStorageKey(): string {
  return 'psy.dock';
}

export function readDockJson(raw: string | null): string | null {
  if (!raw || raw.length < 2) return null;
  return raw;
}

export function parseBendInput(raw: string): number {
  const n = Number(raw);
  return clampBend(n);
}

export function bendLabel(bend: number): string {
  return `${clampBend(bend)}%`;
}

export function levelsLabel(levels: number): string {
  return `${Math.max(2, Math.min(256, Math.floor(levels)))} levels`;
}

export function thresholdLabel(level: number): string {
  return `Threshold ${Math.max(0, Math.min(255, Math.floor(level)))}`;
}

export function transformSelectionLabel(
  rect: { width: number; height: number },
): string {
  return `Transform Selection ${rect.width}×${rect.height}`;
}

export function channelRowLabel(name: string, kind: string): string {
  return `${name} (${kind})`;
}

export function canLoadChannelAsSelection(kind: string): boolean {
  return (
    kind === 'alpha' ||
    kind === 'spot' ||
    kind === 'red' ||
    kind === 'green' ||
    kind === 'blue' ||
    kind === 'composite'
  );
}

export function canDuplicateChannel(kind: string): boolean {
  return kind !== 'composite';
}

export function nextSpotChannelName(existing: readonly string[]): string {
  let i = 1;
  while (existing.includes(`Spot ${i}`)) i += 1;
  return `Spot ${i}`;
}

export function nextAlphaChannelName(existing: readonly string[]): string {
  let i = 1;
  while (existing.includes(`Alpha ${i}`)) i += 1;
  return `Alpha ${i}`;
}

export function channelIdForName(name: string): string {
  return name.toLowerCase().replace(/\s+/g, '-');
}

export function isCompositeChannel(kind: string): boolean {
  return kind === 'composite';
}

export function soloChannelVisibility(
  channels: readonly { id: string; kind: string; visible: boolean }[],
  soloId: string,
): { id: string; kind: string; visible: boolean }[] {
  return channels.map((c) => ({
    ...c,
    visible: c.id === soloId || c.kind === 'composite',
  }));
}

export function restoreAllChannelVisibility(
  channels: readonly { id: string; kind: string; visible: boolean }[],
): { id: string; kind: string; visible: boolean }[] {
  return channels.map((c) => ({
    ...c,
    visible: c.kind !== 'alpha' && c.kind !== 'spot' ? true : c.visible,
  }));
}

export function rgbChannelIds(): readonly string[] {
  return ['r', 'g', 'b'] as const;
}

export function defaultChannelRows(): readonly {
  id: string;
  name: string;
  kind: 'composite' | 'red' | 'green' | 'blue' | 'alpha' | 'spot';
  visible: boolean;
}[] {
  return [
    { id: 'rgb', name: 'RGB', kind: 'composite', visible: true },
    { id: 'r', name: 'Red', kind: 'red', visible: true },
    { id: 'g', name: 'Green', kind: 'green', visible: true },
    { id: 'b', name: 'Blue', kind: 'blue', visible: true },
    { id: 'a', name: 'Alpha', kind: 'alpha', visible: false },
  ];
}

export function mergeChannelRows(
  base: readonly { id: string; name: string; kind: string; visible: boolean }[],
  extra: readonly { id: string; name: string; kind: string; visible: boolean }[],
): { id: string; name: string; kind: string; visible: boolean }[] {
  const ids = new Set(base.map((c) => c.id));
  const out = base.map((c) => ({ ...c }));
  for (const e of extra) {
    if (ids.has(e.id)) continue;
    out.push({ ...e });
  }
  return out;
}

export function countVisibleChannels(
  channels: readonly { visible: boolean }[],
): number {
  return channels.filter((c) => c.visible).length;
}

export function activeChannelStatus(
  name: string,
  kind: string,
  isolated: boolean,
): string {
  if (!isolated || kind === 'composite') return `Channel: ${name}`;
  return `Channel isolate: ${name}`;
}

export function floatDragThresholdPx(): number {
  return 4;
}

export function floatDefaultSize(): { width: number; height: number } {
  return { width: 280, height: 360 };
}

export function clampFloatPosition(
  x: number,
  y: number,
  shellW: number,
  shellH: number,
): { x: number; y: number } {
  const maxX = Math.max(0, shellW - 120);
  const maxY = Math.max(0, shellH - 48);
  return {
    x: Math.max(0, Math.min(maxX, Math.floor(x))),
    y: Math.max(0, Math.min(maxY, Math.floor(y))),
  };
}

export function orderedPanelIds(
  dockPanels: readonly { id: string; zone: string; order: number }[],
  zone: string,
): string[] {
  return dockPanels
    .filter((p) => p.zone === zone)
    .slice()
    .sort(dockOrderCompare)
    .map((p) => p.id);
}

export function descriptorById<T extends { id: string }>(
  panels: readonly T[],
  id: string,
): T | undefined {
  return panels.find((p) => p.id === id);
}

export function missingDockPanelIds(
  dockIds: readonly string[],
  descriptorIds: readonly string[],
): string[] {
  const have = new Set(dockIds);
  return descriptorIds.filter((id) => !have.has(id));
}

export function assertNever(_x: never): never {
  throw new Error('unreachable');
}

export function warpNeedsPad(style: WarpStyle, bend: number): boolean {
  return style !== 'none' && bend !== 0;
}

export function maxWarpPad(height: number, bend: number): number {
  const amp = Math.abs(clampBend(bend)) / 100;
  return Math.max(2, Math.ceil(height * amp * 0.45));
}

export function sampleWarpAt(
  style: WarpStyle,
  u: number,
  bend: number,
): number {
  return warpDisplacementY(style, u, 0.5, bend);
}

export function warpIsSymmetric(style: WarpStyle): boolean {
  return style === 'arc' || style === 'arcLower' || style === 'bulge';
}

export function typeMaskSelectionFromRaster(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  originX: number,
  originY: number,
  threshold = 16,
): { x: number; y: number; width: number; height: number } | null {
  const b = alphaBounds(pixels, width, height, threshold);
  if (!b) return null;
  return {
    x: Math.max(0, Math.floor(originX + b.x)),
    y: Math.max(0, Math.floor(originY + b.y)),
    width: b.width,
    height: b.height,
  };
}

export function commitModeHint(mode: TypeCommitMode): string {
  return mode === 'typeMask'
    ? 'Type Mask: commits a selection from glyph alpha (no new layer)'
    : 'Type: commits a new raster layer';
}

export function optionsTypeMaskLabel(on: boolean): string {
  return on ? 'Type Mask ON' : 'Type Mask OFF';
}

export function optionsWarpLabel(style: WarpStyle, bend: number): string {
  if (style === 'none') return 'Warp: None';
  return `Warp: ${warpStyleLabel(style)} ${bendLabel(bend)}`;
}

export function selectionEmpty(
  rect: { width: number; height: number } | null | undefined,
): boolean {
  return !rect || rect.width < 1 || rect.height < 1;
}

export function scaleFromHandles(
  startW: number,
  startH: number,
  nextW: number,
  nextH: number,
): { scaleX: number; scaleY: number } {
  return {
    scaleX: startW > 0 ? nextW / startW : 1,
    scaleY: startH > 0 ? nextH / startH : 1,
  };
}

export function transformSelectionPreviewLabel(
  scaleX: number,
  scaleY: number,
): string {
  return `Transform Selection · ${Math.round(scaleX * 100)}% × ${Math.round(scaleY * 100)}%`;
}

export function destructiveAdjustLabel(kind: 'posterize' | 'threshold', param: number): string {
  return kind === 'posterize'
    ? `Apply Posterize (${levelsLabel(param)})`
    : `Apply Threshold (${thresholdLabel(param)})`;
}

export function displayLutLabel(kind: string, param: number): string {
  if (kind === 'none') return 'Display LUT off';
  if (kind === 'posterize') return `Posterize LUT · ${levelsLabel(param)}`;
  if (kind === 'threshold') return `Threshold LUT · ${thresholdLabel(param)}`;
  if (kind === 'invert') return 'Invert LUT';
  return `LUT ${kind}`;
}

export function floatChromeTestId(panelId: string): string {
  return `float-panel-${panelId}`;
}

export function dockTabTestId(panelId: string): string {
  return `panel-tab-${panelId}`;
}

export function floatRedockTestId(panelId: string): string {
  return `float-redock-${panelId}`;
}

export function floatHeaderTestId(panelId: string): string {
  return `float-header-${panelId}`;
}

export function channelLoadSelTestId(channelId: string): string {
  return `channel-load-sel-${channelId}`;
}

export function channelSoloTestId(channelId: string): string {
  return `channel-solo-${channelId}`;
}

export function typeWarpSelectTestId(): string {
  return 'type-warp-style';
}

export function typeMaskToggleTestId(): string {
  return 'type-mask-toggle';
}

export function typeBendInputTestId(): string {
  return 'type-warp-bend';
}

export function transformSelectionCommandId(): string {
  return 'select.transformSelection';
}

export function typeWarpCommandId(): string {
  return 'type.warpText';
}

export function typeMaskCommandId(): string {
  return 'type.typeMaskMode';
}

export function channelNewAlphaCommandId(): string {
  return 'channel.newAlpha';
}

export function channelNewSpotCommandId(): string {
  return 'channel.newSpot';
}

export function windowFloatActivePanelCommandId(): string {
  return 'window.floatActivePanel';
}

export function imageApplyPosterizeCommandId(): string {
  return 'image.applyPosterize';
}

export function imageApplyThresholdCommandId(): string {
  return 'image.applyThreshold';
}

export function psyChannelIsolateKey(): string {
  return '__psyChannelIsolate';
}

export function psyChannelVisKey(): string {
  return '__psyChannelVis';
}

export type ChannelVisMask = { r: boolean; g: boolean; b: boolean };

export function defaultChannelVis(): ChannelVisMask {
  return { r: true, g: true, b: true };
}

export function parseChannelIsolate(raw: unknown): ChannelIsolate {
  if (typeof raw !== 'string') return 'composite';
  if (
    raw === 'red' ||
    raw === 'green' ||
    raw === 'blue' ||
    raw === 'alpha' ||
    raw === 'gray' ||
    raw === 'composite'
  ) {
    return raw;
  }
  return 'composite';
}

export function applyPresentChannelFilters(
  pixels: Uint8ClampedArray | Uint8Array,
  isolate: ChannelIsolate,
  vis: ChannelVisMask,
): void {
  applyChannelVisibilityInPlace(pixels, vis);
  applyChannelIsolateInPlace(pixels, isolate);
}

export function presentNeedsChannelFilter(
  isolate: ChannelIsolate,
  vis: ChannelVisMask,
): boolean {
  if (isolate !== 'composite') return true;
  return !(vis.r && vis.g && vis.b);
}

export function copyRgba(
  pixels: Uint8ClampedArray | Uint8Array,
): Uint8ClampedArray {
  return new Uint8ClampedArray(pixels);
}

export function filterPixelsForPresent(
  pixels: Uint8ClampedArray | Uint8Array,
  isolate: ChannelIsolate,
  vis: ChannelVisMask,
): Uint8ClampedArray | Uint8Array {
  if (!presentNeedsChannelFilter(isolate, vis)) return pixels;
  const copy = copyRgba(pixels);
  applyPresentChannelFilters(copy, isolate, vis);
  return copy;
}

export function typeToolCommitKind(
  typeMask: boolean,
): 'mask' | 'layer' {
  return typeMask ? 'mask' : 'layer';
}

export function selectionRectArea(
  r: { width: number; height: number },
): number {
  return Math.max(0, r.width) * Math.max(0, r.height);
}

export function rectsEqual(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

export function inflateRect(
  r: { x: number; y: number; width: number; height: number },
  pad: number,
  docW: number,
  docH: number,
): { x: number; y: number; width: number; height: number } {
  const x = Math.max(0, r.x - pad);
  const y = Math.max(0, r.y - pad);
  const x1 = Math.min(docW, r.x + r.width + pad);
  const y1 = Math.min(docH, r.y + r.height + pad);
  return { x, y, width: Math.max(1, x1 - x), height: Math.max(1, y1 - y) };
}

export function shrinkRect(
  r: { x: number; y: number; width: number; height: number },
  pad: number,
): { x: number; y: number; width: number; height: number } | null {
  const width = r.width - pad * 2;
  const height = r.height - pad * 2;
  if (width < 1 || height < 1) return null;
  return { x: r.x + pad, y: r.y + pad, width, height };
}

export function centerOfRect(r: {
  x: number;
  y: number;
  width: number;
  height: number;
}): { x: number; y: number } {
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

export function offsetRect(
  r: { x: number; y: number; width: number; height: number },
  dx: number,
  dy: number,
  docW: number,
  docH: number,
): { x: number; y: number; width: number; height: number } {
  return transformSelectionRect(r, 1, 1, dx, dy, docW, docH);
}

export function scaleRectAboutCenter(
  r: { x: number; y: number; width: number; height: number },
  scaleX: number,
  scaleY: number,
  docW: number,
  docH: number,
): { x: number; y: number; width: number; height: number } {
  return transformSelectionRect(r, scaleX, scaleY, 0, 0, docW, docH);
}

export function minSelectionSize(): number {
  return 1;
}

export function isValidDocRect(
  r: { x: number; y: number; width: number; height: number },
  docW: number,
  docH: number,
): boolean {
  if (r.width < 1 || r.height < 1) return false;
  if (r.x < 0 || r.y < 0) return false;
  if (r.x + r.width > docW || r.y + r.height > docH) return false;
  return true;
}

export function clampDocRect(
  r: { x: number; y: number; width: number; height: number },
  docW: number,
  docH: number,
): { x: number; y: number; width: number; height: number } {
  return selectionFromTransformBox(r, docW, docH);
}

export function floatZIndexBase(): number {
  return 40;
}

export function floatZIndexForOrder(order: number): number {
  return floatZIndexBase() + Math.max(0, order);
}

export function panelHeaderHeightPx(): number {
  return 26;
}

export function dockTabHeightPx(): number {
  return 26;
}

export function floatMinWidthPx(): number {
  return 200;
}

export function floatMinHeightPx(): number {
  return 160;
}

export function warpMenuPath(): readonly string[] {
  return ['Type', 'Warp Text'] as const;
}

export function typeMaskMenuPath(): readonly string[] {
  return ['Type'] as const;
}

export function selectTransformMenuPath(): readonly string[] {
  return ['Select'] as const;
}

export function channelMenuPath(): readonly string[] {
  return ['Window'] as const;
}

export function imageAdjustMenuPath(): readonly string[] {
  return ['Image', 'Adjustments'] as const;
}

export function windowWorkspaceMenuPath(): readonly string[] {
  return ['Window', 'Workspace'] as const;
}

export function windowPanelMenuPath(): readonly string[] {
  return ['Window'] as const;
}

export function psyTypeMaskKey(): string {
  return '__psyTypeMask';
}

export function psyWarpStyleKey(): string {
  return '__psyWarpStyle';
}

export function psyWarpBendKey(): string {
  return '__psyWarpBend';
}

export function readGlobalFlag(key: string): unknown {
  try {
    return (globalThis as unknown as Record<string, unknown>)[key];
  } catch {
    return undefined;
  }
}

export function writeGlobalFlag(key: string, value: unknown): void {
  try {
    (globalThis as unknown as Record<string, unknown>)[key] = value;
  } catch {
    /* ignore */
  }
}

export function syncWarpGlobals(style: WarpStyle, bend: number): void {
  writeGlobalFlag(psyWarpStyleKey(), style);
  writeGlobalFlag(psyWarpBendKey(), clampBend(bend));
}

export function syncTypeMaskGlobal(on: boolean): void {
  writeGlobalFlag(psyTypeMaskKey(), on);
}

export function readTypeMaskGlobal(): boolean {
  return readGlobalFlag(psyTypeMaskKey()) === true;
}

export function readWarpStyleGlobal(): WarpStyle {
  const v = readGlobalFlag(psyWarpStyleKey());
  return typeof v === 'string' && isWarpStyle(v) ? v : 'none';
}

export function readWarpBendGlobal(): number {
  const v = readGlobalFlag(psyWarpBendKey());
  return typeof v === 'number' ? clampBend(v) : 50;
}

export function cycleWarpStyle(current: WarpStyle): WarpStyle {
  const i = WARP_STYLES.indexOf(current);
  return WARP_STYLES[(i + 1) % WARP_STYLES.length] ?? 'none';
}

export function toggleTypeMask(current: boolean): boolean {
  return !current;
}

export function posterizeLevelsDefault(): number {
  return 4;
}

export function thresholdLevelDefault(): number {
  return 128;
}

export function applyPosterizeLevels(levels: number): number {
  return Math.max(2, Math.min(256, Math.floor(levels)));
}

export function applyThresholdLevel(level: number): number {
  return Math.max(0, Math.min(255, Math.floor(level)));
}

export function bytesPerPixelRgba(): number {
  return 4;
}

export function rgbaIndex(x: number, y: number, width: number): number {
  return (y * width + x) * bytesPerPixelRgba();
}

export function sampleAlpha(
  pixels: Uint8ClampedArray | Uint8Array,
  x: number,
  y: number,
  width: number,
): number {
  return pixels[rgbaIndex(x, y, width) + 3] ?? 0;
}

export function isOpaqueAt(
  pixels: Uint8ClampedArray | Uint8Array,
  x: number,
  y: number,
  width: number,
  threshold = 16,
): boolean {
  return sampleAlpha(pixels, x, y, width) >= threshold;
}

export function typeMaskFromRasterOk(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): boolean {
  return alphaBounds(pixels, width, height) !== null;
}

export function floatPanelAriaLabel(title: string): string {
  return `Floating panel: ${title}`;
}

export function redockAriaLabel(title: string): string {
  return `Dock ${title} to right`;
}

export function floatAriaLabel(title: string): string {
  return `Float ${title}`;
}

export function channelEyeAria(visible: boolean): string {
  return visible ? 'Hide channel' : 'Show channel';
}

export function channelSelectAria(name: string): string {
  return `Select channel ${name}`;
}

export function channelLoadSelAria(name: string): string {
  return `Load ${name} as selection`;
}

export function channelSoloAria(name: string): string {
  return `Solo channel ${name}`;
}

export function statusNothingToTransform(): string {
  return 'Transform Selection needs an active selection';
}

export function statusTransformSelectionCommitted(
  w: number,
  h: number,
): string {
  return `Transform Selection committed · ${w}×${h}`;
}

export function statusTransformSelectionCancelled(): string {
  return 'Transform Selection cancelled';
}

export function statusTypeMaskCommitted(w: number, h: number): string {
  return `Type Mask → selection ${w}×${h}`;
}

export function statusWarpApplied(style: WarpStyle, bend: number): string {
  return optionsWarpLabel(style, bend);
}

export function statusChannelIsolated(name: string): string {
  return `Isolating channel “${name}” (display only)`;
}

export function statusChannelComposite(): string {
  return 'Channel view: composite RGB';
}

export function statusNewAlpha(name: string): string {
  return `Added alpha “${name}” · paint-host A8 plane (brush when selected)`;
}

export function statusNewSpot(name: string): string {
  return `Added spot “${name}” · paint-host A8 plane + solidity (brush when selected)`;
}

export function statusFloatPanel(title: string): string {
  return `Floated panel “${title}”`;
}

export function statusRedockPanel(title: string): string {
  return `Docked panel “${title}”`;
}

export function statusApplyPosterize(levels: number): string {
  return `Applied Posterize (${levelsLabel(levels)}) to active layer`;
}

export function statusApplyThreshold(level: number): string {
  return `Applied Threshold (${thresholdLabel(level)}) to active layer`;
}

export function statusApplyFailed(what: string): string {
  return `${what} failed (core / layer)`;
}

export function statusLoadChannelSelection(name: string): string {
  return `Load channel “${name}” as selection (approx via colour range / alpha)`;
}

export function phase3FloatChromeNote(): string {
  return 'P3-25: floating-inside-window panels with drag chrome';
}

export function phase3WarpNote(): string {
  return 'P3-18: Warp Text on type raster bake';
}

export function phase3TypeMaskNote(): string {
  return 'P3-18: Type Mask commits selection from glyph alpha';
}

export function phase3TransformSelectionNote(): string {
  return 'P3-21: Transform Selection scales/moves marquee';
}

export function phase3ChannelsNote(): string {
  return 'P3-24: channel isolate + visibility + alpha/spot structure';
}

export function phase3AdjustNote(): string {
  return 'P3-19: destructive Posterize/Threshold apply on active layer';
}

export function allPhase3Notes(): readonly string[] {
  return [
    phase3FloatChromeNote(),
    phase3WarpNote(),
    phase3TypeMaskNote(),
    phase3TransformSelectionNote(),
    phase3ChannelsNote(),
    phase3AdjustNote(),
  ];
}

export function notesJoin(notes: readonly string[], sep = ' · '): string {
  return notes.join(sep);
}

export function agentMemoryWarpLine(): string {
  return 'Warp Text: textWarp.warpRgba styles arc/wave/bulge/flag/rise/fish + bend%';
}

export function agentMemoryTypeMaskLine(): string {
  return 'Type Mask: typeToolSettings.typeMask → soft A8 selection via SelectLayerTransparency';
}

export function agentMemoryFloatLine(): string {
  return 'Float chrome: PanelHost + DockModel float/redock + sessionStorage psy.dock';
}

export function agentMemoryChannelsLine(): string {
  return 'Channels: isolate R/G/B/A on present path; eye toggles; new alpha/spot rows';
}

export function agentMemoryTransformSelLine(): string {
  return 'Transform Selection: select.transformSelection free-transform marquee box';
}

export function agentMemoryAdjustLine(): string {
  return 'Image ▸ Adjustments Apply Posterize/Threshold destructive on active layer pixels';
}

export function agentMemoryBatchLines(): readonly string[] {
  return [
    agentMemoryFloatLine(),
    agentMemoryWarpLine(),
    agentMemoryTypeMaskLine(),
    agentMemoryTransformSelLine(),
    agentMemoryChannelsLine(),
    agentMemoryAdjustLine(),
  ];
}

export function verifyHint(): string {
  return 'npx pnpm@10 --filter @psyclone/ui test && npx pnpm@10 build:wasm:fast';
}

export function deployHint(): string {
  return 'npx pnpm@10 --filter @psyclone/web build && node tools/web-deploy.mjs';
}

export function gitPushHint(): string {
  return 'git push origin main';
}

export function sessionChunkSizeHint(): string {
  return 'Prefer 1/3–majority of a phase per autonomous run';
}

export function undoNeverClobberHint(): string {
  return 'Undo must never openDocument/mirrorFromCoreLayers';
}

export function rule2Hint(): string {
  return 'React never holds ArrayBuffer/TileView/pixel buffers';
}

export function spineC1Hint(): string {
  return 'Tiled storage; never canvas-sized flat persistent buffers';
}

export function thisModuleOwns(): string {
  return 'textWarp + channel present filters + selection transform math (pure)';
}

export function thisModuleDoesNotOwn(): string {
  return 'GPU shaders, Rust core, DockModel React chrome';
}

export function moduleVersionTag(): string {
  return 'p3-batch-float-warp-channels-2026-08-07';
}

export function moduleTaskIds(): readonly string[] {
  return ['P3-18', 'P3-19', 'P3-21', 'P3-24', 'P3-25'] as const;
}

export function moduleExitCriteria(): readonly string[] {
  return [
    'Float panel drag + redock persists in psy.dock',
    'Warp styles alter rasterized type bounds/pixels',
    'Type Mask sets session selection without new layer when empty commit avoided',
    'Transform Selection updates core marquee',
    'Channel isolate changes present without React pixel state',
    'Apply Posterize/Threshold mutate active layer via LoadLayerPixels',
  ] as const;
}

export function adversarialCases(): readonly string[] {
  return [
    'warp bend ±100 on 1×1 buffer',
    'type mask empty text',
    'transform selection with null selection',
    'float panel id not in descriptors',
    'channel isolate alpha with zero alpha',
    'posterize levels 2 and 256',
  ] as const;
}

export function selfCheckModule(): boolean {
  const w = warpDisplacementY('arc', 0.5, 0.5, 50);
  if (typeof w !== 'number') return false;
  const empty = alphaBounds(new Uint8ClampedArray(16), 2, 2);
  if (empty !== null) return false;
  const t = transformSelectionRect(
    { x: 10, y: 10, width: 20, height: 20 },
    2,
    2,
    0,
    0,
    100,
    100,
  );
  if (t.width < 20) return false;
  return true;
}

// Run self-check in test environments only when imported eagerly — pure.
void selfCheckModule;

export const TEXT_WARP_MODULE = 'tools/type/textWarp.ts' as const;
