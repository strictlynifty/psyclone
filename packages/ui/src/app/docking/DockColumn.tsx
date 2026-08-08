/**
 * Single dock column (left / right / bottom) — **P3-25**.
 * Expanded tabs or 44 px icon rail when column collapsed.
 * Tab pointer-drag → dock edge / float (`02` §3.3 edge slice).
 * React owns chrome only (Spine Rule 2).
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';

import { t } from '../../i18n/index.js';
import {
  type DockModel,
  type DockZone,
  floatPanel,
  getStackWeight,
  ICON_RAIL_PX,
  isRailCollapsed,
  panelsForRail,
  panelsInStack,
  panelsInZone,
  placePanelAt,
  placePanelInNewColumn,
  placePanelInNewStack,
  resizeAdjacentStacks,
  setPanelCollapsed,
  setRailCollapsed,
  stacksInZone,
} from './DockModel.js';
import {
  collectDockGeometry,
  dropTargetHint,
  hitTestDockDrop,
  measureShellRect,
  pastDragThreshold,
  type DockDropTarget,
} from './dockDrop.js';
import type { PanelDescriptor, PanelId } from '../panelContract.js';

export interface DockColumnProps {
  readonly zone: Exclude<DockZone, 'float'>;
  /** Horizontal column index within left/right (`02` §3.3 p5). */
  readonly column?: number;
  readonly panels: readonly PanelDescriptor[];
  readonly dock: DockModel;
  readonly onDockChange: (next: DockModel) => void;
  /** Width for left/right; height for bottom. */
  readonly sizePx: number;
  readonly className?: string;
  readonly testId?: string;
  readonly initialActive?: PanelId;
}

