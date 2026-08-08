/**
 * Single dock column (left / right / bottom) — **P3-25**.
 * Shared tab chrome; zone-specific layout via className.
 * React owns chrome only (Spine Rule 2).
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';

import {
  type DockModel,
  type DockZone,
  floatPanel,
  panelsInZone,
} from './DockModel.js';
import type { PanelDescriptor, PanelId } from '../panelContract.js';

export interface DockColumnProps {
  readonly zone: Exclude<DockZone, 'float'>;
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

  const docked = useMemo(() => {
    return panelsInZone(dock, zone)
      .map((d) => byId.get(d.id))
      .filter((p): p is PanelDescriptor => p !== undefined);
  }, [dock, byId, zone]);

  const [active, setActive] = useState<PanelId | undefined>(
    initialActive ?? docked[0]?.id,
  );

  useEffect(() => {
    if (active && docked.some((p) => p.id === active)) return;
    setActive(docked[0]?.id);
  }, [docked, active]);

  // Focus events for this zone only.
  useEffect(() => {
    const onFocus = (ev: Event): void => {
      const id = (ev as CustomEvent<{ id?: string }>).detail?.id;
      if (!id) return;
      if (docked.some((p) => p.id === id)) setActive(id);
    };
    globalThis.addEventListener('psy:focus-panel', onFocus);
    return () => globalThis.removeEventListener('psy:focus-panel', onFocus);
  }, [docked]);

  if (docked.length === 0) return null;

  const current = docked.find((p) => p.id === active) ?? docked[0];
  const isBottom = zone === 'bottom';
  const sizeStyle = isBottom
    ? { height: sizePx, width: '100%' as const }
    : { width: sizePx };

  const onFloat = (id: string): void => {
    const floats = panelsInZone(dock, 'float').length;
    const origin = { x: 96 + (floats % 5) * 28, y: 80 + (floats % 5) * 28 };
    onDockChange(floatPanel(dock, id, origin.x, origin.y));
    if (active === id) {
      setActive(docked.find((p) => p.id !== id)?.id);
    }
  };

  return (
    <aside
      className={
        className ??
        (zone === 'left'
          ? 'psy-dock-left'
          : zone === 'bottom'
            ? 'psy-dock-bottom'
            : 'psy-dock-right')
      }
      style={sizeStyle}
      data-testid={testId ?? `panel-host-${zone}`}
      data-dock-zone={zone}
      aria-label={`${zone} panels`}
    >
      <div
        className={
          isBottom ? 'psy-panel-tabs psy-panel-tabs-bottom' : 'psy-panel-tabs'
        }
        role="tablist"
      >
        {docked.map((p) => (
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
              data-testid={
                zone === 'right' ? `panel-tab-${p.id}` : `panel-tab-${zone}-${p.id}`
              }
              onClick={() => {
                setActive(p.id);
                try {
                  sessionStorage.setItem('psy.dock.lastPanel', p.id);
                } catch {
                  /* private mode */
                }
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
              data-testid={
                zone === 'right'
                  ? `panel-float-${p.id}`
                  : `panel-float-${zone}-${p.id}`
              }
              onClick={() => {
                onFloat(p.id);
              }}
            >
              ⧉
            </button>
          </div>
        ))}
      </div>
      <div
        className="psy-panel-body"
        role="tabpanel"
        data-testid={zone === 'right' ? 'panel-body' : `panel-body-${zone}`}
      >
        {current?.render() ?? null}
      </div>
    </aside>
  );
}
