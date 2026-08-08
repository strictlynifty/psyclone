/**
 * PanelHost — **P2-01** right dock + **P3-25** floating-inside-window chrome.
 * Tab order follows DockModel; float windows are absolute, draggable, redockable.
 * React owns chrome only — never pixels (Spine Rule 2).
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

import {
  type DockModel,
  floatPanel,
  panelsInZone,
  redockPanel,
  setFloatPosition,
} from './docking/DockModel.js';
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
  readonly className?: string;
  /** Live dock layout (sessionStorage-backed in AppShell). */
  readonly dock: DockModel;
  readonly onDockChange: (next: DockModel) => void;
}

export function PanelHost(props: PanelHostProps): ReactNode {
  const { panels, initialActive, widthPx, className, dock, onDockChange } = props;
  const byId = useMemo(() => {
    const m = new Map<string, PanelDescriptor>();
    for (const p of panels) m.set(p.id, p);
    return m;
  }, [panels]);

  const rightDocked = useMemo(() => {
    return panelsInZone(dock, 'right')
      .map((d) => byId.get(d.id))
      .filter((p): p is PanelDescriptor => p !== undefined);
  }, [dock, byId]);

  const floating = useMemo(() => {
    return panelsInZone(dock, 'float')
      .map((d) => {
        const desc = byId.get(d.id);
        if (!desc) return null;
        return { dock: d, desc };
      })
      .filter((x): x is { dock: (typeof dock.panels)[number]; desc: PanelDescriptor } => x !== null);
  }, [dock, byId]);

  const first = rightDocked[0]?.id ?? panels[0]?.id;
  const [active, setActive] = useState<PanelId | undefined>(
    initialActive ?? first,
  );

  // Keep active tab valid when dock changes (float removes from tabs).
  useEffect(() => {
    if (active && rightDocked.some((p) => p.id === active)) return;
    setActive(rightDocked[0]?.id ?? panels[0]?.id);
  }, [rightDocked, active, panels]);

  // Window ▸ Info (F8) and other focus-panel requests.
  // Floated panels: re-dock to right then activate (P3-25).
  useEffect(() => {
    const onFocus = (ev: Event): void => {
      const id = (ev as CustomEvent<{ id?: string }>).detail?.id;
      if (!id) return;
      if (rightDocked.some((p) => p.id === id)) {
        setActive(id);
        return;
      }
      const floated = dock.panels.find(
        (p) => p.id === id && p.zone === 'float',
      );
      if (floated) {
        onDockChange(redockPanel(dock, id, 'right'));
        setActive(id);
        return;
      }
      // Panel known to shell but collapsed/other zone — still try activate.
      if (byId.has(id)) {
        setActive(id);
      }
    };
    globalThis.addEventListener('psy:focus-panel', onFocus);
    return () => globalThis.removeEventListener('psy:focus-panel', onFocus);
  }, [rightDocked, dock, onDockChange, byId]);

  const current =
    rightDocked.find((p) => p.id === active) ?? rightDocked[0] ?? panels[0];

  const onFloat = useCallback(
    (id: string) => {
      const n = floating.length;
      const origin = { x: 96 + (n % 5) * 28, y: 80 + (n % 5) * 28 };
      onDockChange(floatPanel(dock, id, origin.x, origin.y));
      if (active === id) {
        const next = rightDocked.find((p) => p.id !== id);
        setActive(next?.id);
      }
    },
    [dock, onDockChange, floating.length, active, rightDocked],
  );

  const onRedock = useCallback(
    (id: string) => {
      onDockChange(redockPanel(dock, id, 'right'));
      setActive(id);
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

  return (
    <>
      <aside
        className={className ?? 'psy-dock-right'}
        style={{ width: widthPx }}
        data-testid="panel-host"
        aria-label="Panels"
      >
        <div className="psy-panel-tabs" role="tablist">
          {rightDocked.map((p) => (
            <div key={p.id} className="psy-panel-tab-wrap">
              <button
                type="button"
                role="tab"
                aria-selected={p.id === current?.id}
                className={
                  p.id === current?.id
                    ? 'psy-panel-tab psy-panel-tab-active'
                    : 'psy-panel-tab'
                }
                data-testid={`panel-tab-${p.id}`}
                onClick={() => {
                  setActive(p.id);
                }}
                onDoubleClick={() => {
                  onFloat(p.id);
                }}
                title="Double-click to float"
              >
                {p.title}
              </button>
              <button
                type="button"
                className="psy-panel-float-btn"
                title="Float panel"
                aria-label={`Float ${p.title}`}
                data-testid={`panel-float-${p.id}`}
                onClick={() => {
                  onFloat(p.id);
                }}
              >
                ⧉
              </button>
            </div>
          ))}
        </div>
        <div className="psy-panel-body" role="tabpanel" data-testid="panel-body">
          {current?.render() ?? null}
        </div>
      </aside>

      {floating.map(({ dock: st, desc }) => (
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
            <button
              type="button"
              className="psy-float-redock"
              data-testid={floatRedockTestId(desc.id)}
              aria-label={redockAriaLabel(desc.title)}
              title="Dock to right"
              onClick={() => {
                onRedock(desc.id);
              }}
            >
              ▤
            </button>
          </div>
          <div className="psy-float-body">{desc.render()}</div>
        </div>
      ))}
    </>
  );
}
