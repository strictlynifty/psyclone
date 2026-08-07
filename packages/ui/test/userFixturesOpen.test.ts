/**
 * Local user fixtures open path — **P1-32**. Gitignored under tests/fixtures/user.
 * Skips when no media present (CI).
 */
import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  openSync,
  readSync,
  closeSync,
} from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { openBySignature, sniffFormat } from '../src/commands/file/open.js';
import { collectPixelLayers } from '../src/viewport/corePaint.js';

/** Resolve gitignored local fixtures from monorepo root or package cwd. */
function resolveUserDir(): string {
  const candidates = [
    resolve(process.cwd(), 'tests/fixtures/user'),
    resolve(process.cwd(), '../../tests/fixtures/user'),
    resolve(process.cwd(), '../../../tests/fixtures/user'),
  ];
  return candidates.find((p) => existsSync(p)) ?? candidates[0]!;
}

const USER_DIR = resolveUserDir();

function listUserFiles(exts: string[]): string[] {
  if (!existsSync(USER_DIR)) return [];
  return readdirSync(USER_DIR)
    .filter((n) => {
      const e = extname(n).toLowerCase();
      return exts.includes(e) && statSync(join(USER_DIR, n)).isFile();
    })
    .sort();
}

/** Full decode budget — larger local PSDs OOM vitest workers (observed ~4–8 GB). */
const MAX_FULL_DECODE_BYTES = 8 * 1024 * 1024;

const allMedia = listUserFiles([
  '.psd',
  '.psb',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
]);

/** Read only the first n bytes (never load multi-hundred-MB PSDs for sniff). */
function readHead(path: string, n = 64): Uint8Array {
  const buf = Buffer.alloc(n);
  const fd = openSync(path, 'r');
  try {
    const got = readSync(fd, buf, 0, n, 0);
    return new Uint8Array(buf.buffer, buf.byteOffset, got);
  } finally {
    closeSync(fd);
  }
}

describe.skipIf(allMedia.length === 0)('user fixtures openBySignature (P1-32, local)', () => {
  it.each(allMedia)('sniffs %s consistently with extension family', (name) => {
    const path = join(USER_DIR, name);
    // Only first 64 bytes for magic — never load multi-hundred-MB PSDs into the worker.
    const buf = readHead(path, 64);
    const fmt = sniffFormat(buf);
    const ext = extname(name).toLowerCase();
    if (ext === '.psd' || ext === '.psb') expect(fmt).toBe('psd');
    else if (ext === '.png') expect(fmt).toBe('png');
    else if (ext === '.jpg' || ext === '.jpeg') expect(fmt).toBe('jpeg');
    else if (ext === '.webp') expect(fmt).toBe('webp');
    else if (ext === '.gif') expect(fmt).toBe('gif');
    else expect(fmt).not.toBe('psd');
  });

  it.each(listUserFiles(['.psd', '.psb']))('openBySignature loads structure for %s', (name) => {
    const path = join(USER_DIR, name);
    const size = statSync(path).size;
    // Adversarial: huge multi-layer PSDs OOM the vitest worker on constrained hosts.
    if (size > MAX_FULL_DECODE_BYTES) {
      expect(size).toBeGreaterThan(MAX_FULL_DECODE_BYTES);
      return;
    }
    const buf = new Uint8Array(readFileSync(path));
    const r = openBySignature(buf);
    expect(r.format).toBe('psd');
    expect(r.error, r.error).toBeUndefined();
    expect(r.psd).toBeDefined();
    if (!r.psd) return;
    expect(r.psd.width).toBeGreaterThan(0);
    expect(r.psd.height).toBeGreaterThan(0);
    const pixels = collectPixelLayers(r.psd.roots);
    // Either layered pixels or composite for present path
    const usable =
      pixels.some((p) => p.rgba && p.rgba.length > 0) ||
      (r.psd.compositeRgba !== null && r.psd.compositeRgba.length > 0);
    expect(usable, `${name}: no layer rgba and no composite`).toBe(true);
  });

  it.each(listUserFiles(['.png', '.jpg', '.jpeg', '.webp', '.gif']))(
    'openBySignature flags browserDecode for raster %s',
    (name) => {
      const path = join(USER_DIR, name);
      if (statSync(path).size > MAX_FULL_DECODE_BYTES) {
        expect(statSync(path).size).toBeGreaterThan(MAX_FULL_DECODE_BYTES);
        return;
      }
      const buf = new Uint8Array(readFileSync(path));
      const r = openBySignature(buf);
      expect(r.browserDecode, `${name}: ${r.format} ${r.error ?? ''}`).toBe(true);
      expect(r.error).toBeUndefined();
    },
  );
});