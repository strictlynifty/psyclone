/**
 * Channels panel — **P3-24**, `01` section 6.
 *
 * Structure-only selection / visibility for channel rows (no pixels in React).
 * Split/Merge are **not** shown until they mutate core channel data for real.
 * Chrome tokens + eye icon from mockup.
 */

import type { ReactNode } from 'react';

import { MockupIcon } from '../../icons/toolIcons.js';

export type ChannelKind = 'composite' | 'red' | 'green' | 'blue' | 'alpha' | 'spot';

export interface ChannelRow {
  id: string;
  name: string;
  kind: ChannelKind;
  visible: boolean;
}

export interface ChannelsPanelProps {
  channels: ChannelRow[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onToggleVisible: (id: string) => void;
}

export function ChannelsPanel({
  channels,
  activeId,
  onSelect,
  onToggleVisible,
}: ChannelsPanelProps): ReactNode {
  return (
    <div className="psy-channels-panel" data-testid="channels-panel">
      <p className="psy-panel-hint">Select / eye only — no pixel view yet.</p>
      <ul className="psy-channels-list" role="listbox" aria-label="Channels">
        {channels.map((ch) => (
          <li
            key={ch.id}
            className={
              ch.id === activeId
                ? 'psy-channel-row psy-channel-row-active'
                : 'psy-channel-row'
            }
          >
            <button
              type="button"
              className="psy-layer-vis"
              title={ch.visible ? 'Hide channel' : 'Show channel'}
              aria-pressed={ch.visible}
              onClick={() => onToggleVisible(ch.id)}
            >
              <MockupIcon id="eye" size={14} label={ch.visible ? 'Visible' : 'Hidden'} />
            </button>
            <button
              type="button"
              className="psy-channel-select"
              onClick={() => onSelect(ch.id)}
            >
              <span className="psy-channel-name">{ch.name}</span>
              <span className="psy-layer-meta">{ch.kind}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
