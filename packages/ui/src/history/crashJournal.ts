/**
 * Crash journal host — **P3-26** TS half.
 * Mirrors core `CrashJournal` shape; persists to localStorage.
 * Recovery restores last `.psy` checkpoint if present (paint host), never
 * openDocument-mirrors mid-session undo stacks.
 */

export type JournalRecord =
  | { kind: 'open'; documentId: string; revision: number; wallMs: number }
  | {
      kind: 'commit';
      entryId: string;
      revisionAfter: number;
      label: string;
      command: unknown;
      wallMs: number;
    }
  | {
      kind: 'checkpoint';
      revision: number;
      entryId: string | null;
      wallMs: number;
      /** Base64 psy bytes optional (large — only store small docs). */
      psyB64?: string;
    }
  | { kind: 'close'; revision: number; wallMs: number };

export interface CrashJournalState {
  documentId: string;
  records: JournalRecord[];
  lastCheckpoint: number | null;
}

const STORAGE_KEY = 'psy.crashJournal';
const CHECKPOINT_KEY = 'psy.crashCheckpointPsy';
const MAX_RECORDS = 200;

export function emptyJournal(documentId = 'session'): CrashJournalState {
  return { documentId, records: [], lastCheckpoint: null };
}

export function loadJournal(): CrashJournalState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyJournal();
    const v = JSON.parse(raw) as CrashJournalState;
    if (!v || !Array.isArray(v.records)) return emptyJournal();
    return {
      documentId: v.documentId ?? 'session',
      records: v.records,
      lastCheckpoint:
        typeof v.lastCheckpoint === 'number' ? v.lastCheckpoint : null,
    };
  } catch {
    return emptyJournal();
  }
}

/** Optional Electron bridge (preload). */
type PsyBridge = {
  writeJournal?: (documentId: string, json: string) => Promise<string>;
  writeCheckpoint?: (documentId: string, bytes: Uint8Array) => Promise<string>;
  readCheckpoint?: (documentId: string) => Promise<number[] | null>;
  recoveryScan?: () => Promise<{
    needsRecovery: number;
    candidates: Array<{ documentId: string; journalPath: string; dirty: boolean }>;
  }>;
  recoveryDelete?: (path: string) => Promise<boolean>;
};

function electronBridge(): PsyBridge | null {
  try {
    const w = globalThis as unknown as { psyclone?: PsyBridge };
    return w.psyclone ?? null;
  } catch {
    return null;
  }
}

export function saveJournal(j: CrashJournalState): void {
  try {
    // Cap size for localStorage.
    const trimmed =
      j.records.length > MAX_RECORDS
        ? {
            ...j,
            records: j.records.slice(j.records.length - MAX_RECORDS),
            lastCheckpoint: null,
          }
        : j;
    const json = JSON.stringify(trimmed);
    localStorage.setItem(STORAGE_KEY, json);
    // Dual-write to Electron userData when preload exposes writeJournal (**P5-12**).
    const bridge = electronBridge();
    if (bridge?.writeJournal) {
      void bridge.writeJournal(trimmed.documentId || 'session', json).catch(() => {
        /* main unavailable */
      });
    }
  } catch {
    /* quota */
  }
}

/** Query Electron main for dirty journals (web: empty). */
export async function scanElectronRecovery(): Promise<{
  needsRecovery: number;
  candidates: Array<{ documentId: string; journalPath: string; dirty: boolean }>;
}> {
  const bridge = electronBridge();
  if (!bridge?.recoveryScan) {
    return { needsRecovery: 0, candidates: [] };
  }
  try {
    return await bridge.recoveryScan();
  } catch {
    return { needsRecovery: 0, candidates: [] };
  }
}

export async function deleteElectronJournal(path: string): Promise<boolean> {
  const bridge = electronBridge();
  if (!bridge?.recoveryDelete) return false;
  try {
    return await bridge.recoveryDelete(path);
  } catch {
    return false;
  }
}

export function hasElectronJournalBridge(): boolean {
  return typeof electronBridge()?.writeJournal === 'function';
}

export function journalOpen(
  j: CrashJournalState,
  documentId: string,
  revision: number,
  wallMs = Date.now(),
): CrashJournalState {
  const next: CrashJournalState = {
    documentId,
    records: [
      ...j.records,
      { kind: 'open', documentId, revision, wallMs },
    ],
    lastCheckpoint: j.lastCheckpoint,
  };
  saveJournal(next);
  return next;
}

