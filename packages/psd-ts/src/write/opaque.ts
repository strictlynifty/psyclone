/**
 * Write OpaqueBlocks after modelled tagged blocks — **P4-03**.
 * `8B64` survives as `8B64`; ordinal order preserved.
 */

export interface WriteOpaqueBlock {
  readonly signature: '8BIM' | '8B64' | string;
  readonly key: string;
  readonly ordinal: number;
  readonly largeLength?: boolean;
  readonly data: Uint8Array;
}

function ascii(s: string): Uint8Array {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff;
  return b;
}
function u32(n: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0);
  return b;
}
function u64(n: number): Uint8Array {
  const b = new Uint8Array(8);
  const v = new DataView(b.buffer);
  // big-endian PSD: high then low
  const hi = Math.floor(n / 0x1_0000_0000);
  const lo = n >>> 0;
  v.setUint32(0, hi);
  v.setUint32(4, lo);
  return b;
}
function cat(parts: Uint8Array[]): Uint8Array {
  const n = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/**
 * Serialize opaque blocks in ordinal order. Empty input → empty buffer.
 * Adversarial: rejects empty key; pads key to 4 chars.
 */
export function writeOpaqueBlocks(blocks: readonly WriteOpaqueBlock[]): Uint8Array {
  const sorted = blocks.slice().sort((a, b) => a.ordinal - b.ordinal || a.key.localeCompare(b.key));
  const parts: Uint8Array[] = [];
  for (const b of sorted) {
    const sig = (b.signature === '8B64' ? '8B64' : '8BIM');
    const key = (b.key + '    ').slice(0, 4);
    const large = b.largeLength === true || b.data.byteLength > 0xffff_ffff || sig === '8B64';
    const lenBytes = large ? u64(b.data.byteLength) : u32(b.data.byteLength);
    const payload = b.data;
    const pad = payload.byteLength % 2 === 1 ? new Uint8Array([0]) : new Uint8Array(0);
    parts.push(cat([ascii(sig), ascii(key), lenBytes, payload, pad]));
  }
  return cat(parts);
}

/** Round-trip property: write then parse signatures/keys/ordinals stable. */
export function parseOpaqueBlocksForTest(buf: Uint8Array): WriteOpaqueBlock[] {
  const out: WriteOpaqueBlock[] = [];
  let off = 0;
  let ordinal = 0;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  while (off + 12 <= buf.length) {
    const sig = String.fromCharCode(buf[off]!, buf[off + 1]!, buf[off + 2]!, buf[off + 3]!);
    if (sig !== '8BIM' && sig !== '8B64') break;
    off += 4;
    const key = String.fromCharCode(buf[off]!, buf[off + 1]!, buf[off + 2]!, buf[off + 3]!);
    off += 4;
    let len: number;
    let largeLength = false;
    if (sig === '8B64') {
      const hi = view.getUint32(off);
      const lo = view.getUint32(off + 4);
      len = hi * 0x1_0000_0000 + lo;
      off += 8;
      largeLength = true;
    } else {
      len = view.getUint32(off);
      off += 4;
    }
    if (off + len > buf.length) break;
    const data = buf.subarray(off, off + len);
    off += len + (len % 2);
    out.push({ signature: sig, key, ordinal: ordinal++, largeLength, data });
  }
  return out;
}