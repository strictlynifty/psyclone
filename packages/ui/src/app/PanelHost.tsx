/**
 * PanelHost — **P2-01** right dock + **P3-25** left/bottom + floating chrome.
 * Right column is the primary dock; left/bottom render when the model has panels there.
 * Float windows are absolute, draggable, redockable to left/right/bottom.
 * React owns chrome only — never pixels (Spine Rule 2).
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';

import {
  type DockModel,
  type DockZone,
  columnsInZone,
  dockColumnWidth,
  panelsInZone,
  redockPanel,
  setFloatPosition,
  setFloatSize,
} from './docking/DockModel.js';
import { t } from '../i18n/index.js';
import { DockColumn } from './docking/DockColumn.js';
import type { PanelDescriptor, PanelId } from './panelContract.js';
import {
  clampFloatPosition,
  floatChromeTestId,
  floatHeaderTestId,
  floatPanelAriaLabel,
  floatRedockTestId,
  floatZIndexForOrder,
  redockAriaLabel,
} from '../tools/type/textWarp.js';

export interface PanelHostProps {
  readonly panels: readonly PanelDescriptor[];
  readonly initialActive?: PanelId;
  readonly widthPx: number;
  /** Left dock width when panels present (default 260). */
  readonly leftWidthPx?: number;
  /** Bottom dock height when panels present (default 180). */
  readonly bottomHeightPx?: number;
  readonly className?: string;
  /** Live dock layout (sessionStorage-backed in AppShell). */
  readonly dock: DockModel;
  readonly onDockChange: (next: DockModel) => void;
  /**
   * Which edge this host instance owns.
   * - `all` (default): right + left + bottom + floats (legacy single-slot placement).
   * - `right` | `left` | `bottom`: only that column (AppShell multi-slot layout).
   * - `float`: only floating windows.
   */
  readonly edge?: 'all' | 'left' | 'right' | 'bottom' | 'float';
}

