import { describe, expect, it } from 'vitest';

import {
  documentBoundTargets,
  gridLinePositions,
  parseGuidePrompt,
  snapScalar,
  snapTranslateDelta,
  toleranceDocFromDevice,
} from '../src/viewport/guidesGrid.js';

describe('guidesGrid', () => {
  it('parses New Guide prompts', () => {
    expect(parseGuidePrompt('v 120')).toEqual({
      orientation: 'v',
      position: 120,
    });
    expect(parseGuidePrompt('h:50')).toEqual({
      orientation: 'h',
      position: 50,
    });
    expect(parseGuidePrompt('200')).toEqual({
      orientation: 'v',
      position: 200,
    });
    expect(parseGuidePrompt('nope')).toBeNull();
  });

  it('snaps scalar within tolerance', () => {
    expect(snapScalar(98, [0, 100, 200], 5)).toEqual({
      value: 100,
      snapped: true,
      target: 100,
    });
    expect(snapScalar(90, [0, 100], 5).snapped).toBe(false);
  });

  it('builds grid lines with majors and minors', () => {
    const g = gridLinePositions(200, 100, 4);
    expect(g.major).toContain(0);
    expect(g.major).toContain(100);
    expect(g.major).toContain(200);
    expect(g.minor).toContain(25);
    expect(g.minor).toContain(50);
  });

  it('document bounds include centre', () => {
    expect(documentBoundTargets(100)).toEqual([0, 50, 100]);
  });

  it('converts device tolerance to doc space', () => {
    // 8 device px, 2 css/doc, dpr 1 → 4 doc
    expect(toleranceDocFromDevice(8, 2, 1)).toBeCloseTo(4, 5);
  });

  it('snaps translate so left edge hits a vertical guide', () => {
    const r = snapTranslateDelta(
      { x: 10, y: 0, width: 40, height: 20 },
      88, // would put left at 98
      0,
      {
        docW: 200,
        docH: 100,
        guides: [{ id: '1', orientation: 'v', position: 100 }],
        snapGuides: true,
        snapGrid: false,
        snapBounds: false,
        toleranceGuideDoc: 5,
        toleranceGridDoc: 2,
      },
    );
    expect(r.snappedX).toBe(true);
    expect(r.dx).toBe(90); // 10+90=100
  });
});
