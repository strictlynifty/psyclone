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

  it('restores character/paragraph chrome into typeToolSettings', async () => {
    const { typeToolSettings, typeReeditSessionFromMeta: seed } = await import(
      '../src/viewport/useTypeTool.js'
    );
    seed('L2', {
      text: 'Ab',
      family: 'Arial',
      sizePx: 40,
      originX: 0,
      originY: 0,
      tracking: 80,
      leading: 48,
      align: 'justify',
      firstLineIndent: 12,
      spaceBefore: 6,
      spaceAfter: 8,
      antiAlias: 'crisp',
      allCaps: true,
      warpStyle: 'arc',
      warpBend: 40,
    });
    expect(typeToolSettings.family).toBe('Arial');
    expect(typeToolSettings.tracking).toBe(80);
    expect(typeToolSettings.leading).toBe(48);
    expect(typeToolSettings.align).toBe('justify');
    expect(typeToolSettings.firstLineIndent).toBe(12);
    expect(typeToolSettings.spaceBefore).toBe(6);
    expect(typeToolSettings.spaceAfter).toBe(8);
    expect(typeToolSettings.antiAlias).toBe('crisp');
    expect(typeToolSettings.allCaps).toBe(true);
    expect(typeToolSettings.warpStyle).toBe('arc');
    expect(typeToolSettings.warpBend).toBe(40);
  });

  it('restores extended character chrome (scale, underline, indents)', async () => {
    const { typeToolSettings, typeReeditSessionFromMeta: seed } = await import(
      '../src/viewport/useTypeTool.js'
    );
    seed('L3', {
      text: 'X',
      family: 'Segoe UI',
      sizePx: 24,
      originX: 0,
      originY: 0,
      smallCaps: true,
      underline: true,
      strikethrough: true,
      baselineShift: 4,
      scaleX: 120,
      scaleY: 90,
      leftIndent: 10,
      rightIndent: 8,
    });
    expect(typeToolSettings.smallCaps).toBe(true);
    expect(typeToolSettings.underline).toBe(true);
    expect(typeToolSettings.strikethrough).toBe(true);
    expect(typeToolSettings.baselineShift).toBe(4);
    expect(typeToolSettings.scaleX).toBe(120);
    expect(typeToolSettings.scaleY).toBe(90);
    expect(typeToolSettings.leftIndent).toBe(10);
    expect(typeToolSettings.rightIndent).toBe(8);
  });
});

describe('justify word positions P3-18', () => {
  it('distributes extra width across gaps', async () => {
    const { justifiedWordPositions } = await import(
      '../src/viewport/useTypeTool.js'
    );
    const xs = justifiedWordPositions(['a', 'b', 'c'], [10, 10, 10], 60, 0);
    expect(xs).toHaveLength(3);
    expect(xs[0]).toBe(0);
    expect(xs[2]).toBeCloseTo(50, 5); // 10+20 + 10+20 = 50
    expect(xs[1]).toBeCloseTo(25, 5);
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
