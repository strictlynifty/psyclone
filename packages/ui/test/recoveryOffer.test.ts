import { describe, expect, it } from 'vitest';

import { buildRecoveryOffer } from '../src/history/recoveryOffer.js';
import type { CrashJournalState } from '../src/history/crashJournal.js';

function dirtyJournal(withCheckpoint = false): CrashJournalState {
  const records: CrashJournalState['records'] = [
    { kind: 'open', documentId: 'd', revision: 0, wallMs: 1 },
    {
      kind: 'commit',
      entryId: 'e1',
      revisionAfter: 1,
      label: 'stroke',
      command: {},
      wallMs: 2,
    },
  ];
  let lastCheckpoint: number | null = null;
  if (withCheckpoint) {
    records.push({
      kind: 'checkpoint',
      revision: 1,
      entryId: null,
      wallMs: 3,
      psyB64: 'external',
    });
    lastCheckpoint = records.length - 1;
    records.push({
      kind: 'commit',
      entryId: 'e2',
      revisionAfter: 2,
      label: 'mid-kill',
      command: {},
      wallMs: 4,
    });
  }
  return { documentId: 'd', records, lastCheckpoint };
}

describe('buildRecoveryOffer P3-26', () => {
  it('none when clean', () => {
    const j: CrashJournalState = {
      documentId: 'd',
      records: [
        { kind: 'open', documentId: 'd', revision: 0, wallMs: 1 },
        { kind: 'close', revision: 1, wallMs: 2 },
      ],
      lastCheckpoint: null,
    };
    expect(buildRecoveryOffer(j, null, 0).kind).toBe('none');
  });

  it('offers restore when dirty + psy', () => {
    const psy = new Uint8Array([1, 2, 3]);
    const o = buildRecoveryOffer(dirtyJournal(true), psy, 0);
    expect(o.kind).toBe('offer');
    if (o.kind !== 'offer') return;
    expect(o.canRestorePixels).toBe(true);
    expect(o.title).toMatch(/Recover/i);
  });

  it('offers without restore when no psy', () => {
    const o = buildRecoveryOffer(dirtyJournal(false), null, 0);
    expect(o.kind).toBe('offer');
    if (o.kind !== 'offer') return;
    expect(o.canRestorePixels).toBe(false);
  });
});
