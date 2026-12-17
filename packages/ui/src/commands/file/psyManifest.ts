/**
 * Read layer names from a `.psy` archive's `manifest.json`.
 *
 * `.psy` files are STORE-only zips written by psyclone-core (`write_zip_store`).
 * The core keeps layer names on import, but File ▸ Open .psy builds the UI
 * mirror from layer ids only, so without this the Layers panel showed
 * "Layer 1", "Layer 2", … instead of the saved names.
 */

interface PsyManifestLike {
  layers?: ReadonlyArray<{ id?: unknown; name?: unknown }>;
}

/** Map of layer ULID → saved layer name. Empty when the manifest can't be read. */
export function readPsyLayerNames(bytes: Uint8Array): Map<string, string> {
  const out = new Map<string, string>();
  const json = readStoreEntry(bytes, 'manifest.json');
  if (!json) return out;
  try {
    const man = JSON.parse(new TextDecoder().decode(json)) as PsyManifestLike;
    for (const layer of man.layers ?? []) {
      if (typeof layer.id === 'string' && typeof layer.name === 'string' && layer.name) {
        out.set(layer.id, layer.name);
      }
    }
  } catch {
    /* not a manifest we understand — fall back to generic names */
  }
  return out;
}

/** Read one STORE (uncompressed) entry via the zip central directory. */
export function readStoreEntry(b: Uint8Array, name: string): Uint8Array | null {
  if (b.length < 22) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // End-of-central-directory record; the zip comment is at most 64 KiB.
  const min = Math.max(0, b.length - 22 - 0xffff);
  let eocd = -1;
  for (let i = b.length - 22; i >= min; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  for (let n = 0; n < count && p + 46 <= b.length; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) return null;
    const method = dv.getUint16(p + 10, true);
    const size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const entryName = dec.decode(b.subarray(p + 46, p + 46 + nameLen));
    if (entryName === name) {
      if (method !== 0 || local + 30 > b.length) return null;
      if (dv.getUint32(local, true) !== 0x04034b50) return null;
      const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      if (start + size > b.length) return null;
      return b.subarray(start, start + size);
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}
