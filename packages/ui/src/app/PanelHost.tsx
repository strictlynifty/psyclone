/**
 * PanelHost — **P2-01**, fixed right dock (`02` §2, MVP-0 two-column).
 */

import { useState, type ReactNode } from 'react';

import type { PanelDescriptor, PanelId } from './panelContract.js';

export interface PanelHostProps {
  readonly panels: readonly PanelDescriptor[];
  readonly initialActive?: PanelId;
  readonly widthPx: number;
  readonly className?: string;
}

export function PanelHost(props: PanelHostProps): ReactNode {
  const { panels, initialActive, widthPx, className } = props;
  const first = panels[0]?.id;
  const [active, setActive] = useState<PanelId | undefined>(
    initialActive ?? first,
  );
  const current = panels.find((p) => p.id === active) ?? panels[0];

  return (
    <aside
      className={className ?? 'psy-dock-right'}
      style={{ width: widthPx }}
      data-testid="panel-host"
      aria-label="Panels"
    >
      <div className="psy-panel-tabs" role="tablist">
        {panels.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={p.id === current?.id}
            className={
              p.id === current?.id ? 'psy-panel-tab psy-panel-tab-active' : 'psy-panel-tab'
            }
            data-testid={`panel-tab-${p.id}`}
            onClick={() => {
              setActive(p.id);
            }}
          >
            {p.title}
          </button>
        ))}
      </div>
      <div className="psy-panel-body" role="tabpanel" data-testid="panel-body">
        {current?.render() ?? null}
      </div>
    </aside>
  );
}