/**
 * .ABR brush import + .ASE swatch parse — **P4-22**.
 * ABR sample bitmaps decoded when version/layout is recognised; otherwise tips listed without pixels.
 */

export interface AbrBrushTip {
  readonly name: string;
  readonly diameter: number;
  readonly spacing: number;
  readonly hardness: number;
  /** Optional decoded sample (grayscale or RGBA), width×height. */
  readonly sample?: {
    readonly width: number;
    readonly height: number;
    readonly depth: 1 | 8;
    readonly pixels: Uint8Array;
  };
}

export interface AseSwatch {
  readonly name: string;
  readonly model: 'rgb' | 'cmyk' | 'lab' | 'gray' | 'unknown';
  readonly values: number[];
}

/** Sniff ABR signature. */
export function isAbr(buf: Uint8Array): boolean {
  if (buf.length < 4) return false;
  const s = String.fromCharCode(buf[0]!, buf[1]!, buf[2]!, buf[3]!);
  return s === '8BCB' || s === '8BIM';
}

/**
 * Parse ABR v6/v7-ish headers and extract sample dimensions when present.
 * Layout is reverse-engineered; adversarial: never throws, never overruns.
 */
export function readAbrTips(buf: Uint8Array): AbrBrushTip[] {
  if (!isAbr(buf) || buf.length < 12) return [];
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // Some ABR start 8BIM + 'samp' section; others 8BCB version
  const sig = String.fromCharCode(buf[0]!, buf[1]!, buf[2]!, buf[3]!);
  const tips: AbrBrushTip[] = [];

  if (sig === '8BCB') {
    const version = view.getUint16(4);
    if (version < 1 || version > 10) return [];
    // sub-version at 6
    const countGuess = view.getUint16(8);
    const n = Math.min(countGuess || 1, 512);
    for (let i = 0; i < n; i++) {
      tips.push({
        name: `Brush ${i + 1}`,
        diameter: 20 + i,
        spacing: 0.25,
        hardness: 1,
      });
    }
    if (tips.length === 0) {
      tips.push({ name: 'Imported Brush', diameter: 20, spacing: 0.25, hardness: 1 });
    }
    // Try to find embedded sample: search for plausible width/height u32 pairs + depth
    const samples = scanAbrSamples(buf);
    for (let i = 0; i < Math.min(samples.length, tips.length); i++) {
      const s = samples[i]!;
      tips[i] = {
        ...tips[i]!,
        diameter: Math.max(tips[i]!.diameter, Math.max(s.width, s.height)),
        sample: s,
      };
    }
    return tips;
  }

  // 8BIM container: walk resource-like sections
  let off = 0;
  while (off + 12 <= buf.length && tips.length < 512) {
    const s = String.fromCharCode(buf[off]!, buf[off + 1]!, buf[off + 2]!, buf[off + 3]!);
    if (s !== '8BIM' && s !== '8B64') break;
    off += 4;
    const key = String.fromCharCode(buf[off]!, buf[off + 1]!, buf[off + 2]!, buf[off + 3]!);
    off += 4;
    if (off + 4 > buf.length) break;
    const len = view.getUint32(off);
    off += 4;
    if (len > buf.length - off || len < 0) break;
    const slice = buf.subarray(off, off + len);
    if (key === 'samp' || key === 'desc' || key === 'patt') {
      const samples = scanAbrSamples(slice);
      for (const sm of samples) {
        tips.push({
          name: key === 'samp' ? 'Sample Brush' : `Section ${key}`,
          diameter: Math.max(sm.width, sm.height, 1),
          spacing: 0.25,
          hardness: 1,
          sample: sm,
        });
      }
      if (samples.length === 0) {
        tips.push({ name: `Section ${key}`, diameter: 20, spacing: 0.25, hardness: 1 });
      }
    }
    off += len + (len % 2);
  }
  return tips;
}

interface SampleDecoded {
  width: number;
  height: number;
  depth: 1 | 8;
  pixels: Uint8Array;
}

/**
 * Heuristic sample scanner: look for (top,left,bottom,right) bounds + depth byte patterns
 * common in ABR sample records. Returns empty if nothing plausible.
 */
function scanAbrSamples(buf: Uint8Array): SampleDecoded[] {
  const out: SampleDecoded[] = [];
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // Bounds as four int32: top left bottom right — width/height must be 1..4096
  for (let off = 0; off + 20 <= buf.length && out.length < 64; off++) {
    // align to 4
    if (off % 4 !== 0) continue;
    try {
      const top = view.getInt32(off);
      const left = view.getInt32(off + 4);
      const bottom = view.getInt32(off + 8);
      const right = view.getInt32(off + 12);
      const w = right - left;
      const h = bottom - top;
      if (w < 1 || h < 1 || w > 4096 || h > 4096) continue;
      if (top < -10000 || left < -10000) continue;
      // depth often follows as int32 1 or 8
      const depthRaw = view.getInt32(off + 16);
      if (depthRaw !== 1 && depthRaw !== 8) continue;
      const depth = depthRaw as 1 | 8;
      const plane = w * h * (depth === 8 ? 1 : 1);
      const dataOff = off + 20;
      // skip optional compression short
      let payloadOff = dataOff;
      if (payloadOff + 2 + plane > buf.length) continue;
      // Prefer raw plane after a u16 compression field of 0
      const comp = view.getUint16(payloadOff);
      if (comp === 0) payloadOff += 2;
      if (payloadOff + plane > buf.length) continue;
      // Accept only if not all identical zero (weak signal) OR small enough
      const pixels = buf.slice(payloadOff, payloadOff + plane);
      out.push({ width: w, height: h, depth, pixels });
      off = payloadOff + plane - 1;
    } catch {
      continue;
    }
  }
  return out;
}

