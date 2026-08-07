/**
 * Crash recovery service — **P5-12 / P3-26**, `03` §9.6.
 * Host persists journals under userData; on launch detects dirty journals.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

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

/** Filesystem-backed store under `userData/journals`. */
export function createFsRecoveryStore(userDataPath: string): RecoveryStore {
  const dir = join(userDataPath, 'journals');
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  return {
    async listJournals() {
      if (!existsSync(dir)) return [];
      const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
      const out: RecoveryCandidate[] = [];
      for (const f of files) {
        const journalPath = join(dir, f);
        try {
          const raw = readFileSync(journalPath, 'utf8');
          const j = JSON.parse(raw) as {
            documentId?: string;
            records?: { kind?: string; revision?: number; revisionAfter?: number }[];
          };
          const last = j.records?.[j.records.length - 1];
          const dirty = last?.kind !== 'close';
          let revision = 0;
          for (const r of j.records ?? []) {
            if (typeof r.revisionAfter === 'number') revision = r.revisionAfter;
            if (typeof r.revision === 'number') revision = r.revision;
          }
          out.push({
            documentId: j.documentId ?? f.replace(/\.json$/, ''),
            journalPath,
            revision,
            dirty,
          });
        } catch {
          out.push({
            documentId: f,
            journalPath,
            revision: 0,
            dirty: true,
          });
        }
      }
      return out;
    },
    async readJournal(path: string) {
      return readFileSync(path, 'utf8');
    },
    async deleteJournal(path: string) {
      if (existsSync(path)) unlinkSync(path);
    },
  };
}

/** Persist a journal JSON blob (called from renderer via IPC or main). */
export function writeJournalFile(
  userDataPath: string,
  documentId: string,
  json: string,
): string {
  const dir = join(userDataPath, 'journals');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const safe = documentId.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 64) || 'session';
  const path = join(dir, `${safe}.json`);
  writeFileSync(path, json, 'utf8');
  return path;
}

/**
 * Boot-time scan: log recovery candidates. Returns summary for IPC.
 */
export async function scanRecoveryOnLaunch(userDataPath: string): Promise<{
  needsRecovery: number;
  candidates: RecoveryCandidate[];
  skipped: string[];
}> {
  const store = createFsRecoveryStore(userDataPath);
  const { candidates, skipped } = await findRecoveryCandidates(store);
  return {
    needsRecovery: candidates.length,
    candidates,
    skipped,
  };
}
