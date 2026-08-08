/**
 * Emit docs/format-matrix.md from Rust-aligned claims (P6 exit criterion 6).
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');

// Keep aligned with psy/codec/extra.rs format_matrix()
const rows = [
  ['PNG', 'yes', 'yes', 'workspace png crate'],
  ['JPEG', 'no', 'no', 'core sniff only ADR-025; host open ImageBitmap; write canvas'],
  ['TIFF', 'yes', 'yes', 'uncompressed RGB scaffold'],
  ['BMP', 'yes', 'yes', '32bpp'],
  ['TGA', 'yes', 'yes', 'uncompressed + RLE true-color 16/24/32'],
  ['ICO', 'yes', 'yes', '32bpp BITMAP + PNG-in-ICO; largest entry'],
  ['HDR', 'yes', 'yes', 'Radiance RGBE R/W; 8-bit present Reinhard; flat encode'],
  ['AVIF', 'no', 'no', 'sniff only; ADR-025'],
  ['APNG', 'no', 'no', 'sniff acTL only'],
  ['EXR', 'no', 'no', 'deferred with 32-bit deps'],
  ['WebP/GIF', 'no', 'no', 'core refuse ADR-025; host open ImageBitmap; write canvas'],
  ['SVG', 'yes', 'yes', 'path geometry only (no resvg); host import/export P6-12'],
];

let md = `# Format matrix (generated)\n\nGenerated: ${new Date().toISOString()}\n\n`;
md += `| Format | Read | Write | Notes |\n|---|---|---|---|\n`;
for (const [n, r, w, note] of rows) {
  md += `| ${n} | ${r} | ${w} | ${note} |\n`;
}
const out = join(root, 'docs/format-matrix.md');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, md);
console.log('wrote', out);