export function journalCommit(
  j: CrashJournalState,
  label: string,
  revisionAfter: number,
  command: unknown = {},
  wallMs = Date.now(),
): CrashJournalState {
  const entryId = `e-${wallMs.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const next: CrashJournalState = {
    ...j,
    records: [
      ...j.records,
      {
        kind: 'commit',
        entryId,
        revisionAfter,
        label,
        command,
        wallMs,
      },
    ],
  };
  saveJournal(next);
  return next;
}

/** Commits since last checkpoint (or since open). Used for auto-checkpoint cadence. */
export function commitsSinceCheckpoint(j: CrashJournalState): number {
  const start =
    j.lastCheckpoint !== null && j.lastCheckpoint + 1 < j.records.length
      ? j.lastCheckpoint + 1
      : 0;
  let n = 0;
  for (let i = start; i < j.records.length; i++) {
    if (j.records[i]?.kind === 'commit') n += 1;
  }
  return n;
}

/**
 * Auto-checkpoint every `everyN` paint commits when a psy blob is available.
 * Returns possibly updated journal (checkpoint appended).
 * Default everyN=4 (tighter than early 8 — covers heal/patch bursts).
 */
export function maybeAutoCheckpoint(
  j: CrashJournalState,
  revision: number,
  psyBytes: Uint8Array | null,
  everyN = 4,
): CrashJournalState {
  if (everyN < 1) return j;
  if (commitsSinceCheckpoint(j) < everyN) return j;
  if (!psyBytes || psyBytes.byteLength === 0) return j;
  return journalCheckpoint(j, revision, psyBytes);
}

/**
 * Record a successful paint-host mutation for crash recovery (**P3-26**).
 * Call from any tool/filter path that mutates core pixels (heal, clone, patch,
 * filters, fill) — not only the brush end-stroke.
 *
 * Fire-and-forget: never throws; psy export is optional for auto-checkpoint.
 */
export async function recordPaintMutation(
  label: string,
  revision: number,
  command: unknown = {},
  exportPsy?: () => Promise<Uint8Array | null>,
  everyN = 4,
): Promise<void> {
  try {
    let j = journalCommit(loadJournal(), label, revision, command);
    if (exportPsy) {
      const psy = await exportPsy();
      j = maybeAutoCheckpoint(j, revision, psy, everyN);
    }
    void j;
  } catch {
    /* journal optional */
  }
}

let visibilityHookInstalled = false;

/**
 * Flush a checkpoint on tab hide / pagehide when a psy exporter is provided.
 * Install once from AppShell / core connect (**P3-26** web recovery depth).
 */
export function installVisibilityCheckpoint(
  exportPsy: () => Promise<Uint8Array | null>,
  getRevision: () => number,
): void {
  if (visibilityHookInstalled || typeof document === 'undefined') return;
  visibilityHookInstalled = true;
  const flush = (): void => {
    void (async () => {
      try {
        const psy = await exportPsy();
        if (!psy || psy.byteLength === 0) return;
        const j = loadJournal();
        if (commitsSinceCheckpoint(j) < 1) return;
        journalCheckpoint(j, getRevision(), psy);
      } catch {
        /* optional */
      }
    })();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
  globalThis.addEventListener?.('pagehide', flush);
}

export function journalCheckpoint(
  j: CrashJournalState,
  revision: number,
  psyBytes: Uint8Array | null,
  wallMs = Date.now(),
): CrashJournalState {
  let psyB64: string | undefined;
  if (psyBytes && psyBytes.byteLength > 0 && psyBytes.byteLength < 1_500_000) {
    // Store separately to avoid huge journal JSON.
    try {
      let bin = '';
      const chunk = 0x8000;
      for (let i = 0; i < psyBytes.length; i += chunk) {
        bin += String.fromCharCode(
          ...psyBytes.subarray(i, Math.min(i + chunk, psyBytes.length)),
        );
      }
      const b64 = btoa(bin);
      localStorage.setItem(CHECKPOINT_KEY, b64);
      psyB64 = 'external';
    } catch {
      psyB64 = undefined;
    }
    // Dual-write durable .psy.bin under Electron userData (**P3-26**).
    const bridge = electronBridge();
    if (bridge?.writeCheckpoint && psyBytes) {
      void bridge
        .writeCheckpoint(j.documentId || 'session', psyBytes)
        .catch(() => {
          /* main unavailable */
        });
    }
  }
  const rec: JournalRecord = {
    kind: 'checkpoint',
    revision,
    entryId: null,
    wallMs,
    psyB64,
  };
  const records = [...j.records, rec];
  const next: CrashJournalState = {
    ...j,
    records,
    lastCheckpoint: records.length - 1,
  };
  saveJournal(next);
  return next;
}

/**
 * Prefer localStorage checkpoint; fall back to Electron userData .psy.bin.
 */
export async function loadCheckpointPsyAsync(
  documentId?: string,
): Promise<Uint8Array | null> {
  const local = loadCheckpointPsy();
  if (local && local.byteLength > 0) return local;
  const bridge = electronBridge();
  if (!bridge?.readCheckpoint) return null;
  try {
    const arr = await bridge.readCheckpoint(documentId || loadJournal().documentId || 'session');
    if (!arr || arr.length === 0) return null;
    return new Uint8Array(arr);
  } catch {
    return null;
  }
}

export function journalClose(
  j: CrashJournalState,
  revision: number,
  wallMs = Date.now(),
): CrashJournalState {
  const next: CrashJournalState = {
    ...j,
    records: [...j.records, { kind: 'close', revision, wallMs }],
  };
  saveJournal(next);
  return next;
}

export function journalIsClean(j: CrashJournalState): boolean {
  const last = j.records[j.records.length - 1];
  return last?.kind === 'close';
}

export function journalNeedsRecovery(j: CrashJournalState): boolean {
  return j.records.length > 0 && !journalIsClean(j);
}

export function loadCheckpointPsy(): Uint8Array | null {
  try {
    const b64 = localStorage.getItem(CHECKPOINT_KEY);
    if (!b64) return null;
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function clearJournalStorage(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(CHECKPOINT_KEY);
  } catch {
    /* ignore */
  }
}

export function journalSummary(j: CrashJournalState): {
  commits: number;
  needsRecovery: boolean;
  lastLabel: string | null;
} {
  let commits = 0;
  let lastLabel: string | null = null;
  for (const r of j.records) {
    if (r.kind === 'commit') {
      commits += 1;
      lastLabel = r.label;
    }
  }
  return {
    commits,
    needsRecovery: journalNeedsRecovery(j),
    lastLabel,
  };
}

export function replayLabelsFromCheckpoint(j: CrashJournalState): string[] {
  const start =
    j.lastCheckpoint !== null && j.lastCheckpoint + 1 < j.records.length
      ? j.lastCheckpoint + 1
      : 0;
  const labels: string[] = [];
  for (let i = start; i < j.records.length; i++) {
    const r = j.records[i];
    if (r?.kind === 'commit') labels.push(r.label);
  }
  return labels;
}

/**
 * Structured recovery plan after a kill mid-stroke — **P3-26 / exit #9**.
 * Pure decision; host applies psy restore + optional commit replay labels.
 */
export type RecoveryPlan =
  | { kind: 'clean'; reason: string }
  | {
      kind: 'restoreCheckpoint';
      reason: string;
      commitsAfterCheckpoint: number;
      labelsAfterCheckpoint: string[];
      hasPsyBytes: boolean;
    }
  | {
      kind: 'journalOnly';
      reason: string;
      commits: number;
      lastLabel: string | null;
      hasPsyBytes: boolean;
    };

export function planRecovery(
  j: CrashJournalState,
  psyBytes: Uint8Array | null = loadCheckpointPsy(),
): RecoveryPlan {
  if (!journalNeedsRecovery(j) && !psyBytes) {
    return { kind: 'clean', reason: 'journal closed or empty' };
  }
  const labels = replayLabelsFromCheckpoint(j);
  const sum = journalSummary(j);
  if (psyBytes && psyBytes.byteLength > 0) {
    return {
      kind: 'restoreCheckpoint',
      reason: 'dirty journal with psy checkpoint — restore tiles then note post-checkpoint commits',
      commitsAfterCheckpoint: labels.length,
      labelsAfterCheckpoint: labels,
      hasPsyBytes: true,
    };
  }
  return {
    kind: 'journalOnly',
    reason:
      'dirty journal without psy checkpoint — cannot restore pixels; surface commit list only',
    commits: sum.commits,
    lastLabel: sum.lastLabel,
    hasPsyBytes: false,
  };
}
