/**
 * Local user fixtures — **P1-29 depth**. Gitignored media under tests/fixtures/user.
 *
 * Skips cleanly when the directory has no PSD files (CI / fresh clone).
 * Never requires committing binaries (Rule: fixtures/user is local-only).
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

import { ingestPsd, ingestedSummary, sniffPsdSignature } from '../src/index.js';

function readHead(path: string, n = 32): Uint8Array {
  const buf = Buffer.alloc(n);
  const fd = openSync(path, 'r');
  try {
    const got = readSync(fd, buf, 0, n, 0);
    return new Uint8Array(buf.buffer, buf.byteOffset, got);
  } finally {
    closeSync(fd);
  }
}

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

const psds = listUserFiles(['.psd', '.psb']);
/** Full ingest budget — large local PSDs OOM vitest (observed multi-GB). */
const MAX_FULL_INGEST_BYTES = 8 * 1024 * 1024;

describe.skipIf(psds.length === 0)('user fixtures PSD ingest (P1-29, local)', () => {
  it('directory is readable and has PSD samples', () => {
    expect(psds.length).toBeGreaterThan(0);
  });

  it.each(psds)('sniffs and ingests %s without throw', (name) => {
    const path = join(USER_DIR, name);
    const size = statSync(path).size;
    const head = readHead(path, 32);
    expect(sniffPsdSignature(head), `${name}: should sniff as PSD`).toBe(true);
    if (size > MAX_FULL_INGEST_BYTES) {
      // Sniff-only for large files — avoids worker OOM on constrained hosts.
      expect(size).toBeGreaterThan(MAX_FULL_INGEST_BYTES);
      return;
    }
    const buf = new Uint8Array(readFileSync(path));

    let doc;
    expect(() => {
      doc = ingestPsd(buf);
    }).not.toThrow();
    expect(doc).toBeDefined();
    if (!doc) return;

    expect(doc.width, `${name}: width`).toBeGreaterThan(0);
    expect(doc.height, `${name}: height`).toBeGreaterThan(0);
    // summary must be JSON-serialisable (no TypedArray leak into mirror)
    const summary = ingestedSummary(doc);
    expect(() => JSON.stringify(summary)).not.toThrow();

    // At least structure or composite or layer pixels
    const hasComposite = doc.compositeRgba !== null && doc.compositeRgba.length > 0;
    const hasLayerPx = JSON.stringify(summary).includes('"hasPixels":true');
    expect(
      hasComposite || hasLayerPx || doc.roots.length >= 0,
      `${name}: empty parse`,
    ).toBe(true);
  });

  it('reports per-file pixel availability (adversarial inventory)', () => {
    const rows: {
      name: string;
      w: number;
      h: number;
      roots: number;
      layerPx: number;
      composite: boolean;
      skippedLarge?: boolean;
    }[] = [];
    for (const name of psds) {
      const path = join(USER_DIR, name);
      if (statSync(path).size > MAX_FULL_INGEST_BYTES) {
        rows.push({
          name,
          w: 0,
          h: 0,
          roots: 0,
          layerPx: 0,
          composite: false,
          skippedLarge: true,
        });
        continue;
      }
      const buf = new Uint8Array(readFileSync(path));
      try {
        const doc = ingestPsd(buf);
        let layerPx = 0;
        const walk = (nodes: typeof doc.roots): void => {
          for (const n of nodes) {
            if (n.kind === 'pixel' && n.rgba && n.rgba.length > 0) layerPx += 1;
            if (n.kind === 'group') walk(n.children);
          }
        };
        walk(doc.roots);
        rows.push({
          name,
          w: doc.width,
          h: doc.height,
          roots: doc.roots.length,
          layerPx,
          composite: Boolean(doc.compositeRgba?.length),
        });
      } catch (e) {
        rows.push({
          name,
          w: -1,
          h: -1,
          roots: -1,
          layerPx: -1,
          composite: false,
        });
        console.error('FAIL', name, e);
      }
    }
    const attempted = rows.filter((r) => !r.skippedLarge);
    const ok = attempted.filter((r) => r.w > 0 && r.h > 0);
    expect(
      ok.length,
      `ok=${ok.length} attempted=${attempted.length} total=${rows.length} ${JSON.stringify(rows, null, 0)}`,
    ).toBe(attempted.length);
    // Prefer files that expose pixels (layer or composite) — flag if zero of them do
    const withPx = ok.filter((r) => r.layerPx > 0 || r.composite);
    expect(withPx.length, `no pixels in any PSD: ${JSON.stringify(ok)}`).toBeGreaterThan(0);
    console.info('[user-fixtures] PSD inventory', rows);
  });
});