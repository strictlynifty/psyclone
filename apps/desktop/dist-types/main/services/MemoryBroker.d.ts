/**
 * MemoryBroker — **P2-36**, ADR-005, `03` §5.1.
 *
 * Grants per-document memory budgets so multi-tab documents share the
 * process ceiling fairly.
 */
export interface MemoryGrant {
    readonly documentId: string;
    readonly budgetBytes: number;
    readonly grantedAt: number;
}
/**
 * Weighting: active document gets `activeBias` share of the remainder after
 * equal floor grants (P5-07 / OQ-03-01). Measured default 1.5× active weight.
 */
export declare class MemoryBroker {
    #private;
    readonly processBudgetBytes: number;
    /** Active document weight vs background tabs (default 1.5). */
    activeBias: number;
    constructor(processBudgetBytes?: number, activeBias?: number);
    setActive(documentId: string | null): void;
    /**
     * Fair share among open documents with active bias.
     * Floor = process / (n - 1 + activeBias); active gets floor * activeBias.
     */
    grant(documentId: string, openCount: number): MemoryGrant;
    /** Rebalance all open grants after active change. */
    rebalance(documentIds: readonly string[]): MemoryGrant[];
    release(documentId: string): void;
    get(documentId: string): MemoryGrant | undefined;
    totalGranted(): number;
}
//# sourceMappingURL=MemoryBroker.d.ts.map