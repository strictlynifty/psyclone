/**
 * Crash recovery service — **P5-12 / P3-26**, `03` §9.6.
 * Host persists journals under userData; on launch detects dirty journals.
 */

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  unlinkSync,
} from 'node:fs';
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

/** Persist a .psy checkpoint blob next to the journal (**P3-26** durable). */
export function writeCheckpointFile(
  userDataPath: string,
  documentId: string,
  bytes: Uint8Array,
): string {
  const dir = join(userDataPath, 'journals');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const safe = documentId.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 64) || 'session';
  const path = join(dir, `${safe}.psy.bin`);
  writeFileSync(path, Buffer.from(bytes));
  return path;
}

/** Read durable checkpoint if present. */
export function readCheckpointFile(
  userDataPath: string,
  documentId: string,
): Uint8Array | null {
  const dir = join(userDataPath, 'journals');
  const safe = documentId.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 64) || 'session';
  const path = join(dir, `${safe}.psy.bin`);
  if (!existsSync(path)) return null;
  return new Uint8Array(readFileSync(path));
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

/**
 * Mid-stroke kill scenario builder — exit #9 / P5-12.
 * Writes a dirty journal + optional checkpoint blob, then scans.
 * Used by `tools/electron-kill-e2e` and unit tests (no GUI required).
 */
export function writeMidStrokeKillScenario(
  userDataPath: string,
  documentId: string,
  opts: {
    commits?: number;
    withCheckpoint?: boolean;
    checkpointBytes?: Uint8Array;
  } = {},
): {
  journalPath: string;
  checkpointPath: string | null;
  json: string;
} {
  const commits = opts.commits ?? 3;
  const records: Record<string, unknown>[] = [
    { kind: 'open', documentId, revision: 0, wallMs: 1 },
  ];
  let lastCheckpoint: number | null = null;
  for (let i = 0; i < commits; i++) {
    records.push({
      kind: 'commit',
      entryId: `e-${i}`,
      revisionAfter: i + 1,
      label: i === commits - 1 ? 'paint-stroke-mid' : 'paint-stroke',
      command: { op: 'paint', i },
      wallMs: 10 + i,
    });
    // Checkpoint after first commit when requested.
    if (opts.withCheckpoint && i === 0) {
      records.push({
        kind: 'checkpoint',
        revision: 1,
        entryId: null,
        wallMs: 15,
        psyB64: 'external',
      });
      lastCheckpoint = records.length - 1;
    }
  }
  // No close — content process killed.
  const json = JSON.stringify({
    documentId,
    lastCheckpoint,
    records,
  });
  const journalPath = writeJournalFile(userDataPath, documentId, json);
  let checkpointPath: string | null = null;
  if (opts.withCheckpoint) {
    const dir = join(userDataPath, 'journals');
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const safe = documentId.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 64) || 'session';
    checkpointPath = join(dir, `${safe}.psy.bin`);
    const bytes = opts.checkpointBytes ?? new Uint8Array([0x50, 0x53, 0x59, 0x00]); // "PSY\0" bait
    writeFileSync(checkpointPath, Buffer.from(bytes));
  }
  return { journalPath, checkpointPath, json };
}
