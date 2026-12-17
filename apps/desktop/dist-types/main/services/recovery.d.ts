/**
 * Crash recovery service — **P5-12 / P3-26**, `03` §9.6.
 * Host persists journals under userData; on launch detects dirty journals.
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
export declare function findRecoveryCandidates(store: RecoveryStore): Promise<{
    candidates: RecoveryCandidate[];
    skipped: string[];
}>;
/** Simulate force-kill test: journal open+commit without close → needs recovery. */
export declare function journalNeedsRecoveryFromJson(json: string): boolean;
/** Filesystem-backed store under `userData/journals`. */
export declare function createFsRecoveryStore(userDataPath: string): RecoveryStore;
/** Persist a journal JSON blob (called from renderer via IPC or main). */
export declare function writeJournalFile(userDataPath: string, documentId: string, json: string): string;
/** Persist a .psy checkpoint blob next to the journal (**P3-26** durable). */
export declare function writeCheckpointFile(userDataPath: string, documentId: string, bytes: Uint8Array): string;
/** Read durable checkpoint if present. */
export declare function readCheckpointFile(userDataPath: string, documentId: string): Uint8Array | null;
/**
 * Boot-time scan: log recovery candidates. Returns summary for IPC.
 */
export declare function scanRecoveryOnLaunch(userDataPath: string): Promise<{
    needsRecovery: number;
    candidates: RecoveryCandidate[];
    skipped: string[];
}>;
/**
 * Mid-stroke kill scenario builder — exit #9 / P5-12.
 * Writes a dirty journal + optional checkpoint blob, then scans.
 * Used by `tools/electron-kill-e2e` and unit tests (no GUI required).
 */
export declare function writeMidStrokeKillScenario(userDataPath: string, documentId: string, opts?: {
    commits?: number;
    withCheckpoint?: boolean;
    checkpointBytes?: Uint8Array;
}): {
    journalPath: string;
    checkpointPath: string | null;
    json: string;
};
//# sourceMappingURL=recovery.d.ts.map