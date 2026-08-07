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

export class MemoryBroker {
  readonly processBudgetBytes: number;
  #grants = new Map<string, MemoryGrant>();

  constructor(processBudgetBytes = 4 * 1024 * 1024 * 1024) {
    this.processBudgetBytes = processBudgetBytes;
  }

  /** Fair share among open documents (equal split remaining). */
  grant(documentId: string, openCount: number): MemoryGrant {
    const n = Math.max(1, openCount);
    const budgetBytes = Math.floor(this.processBudgetBytes / n);
    const g: MemoryGrant = {
      documentId,
      budgetBytes,
      grantedAt: Date.now(),
    };
    this.#grants.set(documentId, g);
    return g;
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