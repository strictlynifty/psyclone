import { describe, expect, it } from 'vitest';

import {
  detectMissingFamilies,
  displayFamilyForBake,
} from '../src/tools/type/missingFontDetect.js';
import { mergeFontMap } from '../src/dialogs/MissingFonts.js';

describe('missingFontDetect P4-13', () => {
  it('displayFamilyForBake prefers replacement', () => {
    expect(displayFamilyForBake('MissingFace', { MissingFace: 'Arial' })).toBe(
      'Arial',
    );
    expect(displayFamilyForBake('Segoe UI', {})).toBe('Segoe UI');
  });

  it('mergeFontMap never drops originals', () => {
    const m = mergeFontMap(['A', 'B'], { A: 'X' });
    expect(m).toEqual([
      { originalName: 'A', replacementName: 'X' },
      { originalName: 'B', replacementName: null },
    ]);
  });

  it('detectMissingFamilies is pure over empty list', () => {
    expect(detectMissingFamilies([])).toEqual([]);
  });
});
