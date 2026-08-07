import { describe, expect, it } from 'vitest';

import {
  commitPath,
  corner,
  flattenPenAnchors,
  getCommittedPath,
  hitTestAnchor,
  updateCommittedAnchor,
} from '../src/viewport/pathSession.js';

describe('pathSession P3-12', () => {
  it('commit and hit-test anchors', () => {
    const pts = [corner(10, 10), corner(40, 10), corner(40, 40)];
    commitPath(pts, true);
    const c = getCommittedPath();
    expect(c?.anchors).toHaveLength(3);
    expect(c?.closed).toBe(true);
    expect(hitTestAnchor(c!.anchors, 10, 10, 5)).toBe(0);
    expect(hitTestAnchor(c!.anchors, 100, 100, 5)).toBe(-1);
    updateCommittedAnchor(0, { x: 12, y: 12, outX: 12, outY: 12, inX: 12, inY: 12 });
    expect(getCommittedPath()!.anchors[0]!.x).toBe(12);
    const flat = flattenPenAnchors(getCommittedPath()!.anchors, true);
    expect(flat.length % 2).toBe(0);
    expect(flat.length).toBeGreaterThanOrEqual(6);
  });
});
