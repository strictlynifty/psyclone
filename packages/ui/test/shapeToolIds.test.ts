import { describe, expect, it } from 'vitest';

import {
  isShapeToolId,
  shapeKindFromToolId,
  toolIdFromShapeKind,
} from '../src/tools/shapeToolIds.js';

describe('shapeToolIds', () => {
  it('maps flyout members to kinds and back', () => {
    expect(shapeKindFromToolId('shape')).toBe('rect');
    expect(shapeKindFromToolId('shapeEllipse')).toBe('ellipse');
    expect(shapeKindFromToolId('shapePolygon')).toBe('polygon');
    expect(shapeKindFromToolId('shapeLine')).toBe('line');
    expect(toolIdFromShapeKind('ellipse')).toBe('shapeEllipse');
    expect(toolIdFromShapeKind('rect')).toBe('shape');
  });

  it('identifies shape tool ids', () => {
    expect(isShapeToolId('shapeEllipse')).toBe(true);
    expect(isShapeToolId('brush')).toBe(false);
  });
});