export function DockColumn(props: DockColumnProps): ReactNode {
  const {
    zone,
    column = 0,
    panels,
    dock,
    onDockChange,
    sizePx,
    className,
    testId,
    initialActive,
  } = props;

  const byId = useMemo(() => {
    const m = new Map<string, PanelDescriptor>();
    for (const p of panels) m.set(p.id, p);
    return m;
  }, [panels]);

  const rail = isRailCollapsed(dock, zone);
  const locked = dock.lockDocking === true;

  const docked = useMemo(() => {
    return panelsInZone(dock, zone)
      .filter((d) => (zone === 'bottom' ? true : (d.column ?? 0) === column))
      .map((d) => byId.get(d.id))
      .filter((p): p is PanelDescriptor => p !== undefined);
  }, [dock, byId, zone, column]);

  const railPanels = useMemo(() => {
    return panelsForRail(dock, zone)
      .map((d) => {
        const desc = byId.get(d.id);
        if (!desc) return null;
        return { state: d, desc };
      })
      .filter(
        (x): x is { state: (typeof dock.panels)[number]; desc: PanelDescriptor } =>
          x !== null,
      );
  }, [dock, byId, zone]);

  const [active, setActive] = useState<PanelId | undefined>(
    initialActive ?? docked[0]?.id,
  );

  useEffect(() => {
    if (active && docked.some((p) => p.id === active)) return;
    setActive(docked[0]?.id);
  }, [docked, active]);

  useEffect(() => {
    const onFocus = (ev: Event): void => {
      const id = (ev as CustomEvent<{ id?: string }>).detail?.id;
      if (!id) return;
      if (docked.some((p) => p.id === id) || railPanels.some((p) => p.desc.id === id)) {
        setActive(id);
      }
    };
    globalThis.addEventListener('psy:focus-panel', onFocus);
    return () => globalThis.removeEventListener('psy:focus-panel', onFocus);
  }, [docked, railPanels]);

  const onFloat = useCallback(
    (id: string, x?: number, y?: number): void => {
      if (locked) return;
      const floats = panelsInZone(dock, 'float').length;
      const origin = {
        x: x ?? 96 + (floats % 5) * 28,
        y: y ?? 80 + (floats % 5) * 28,
      };
      onDockChange(floatPanel(dock, id, origin.x, origin.y));
      if (active === id) {
        setActive(docked.find((p) => p.id !== id)?.id);
      }
    },
    [dock, onDockChange, locked, active, docked],
  );

  const dragRef = useRef<{
    id: string;
    originX: number;
    originY: number;
    dragging: boolean;
  } | null>(null);
  const [dragProxy, setDragProxy] = useState<{
    id: string;
    title: string;
    x: number;
    y: number;
    hint: string;
    target: DockDropTarget;
  } | null>(null);
  const [insertMark, setInsertMark] = useState<{
    zone: string;
    stack: number;
    index: number;
  } | null>(null);
  /** Visual drop ghost for non-tab targets (`02` §3.3 indicators). */
  const [dropGhost, setDropGhost] = useState<{
    kind: string;
    zone: string;
  } | null>(null);
  /** Per-stack active tab id. */
  const [activeByStack, setActiveByStack] = useState<Record<number, string>>(
    {},
  );

  /** Live accordion seam resize (`02` §3.1 4 px splitters). */
  const seamRef = useRef<{
    upperStack: number;
    lowerStack: number;
    lastY: number;
    pairSpanPx: number;
  } | null>(null);
  /** Mutable model so rapid pointer moves do not drop weight deltas. */
  const seamModelRef = useRef(dock);
  seamModelRef.current = dock;
  const stacksHostRef = useRef<HTMLDivElement | null>(null);

  const endDrag = useCallback(() => {
    dragRef.current = null;
    setDragProxy(null);
    setInsertMark(null);
    setDropGhost(null);
  }, []);

  const onSeamPointerDown = useCallback(
    (e: ReactPointerEvent, upperStack: number, lowerStack: number) => {
      e.preventDefault();
      e.stopPropagation();
      const host = stacksHostRef.current;
      const upperEl = host?.querySelector(
        `[data-dock-stack="${upperStack}"]`,
      ) as HTMLElement | null;
      const lowerEl = host?.querySelector(
        `[data-dock-stack="${lowerStack}"]`,
      ) as HTMLElement | null;
      const pairSpanPx =
        (upperEl?.getBoundingClientRect().height ?? 0) +
        (lowerEl?.getBoundingClientRect().height ?? 0);
      if (!(pairSpanPx > 0)) return;
      seamRef.current = {
        upperStack,
        lowerStack,
        lastY: e.clientY,
        pairSpanPx,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [],
  );

  const onSeamPointerMove = useCallback(
    (e: ReactPointerEvent) => {
      const s = seamRef.current;
      if (!s) return;
      const dy = e.clientY - s.lastY;
      if (dy === 0) return;
      s.lastY = e.clientY;
      const next = resizeAdjacentStacks(
        seamModelRef.current,
        zone,
        s.upperStack,
        s.lowerStack,
        dy,
        s.pairSpanPx,
      );
      seamModelRef.current = next;
      onDockChange(next);
    },
    [onDockChange, zone],
  );

  const onSeamPointerUp = useCallback((e: ReactPointerEvent) => {
    if (!seamRef.current) return;
    seamRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
  }, []);

  const resolveTarget = useCallback(
    (clientX: number, clientY: number, force: boolean): DockDropTarget => {
      const shell = measureShellRect();
      const { strips, bodies } = collectDockGeometry(document);
      return hitTestDockDrop(clientX, clientY, shell, force, strips, bodies);
    },
    [],
  );

  const applyDrop = useCallback(
    (panelId: string, target: DockDropTarget) => {
      if (target.kind === 'tab-insert') {
        onDockChange(
          placePanelAt(
            dock,
            panelId,
            target.zone,
            target.index,
            target.stack,
            target.column,
          ),
        );
        return;
      }
      if (target.kind === 'column-split') {
        onDockChange(
          placePanelInNewColumn(
            dock,
            panelId,
            target.zone,
            target.insertBeforeColumn,
          ),
        );
        return;
      }
      if (target.kind === 'rail') {
        // Expand rail and append as new stack at end of column 0.
        let next = setRailCollapsed(dock, target.zone, false);
        const stacks = stacksInZone(next, target.zone, 0);
        const insertAt =
          stacks.length > 0 ? (stacks[stacks.length - 1] ?? 0) + 1 : 0;
        next = placePanelInNewStack(next, panelId, target.zone, insertAt, 0);
        onDockChange(next);
        return;
      }
      if (target.kind === 'stack-split') {
        onDockChange(
          placePanelInNewStack(
            dock,
            panelId,
            target.zone,
            target.insertBeforeStack,
            target.column,
          ),
        );
        return;
      }
      if (target.kind === 'zone') {
        const n = panelsInStack(
          dock,
          target.zone,
          target.stack,
          target.column,
        ).filter((p) => p.id !== panelId).length;
        onDockChange(
          placePanelAt(
            dock,
            panelId,
            target.zone,
            n,
            target.stack,
            target.column,
          ),
        );
        return;
      }
      onFloat(panelId, target.x, target.y);
    },
    [dock, onDockChange, onFloat],
  );

  const onTabPointerDown = useCallback(
    (e: ReactPointerEvent, id: string) => {
      if (locked) return;
      if ((e.target as HTMLElement).closest('.psy-panel-float-btn')) return;
      dragRef.current = {
        id,
        originX: e.clientX,
        originY: e.clientY,
        dragging: false,
      };
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    [locked],
  );

  const onTabPointerMove = useCallback(
    (e: ReactPointerEvent) => {
      const d = dragRef.current;
      if (!d || locked) return;
      if (!d.dragging) {
        if (!pastDragThreshold(d.originX, d.originY, e.clientX, e.clientY)) {
          return;
        }
        d.dragging = true;
      }
      const force = e.ctrlKey || e.metaKey;
      const target = resolveTarget(e.clientX, e.clientY, force);
      const desc = byId.get(d.id);
      setDragProxy({
        id: d.id,
        title: desc?.title ?? d.id,
        x: e.clientX + 8,
        y: e.clientY + 8,
        hint: dropTargetHint(target),
        target,
      });
      // Drop ghost for body/split/column/rail (§3.3 indicators).
      if (
        target.kind === 'zone' ||
        target.kind === 'stack-split' ||
        target.kind === 'column-split' ||
        target.kind === 'rail'
      ) {
        setDropGhost({ kind: target.kind, zone: target.zone });
      } else {
        setDropGhost(null);
      }
      if (target.kind === 'tab-insert') {
        setInsertMark({
          zone: target.zone,
          stack: target.stack,
          index: target.index,
        });
      } else {
        setInsertMark(null);
      }
    },
    [locked, byId, resolveTarget],
  );

  const onTabPointerUp = useCallback(
    (e: ReactPointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      if (!d.dragging || locked) {
        endDrag();
        return;
      }
      const force = e.ctrlKey || e.metaKey;
      const target = resolveTarget(e.clientX, e.clientY, force);
      applyDrop(d.id, target);
      endDrag();
    },
    [locked, endDrag, resolveTarget, applyDrop],
  );

  // Nothing assigned to this zone at all → hide column.
  if (railPanels.length === 0) return null;

  const isBottom = zone === 'bottom';
  const baseClass =
    className ??
    (zone === 'left'
      ? 'psy-dock-left'
      : zone === 'bottom'
        ? 'psy-dock-bottom'
        : 'psy-dock-right');

  if (rail) {
    const railStyle = isBottom
      ? { height: ICON_RAIL_PX, width: '100%' as const }
      : { width: ICON_RAIL_PX };
    return (
      <aside
        className={`${baseClass} psy-dock-rail`}
        style={railStyle}
        data-testid={testId ?? `panel-host-${zone}`}
        data-dock-zone={zone}
        data-rail="true"
        aria-label={`${zone} panel rail`}
      >
        <button
          type="button"
          className="psy-dock-expand-btn"
          data-testid={`dock-expand-${zone}`}
          title={t('dock.expand')}
          aria-label={`${t('dock.expand')} ${zone}`}
          onClick={() => {
            onDockChange(setRailCollapsed(dock, zone, false));
          }}
        >
          {zone === 'left' ? '»' : zone === 'right' ? '«' : '⌃'}
        </button>
        <div className="psy-dock-rail-icons" role="toolbar">
          {railPanels.map(({ state, desc }) => (
            <button
              key={desc.id}
              type="button"
              className={
                active === desc.id
                  ? 'psy-dock-rail-icon psy-dock-rail-icon-active'
                  : 'psy-dock-rail-icon'
              }
              data-testid={`dock-rail-${zone}-${desc.id}`}
              title={desc.title}
              aria-label={desc.title}
              onClick={() => {
                setActive(desc.id);
                try {
                  sessionStorage.setItem('psy.dock.lastPanel', desc.id);
                } catch {
                  /* private */
                }
                // Expand column and ensure panel not individually collapsed.
                let next = setRailCollapsed(dock, zone, false);
                if (state.collapsed) {
                  next = setPanelCollapsed(next, desc.id, false);
                }
                onDockChange(next);
              }}
            >
              {desc.title.slice(0, 1).toUpperCase()}
            </button>
          ))}
        </div>
      </aside>
    );
  }

  // Expanded: need at least one non-collapsed panel body.
  if (docked.length === 0) {
    return null;
  }

  const stackIds = stacksInZone(dock, zone, column);
  const sizeStyle = isBottom
    ? { height: sizePx, width: '100%' as const }
    : { width: sizePx };

  return (
    <aside
      className={baseClass}
      style={sizeStyle}
      data-testid={testId ?? `panel-host-${zone}`}
      data-dock-zone={zone}
      data-dock-column={column}
      aria-label={`${zone} panels c${column}`}
    >
      <div className="psy-dock-column-header">
        <button
          type="button"
          className="psy-dock-collapse-btn"
          data-testid={`dock-collapse-${zone}`}
          title={t('dock.collapse')}
          aria-label={`${t('dock.collapse')} ${zone}`}
          onClick={() => {
            onDockChange(setRailCollapsed(dock, zone, true));
          }}
        >
          {zone === 'left' ? '«' : zone === 'right' ? '»' : '⌄'}
        </button>
      </div>
      <div className="psy-dock-stacks" ref={stacksHostRef}>
        {stackIds.map((stackId, stackPos) => {
          const stackPanels = panelsInStack(dock, zone, stackId, column)
            .map((st) => byId.get(st.id))
            .filter((p): p is PanelDescriptor => p !== undefined);
          if (stackPanels.length === 0) return null;
          const stackActiveId =
            activeByStack[stackId] &&
            stackPanels.some((p) => p.id === activeByStack[stackId])
              ? activeByStack[stackId]
              : stackPanels[0]!.id;
          const stackCurrent =
            stackPanels.find((p) => p.id === stackActiveId) ?? stackPanels[0]!;
          const weight = getStackWeight(dock, zone, stackId);
          const prevStackId = stackPos > 0 ? stackIds[stackPos - 1]! : null;
          return (
            <div
              key={`stack-${stackId}`}
              className="psy-dock-stack"
              data-dock-stack={stackId}
              data-testid={`dock-stack-${zone}-${stackId}`}
              style={{ flex: `${weight} 1 0` }}
            >
              {prevStackId !== null ? (
                <div
                  className="psy-dock-stack-seam"
                  data-testid={`dock-seam-${zone}-${stackId}`}
                  role="separator"
                  aria-orientation="horizontal"
                  aria-label={t('a11y.resizePanelGroups')}
                  title={t('dock.resizeStacks')}
                  onPointerDown={(e) => {
                    onSeamPointerDown(e, prevStackId, stackId);
                  }}
                  onPointerMove={onSeamPointerMove}
                  onPointerUp={onSeamPointerUp}
                  onPointerCancel={onSeamPointerUp}
                />
              ) : null}
              <div
                className={
                  isBottom
                    ? 'psy-panel-tabs psy-panel-tabs-bottom'
                    : 'psy-panel-tabs'
                }
                role="tablist"
                data-dock-tabstrip=""
              >
                {stackPanels.map((p, tabIndex) => (
                  <div key={p.id} className="psy-panel-tab-wrap">
                    {insertMark?.zone === zone &&
                    insertMark.stack === stackId &&
                    insertMark.index === tabIndex ? (
                      <span
                        className="psy-dock-insert-mark"
                        data-testid={`dock-insert-${zone}-${stackId}-${tabIndex}`}
                        aria-hidden
                      />
                    ) : null}
                    <button
                      type="button"
                      role="tab"
                      aria-selected={p.id === stackCurrent.id}
                      className={
                        p.id === stackCurrent.id
                          ? 'psy-panel-tab psy-panel-tab-active'
                          : 'psy-panel-tab'
                      }
                      data-dock-tab-id={p.id}
                      data-testid={
                        zone === 'right' && stackId === 0
                          ? `panel-tab-${p.id}`
                          : `panel-tab-${zone}-s${stackId}-${p.id}`
                      }
                      onClick={() => {
                        setActive(p.id);
                        setActiveByStack((m) => ({ ...m, [stackId]: p.id }));
                        try {
                          sessionStorage.setItem('psy.dock.lastPanel', p.id);
                        } catch {
                          /* private mode */
                        }
                      }}
                      onDoubleClick={() => {
                        onFloat(p.id);
                      }}
                      onPointerDown={(e) => {
                        onTabPointerDown(e, p.id);
                      }}
                      onPointerMove={onTabPointerMove}
                      onPointerUp={onTabPointerUp}
                      onPointerCancel={endDrag}
                      title={
                        locked
                          ? 'Workspace locked — drag disabled'
                          : 'Drag to reorder / split stack / float'
                      }
                    >
                      {p.title}
                    </button>
                    <button
                      type="button"
                      className="psy-panel-float-btn"
                      title={locked ? 'Workspace locked' : 'Float panel'}
                      aria-label={`Float ${p.title}`}
                      data-testid={
                        zone === 'right' && stackId === 0
                          ? `panel-float-${p.id}`
                          : `panel-float-${zone}-s${stackId}-${p.id}`
                      }
                      disabled={locked}
                      onClick={() => {
                        onFloat(p.id);
                      }}
                    >
                      ⧉
                    </button>
                  </div>
                ))}
                {insertMark?.zone === zone &&
                insertMark.stack === stackId &&
                insertMark.index === stackPanels.length ? (
                  <span
                    className="psy-dock-insert-mark"
                    data-testid={`dock-insert-${zone}-s${stackId}-end`}
                    aria-hidden
                  />
                ) : null}
              </div>
              <div
                className="psy-panel-body"
                role="tabpanel"
                data-dock-body=""
                data-testid={
                  zone === 'right' && stackId === 0
                    ? 'panel-body'
                    : `panel-body-${zone}-s${stackId}`
                }
              >
                {stackCurrent.render()}
              </div>
            </div>
          );
        })}
      </div>
      {dropGhost && dropGhost.zone === zone ? (
        <div
          className={`psy-dock-drop-ghost psy-dock-drop-ghost-${dropGhost.kind}`}
          data-testid={`dock-drop-ghost-${zone}`}
          data-kind={dropGhost.kind}
          aria-hidden
        />
      ) : null}
      {dragProxy ? (
        <div
          className="psy-dock-drag-proxy"
          data-testid="dock-drag-proxy"
          style={{ left: dragProxy.x, top: dragProxy.y }}
        >
          <span>{dragProxy.title}</span>
          <span className="psy-dock-drag-hint">{dragProxy.hint}</span>
        </div>
      ) : null}
    </aside>
  );
}
