/**
 * Numeric entry with arithmetic — **P2-06**, `02` §11.
 *
 * Accepts expressions like `50%`, `1/2`, `10+5`.
 */

export function parseNumericExpression(text: string, current = 0): number | null {
  const t = text.trim().replace(/,/g, '');
  if (t === '') return null;
  // percent of current
  const pct = t.match(/^([+-]?\d+(?:\.\d+)?)\s*%$/);
  if (pct) {
    return current * (Number(pct[1]) / 100);
  }
  // simple arithmetic: number op number
  const m = t.match(/^([+-]?\d+(?:\.\d+)?)\s*([+\-*/])\s*([+-]?\d+(?:\.\d+)?)$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[3]);
    switch (m[2]) {
      case '+':
        return a + b;
      case '-':
        return a - b;
      case '*':
        return a * b;
      case '/':
        return b === 0 ? null : a / b;
      default:
        return null;
    }
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
