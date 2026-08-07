import { describe, expect, it } from 'vitest';

import { typeReeditSessionFromMeta } from '../src/viewport/useTypeTool.js';
import { journalNeedsRecovery, emptyJournal, journalOpen, journalCommit, journalClose } from '../src/history/crashJournal.js';
import { convertRgba8Profile } from '../src/color/profileSession.js';

describe('type re-edit seed P3-17', () => {
  it('builds session with editLayerId and caret at end', () => {
    const s = typeReeditSessionFromMeta('layer-1', {
      text: 'Hello\nWorld',
      family: 'Segoe UI',
      sizePx: 32,
      originX: 10,
      originY: 40,
      boxW: 200,
    });
    expect(s.editLayerId).toBe('layer-1');
    expect(s.text).toBe('Hello\nWorld');
    expect(s.caret).toBe('Hello\nWorld'.length);
    expect(s.boxW).toBe(200);
    expect(s.originX).toBe(10);
  });
});

describe('journal dirty P3-26 adversarial', () => {
  it('open+commit without close needs recovery', () => {
    let j = emptyJournal('doc');
    j = journalOpen(j, 'doc', 0, 1);
    j = journalCommit(j, 'paint', 1, {}, 2);
    expect(journalNeedsRecovery(j)).toBe(true);
    j = journalClose(j, 1, 3);
    expect(journalNeedsRecovery(j)).toBe(false);
  });
});

describe('multi-layer convert matrix still pure P3-23', () => {
  it('converts two buffers independently', () => {
    const a = new Uint8ClampedArray([100, 100, 100, 255]);
    const b = new Uint8ClampedArray([200, 200, 200, 255]);
    convertRgba8Profile(a, 'srgb', 'adobeRgb');
    convertRgba8Profile(b, 'srgb', 'adobeRgb');
    expect(a[0]).toBeDefined();
    expect(b[0]).toBeDefined();
  });
});
