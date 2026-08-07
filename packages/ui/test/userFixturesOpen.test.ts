/**
 * Local user fixtures open path — **P1-32**. Gitignored under tests/fixtures/user.
 * Skips when no media present (CI).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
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

const allMedia = listUserFiles([
  '.psd',
  '.psb',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
]);

describe.skipIf(allMedia.length === 0)('user fixtures openBySignature (P1-32, local)', () => {
  it.each(allMedia)('sniffs %s consistently with extension family', (name) => {
    const buf = new Uint8Array(readFileSync(join(USER_DIR, name)));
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
    const buf = new Uint8Array(readFileSync(join(USER_DIR, name)));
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
      const buf = new Uint8Array(readFileSync(join(USER_DIR, name)));
      const r = openBySignature(buf);
      expect(r.browserDecode, `${name}: ${r.format} ${r.error ?? ''}`).toBe(true);
      expect(r.error).toBeUndefined();
    },
  );
});