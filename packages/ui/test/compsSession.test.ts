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
  packCapturedInfo,
  seedCompsFromIngest,
  setCompCaptureFlags,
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
    expect(listComps()[0]?.visibility).toBe(true);
    expect(listComps()[0]?.position).toBe(false);
    expect(listComps()[1]?.visibility).toBe(true);
    expect(listComps()[1]?.position).toBe(true);
    expect(listComps()[1]?.appearance).toBe(true);
    // next newComp continues after max id
    const id = newComp('C', {});
    expect(id).toBe(10);
  });

  it('honours capturedInfo=0 (no V/P/A forced on)', () => {
    seedCompsFromIngest([{ id: 1, name: 'None', capturedInfo: 0 }]);
    const c = listComps()[0]!;
    expect(c.visibility).toBe(false);
    expect(c.position).toBe(false);
    expect(c.appearance).toBe(false);
    expect(packCapturedInfo(c)).toBe(0);
  });

  it('toggles capture flags', () => {
    const id = newComp('X', {});
    expect(setCompCaptureFlags(id, { position: true, visibility: false })).toBe(
      true,
    );
    const c = listComps()[0]!;
    expect(c.visibility).toBe(false);
    expect(c.position).toBe(true);
    expect(packCapturedInfo(c)).toBe(2);
  });

  it('seeds visibility from cmls enables mapped to mirror ids', () => {
    seedCompsFromIngest([{ id: 1, name: 'Hide L2', capturedInfo: 1 }], {
      mirrorPixelIds: ['A', 'B'],
      layerEnables: [
        { layerIndex: 0, enabledByComp: new Map([[1, true]]) },
        { layerIndex: 1, enabledByComp: new Map([[1, false]]) },
      ],
    });
    const map = applyComp(1);
    expect(map?.get('A')).toBe(true);
    expect(map?.get('B')).toBe(false);
  });
});
