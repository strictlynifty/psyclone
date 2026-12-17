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
export class MemoryBroker {
  readonly processBudgetBytes: number;
  /** Active document weight vs background tabs (default 1.5). */
  activeBias: number;
  #grants = new Map<string, MemoryGrant>();
  #activeId: string | null = null;

  constructor(processBudgetBytes = 4 * 1024 * 1024 * 1024, activeBias = 1.5) {
    this.processBudgetBytes = processBudgetBytes;
    this.activeBias = Math.max(1, activeBias);
  }

  setActive(documentId: string | null): void {
    this.#activeId = documentId;
  }

  /**
   * Fair share among open documents with active bias.
   * Floor = process / (n - 1 + activeBias); active gets floor * activeBias.
   */
  grant(documentId: string, openCount: number): MemoryGrant {
    const n = Math.max(1, openCount);
    let budgetBytes: number;
    if (n === 1) {
      budgetBytes = this.processBudgetBytes;
    } else {
      const units = n - 1 + this.activeBias;
      const unit = this.processBudgetBytes / units;
      const isActive = this.#activeId === documentId;
      budgetBytes = Math.floor(unit * (isActive ? this.activeBias : 1));
    }
    // Never grant more than process total.
    budgetBytes = Math.min(budgetBytes, this.processBudgetBytes);
    const g: MemoryGrant = {
      documentId,
      budgetBytes,
      grantedAt: Date.now(),
    };
    this.#grants.set(documentId, g);
    return g;
  }

  /** Rebalance all open grants after active change. */
  rebalance(documentIds: readonly string[]): MemoryGrant[] {
    const n = documentIds.length;
    return documentIds.map((id) => this.grant(id, n));
  }

  release(documentId: string): void {
    this.#grants.delete(documentId);
  }

  get(documentId: string): MemoryGrant | undefined {
    return this.#grants.get(documentId);
  }

  totalGranted(): number {
    let t = 0;
    for (const g of this.#grants.values()) t += g.budgetBytes;
    return t;
  }
}
