import { describe, expect, it } from 'vitest';

import {
  appendFreeformSample,
  clearNamedPaths,
  commitPath,
  corner,
  flattenPenAnchors,
  getCommittedPath,
  hitTestAnchor,
  listNamedPaths,
  saveCommittedAsNamedPath,
  smoothCurvatureHandles,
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

  it('named path library save/list', () => {
    clearNamedPaths();
    commitPath([corner(0, 0), corner(10, 0), corner(10, 10)], true);
    const e = saveCommittedAsNamedPath('Box');
    expect(e?.name).toBe('Box');
    expect(listNamedPaths()).toHaveLength(1);
    clearNamedPaths();
  });

  it('freeform spacing residual and curvature smooth', () => {
    const residual = { d: 0 };
    let pts = appendFreeformSample([], 0, 0, 5, residual);
    pts = appendFreeformSample(pts, 1, 0, 5, residual);
    expect(pts).toHaveLength(1); // residual not yet minDist
    pts = appendFreeformSample(pts, 10, 0, 5, residual);
    expect(pts.length).toBeGreaterThanOrEqual(2);
    const smooth = smoothCurvatureHandles([
      corner(0, 0),
      corner(20, 0),
      corner(20, 20),
    ]);
    expect(smooth[1]!.outX).not.toBe(smooth[1]!.x);
  });
});
