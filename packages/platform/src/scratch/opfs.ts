/**
 * OPFS scratch adapter (browser/iPad) — **P5-14**, Spine C4.
 * Trait mirror of Rust ScratchStore; host owns the OPFS handles.
 */

export interface OpfsScratchHealth {
  usedBytes: number;
  freeBytesHint: number | null;
  putOps: number;
  getOps: number;
  corruptReads: number;
}

export class OpfsScratch {
  #root: FileSystemDirectoryHandle | null = null;
  #health: OpfsScratchHealth = {
    usedBytes: 0,
    freeBytesHint: null,
    putOps: 0,
    getOps: 0,
    corruptReads: 0,
  };

  async init(name = 'psyclone-scratch'): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
      throw new Error('OPFS unavailable');
    }
    const root = await navigator.storage.getDirectory();
    this.#root = await root.getDirectoryHandle(name, { create: true });
  }

  health(): OpfsScratchHealth {
    return { ...this.#health };
  }

  /**
   * Put bytes under content hash name. Returns hash hex.
   * Adversarial: requires init; empty payload allowed.
   */
  async put(payload: Uint8Array): Promise<string> {
    if (!this.#root) throw new Error('OPFS not init');
    this.#health.putOps++;
    const hash = await sha256Hex(payload);
    const fh = await this.#root.getFileHandle(hash, { create: true });
    const w = await fh.createWritable();
    await w.write(arrayBufferBytes(payload));
    await w.close();
    this.#health.usedBytes += payload.byteLength;
    return hash;
  }

  async get(hash: string): Promise<Uint8Array | null> {
    if (!this.#root) throw new Error('OPFS not init');
    this.#health.getOps++;
    try {
      const fh = await this.#root.getFileHandle(hash);
      const f = await fh.getFile();
      const buf = new Uint8Array(await f.arrayBuffer());
      const check = await sha256Hex(buf);
      if (check !== hash) {
        this.#health.corruptReads++;
        return null;
      }
      return buf;
    } catch {
      return null;
    }
  }
}

/**
 * A view whose buffer is a plain `ArrayBuffer`.
 *
 * `crypto.subtle.digest` and `FileSystemWritableFileStream.write` reject
 * `Uint8Array<ArrayBufferLike>` because that includes `SharedArrayBuffer`.
 * When the bytes already sit in an `ArrayBuffer`, this is a view of the same
 * memory; otherwise it copies.
 */
function arrayBufferBytes(data: Uint8Array): Uint8Array<ArrayBuffer> {
  if (data.buffer instanceof ArrayBuffer) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return new Uint8Array(data);
}

async function sha256Hex(data: Uint8Array): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const dig = await crypto.subtle.digest('SHA-256', arrayBufferBytes(data));
    return [...new Uint8Array(dig)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback non-crypto for tests without subtle
  let h = 2166136261;
  for (let i = 0; i < data.length; i++) {
    h ^= data[i]!;
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
