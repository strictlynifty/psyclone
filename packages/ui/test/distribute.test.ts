import { describe, expect, it } from 'vitest';

import { distributeCenterDeltas } from '../src/layers/distribute.js';

describe('distributeCenterDeltas', () => {
  it('spaces middle layers evenly on X', () => {
    const deltas = distributeCenterDeltas(
      [
        { id: 'a', cx: 0, cy: 0 },
        { id: 'b', cx: 10, cy: 0 },
        { id: 'c', cx: 100, cy: 0 },
      ],
      'h',
    );
    expect(deltas).toHaveLength(1);
    expect(deltas[0]!.id).toBe('b');
    expect(deltas[0]!.dx).toBe(40);
    expect(deltas[0]!.dy).toBe(0);
  });

  it('returns empty for fewer than 3', () => {
    expect(
      distributeCenterDeltas(
        [
          { id: 'a', cx: 0, cy: 0 },
          { id: 'b', cx: 10, cy: 0 },
        ],
        'h',
      ),
    ).toEqual([]);
  });
});
