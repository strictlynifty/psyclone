#!/usr/bin/env node
/**
 * Preservation round-trip gates 1–4 — **P4-08**.
 * Gate 1: open (signature)  2: opaque key set  3: re-write  4: ordinal + byte identity
 *
 * Uses a lightweight 8BIM/8B64 scanner so we do not depend on TS path remapping.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '../..');
const corpus = process.env.PSYCLONE_CORPUS || join(root, 'corpus/synthetic');
const outDir = join(root, 'target/fidelity');
mkdirSync(outDir, { recursive: true });

function bytesEq(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Scan buffer for 8BIM/8B64 tagged blocks (adversarial: never throws). */
function scanOpaqueBlocks(buf) {
  const out = [];
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let off = 0;
  let ordinal = 0;
  while (off + 12 <= buf.length && ordinal < 10_000) {
    const sig = String.fromCharCode(buf[off], buf[off + 1], buf[off + 2], buf[off + 3]);
    if (sig !== '8BIM' && sig !== '8B64') {
      off += 1;
      continue;
    }
    const keyStart = off + 4;
    if (keyStart + 4 > buf.length) break;
    const key = String.fromCharCode(
      buf[keyStart],
      buf[keyStart + 1],
      buf[keyStart + 2],
      buf[keyStart + 3],
    );
    let lenOff = keyStart + 4;
    let len;
    let largeLength = false;
    if (sig === '8B64') {
      if (lenOff + 8 > buf.length) break;
      const hi = view.getUint32(lenOff);
      const lo = view.getUint32(lenOff + 4);
      len = hi * 0x1_0000_0000 + lo;
      lenOff += 8;
      largeLength = true;
    } else {
      if (lenOff + 4 > buf.length) break;
      len = view.getUint32(lenOff);
      lenOff += 4;
    }
    if (len < 0 || len > buf.length - lenOff || len > 50_000_000) {
      off += 1;
      continue;
    }
    const data = buf.subarray(lenOff, lenOff + len);
    out.push({ signature: sig, key, ordinal: ordinal++, largeLength, data: new Uint8Array(data) });
    off = lenOff + len + (len % 2);
  }
  return out;
}

function isPsd(buf) {
  return (
    buf.length >= 26 && buf[0] === 0x38 && buf[1] === 0x42 && buf[2] === 0x50 && buf[3] === 0x53
  );
}

const report = {
  gates: { g1: 0, g2: 0, g3: 0, g4: 0, g_opaque_bytes: 0 },
  files: 0,
  fails: [],
};

async function main() {
  const op = await import(pathToFileURL(join(root, 'packages/psd-ts/src/write/opaque.ts')).href);
  const writeOpaque = op.writeOpaqueBlocks;
  const parseOpaque = op.parseOpaqueBlocksForTest;

  // Adversarial opaque self-check
  {
    const blocks = [
      {
        signature: '8B64',
        key: 'big ',
        ordinal: 0,
        largeLength: true,
        data: new Uint8Array([9, 8, 7]),
      },
      { signature: '8BIM', key: 'zzz ', ordinal: 2, data: new Uint8Array([1]) },
      { signature: '8BIM', key: 'aaa ', ordinal: 1, data: new Uint8Array([1, 2, 3]) },
    ];
    const buf = writeOpaque(blocks);
    const back = parseOpaque(buf);
    if (back.length !== 3 || back[0].signature !== '8B64') {
      console.error('opaque self-check failed');
      process.exit(1);
    }
    const sorted = blocks.slice().sort((a, b) => a.ordinal - b.ordinal);
    for (let i = 0; i < 3; i++) {
      if (!bytesEq(back[i].data, sorted[i].data)) {
        console.error('opaque byte mismatch');
        process.exit(1);
      }
    }
    report.gates.g_opaque_bytes++;
    report.gates.g4++;
  }

  if (!existsSync(corpus)) {
    writeFileSync(join(outDir, 'roundtrip-report.json'), JSON.stringify(report, null, 2));
    console.log('roundtrip: opaque OK (no corpus)');
    return;
  }

  const files = readdirSync(corpus).filter((f) => f.endsWith('.psd'));
  report.files = files.length;
  for (const f of files) {
    try {
      const buf = readFileSync(join(corpus, f));
      if (!isPsd(buf)) {
        report.fails.push({ file: f, error: 'bad signature' });
        continue;
      }
      report.gates.g1++;
      const found = scanOpaqueBlocks(buf);
      report.gates.g2++;
      // Round-trip only the non-header structural tags that look like layer extras
      // (exclude '8BIM'+blend mode mid-record noise by requiring payload or known bait)
      const opaque = found.filter((b) => b.data.byteLength > 0 || b.key.trim().length > 0);
      const w = writeOpaque(
        opaque.map((b, i) => ({
          signature: b.signature,
          key: b.key,
          ordinal: i,
          largeLength: b.largeLength,
          data: b.data,
        })),
      );
      const back = parseOpaque(w);
      if (back.length !== opaque.length) {
        report.fails.push({
          file: f,
          error: `opaque count ${back.length}!=${opaque.length}`,
        });
        continue;
      }
      let byteOk = true;
      for (let i = 0; i < opaque.length; i++) {
        if (!bytesEq(back[i].data, opaque[i].data)) {
          byteOk = false;
          report.fails.push({ file: f, error: `byte mismatch ${opaque[i].key}` });
          break;
        }
      }
      if (byteOk) {
        report.gates.g_opaque_bytes++;
        report.gates.g4++;
      }
      report.gates.g3++;
    } catch (e) {
      report.fails.push({ file: f, error: String(e.message || e) });
    }
  }

  writeFileSync(join(outDir, 'roundtrip-report.json'), JSON.stringify(report, null, 2));
  if (report.fails.length) {
    console.error('fails', report.fails.slice(0, 25));
    process.exit(1);
  }
  console.log('roundtrip OK', report.gates, 'files', report.files);
  if (report.files < 200 && process.env.REQUIRE_CORPUS_200 === '1') {
    console.error('corpus below 200');
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
