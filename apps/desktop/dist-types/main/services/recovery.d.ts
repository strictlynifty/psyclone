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
export declare function findRecoveryCandidates(store: RecoveryStore): Promise<{
    candidates: RecoveryCandidate[];
    skipped: string[];
}>;
/** Simulate force-kill test: journal open+commit without close → needs recovery. */
export declare function journalNeedsRecoveryFromJson(json: string): boolean;
//# sourceMappingURL=recovery.d.ts.map