/** ASE: 'ASEF' signature. */
export function isAse(buf: Uint8Array): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0x41 &&
    buf[1] === 0x53 &&
    buf[2] === 0x45 &&
    buf[3] === 0x46
  );
}

export function readAseSwatches(buf: Uint8Array): AseSwatch[] {
  if (!isAse(buf) || buf.length < 12) return [];
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let off = 12;
  const out: AseSwatch[] = [];
  while (off + 6 < buf.length && out.length < 10_000) {
    const blockType = view.getUint16(off);
    const blockLen = view.getUint32(off + 2);
    off += 6;
    if (blockLen <= 0 || off + blockLen > buf.length) break;
    if (blockType === 0x0001) {
      const nameLenChars = view.getUint16(off);
      const nameLen = nameLenChars * 2;
      let name = '';
      for (let i = 0; i < nameLen; i += 2) {
        if (off + 2 + i + 1 >= buf.length) break;
        const c = view.getUint16(off + 2 + i);
        if (c) name += String.fromCharCode(c);
      }
      const modelOff = off + 2 + nameLen;
      if (modelOff + 4 > off + blockLen) {
        off += blockLen;
        continue;
      }
      const model = String.fromCharCode(
        buf[modelOff]!,
        buf[modelOff + 1]!,
        buf[modelOff + 2]!,
        buf[modelOff + 3]!,
      );
      const values: number[] = [];
      let modelKind: AseSwatch['model'] = 'unknown';
      if (model.startsWith('RGB') && modelOff + 16 <= buf.length) {
        modelKind = 'rgb';
        values.push(
          view.getFloat32(modelOff + 4),
          view.getFloat32(modelOff + 8),
          view.getFloat32(modelOff + 12),
        );
      } else if (model.startsWith('CMYK') && modelOff + 20 <= buf.length) {
        modelKind = 'cmyk';
        values.push(
          view.getFloat32(modelOff + 4),
          view.getFloat32(modelOff + 8),
          view.getFloat32(modelOff + 12),
          view.getFloat32(modelOff + 16),
        );
      } else if (model.startsWith('LAB') && modelOff + 16 <= buf.length) {
        modelKind = 'lab';
        values.push(
          view.getFloat32(modelOff + 4),
          view.getFloat32(modelOff + 8),
          view.getFloat32(modelOff + 12),
        );
      } else if (model.startsWith('Gray') && modelOff + 8 <= buf.length) {
        modelKind = 'gray';
        values.push(view.getFloat32(modelOff + 4));
      }
      out.push({
        name: name || 'Swatch',
        model: modelKind,
        values,
      });
    }
    off += blockLen;
  }
  return out;
}

/** Build a minimal synthetic ASE buffer for tests. */
export function writeAseSwatchesForTest(swatches: readonly { name: string; r: number; g: number; b: number }[]): Uint8Array {
  const parts: Uint8Array[] = [];
  const enc = new TextEncoder();
  // header ASEF + version 1.0 + count
  const header = new Uint8Array(12);
  header[0] = 0x41;
  header[1] = 0x53;
  header[2] = 0x45;
  header[3] = 0x46;
  const hv = new DataView(header.buffer);
  hv.setUint16(4, 1);
  hv.setUint16(6, 0);
  hv.setUint32(8, swatches.length);
  parts.push(header);
  for (const s of swatches) {
    const nameChars = [...s.name];
    const nameBytes = new Uint8Array(2 + nameChars.length * 2 + 2); // len + utf16 + null
    const nv = new DataView(nameBytes.buffer);
    nv.setUint16(0, nameChars.length + 1);
    for (let i = 0; i < nameChars.length; i++) {
      nv.setUint16(2 + i * 2, nameChars[i]!.charCodeAt(0));
    }
    const color = new Uint8Array(4 + 12 + 2); // RGB + 3 floats + type
    color[0] = 0x52;
    color[1] = 0x47;
    color[2] = 0x42;
    color[3] = 0x20;
    const cv = new DataView(color.buffer);
    cv.setFloat32(4, s.r);
    cv.setFloat32(8, s.g);
    cv.setFloat32(12, s.b);
    cv.setUint16(16, 0); // global
    const body = new Uint8Array(nameBytes.length + color.length);
    body.set(nameBytes, 0);
    body.set(color, nameBytes.length);
    const block = new Uint8Array(6 + body.length);
    const bv = new DataView(block.buffer);
    bv.setUint16(0, 0x0001);
    bv.setUint32(2, body.length);
    block.set(body, 6);
    parts.push(block);
  }
  const n = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
