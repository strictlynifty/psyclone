/**
 * DocumentViewManager — **P2-36** multi-doc tab session + MemoryBroker (adversarial).
 */
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_CHROME_HEIGHT,
  DocumentViewManager,
  documentViewportBounds,
  HIDDEN_BOUNDS,
} from '../src/main/windows/DocumentViewManager.js';

describe('documentViewportBounds', () => {
  it('places canvas under chrome strip', () => {
    const b = documentViewportBounds({ width: 1000, height: 800 }, 40);
    expect(b).toEqual({ x: 0, y: 40, width: 1000, height: 760 });
  });

  it('collapses when chrome exceeds height', () => {
    const b = documentViewportBounds({ width: 100, height: 20 }, 40);
    expect(b.height).toBe(0);
    expect(b.y).toBe(20);
  });

  it('clamps negative sizes to zero', () => {
    const b = documentViewportBounds({ width: -1, height: -5 }, 10);
    expect(b.width).toBe(0);
    expect(b.height).toBe(0);
  });
});

describe('DocumentViewManager P2-36', () => {
  it('opens first document with full process budget', () => {
    const m = new DocumentViewManager({ processBudgetBytes: 1_000_000 });
    const g = m.open('doc-a');
    expect(g.budgetBytes).toBe(1_000_000);
    expect(m.activeId).toBe('doc-a');
    expect(m.openCount).toBe(1);
  });

  it('rebalances with active bias across tabs', () => {
    const m = new DocumentViewManager({
      processBudgetBytes: 1_000_000,
      activeBias: 1.5,
    });
    m.open('a');
    m.open('b');
    // b is active after second open
    const snap = m.snapshot();
    const active = snap.find((s) => s.documentId === 'b')!;
    const bg = snap.find((s) => s.documentId === 'a')!;
    expect(active.active).toBe(true);
    expect(active.grant.budgetBytes).toBe(600_000);
    expect(bg.grant.budgetBytes).toBe(400_000);
    expect(active.grant.budgetBytes + bg.grant.budgetBytes).toBe(1_000_000);
  });

  it('only active view gets non-zero canvas bounds', () => {
    const m = new DocumentViewManager({ chromeHeight: 40 });
    m.setContentSize({ width: 800, height: 600 });
    m.open('a');
    m.open('b');
    const layout = m.layout();
    expect(layout.get('b')).toEqual({
      x: 0,
      y: 40,
      width: 800,
      height: 560,
    });
    expect(layout.get('a')).toEqual(HIDDEN_BOUNDS);
  });

  it('close of active promotes previous tab', () => {
    const m = new DocumentViewManager({ processBudgetBytes: 1000 });
    m.open('a');
    m.open('b');
    m.close('b');
    expect(m.activeId).toBe('a');
    expect(m.openIds).toEqual(['a']);
    expect(m.broker.get('b')).toBeUndefined();
    expect(m.broker.get('a')!.budgetBytes).toBe(1000);
  });

  it('activate unknown document throws', () => {
    const m = new DocumentViewManager();
    expect(() => m.activate('missing')).toThrow(/unknown document/);
  });

  it('open is idempotent and re-activates', () => {
    const m = new DocumentViewManager({ processBudgetBytes: 1000 });
    m.open('a');
    m.open('b');
    m.open('a');
    expect(m.activeId).toBe('a');
    expect(m.openCount).toBe(2);
  });

  it('default chrome height is 40', () => {
    expect(DEFAULT_CHROME_HEIGHT).toBe(40);
  });
});
