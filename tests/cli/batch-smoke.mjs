import {
  runBatch,
  destPath,
  assertBoundedRetain,
} from '../../packages/ui/src/dialogs/batchRunner.ts';

const files = Array.from({ length: 20 }, (_, i) => `in/f${i}.psd`);
const retained = [];
const prog = await runBatch(
  {
    sourceFiles: files,
    destDir: 'out',
    actionName: 'demo',
    fileNameTemplate: '{index}_{base}.psd',
  },
  async (src) => {
    retained.push(src.length);
    if (retained.length > 1) retained.shift(); // O(1) retain
  },
);
if (prog.done !== 20 || prog.errors.length) {
  console.error(prog);
  process.exit(1);
}
if (!assertBoundedRetain(retained, 1000)) process.exit(1);
if (!destPath('{index}_{base}.psd', 'out', 'a/b/c.psd', 0).endsWith('001_c.psd')) {
  console.error('destPath fail');
  process.exit(1);
}
console.log('batch runner OK');
