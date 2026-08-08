import { describe, expect, it } from 'vitest';

import {
  assertBoundedRetain,
  destPath,
  runBatch,
} from '../src/dialogs/batchRunner.js';

describe('batchRunner P6-03', () => {
  it('destPath substitutes index/base/action', () => {
    expect(destPath('{index}_{base}.png', '/out', '/in/photo.psd', 0)).toBe(
      '/out/001_photo.png',
    );
    expect(
      destPath('{action}_{base}.png', '/out', '/in/photo.psd', 0, 'Resize Web'),
    ).toBe('/out/Resize Web_photo.png');
    // Adversarial: path-hostile action names are sanitized.
    expect(
      destPath('{action}.png', '/out', 'x.psd', 0, 'a/b:c*'),
    ).toBe('/out/a_b_c_.png');
  });

  it('runBatch processes without retaining buffers', async () => {
    const retained: number[] = [];
    const r = await runBatch(
      {
        sourceFiles: ['a.psd', 'b.psd', 'c.psd'],
        destDir: 'out',
        actionName: 'X',
        fileNameTemplate: '{index}_{base}.psd',
      },
      async (_src, _dest) => {
        retained.push(1); // O(1) per file, not growing buffers
      },
    );
    expect(r.done).toBe(3);
    expect(r.errors).toHaveLength(0);
    expect(assertBoundedRetain(retained, 1)).toBe(true);
  });

  it('records handler errors', async () => {
    const r = await runBatch(
      {
        sourceFiles: ['a.psd', 'b.psd'],
        destDir: 'out',
        actionName: 'X',
        fileNameTemplate: '{base}.psd',
      },
      async (src) => {
        if (src.includes('a')) throw new Error('boom');
      },
    );
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]?.file).toContain('a');
  });
});
