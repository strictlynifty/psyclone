/**
 * DocumentViewManager — **P2-36**, ADR-005, `03` §5.1 / C02 + C08.
 *
 * Pure session model for multi-document tabs: open/close/activate +
 * MemoryBroker rebalance. Bounds layout is pure so it unit-tests without
 * Electron; the main process wires real WebContentsViews on top.
 *
 * One BaseWindow hosts N document views; only the active view occupies the
 * canvas viewport rect. Inactive views keep process isolation but get a
 * 0×0 bounds (hidden) until activated — matches ADR-005 shape without N OS windows.
 */

import { MemoryBroker, type MemoryGrant } from '../services/MemoryBroker.js';

export interface ContentSize {
  readonly width: number;
  readonly height: number;
}

export interface ViewBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface DocumentViewState {
  readonly documentId: string;
  readonly active: boolean;
  readonly grant: MemoryGrant;
  readonly bounds: ViewBounds;
}

/** Chrome strip above the document viewport (tab strip + title chrome). */
export const DEFAULT_CHROME_HEIGHT = 40;

/** Hidden (inactive) document views park at 0×0 off-layout. */
export const HIDDEN_BOUNDS: ViewBounds = { x: 0, y: 0, width: 0, height: 0 };

/**
 * Canvas rect under chrome. Never negative; collapses to 0 height if chrome
 * exceeds content height (adversarial tiny windows).
 */
export function documentViewportBounds(
  content: ContentSize,
  chromeHeight = DEFAULT_CHROME_HEIGHT,
): ViewBounds {
  const w = Math.max(0, content.width | 0);
  const h = Math.max(0, content.height | 0);
  const chrome = Math.max(0, Math.min(chromeHeight | 0, h));
  return {
    x: 0,
    y: chrome,
    width: w,
    height: Math.max(0, h - chrome),
  };
}

export interface DocumentViewManagerOptions {
  /** Process-wide tile-cache ceiling (bytes). */
  readonly processBudgetBytes?: number;
  /** Active document weight vs background (default 1.5). */
  readonly activeBias?: number;
  readonly chromeHeight?: number;
}

/**
 * Tracks open document ids + active focus, rebalances MemoryBroker grants,
 * and computes per-view bounds for `WebContentsView.setBounds`.
 */
export class DocumentViewManager {
  readonly broker: MemoryBroker;
  readonly chromeHeight: number;
  #order: string[] = [];
  #activeId: string | null = null;
  #content: ContentSize = { width: 1440, height: 900 };

  constructor(opts: DocumentViewManagerOptions = {}) {
    this.broker = new MemoryBroker(
      opts.processBudgetBytes ?? 4 * 1024 * 1024 * 1024,
      opts.activeBias ?? 1.5,
    );
    this.chromeHeight = opts.chromeHeight ?? DEFAULT_CHROME_HEIGHT;
  }

  get openIds(): readonly string[] {
    return this.#order;
  }

  get activeId(): string | null {
    return this.#activeId;
  }

  get openCount(): number {
    return this.#order.length;
  }

  setContentSize(size: ContentSize): void {
    this.#content = {
      width: Math.max(0, size.width | 0),
      height: Math.max(0, size.height | 0),
    };
  }

  /**
   * Open a document tab. Activates it. Rebalances all grants.
   * Idempotent: re-opening an existing id only activates it.
   */
  open(documentId: string): MemoryGrant {
    if (!documentId) {
      throw new Error('DocumentViewManager.open: documentId required');
    }
    if (!this.#order.includes(documentId)) {
      this.#order = [...this.#order, documentId];
    }
    return this.activate(documentId);
  }

  /**
   * Close a tab. If it was active, activate the last remaining (or null).
   */
  close(documentId: string): MemoryGrant[] {
    this.#order = this.#order.filter((id) => id !== documentId);
    this.broker.release(documentId);
    if (this.#activeId === documentId) {
      this.#activeId = this.#order.length > 0 ? this.#order[this.#order.length - 1]! : null;
      this.broker.setActive(this.#activeId);
    }
    return this.broker.rebalance(this.#order);
  }

  /** Focus a document; rebalance grants with active bias. */
  activate(documentId: string): MemoryGrant {
    if (!this.#order.includes(documentId)) {
      throw new Error(`DocumentViewManager.activate: unknown document ${documentId}`);
    }
    this.#activeId = documentId;
    this.broker.setActive(documentId);
    this.broker.rebalance(this.#order);
    const g = this.broker.get(documentId);
    if (!g) {
      throw new Error('DocumentViewManager.activate: grant missing after rebalance');
    }
    return g;
  }

  /** Bounds for every open document (active = viewport; others hidden). */
  layout(): ReadonlyMap<string, ViewBounds> {
    const activeBounds = documentViewportBounds(this.#content, this.chromeHeight);
    const map = new Map<string, ViewBounds>();
    for (const id of this.#order) {
      map.set(id, id === this.#activeId ? activeBounds : HIDDEN_BOUNDS);
    }
    return map;
  }

  /** Snapshot for IPC / tests. */
  snapshot(): readonly DocumentViewState[] {
    const bounds = this.layout();
    return this.#order.map((id) => {
      const grant = this.broker.get(id);
      if (!grant) {
        throw new Error(`snapshot: missing grant for ${id}`);
      }
      return {
        documentId: id,
        active: id === this.#activeId,
        grant,
        bounds: bounds.get(id) ?? HIDDEN_BOUNDS,
      };
    });
  }
}
