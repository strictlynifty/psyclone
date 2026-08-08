/**
 * Recovery offer decision — **P3-26 / exit #9** (product half).
 * Pure helpers for boot-time “Recover?” dialog. No React.
 */

import {
  journalNeedsRecovery,
  journalSummary,
  loadCheckpointPsy,
  loadJournal,
  planRecovery,
  type CrashJournalState,
  type RecoveryPlan,
} from './crashJournal.js';

export type RecoveryOffer =
  | { kind: 'none'; reason: string }
  | {
      kind: 'offer';
      title: string;
      body: string;
      canRestorePixels: boolean;
      plan: RecoveryPlan;
      summary: ReturnType<typeof journalSummary>;
      electronDirty: number;
    };

export function buildRecoveryOffer(
  j: CrashJournalState = loadJournal(),
  psyBytes: Uint8Array | null = loadCheckpointPsy(),
  electronDirty = 0,
): RecoveryOffer {
  const plan = planRecovery(j, psyBytes);
  const sum = journalSummary(j);
  const localDirty = journalNeedsRecovery(j);
  if (!localDirty && electronDirty <= 0 && plan.kind === 'clean') {
    return { kind: 'none', reason: 'clean' };
  }
  if (plan.kind === 'clean' && electronDirty > 0) {
    return {
      kind: 'offer',
      title: 'Unsaved session journals found',
      body: `${electronDirty} dirty Electron journal(s) under userData. Use File ▸ Recover if this browser session has a checkpoint, or restore from History pins.`,
      canRestorePixels: Boolean(psyBytes && psyBytes.byteLength > 0),
      plan,
      summary: sum,
      electronDirty,
    };
  }
  if (plan.kind === 'restoreCheckpoint') {
    const after =
      plan.commitsAfterCheckpoint > 0
        ? ` ${plan.commitsAfterCheckpoint} commit(s) after checkpoint will be listed but not replayed as pixels.`
        : '';
    return {
      kind: 'offer',
      title: 'Recover from crash?',
      body: `A dirty journal was found with a paint checkpoint.${after} Restore tiles from the last checkpoint?`,
      canRestorePixels: true,
      plan,
      summary: sum,
      electronDirty,
    };
  }
  // journalOnly or dirty without psy
  return {
    kind: 'offer',
    title: 'Incomplete session detected',
    body:
      sum.commits > 0
        ? `Journal has ${sum.commits} commit(s)` +
          (sum.lastLabel ? ` (last “${sum.lastLabel}”)` : '') +
          ' but no .psy checkpoint is stored — pixels cannot be restored. Dismiss to continue, or pin History snapshots next time.'
        : 'Dirty journal without recoverable pixels.',
    canRestorePixels: false,
    plan,
    summary: sum,
    electronDirty,
  };
}
