import { describe, expect, it, beforeEach } from 'vitest';

import {
  clearCommitted,
  clearNamedPaths,
  clearStashedOperandA,
  commitPath,
  corner,
  deleteNamedPath,
  getStashedOperandA,
  hasStashedOperandA,
  listNamedPaths,
  namedPathCount,
  saveCommittedAsNamedPath,
  stashNamedPathAsOperandA,
} from '../src/viewport/pathSession.js';

describe('pathSession named library P3-14', () => {
  beforeEach(() => {
    clearNamedPaths();
    clearCommitted();
    clearStashedOperandA();
  });

  it('saves committed path to library', () => {
    commitPath([corner(0, 0), corner(10, 0), corner(10, 10)], true);
    const e = saveCommittedAsNamedPath('Tri');
    expect(e?.name).toBe('Tri');
    expect(namedPathCount()).toBe(1);
    expect(listNamedPaths()[0]!.anchors).toHaveLength(3);
  });

  it('stashes named path as operand A', () => {
    commitPath([corner(0, 0), corner(5, 0), corner(5, 5)], true);
    const e = saveCommittedAsNamedPath('A');
    expect(e).not.toBeNull();
    clearCommitted();
    expect(stashNamedPathAsOperandA(e!.id)).toBe(true);
    expect(hasStashedOperandA()).toBe(true);
    expect(getStashedOperandA()?.anchors).toHaveLength(3);
  });

  it('deletes named path', () => {
    commitPath([corner(0, 0), corner(1, 1)], false);
    const e = saveCommittedAsNamedPath('Z');
    expect(deleteNamedPath(e!.id)).toBe(true);
    expect(namedPathCount()).toBe(0);
    expect(deleteNamedPath('nope')).toBe(false);
  });
});