export function PanelHost(props: PanelHostProps): ReactNode {
  const {
    panels,
    initialActive,
    widthPx,
    leftWidthPx = 260,
    bottomHeightPx = 180,
    className,
    dock,
    onDockChange,
    edge = 'all',
  } = props;

  const byId = useMemo(() => {
    const m = new Map<string, PanelDescriptor>();
    for (const p of panels) m.set(p.id, p);
    return m;
  }, [panels]);

  const leftCount = panelsInZone(dock, 'left').length;
  const bottomCount = panelsInZone(dock, 'bottom').length;

  const floating = useMemo(() => {
    return panelsInZone(dock, 'float')
      .map((d) => {
        const desc = byId.get(d.id);
        if (!desc) return null;
        return { dock: d, desc };
      })
      .filter(
        (x): x is { dock: (typeof dock.panels)[number]; desc: PanelDescriptor } =>
          x !== null,
      );
  }, [dock, byId]);

  // Window ▸ Info (F8): re-dock float → right then activate.
  useEffect(() => {
    if (edge !== 'all' && edge !== 'float' && edge !== 'right') return;
    const onFocus = (ev: Event): void => {
      const id = (ev as CustomEvent<{ id?: string }>).detail?.id;
      if (!id) return;
      const floated = dock.panels.find((p) => p.id === id && p.zone === 'float');
      if (floated && !dock.lockDocking) {
        onDockChange(redockPanel(dock, id, 'right'));
      }
    };
    globalThis.addEventListener('psy:focus-panel', onFocus);
    return () => globalThis.removeEventListener('psy:focus-panel', onFocus);
  }, [dock, onDockChange, edge]);

  const onRedock = useCallback(
    (id: string, zone: DockZone = 'right') => {
      if (dock.lockDocking) return;
      onDockChange(redockPanel(dock, id, zone));
    },
    [dock, onDockChange],
  );

  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const onFloatPointerDown = useCallback(
    (e: ReactPointerEvent, id: string, floatX: number, floatY: number) => {
      if ((e.target as HTMLElement).closest('button')) return;
      dragRef.current = {
        id,
        startX: e.clientX,
        startY: e.clientY,
        origX: floatX,
        origY: floatY,
      };
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    [],
  );

  const onFloatPointerMove = useCallback(
    (e: ReactPointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const shell = document.querySelector('.psy-app');
      const shellW = shell?.clientWidth ?? window.innerWidth;
      const shellH = shell?.clientHeight ?? window.innerHeight;
      const pos = clampFloatPosition(
        d.origX + (e.clientX - d.startX),
        d.origY + (e.clientY - d.startY),
        shellW,
        shellH,
      );
      onDockChange(setFloatPosition(dock, d.id, pos.x, pos.y));
    },
    [dock, onDockChange],
  );

  const onFloatPointerUp = useCallback(() => {
    dragRef.current = null;
  }, []);

  const resizeRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const onFloatResizeDown = useCallback(
    (
      e: ReactPointerEvent,
      id: string,
      width: number,
      height: number,
    ) => {
      e.preventDefault();
      e.stopPropagation();
      resizeRef.current = {
        id,
        startX: e.clientX,
        startY: e.clientY,
        origW: width,
        origH: height,
      };
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    [],
  );

  const onFloatResizeMove = useCallback(
    (e: ReactPointerEvent) => {
      const d = resizeRef.current;
      if (!d) return;
      onDockChange(
        setFloatSize(
          dock,
          d.id,
          d.origW + (e.clientX - d.startX),
          d.origH + (e.clientY - d.startY),
        ),
      );
    },
    [dock, onDockChange],
  );

  const onFloatResizeUp = useCallback(() => {
    resizeRef.current = null;
  }, []);

  const showLeft = (edge === 'all' || edge === 'left') && leftCount > 0;
  const showRight = edge === 'all' || edge === 'right';
  const showBottom = (edge === 'all' || edge === 'bottom') && bottomCount > 0;
  const showFloat = edge === 'all' || edge === 'float';

  const leftCols = showLeft ? columnsInZone(dock, 'left') : [];
  const rightCols = showRight ? columnsInZone(dock, 'right') : [];
  const leftColW = Math.max(
    120,
    Math.floor(leftWidthPx / Math.max(1, leftCols.length)),
  );
  const rightColW = Math.max(
    120,
    Math.floor(widthPx / Math.max(1, rightCols.length)),
  );
  // Prefer panel-meta width when single column.
  const leftSize =
    leftCols.length <= 1
      ? dockColumnWidth(dock, 'left', leftWidthPx) || leftWidthPx
      : leftColW;
  const rightSize =
    rightCols.length <= 1
      ? dockColumnWidth(dock, 'right', widthPx) || widthPx
      : rightColW;

  return (
    <>
      {showLeft
        ? leftCols.map((col, i) => (
            <DockColumn
              key={`left-c${col}`}
              zone="left"
              column={col}
              panels={panels}
              dock={dock}
              onDockChange={onDockChange}
              sizePx={leftSize}
              className="psy-dock-left"
              testId={
                i === 0 ? 'panel-host-left' : `panel-host-left-c${col}`
              }
            />
          ))
        : null}

      {showRight
        ? rightCols.map((col, i) => (
            <DockColumn
              key={`right-c${col}`}
              zone="right"
              column={col}
              panels={panels}
              dock={dock}
              onDockChange={onDockChange}
              sizePx={rightSize}
              className={className ?? 'psy-dock-right'}
              testId={i === 0 ? 'panel-host' : `panel-host-c${col}`}
              initialActive={i === 0 ? initialActive : undefined}
            />
          ))
        : null}

      {showBottom ? (
        <DockColumn
          zone="bottom"
          column={0}
          panels={panels}
          dock={dock}
          onDockChange={onDockChange}
          sizePx={bottomHeightPx}
          testId="panel-host-bottom"
        />
      ) : null}

      {showFloat
        ? floating.map(({ dock: st, desc }) => (
            <div
              key={desc.id}
              className="psy-float-panel"
              data-testid={floatChromeTestId(desc.id)}
              aria-label={floatPanelAriaLabel(desc.title)}
              style={{
                left: st.floatX ?? 80,
                top: st.floatY ?? 80,
                width: st.width ?? 280,
                height: st.height ?? 360,
                zIndex: floatZIndexForOrder(st.order),
              }}
            >
              <div
                className="psy-float-header"
                data-testid={floatHeaderTestId(desc.id)}
                onPointerDown={(e) =>
                  onFloatPointerDown(e, desc.id, st.floatX ?? 80, st.floatY ?? 80)
                }
                onPointerMove={onFloatPointerMove}
                onPointerUp={onFloatPointerUp}
              >
                <span className="psy-float-title">{desc.title}</span>
                <span className="psy-float-redock-group">
                  <button
                    type="button"
                    className="psy-float-redock"
                    data-testid={floatRedockTestId(desc.id)}
                    aria-label={redockAriaLabel(desc.title)}
                    title={t('dock.toRight')}
                    onClick={() => {
                      onRedock(desc.id, 'right');
                    }}
                  >
                    ▤
                  </button>
                  <button
                    type="button"
                    className="psy-float-redock"
                    data-testid={`${floatRedockTestId(desc.id)}-left`}
                    aria-label={`${t('dock.toLeft')} ${desc.title}`}
                    title={t('dock.toLeft')}
                    onClick={() => {
                      onRedock(desc.id, 'left');
                    }}
                  >
                    ◧
                  </button>
                  <button
                    type="button"
                    className="psy-float-redock"
                    data-testid={`${floatRedockTestId(desc.id)}-bottom`}
                    aria-label={`${t('dock.toBottom')} ${desc.title}`}
                    title={t('dock.toBottom')}
                    onClick={() => {
                      onRedock(desc.id, 'bottom');
                    }}
                  >
                    ▭
                  </button>
                </span>
              </div>
              <div className="psy-float-body">{desc.render()}</div>
              <div
                className="psy-float-resize"
                data-testid={`float-resize-${desc.id}`}
                title={t('dock.resize')}
                role="separator"
                aria-orientation="both"
                aria-label={`${t('dock.resize')} ${desc.title}`}
                onPointerDown={(e) =>
                  onFloatResizeDown(
                    e,
                    desc.id,
                    st.width ?? 280,
                    st.height ?? 360,
                  )
                }
                onPointerMove={onFloatResizeMove}
                onPointerUp={onFloatResizeUp}
                onPointerCancel={onFloatResizeUp}
              />
            </div>
          ))
        : null}
    </>
  );
}
