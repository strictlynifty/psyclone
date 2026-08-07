/**
 * Crash recovery service — **P5-12**, `03` §9.6.
 * Host persists journal; on launch detects dirty journals and offers replay.
 */

export interface RecoveryCandidate {
  readonly documentId: string;
  readonly journalPath: string;
  readonly revision: number;
  readonly dirty: boolean;
}

export interface RecoveryStore {
  listJournals(): Promise<RecoveryCandidate[]>;
  readJournal(path: string): Promise<string>;
  deleteJournal(path: string): Promise<void>;
}

/**
 * After a content-process kill, journals without Close need recovery.
 * Adversarial: empty list is OK; malformed JSON is skipped with reason.
 */
export async function findRecoveryCandidates(
  store: RecoveryStore,
): Promise<{ candidates: RecoveryCandidate[]; skipped: string[] }> {
  const candidates: RecoveryCandidate[] = [];
  const skipped: string[] = [];
  let list: RecoveryCandidate[] = [];
  try {
    list = await store.listJournals();
  } catch (e) {
    skipped.push(String(e));
    return { candidates, skipped };
  }
  for (const c of list) {
    if (!c.dirty) continue;
    try {
      const raw = await store.readJournal(c.journalPath);
      const j = JSON.parse(raw) as { records?: { kind?: string }[] };
      const last = j.records?.[j.records.length - 1];
      if (last?.kind === 'close') continue;
      candidates.push(c);
    } catch (e) {
      skipped.push(`${c.journalPath}: ${String(e)}`);
    }
  }
  return { candidates, skipped };
}

/** Simulate force-kill test: journal open+commit without close → needs recovery. */
export function journalNeedsRecoveryFromJson(json: string): boolean {
  try {
    const j = JSON.parse(json) as { records?: { kind?: string }[] };
    if (!j.records?.length) return false;
    const last = j.records[j.records.length - 1];
    return last?.kind !== 'close';
  } catch {
    return false;
  }
}
