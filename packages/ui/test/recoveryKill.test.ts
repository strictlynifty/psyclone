/**
 * Crash recovery simulation — Phase 3 exit #9 (unit-level kill).
 * Full content-process kill is Electron e2e; this asserts journal dirty → recover path.
 */
import { describe, expect, it, beforeEach } from 'vitest';

import {
  clearJournalStorage,
  emptyJournal,
  journalCheckpoint,
  journalClose,
  journalCommit,
  journalNeedsRecovery,
  journalOpen,
  loadCheckpointPsy,
  loadJournal,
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
});
