import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { writeAseSwatchesForTest, readAseSwatches, isAse } = await import(
  pathToFileURL(join(root, 'src/abr.ts')).href
);
const buf = writeAseSwatchesForTest([
  { name: 'Red', r: 1, g: 0, b: 0 },
  { name: 'Green', r: 0, g: 1, b: 0 },
]);
if (!isAse(buf)) {
  console.error('not ASE');
  process.exit(1);
}
const sw = readAseSwatches(buf);
if (sw.length < 2 || sw[0].model !== 'rgb') {
  console.error('parse fail', sw);
  process.exit(1);
}
console.log('ASE smoke OK', sw.map((s) => s.name).join(','));
