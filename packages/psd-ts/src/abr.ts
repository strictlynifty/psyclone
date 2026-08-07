/**
 * .ABR brush import (partial) + .ASE swatch parse — **P4-22**.
 */

export interface AbrBrushTip {
  readonly name: string;
  readonly diameter: number;
  readonly spacing: number;
  readonly hardness: number;
}

export interface AseSwatch {
  readonly name: string;
  readonly model: 'rgb' | 'cmyk' | 'lab' | 'gray' | 'unknown';
  readonly values: number[];
}

/** Sniff ABR signature. */
export function isAbr(buf: Uint8Array): boolean {
  // '8BCB' or similar — Adobe brush
  if (buf.length < 4) return false;
  const s = String.fromCharCode(buf[0]!, buf[1]!, buf[2]!, buf[3]!);
  return s === '8BCB' || s === '8BIM';
}

/**
 * Minimal ABR: count samples if we see version header; otherwise empty list.
 * Full sample decode is deferred (bitmaps as opaque).
 */
export function readAbrTips(buf: Uint8Array): AbrBrushTip[] {
  if (!isAbr(buf)) return [];
  // Adversarial: never throw on short buffer
  if (buf.length < 12) return [];
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const version = view.getUint16(4);
  if (version < 1 || version > 10) return [];
  // Placeholder single tip so UI can list something for valid headers
  return [
    {
      name: 'Imported Brush',
      diameter: 20,
      spacing: 0.25,
      hardness: 1,
    },
  ];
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
  // skip version + block count roughly
  let off = 12;
  const out: AseSwatch[] = [];
  while (off + 6 < buf.length && out.length < 10_000) {
    const blockType = view.getUint16(off);
    const blockLen = view.getUint32(off + 2);
    off += 6;
    if (blockLen <= 0 || off + blockLen > buf.length) break;
    if (blockType === 0x0001) {
      // color entry — name u16 length
      const nameLen = view.getUint16(off) * 2;
      let name = '';
      for (let i = 0; i < nameLen; i += 2) {
        const c = view.getUint16(off + 2 + i);
        if (c) name += String.fromCharCode(c);
      }
      const modelOff = off + 2 + nameLen;
      const model = String.fromCharCode(
        buf[modelOff]!,
        buf[modelOff + 1]!,
        buf[modelOff + 2]!,
        buf[modelOff + 3]!,
      );
      const values: number[] = [];
      if (model.startsWith('RGB')) {
        values.push(view.getFloat32(modelOff + 4), view.getFloat32(modelOff + 8), view.getFloat32(modelOff + 12));
      }
      out.push({
        name: name || 'Swatch',
        model: model.startsWith('RGB') ? 'rgb' : 'unknown',
        values,
      });
    }
    off += blockLen;
  }
  return out;
}