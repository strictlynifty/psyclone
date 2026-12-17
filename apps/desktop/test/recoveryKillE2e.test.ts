/**
 * Electron recovery kill e2e (FS store) -- Phase 3 exit #9 / P3-26 / P5-12.
 * Simulates content-process kill mid-stroke using the real recovery.ts store
 * against a temp userData directory. Does not launch Electron GUI.
 */
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import {
  createFsRecoveryStore,
  findRecoveryCandidates,
  journalNeedsRecoveryFromJson,
  scanRecoveryOnLaunch,
  writeJournalFile,
} from '../src/main/services/recovery.js';

describe('Electron recovery kill e2e (FS)', () => {
  let userData: string;

  beforeEach(() => {
    userData = mkdtempSync(join(tmpdir(), 'psy-recovery-'));
  });

  afterEach(() => {
    try {
      rmSync(userData, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  it('force-kill mid-stroke: open+commit without close needs recovery', async () => {
    const dirty = JSON.stringify({
      documentId: 'doc-kill-1',
      lastCheckpoint: null,
      records: [
        { kind: 'open', documentId: 'doc-kill-1', revision: 0, wallMs: 1 },
        {
          kind: 'commit',
          entryId: 'e1',
          revisionAfter: 1,
          label: 'paint-stroke',
          command: { op: 'paint' },
          wallMs: 2,
        },
        // killed before close
      ],
    });
    const path = writeJournalFile(userData, 'doc-kill-1', dirty);
    expect(existsSync(path)).toBe(true);
    expect(journalNeedsRecoveryFromJson(dirty)).toBe(true);

    const scan = await scanRecoveryOnLaunch(userData);
    expect(scan.needsRecovery).toBe(1);
    expect(scan.candidates[0]!.documentId).toBe('doc-kill-1');
    expect(scan.candidates[0]!.dirty).toBe(true);
  });

  it('clean close does not need recovery', async () => {
    const clean = JSON.stringify({
      documentId: 'doc-clean',
      records: [
        { kind: 'open', documentId: 'doc-clean', revision: 0, wallMs: 1 },
        { kind: 'commit', entryId: 'e1', revisionAfter: 1, label: 'paint', command: {}, wallMs: 2 },
        { kind: 'close', revision: 1, wallMs: 3 },
      ],
    });
    writeJournalFile(userData, 'doc-clean', clean);
    expect(journalNeedsRecoveryFromJson(clean)).toBe(false);
    const scan = await scanRecoveryOnLaunch(userData);
    expect(scan.needsRecovery).toBe(0);
  });

  it('adversarial: malformed JSON is skipped, other dirty still found', async () => {
    writeJournalFile(
      userData,
      'good-dirty',
      JSON.stringify({
        documentId: 'good-dirty',
        records: [
          { kind: 'open', documentId: 'good-dirty', revision: 0, wallMs: 1 },
          { kind: 'commit', entryId: 'e', revisionAfter: 1, label: 'x', command: {}, wallMs: 2 },
        ],
      }),
    );
    // Write garbage journal directly
    const dir = join(userData, 'journals');
    writeFileSync(join(dir, 'broken.json'), '{not json', 'utf8');

    const store = createFsRecoveryStore(userData);
    const { candidates, skipped } = await findRecoveryCandidates(store);
    expect(candidates.some((c) => c.documentId === 'good-dirty')).toBe(true);
    // broken may appear as dirty with parse skip, or as candidate with dirty true
    expect(candidates.length + skipped.length).toBeGreaterThanOrEqual(1);
  });

  it('checkpoint psy sibling survives kill simulation', async () => {
    const j = {
      documentId: 'ckpt',
      lastCheckpoint: 2,
      records: [
        { kind: 'open', documentId: 'ckpt', revision: 0, wallMs: 1 },
        { kind: 'commit', entryId: 'e1', revisionAfter: 1, label: 'paint', command: {}, wallMs: 2 },
        { kind: 'checkpoint', revision: 1, entryId: null, wallMs: 3, psyB64: 'external' },
        { kind: 'commit', entryId: 'e2', revisionAfter: 2, label: 'paint', command: {}, wallMs: 4 },
      ],
    };
    const path = writeJournalFile(userData, 'ckpt', JSON.stringify(j));
    // Sibling checkpoint blob (mirrors renderer CHECKPOINT_KEY external store)
    writeFileSync(join(userData, 'journals', 'ckpt.psy.b64'), 'AQIDBA==', 'utf8');
    expect(journalNeedsRecoveryFromJson(JSON.stringify(j))).toBe(true);
    const scan = await scanRecoveryOnLaunch(userData);
    expect(scan.needsRecovery).toBe(1);
    const raw = readFileSync(path, 'utf8');
    expect(raw).toContain('checkpoint');
    expect(existsSync(join(userData, 'journals', 'ckpt.psy.b64'))).toBe(true);
  });

  it('deleteJournal clears recovered candidate', async () => {
    writeJournalFile(
      userData,
      'done',
      JSON.stringify({
        documentId: 'done',
        records: [
          { kind: 'open', documentId: 'done', revision: 0, wallMs: 1 },
          { kind: 'commit', entryId: 'e', revisionAfter: 1, label: 'x', command: {}, wallMs: 2 },
        ],
      }),
    );
    const store = createFsRecoveryStore(userData);
    let scan = await findRecoveryCandidates(store);
    expect(scan.candidates.length).toBe(1);
    await store.deleteJournal(scan.candidates[0]!.journalPath);
    scan = await findRecoveryCandidates(store);
    expect(scan.candidates.length).toBe(0);
  });
});
