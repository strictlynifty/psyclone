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
export declare const DEFAULT_CHROME_HEIGHT = 40;
/** Hidden (inactive) document views park at 0×0 off-layout. */
export declare const HIDDEN_BOUNDS: ViewBounds;
/**
 * Canvas rect under chrome. Never negative; collapses to 0 height if chrome
 * exceeds content height (adversarial tiny windows).
 */
export declare function documentViewportBounds(content: ContentSize, chromeHeight?: number): ViewBounds;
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
export declare class DocumentViewManager {
    #private;
    readonly broker: MemoryBroker;
    readonly chromeHeight: number;
    constructor(opts?: DocumentViewManagerOptions);
    get openIds(): readonly string[];
    get activeId(): string | null;
    get openCount(): number;
    setContentSize(size: ContentSize): void;
    /**
     * Open a document tab. Activates it. Rebalances all grants.
     * Idempotent: re-opening an existing id only activates it.
     */
    open(documentId: string): MemoryGrant;
    /**
     * Close a tab. If it was active, activate the last remaining (or null).
     */
    close(documentId: string): MemoryGrant[];
    /** Focus a document; rebalance grants with active bias. */
    activate(documentId: string): MemoryGrant;
    /** Bounds for every open document (active = viewport; others hidden). */
    layout(): ReadonlyMap<string, ViewBounds>;
    /** Snapshot for IPC / tests. */
    snapshot(): readonly DocumentViewState[];
}
//# sourceMappingURL=DocumentViewManager.d.ts.map