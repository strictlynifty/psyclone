/**
 * Crash recovery simulation — Phase 3 exit #9 (unit-level kill).
 * Full content-process kill is Electron e2e; this asserts journal dirty → recover path.
 */
import { describe, expect, it, beforeEach } from 'vitest';

import {
  clearJournalStorage,
  commitsSinceCheckpoint,
  emptyJournal,
  journalCheckpoint,
  journalClose,
  journalCommit,
  journalNeedsRecovery,
  journalOpen,
  loadCheckpointPsy,
  loadJournal,
  maybeAutoCheckpoint,
  replayLabelsFromCheckpoint,
} from '../src/history/crashJournal.js';

describe('crash recovery kill simulation P3-26 / exit #9', () => {
  beforeEach(() => {
    clearJournalStorage();
  });

  it('force-kill leaves dirty journal needing recovery', () => {
    let j = emptyJournal('doc-kill');
    j = journalOpen(j, 'doc-kill', 0, 1);
    j = journalCommit(j, 'stroke-1', 1, { op: 'paint' }, 2);
    j = journalCheckpoint(j, 1, new Uint8Array([1, 2, 3, 4, 5]), 3);
    j = journalCommit(j, 'stroke-2', 2, { op: 'paint' }, 4);
    // No journalClose — content process killed.
    expect(journalNeedsRecovery(j)).toBe(true);
    const labels = replayLabelsFromCheckpoint(j);
    expect(labels).toContain('stroke-2');
    expect(loadCheckpointPsy()?.length).toBe(5);
  });

  it('clean close does not need recovery', () => {
    let j = emptyJournal('doc-ok');
    j = journalOpen(j, 'doc-ok', 0, 1);
    j = journalCommit(j, 'stroke', 1, {}, 2);
    j = journalClose(j, 1, 3);
    expect(journalNeedsRecovery(j)).toBe(false);
  });

  it('persist round-trip after kill still dirty', () => {
    let j = emptyJournal('doc-persist');
    j = journalOpen(j, 'doc-persist', 0, 1);
    j = journalCommit(j, 'mid-stroke', 1, {}, 2);
    // saveJournal already called; reload
    const back = loadJournal();
    expect(journalNeedsRecovery(back)).toBe(true);
  });

  it('paint-stroke commits accumulate until close (exit #9 adversarial)', () => {
    let j = emptyJournal('doc-paint');
    j = journalOpen(j, 'doc-paint', 0, 1);
    j = journalCommit(j, 'paint-stroke', 1, { op: 'paint' }, 2);
    j = journalCommit(j, 'paint-stroke', 2, { op: 'paint' }, 3);
    j = journalCommit(j, 'mask-stroke', 3, { op: 'maskPaint' }, 4);
    expect(journalNeedsRecovery(j)).toBe(true);
    const labels = replayLabelsFromCheckpoint(j);
    expect(labels.filter((l) => l === 'paint-stroke').length).toBe(2);
    expect(labels).toContain('mask-stroke');
    j = journalClose(j, 3, 5);
    expect(journalNeedsRecovery(j)).toBe(false);
  });

  it('planRecovery restores checkpoint when dirty + psy present', async () => {
    const {
      planRecovery,
      emptyJournal,
      journalOpen,
      journalCommit,
      journalCheckpoint,
      clearJournalStorage,
    } = await import('../src/history/crashJournal.js');
    clearJournalStorage();
    let j = emptyJournal('plan');
    j = journalOpen(j, 'plan', 0, 1);
    j = journalCommit(j, 'paint-stroke', 1, {}, 2);
    j = journalCheckpoint(j, 1, new Uint8Array([1, 2, 3, 4]), 3);
    j = journalCommit(j, 'paint-stroke-mid', 2, {}, 4);
    const plan = planRecovery(j, new Uint8Array([9, 9]));
    expect(plan.kind).toBe('restoreCheckpoint');
    if (plan.kind === 'restoreCheckpoint') {
      expect(plan.commitsAfterCheckpoint).toBe(1);
      expect(plan.labelsAfterCheckpoint).toContain('paint-stroke-mid');
      expect(plan.hasPsyBytes).toBe(true);
    }
  });

  it('planRecovery journalOnly when dirty without psy', async () => {
    const {
      planRecovery,
      emptyJournal,
      journalOpen,
      journalCommit,
      clearJournalStorage,
    } = await import('../src/history/crashJournal.js');
    clearJournalStorage();
    let j = emptyJournal('no-psy');
    j = journalOpen(j, 'no-psy', 0, 1);
    j = journalCommit(j, 'paint', 1, {}, 2);
    const plan = planRecovery(j, null);
    expect(plan.kind).toBe('journalOnly');
  });

  it('maybeAutoCheckpoint after everyN commits stores psy', () => {
    let j = emptyJournal('doc-auto');
    j = journalOpen(j, 'doc-auto', 0, 1);
    for (let i = 0; i < 7; i++) {
      j = journalCommit(j, 'paint-stroke', i + 1, {}, 10 + i);
    }
    expect(commitsSinceCheckpoint(j)).toBe(7);
    const before = j.records.length;
    j = maybeAutoCheckpoint(j, 7, new Uint8Array([9, 9, 9]), 8);
    // still under everyN=8
    expect(j.records.length).toBe(before);
    j = journalCommit(j, 'paint-stroke', 8, {}, 20);
    j = maybeAutoCheckpoint(j, 8, new Uint8Array([1, 2, 3, 4]), 8);
    expect(j.lastCheckpoint).not.toBeNull();
    expect(loadCheckpointPsy()?.length).toBe(4);
  });
});
