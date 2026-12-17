import { describe, expect, it } from 'vitest';

import { BUILTIN_TOOLS, InputRouter } from '../src/tools/framework.js';

describe('tool framework P1-24/25', () => {
  it('lists move/hand/zoom/rotate', () => {
    const ids = BUILTIN_TOOLS.map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining(['move', 'hand', 'zoom', 'rotateView']));
  });

  it('hand pan emits pan intent', () => {
    const r = new InputRouter();
    r.setTool('hand');
    r.onPointer({
      phase: 'down',
      viewX: 10,
      viewY: 10,
      pressure: 1,
      buttons: 1,
      timeStamp: 0,
      pointerId: 1,
      pointerType: 'mouse',
    });
    const intent = r.onPointer({
      phase: 'move',
      viewX: 4,
      viewY: 8,
      pressure: 1,
      buttons: 1,
      timeStamp: 16,
      pointerId: 1,
      pointerType: 'mouse',
    });
    expect(intent.kind).toBe('pan');
    if (intent.kind === 'pan') {
      expect(intent.dx).toBe(6);
      expect(intent.dy).toBe(2);
    }
  });
});
