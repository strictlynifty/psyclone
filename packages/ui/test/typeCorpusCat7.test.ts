import { describe, expect, it } from 'vitest';

import {
  typeCorpusCat7,
  typeCorpusCat7WithEngineData,
  validateTypeCorpusCase,
  runsCoverText,
  shouldInvalidateRendered,
} from '../src/type/typeCorpusCat7.js';

describe('type corpus cat 7 exit #5 structural', () => {
  it('ships all required kinds', () => {
    const cases = typeCorpusCat7();
    const kinds = new Set(cases.map((c) => c.kind));
    for (const k of [
      'point',
      'paragraph',
      'multi_style',
      'multi_paragraph',
      'rtl',
      'cjk_kinsoku',
      'warped',
      'on_path',
    ] as const) {
      expect(kinds.has(k)).toBe(true);
    }
  });

  it('every case satisfies INV-30 run coverage', () => {
    for (const c of typeCorpusCat7()) {
      expect(runsCoverText(c.text, c.styleRuns)).toBe(true);
      expect(runsCoverText(c.text, c.paragraphRuns)).toBe(true);
      expect(validateTypeCorpusCase(c)).toEqual([]);
    }
  });

  it('EngineData composites cover Editor/StyleRun/FontSet structurally', () => {
    const cases = typeCorpusCat7WithEngineData();
    expect(cases.length).toBe(typeCorpusCat7().length);
    for (const c of cases) {
      expect(validateTypeCorpusCase(c)).toEqual([]);
      expect(c.engineDataComposite?.Editor?.Text).toBe(c.text);
      expect(c.engineDataComposite?.ResourceDict?.FontSet?.length).toBeGreaterThan(0);
      if (c.kind === 'warped' || c.kind === 'on_path') {
        expect(shouldInvalidateRendered(c.engineDataComposite)).toBe(true);
      }
    }
  });

  it('rejects broken run lengths adversarially', () => {
    const bad = {
      id: 'bad',
      kind: 'point' as const,
      text: 'Hi',
      point: true,
      styleRuns: [{ len: 1, font: 'x', size: 12 }],
      paragraphRuns: [{ len: 2, align: 'left' as const }],
      notes: 'broken',
    };
    expect(validateTypeCorpusCase(bad).length).toBeGreaterThan(0);
  });
});
