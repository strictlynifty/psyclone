/**
 * P6-15 artboards host session.
 */
import { describe, expect, it, beforeEach } from 'vitest';

import {
  artboardNestAllowed,
  autoNestTarget,
  clearArtboardsSession,
  deleteArtboard,
  listArtboards,
  ensureArtboard,
  newArtboard,
  seedArtboardsFromIngest,
  setArtboardBounds,
  setPreventAutoNest,
  activeArtboardId,
  artboardPresetBounds,
  getArtboardsForExport,
  autoNestLayer,
  getLayerArtboard,
  listMembers,
} from '../src/panels/artboards/artboardsSession.js';

describe('artboardsSession P6-15', () => {
  beforeEach(() => {
    clearArtboardsSession();
  });

  it('never allows nesting artboards', () => {
    expect(artboardNestAllowed()).toBe(false);
  });

  it('creates and lists boards', () => {
    const id = newArtboard({ name: 'Main', width: 400, height: 300 });
    expect(listArtboards()).toHaveLength(1);
    expect(listArtboards()[0]!.name).toBe('Main');
    expect(activeArtboardId()).toBe(id);
  });

  it('ensureArtboard is idempotent for Action play dual-write', () => {
    const id = ensureArtboard({
      id: 'board-play-1',
      name: 'FromPlay',
      width: 200,
      height: 100,
    });
    expect(id).toBe('board-play-1');
    expect(listArtboards()).toHaveLength(1);
    const again = ensureArtboard({
      id: 'board-play-1',
      name: 'Renamed',
      width: 220,
      height: 110,
    });
    expect(again).toBe('board-play-1');
    expect(listArtboards()).toHaveLength(1);
    expect(listArtboards()[0]!.name).toBe('Renamed');
    expect(listArtboards()[0]!.width).toBe(220);
  });

  it('preset sizes', () => {
    expect(artboardPresetBounds('Web 1920×1080')).toEqual({
      width: 1920,
      height: 1080,
    });
    const id = newArtboard({ presetName: 'iPhone 14' });
    const row = listArtboards().find((b) => b.id === id)!;
    expect(row.width).toBe(390);
    expect(row.height).toBe(844);
  });

  it('auto-nest prefers smaller board', () => {
    newArtboard({ name: 'Big', x: 0, y: 0, width: 400, height: 400 });
    newArtboard({ name: 'Small', x: 50, y: 50, width: 100, height: 100 });
    const t = autoNestTarget(60, 60);
    expect(t?.name).toBe('Small');
    expect(autoNestTarget(500, 500)).toBeNull();
  });

  it('prevent auto-nest skips board', () => {
    const id = newArtboard({ x: 0, y: 0, width: 200, height: 200 });
    setPreventAutoNest(id, true);
    expect(autoNestTarget(10, 10)).toBeNull();
  });

  it('delete and bounds', () => {
    const id = newArtboard({ width: 100, height: 100 });
    expect(setArtboardBounds(id, 10, 20, 50, 60)).toBe(true);
    expect(deleteArtboard(id)).toBe(true);
    expect(listArtboards()).toHaveLength(0);
  });

  it('seeds from ingest artb/artd rows', () => {
    const n = seedArtboardsFromIngest([
      {
        id: 'ab-3',
        name: 'From PSD',
        x: 0,
        y: 0,
        width: 800,
        height: 600,
        background: 'white',
      },
    ]);
    expect(n).toBe(1);
    expect(listArtboards()[0]!.name).toBe('From PSD');
    expect(getArtboardsForExport()).toHaveLength(1);
    // next serial continues past ab-3
    const id = newArtboard({ name: 'Next' });
    expect(id).toBe('ab-4');
  });

  it('seeds membership by layer name → mirror id', () => {
    seedArtboardsFromIngest(
      [
        {
          id: 'ab-1',
          name: 'Web',
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          background: 'white',
        },
      ],
      {
        membershipByName: new Map([['Inner', 'ab-1']]),
        nameToMirrorId: new Map([['Inner', 'mirror-ulid']]),
      },
    );
    expect(getLayerArtboard('mirror-ulid')).toBe('ab-1');
    expect(listMembers('ab-1')).toContain('mirror-ulid');
  });

  it('auto-nest membership records layer→board', () => {
    newArtboard({ name: 'Big', x: 0, y: 0, width: 400, height: 400 });
    const small = newArtboard({
      name: 'Small',
      x: 50,
      y: 50,
      width: 100,
      height: 100,
    });
    const bid = autoNestLayer('layer-1', 60, 60);
    expect(bid).toBe(small);
    expect(getLayerArtboard('layer-1')).toBe(small);
    expect(listMembers(small)).toContain('layer-1');
  });
});
