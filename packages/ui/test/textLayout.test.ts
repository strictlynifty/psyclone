import { describe, expect, it } from 'vitest';

import {
  estimateTypeBox,
  hyphenateBreakWord,
  layoutStubPositions,
  measureStubWidth,
  stubAdvances,
  sumAdvances,
  wrapTextByWidthFn,
  wrapTextWithAdvances,
} from '../src/tools/type/textLayout.js';

describe('textLayout stub P3-15', () => {
  it('stub advances match half-em', () => {
    const r = stubAdvances('Hi', 20);
    expect(r.advances).toEqual([10, 10]);
  });

  it('layout wraps when maxWidth tight', () => {
    const r = stubAdvances('ABCD', 20); // 10 each
    const pos = layoutStubPositions(r, 0, 0, 25);
    expect(pos.length).toBe(4);
    expect(pos[2]!.y).toBeGreaterThan(pos[0]!.y);
  });

  it('estimateTypeBox for point type', () => {
    const b = estimateTypeBox('Hi', 24);
    expect(b.width).toBeGreaterThan(0);
    expect(b.height).toBeGreaterThan(0);
  });

  it('measureStubWidth scales with size', () => {
    expect(measureStubWidth('aa', 20)).toBe(20);
  });

  it('wrapTextWithAdvances breaks long line by advances', () => {
    // "aa bb" each letter 10, space 5 → advances
    const text = 'aa bb';
    const advances = [10, 10, 5, 10, 10];
    expect(sumAdvances(advances, 0, 2)).toBe(20);
    // maxWidth 25 forces wrap after "aa"
    const lines = wrapTextWithAdvances(text, advances, 25);
    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(lines[0]).toBe('aa');
  });

  it('estimateTypeBox uses advances for point width', () => {
    const text = 'Hi';
    const advances = [12, 14];
    const b = estimateTypeBox(text, 20, undefined, advances);
    expect(b.width).toBe(26);
  });

  it('hyphenateBreakWord splits overlong word', () => {
    // each char width 10
    const measure = (s: string) => s.replace(/-/g, '').length * 10 + (s.endsWith('-') ? 5 : 0);
    const parts = hyphenateBreakWord('abcdefgh', 35, measure);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join('').replace(/-/g, '')).toBe('abcdefgh');
  });

  it('wrapTextByWidthFn hyphenate breaks long token', () => {
    const measure = (s: string) => s.length * 10;
    const lines = wrapTextByWidthFn('supercalifragilistic', 50, measure, true);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.some((l) => l.endsWith('-'))).toBe(true);
  });

  it('wrapTextByWidthFn without hyphenate keeps overlong word', () => {
    const measure = (s: string) => s.length * 10;
    const lines = wrapTextByWidthFn('supercalifragilistic', 50, measure, false);
    expect(lines.some((l) => l.includes('supercalifragilistic'))).toBe(true);
  });
});
