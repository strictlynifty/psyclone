/**
 * MemoryBroker — **P2-36** fair grant math (adversarial).
 */
import { describe, expect, it } from 'vitest';

import { MemoryBroker } from '../src/main/services/MemoryBroker.js';

describe('MemoryBroker P2-36', () => {
  it('single document gets full process budget', () => {
    const b = new MemoryBroker(1_000_000, 1.5);
    b.setActive('a');
    expect(b.grant('a', 1).budgetBytes).toBe(1_000_000);
  });

  it('active tab gets activeBias times a background unit', () => {
    const b = new MemoryBroker(1_000_000, 1.5);
    b.setActive('a');
    const ga = b.grant('a', 2);
    const gb = b.grant('b', 2);
    expect(ga.budgetBytes).toBe(600_000);
    expect(gb.budgetBytes).toBe(400_000);
    expect(ga.budgetBytes + gb.budgetBytes).toBe(1_000_000);
  });

  it('rebalance never exceeds process budget', () => {
    const b = new MemoryBroker(8 * 1024 * 1024 * 1024, 1.5);
    b.setActive('doc-2');
    const grants = b.rebalance(['doc-1', 'doc-2', 'doc-3', 'doc-4']);
    const sum = grants.reduce((s, g) => s + g.budgetBytes, 0);
    expect(sum).toBeLessThanOrEqual(b.processBudgetBytes);
    const active = grants.find((g) => g.documentId === 'doc-2')!;
    for (const g of grants) {
      if (g.documentId !== 'doc-2') {
        expect(active.budgetBytes).toBeGreaterThanOrEqual(g.budgetBytes);
      }
    }
  });

  it('release drops grant', () => {
    const b = new MemoryBroker(1000, 1.5);
    b.grant('x', 1);
    b.release('x');
    expect(b.get('x')).toBeUndefined();
    expect(b.totalGranted()).toBe(0);
  });
});
