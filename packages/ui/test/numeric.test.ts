import { describe, expect, it } from 'vitest';

import { parseNumericExpression } from '../src/widgets/numeric.js';

describe('numeric expression P2-06', () => {
  it('parses arithmetic', () => {
    expect(parseNumericExpression('10+5')).toBe(15);
    expect(parseNumericExpression('20/4')).toBe(5);
  });
  it('parses percent of current', () => {
    expect(parseNumericExpression('50%', 200)).toBe(100);
  });
  it('rejects junk', () => {
    expect(parseNumericExpression('nope')).toBeNull();
  });
});
