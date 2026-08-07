/**
 * Generate tiny synthetic PSDs for the public corpus — **P4-06**.
 * No Photoshop dependency; uses writePsdTier2.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const outDir = join(root, 'corpus/synthetic');
mkdirSync(outDir, { recursive: true });

// Dynamic import of built or source via ts? Use inline minimal PSD writer copy
function u16(n) {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setUint16(0, n);
  return b;
}
function u32(n) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0);
  return b;
}
function i32(n) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setInt32(0, n);
  return b;
}
function ascii(s) {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}
function cat(parts) {
  const n = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function solidRgba(w, h, r, g, b, a = 255) {
  const buf = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = a;
  }
  return buf;
}

function writeSimplePsd(w, h, layers) {
  // Import from package if available
  return import(pathToFileURL(join(root, 'packages/psd-ts/src/write/tier2.ts')).href)
    .then(({ writePsdTier2 }) =>
      writePsdTier2({
        width: w,
        height: h,
        layers,
        compositeRgba: layers[layers.length - 1]?.rgba ?? null,
      }),
    )
    .catch(async () => {
      // Fallback minimal header-only is invalid; rethrow
      throw new Error('writePsdTier2 unavailable — run from monorepo with sources');
    });
}

const files = [
  {
    name: 'minimal_rgb.psd',
    layers: [
      {
        name: 'Background',
        top: 0,
        left: 0,
        bottom: 8,
        right: 8,
        opacity: 255,
        blendMode: 'norm',
        visible: true,
        clipping: false,
        rgba: solidRgba(8, 8, 200, 100, 50),
      },
    ],
  },
  {
    name: 'two_layer_opacity.psd',
    layers: [
      {
        name: 'Bottom',
        top: 0,
        left: 0,
        bottom: 16,
        right: 16,
        opacity: 255,
        blendMode: 'norm',
        visible: true,
        clipping: false,
        rgba: solidRgba(16, 16, 0, 0, 255),
      },
      {
        name: 'Top',
        top: 0,
        left: 0,
        bottom: 16,
        right: 16,
        opacity: 128,
        blendMode: 'norm',
        visible: true,
        clipping: false,
        rgba: solidRgba(16, 16, 255, 0, 0, 200),
      },
    ],
  },
  {
    name: 'empty_layer.psd',
    layers: [
      {
        name: 'Empty',
        top: 0,
        left: 0,
        bottom: 0,
        right: 0,
        opacity: 255,
        blendMode: 'norm',
        visible: true,
        clipping: false,
        rgba: null,
      },
    ],
  },
];

async function main() {
  for (const f of files) {
    const w = Math.max(1, ...(f.layers.map((L) => L.right)));
    const h = Math.max(1, ...(f.layers.map((L) => L.bottom)));
    try {
      const psd = await writeSimplePsd(w, h, f.layers);
      writeFileSync(join(outDir, f.name), psd);
      console.log('wrote', f.name, psd.length, 'bytes');
    } catch (e) {
      console.warn('skip', f.name, e.message);
    }
  }
}

main();