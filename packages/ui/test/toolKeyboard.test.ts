import { beforeEach, describe, expect, it } from 'vitest';

import {
  commitOpacityDigitBuf,
  isPaintingTool,
  opacityDigitStep,
  resetToolLetterMemory,
  resolveToolLetter,
  stepBrushHardness,
  stepBrushSize,
  TOOL_LETTER_MAP,
} from '../src/tools/toolKeyboard.js';

describe('toolKeyboard', () => {
  beforeEach(() => {
    resetToolLetterMemory();
  });

  it('maps common tool letters', () => {
    expect(TOOL_LETTER_MAP['v']).toBe('move');
    expect(TOOL_LETTER_MAP['b']).toBe('brush');
    expect(TOOL_LETTER_MAP['m']).toBe('marquee');
  });

  it('steps brush size with growing increments', () => {
    expect(stepBrushSize(5, 1)).toBe(6);
    expect(stepBrushSize(20, 1)).toBe(22);
    expect(stepBrushSize(80, 1)).toBe(85);
    expect(stepBrushSize(5, -1)).toBe(4);
    expect(stepBrushSize(1, -1)).toBe(1);
  });

  it('steps hardness by 25', () => {
    expect(stepBrushHardness(100, -1)).toBe(75);
    expect(stepBrushHardness(10, -1)).toBe(0);
    expect(stepBrushHardness(0, 1)).toBe(25);
  });

  it('opacity two-digit commit', () => {
    expect(opacityDigitStep('', '3')).toEqual({ buf: '3', commitPct: null });
    expect(opacityDigitStep('3', '5')).toEqual({ buf: '', commitPct: 35 });
    expect(opacityDigitStep('1', '0')).toEqual({ buf: '', commitPct: 10 });
  });

  it('single-digit timeout commit', () => {
    expect(commitOpacityDigitBuf('0')).toBe(100);
    expect(commitOpacityDigitBuf('5')).toBe(50);
    expect(commitOpacityDigitBuf('')).toBeNull();
    expect(commitOpacityDigitBuf('12')).toBeNull();
  });

  it('classifies painting tools', () => {
    expect(isPaintingTool('brush')).toBe(true);
    expect(isPaintingTool('patch')).toBe(true);
    expect(isPaintingTool('move')).toBe(false);
  });

  it('Shift+J cycles heal flyout: spotHeal → heal → patch → redEye', () => {
    expect(resolveToolLetter('j', 'spotHeal', true)).toBe('heal');
    expect(resolveToolLetter('j', 'heal', true)).toBe('patch');
    expect(resolveToolLetter('j', 'patch', true)).toBe('redEye');
    expect(resolveToolLetter('j', 'redEye', true)).toBe('spotHeal');
  });

  it('plain J returns last-used after cycle', () => {
    resolveToolLetter('j', 'spotHeal', true); // → heal
    resolveToolLetter('j', 'heal', true); // → patch
    expect(resolveToolLetter('j', 'move', false)).toBe('patch');
  });

  it('Shift+M cycles marquee → ellipse', () => {
    expect(resolveToolLetter('m', 'marquee', true)).toBe('ellipse');
    expect(resolveToolLetter('m', 'ellipse', true)).toBe('marquee');
  });

  it('Shift+P cycles pen flyout including anchors', () => {
    expect(resolveToolLetter('p', 'pen', true)).toBe('freeformPen');
    expect(resolveToolLetter('p', 'freeformPen', true)).toBe('curvaturePen');
    expect(resolveToolLetter('p', 'convertAnchor', true)).toBe('pen');
  });

  it('Shift+G cycles gradient → bucket (02 primary is Gradient)', () => {
    expect(resolveToolLetter('g', 'gradient', true)).toBe('bucket');
    expect(resolveToolLetter('g', 'bucket', true)).toBe('gradient');
  });

  it('Shift+U cycles shape flyout rect → ellipse → polygon → line', () => {
    expect(resolveToolLetter('u', 'shape', true)).toBe('shapeEllipse');
    expect(resolveToolLetter('u', 'shapeEllipse', true)).toBe('shapePolygon');
    expect(resolveToolLetter('u', 'shapePolygon', true)).toBe('shapeLine');
    expect(resolveToolLetter('u', 'shapeLine', true)).toBe('shape');
  });

  it('Shift+T cycles type flyout variants', () => {
    expect(resolveToolLetter('t', 'type', true)).toBe('typeVertical');
    expect(resolveToolLetter('t', 'typeVertical', true)).toBe('typeMask');
    expect(resolveToolLetter('t', 'typeMask', true)).toBe('typeVerticalMask');
    expect(resolveToolLetter('t', 'typeVerticalMask', true)).toBe('type');
  });
});


