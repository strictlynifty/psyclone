import { describe, expect, it } from 'vitest';

import { readPsyLayerNames, readStoreEntry } from '../src/commands/file/psyManifest.js';

/** Minimal STORE zip writer mirroring psyclone-core's write_zip_store layout. */
function storeZip(files: Record<string, Uint8Array>): Uint8Array {
  const enc = new TextEncoder();
  const locals: number[] = [];
  const central: number[] = [];
  const u16 = (a: number[], v: number) => a.push(v & 0xff, (v >> 8) & 0xff);
  const u32 = (a: number[], v: number) =>
    a.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff);
  let count = 0;
  for (const [name, data] of Object.entries(files)) {
    const nb = enc.encode(name);
    const off = locals.length;
    u32(locals, 0x04034b50);
    u16(locals, 20);
    u16(locals, 0);
    u16(locals, 0);
    u16(locals, 0);
    u16(locals, 0);
    u32(locals, 0);
    u32(locals, data.length);
    u32(locals, data.length);
    u16(locals, nb.length);
    u16(locals, 0);
    locals.push(...nb, ...data);
    u32(central, 0x02014b50);
    u16(central, 20);
    u16(central, 20);
    u16(central, 0);
    u16(central, 0);
    u16(central, 0);
    u16(central, 0);
    u32(central, 0);
    u32(central, data.length);
    u32(central, data.length);
    u16(central, nb.length);
    u16(central, 0);
    u16(central, 0);
    u16(central, 0);
    u16(central, 0);
    u32(central, 0);
    u32(central, off);
    central.push(...nb);
    count++;
  }
  const eocd: number[] = [];
  u32(eocd, 0x06054b50);
  u16(eocd, 0);
  u16(eocd, 0);
  u16(eocd, count);
  u16(eocd, count);
  u32(eocd, central.length);
  u32(eocd, locals.length);
  u16(eocd, 0);
  return new Uint8Array([...locals, ...central, ...eocd]);
}

describe('readPsyLayerNames', () => {
  it('maps layer ids to the names saved in manifest.json', () => {
    const manifest = JSON.stringify({
      layers: [
        { id: 'A', name: 'Background' },
        { id: 'B', name: 'Red Circle' },
      ],
    });
    const zip = storeZip({
      'layers/A.json': new TextEncoder().encode('{}'),
      'manifest.json': new TextEncoder().encode(manifest),
    });
    const names = readPsyLayerNames(zip);
    expect(names.get('A')).toBe('Background');
    expect(names.get('B')).toBe('Red Circle');
  });

  it('returns an empty map for bytes that are not a zip', () => {
    expect(readPsyLayerNames(new Uint8Array([1, 2, 3])).size).toBe(0);
    expect(readStoreEntry(new Uint8Array(40), 'manifest.json')).toBeNull();
  });
});
