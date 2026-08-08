import { describe, expect, it } from 'vitest';

import {
  buildGuideLayout,
  documentBoundTargets,
  gridLinePositions,
  hitTestGuide,
  parseGuideLayoutPrompt,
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
    expect(r.smartV).toContain(100);
  });

  it('snaps to other layer edges', () => {
    const r = snapTranslateDelta(
      { x: 0, y: 0, width: 20, height: 20 },
      48,
      0,
      {
        docW: 200,
        docH: 100,
        guides: [],
        snapGuides: false,
        snapGrid: false,
        snapBounds: false,
        snapLayers: true,
        layerTargetsX: [50, 100],
        layerTargetsY: [],
        toleranceGuideDoc: 5,
        toleranceGridDoc: 2,
      },
    );
    expect(r.snappedX).toBe(true);
    expect(r.dx).toBe(50);
  });

  it('parses guide layout prompts', () => {
    expect(parseGuideLayoutPrompt('3 2')).toEqual({
      cols: 3,
      rows: 2,
      margin: 0,
    });
    expect(parseGuideLayoutPrompt('c:4 r:3 m:16')).toEqual({
      cols: 4,
      rows: 3,
      margin: 16,
    });
    expect(parseGuideLayoutPrompt('bad')).toBeNull();
  });

  it('builds column/row dividers without outer edges when margin 0', () => {
    const g = buildGuideLayout(300, 200, 3, 2, 0);
    const vs = g.filter((x) => x.orientation === 'v').map((x) => x.position);
    const hs = g.filter((x) => x.orientation === 'h').map((x) => x.position);
    expect(vs).toEqual([100, 200]);
    expect(hs).toEqual([100]);
  });

  it('hit-tests nearest guide', () => {
    const guides = [
      { id: 'a', orientation: 'v' as const, position: 50 },
      { id: 'b', orientation: 'h' as const, position: 80 },
    ];
    expect(hitTestGuide(guides, 52, 10, 4)?.id).toBe('a');
    expect(hitTestGuide(guides, 10, 82, 4)?.id).toBe('b');
    expect(hitTestGuide(guides, 0, 0, 2)).toBeNull();
  });
});
