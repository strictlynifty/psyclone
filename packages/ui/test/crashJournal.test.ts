import { describe, expect, it, beforeEach } from 'vitest';

import {
  clearJournalStorage,
  emptyJournal,
  journalCheckpoint,
  journalClose,
  journalCommit,
  journalIsClean,
  journalNeedsRecovery,
  journalOpen,
  journalSummary,
  loadJournal,
  replayLabelsFromCheckpoint,
  saveJournal,
} from '../src/history/crashJournal.js';

describe('crashJournal P3-26', () => {
  beforeEach(() => {
    clearJournalStorage();
  });

  it('dirty journal needs recovery until close', () => {
    let j = emptyJournal('doc');
    j = journalOpen(j, 'doc', 0, 1);
    expect(journalNeedsRecovery(j)).toBe(true);
    j = journalCommit(j, 'paint', 1, { op: 'stroke' }, 2);
    expect(journalSummary(j).commits).toBe(1);
    expect(journalSummary(j).lastLabel).toBe('paint');
    j = journalClose(j, 1, 3);
    expect(journalIsClean(j)).toBe(true);
    expect(journalNeedsRecovery(j)).toBe(false);
  });

  it('checkpoint then commit → replay labels', () => {
    let j = emptyJournal('doc');
    j = journalOpen(j, 'doc', 0, 1);
    j = journalCommit(j, 'a', 1, {}, 2);
    j = journalCheckpoint(j, 1, null, 3);
    j = journalCommit(j, 'b', 2, {}, 4);
    expect(replayLabelsFromCheckpoint(j)).toEqual(['b']);
  });

  it('persists via localStorage load/save', () => {
    let j = emptyJournal('x');
    j = journalOpen(j, 'x', 0, 1);
    saveJournal(j);
    const back = loadJournal();
    expect(back.documentId).toBe('x');
    expect(back.records.length).toBeGreaterThanOrEqual(1);
  });
});
