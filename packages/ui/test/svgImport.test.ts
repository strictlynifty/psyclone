import { describe, expect, it } from 'vitest';

import {
  exportSvgDocument,
  extractSvgPathDList,
  flattenSvgPathD,
  importSvgDocument,
  shapeMetaToPathD,
  sniffSvg,
} from '../src/file/svgImport.js';

describe('svgImport P6-12', () => {
  it('sniffs svg', () => {
    expect(sniffSvg('<svg></svg>')).toBe(true);
    expect(sniffSvg('<?xml version="1.0"?><svg></svg>')).toBe(true);
    expect(sniffSvg('PNG')).toBe(false);
  });

  it('flattens triangle', () => {
    const { points, closed } = flattenSvgPathD('M 0 0 L 10 0 L 5 8 Z');
    expect(closed).toBe(true);
    expect(points.length).toBeGreaterThanOrEqual(3);
  });

  it('handles h/v relative', () => {
    const { points } = flattenSvgPathD('M10 10 h20 v10');
    expect(points.length).toBeGreaterThanOrEqual(3);
    const last = points[points.length - 1]!;
    expect(last.x).toBeCloseTo(30);
    expect(last.y).toBeCloseTo(20);
  });

  it('imports document paths', () => {
    const svg = `<svg width="100" height="50" viewBox="0 0 100 50">
      <path d="M0 0 L100 0 L50 50 Z"/>
      <path d="M10 10 h5"/>
    </svg>`;
    const imp = importSvgDocument(svg);
    expect(imp).not.toBeNull();
    expect(imp!.width).toBe(100);
    expect(imp!.height).toBe(50);
    expect(imp!.paths.length).toBe(2);
  });

  it('extracts d attrs', () => {
    expect(extractSvgPathDList(`<path d="M0 0"/>`).length).toBe(1);
  });

  it('exports and shapeMeta rect', () => {
    const d = shapeMetaToPathD({
      shapeKind: 'rect',
      x: 1,
      y: 2,
      width: 3,
      height: 4,
    });
    expect(d).toContain('M 1 2');
    const svg = exportSvgDocument(10, 10, [d!]);
    expect(svg).toContain('<svg');
    expect(svg).toContain('M 1 2');
  });

  it('pathD preferred over parametric', () => {
    const d = shapeMetaToPathD({
      shapeKind: 'rect',
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      pathD: 'M9 9 L1 1',
    });
    expect(d).toBe('M9 9 L1 1');
  });
});
