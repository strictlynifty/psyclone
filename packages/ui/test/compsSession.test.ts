/**
 * P6-14 layer comps host session.
 */
import { describe, expect, it, beforeEach } from 'vitest';

import {
  applyComp,
  clearCompsSession,
  deleteComp,
  listComps,
  newComp,
  seedCompsFromIngest,
  updateComp,
  compsLastApplied,
} from '../src/panels/comps/compsSession.js';

describe('compsSession', () => {
  beforeEach(() => {
    clearCompsSession();
  });

  it('captures and applies visibility', () => {
    const id = newComp('A', { L1: true, L2: false });
    expect(listComps()).toHaveLength(1);
    // Change "live" state then apply
    const map = applyComp(id);
    expect(map?.get('L1')).toBe(true);
    expect(map?.get('L2')).toBe(false);
    expect(compsLastApplied()).toBe(id);
  });

  it('updates and deletes', () => {
    const id = newComp('B', { L1: true });
    expect(updateComp(id, { L1: false })).toBe(true);
    expect(applyComp(id)?.get('L1')).toBe(false);
    expect(deleteComp(id)).toBe(true);
    expect(listComps()).toHaveLength(0);
    expect(applyComp(id)).toBeNull();
  });

  it('seeds from IR 1065 ingest rows', () => {
    const n = seedCompsFromIngest([
      { id: 5, name: 'From PSD', capturedInfo: 1 },
      { id: 9, name: 'B', capturedInfo: 7 },
    ]);
    expect(n).toBe(2);
    expect(listComps()[0]?.id).toBe(5);
    expect(listComps()[0]?.name).toBe('From PSD');
    // next newComp continues after max id
    const id = newComp('C', {});
    expect(id).toBe(10);
  });
});
