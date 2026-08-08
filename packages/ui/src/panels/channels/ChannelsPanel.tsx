/**
 * Channels panel — **P3-24**, `01` section 6.
 *
 * Structure + isolate/visibility/load-as-selection chrome.
 * Display isolation is applied on the present path (viewPresent / flatten
 * filters) — React never holds channel pixel buffers (Spine Rule 2).
 * Split/Merge remain disabled until core multi-channel documents land.
 */

import type { ReactNode } from 'react';

import { MockupIcon } from '../../icons/toolIcons.js';
import {
  canLoadChannelAsSelection,
  channelLoadSelTestId,
  channelSoloTestId,
} from '../../tools/type/textWarp.js';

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
  /** Solo: show only this channel (plus composite eye). */
  onSolo?: (id: string) => void;
  /** Load channel as selection (alpha / component). Second arg: invert. */
  onLoadAsSelection?: (id: string, invert?: boolean) => void;
  onNewAlpha?: () => void;
  onNewSpot?: () => void;
  /** Delete active alpha/spot channel. */
  onDelete?: () => void;
  deleteEnabled?: boolean;
  onShowAll?: () => void;
  /** Split RGB → plan three mono docs (structure). */
  onSplit?: () => void;
  /** Merge three mono → RGB row set (structure). */
  onMerge?: () => void;
  splitEnabled?: boolean;
  mergeEnabled?: boolean;
}

export function ChannelsPanel({
  channels,
  activeId,
  onSelect,
  onToggleVisible,
  onSolo,
  onLoadAsSelection,
  onNewAlpha,
  onNewSpot,
  onDelete,
  deleteEnabled = false,
  onShowAll,
  onSplit,
  onMerge,
  splitEnabled = false,
  mergeEnabled = false,
}: ChannelsPanelProps): ReactNode {
  return (
    <div className="psy-channels-panel" data-testid="channels-panel">
      <p className="psy-panel-hint">
        Eye = display visibility · click name to isolate · Load = selection ·
        no pixel thumbnails in React.
      </p>
      <div className="psy-channels-toolbar">
        <button type="button" className="psy-layer-blend" onClick={onShowAll} data-testid="channel-show-all">
          Show RGB
        </button>
        <button type="button" className="psy-layer-blend" onClick={onNewAlpha} data-testid="channel-new-alpha">
          + Alpha
        </button>
        <button type="button" className="psy-layer-blend" onClick={onNewSpot} data-testid="channel-new-spot">
          + Spot
        </button>
        <button
          type="button"
          className="psy-layer-blend"
          onClick={onDelete}
          disabled={!deleteEnabled}
          data-testid="channel-delete"
          title={
            deleteEnabled
              ? 'Delete active alpha/spot channel'
              : 'Select an alpha or spot channel to delete'
          }
        >
          Delete
        </button>
        <button
          type="button"
          className="psy-layer-blend"
          onClick={onSplit}
          disabled={!splitEnabled}
          data-testid="channel-split"
          title={
            splitEnabled
              ? 'Split RGB into three grayscale document plans'
              : 'Need composite + R/G/B channels'
          }
        >
          Split
        </button>
        <button
          type="button"
          className="psy-layer-blend"
          onClick={onMerge}
          disabled={!mergeEnabled}
          data-testid="channel-merge"
          title={
            mergeEnabled
              ? 'Merge red/green/blue sources into RGB'
              : 'Merge needs three mono sources (structure)'
          }
        >
          Merge
        </button>
      </div>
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
              onDoubleClick={() => onSolo?.(ch.id)}
              title="Click isolate · double-click solo"
            >
              <span className="psy-channel-name">{ch.name}</span>
              <span className="psy-layer-meta">{ch.kind}</span>
            </button>
            {canLoadChannelAsSelection(ch.kind) ? (
              <button
                type="button"
                className="psy-channel-action"
                data-testid={channelLoadSelTestId(ch.id)}
                title="Load as selection · Alt = invert"
                onClick={(e) => onLoadAsSelection?.(ch.id, e.altKey)}
              >
                ⧉
              </button>
            ) : (
              <span className="psy-channel-action-spacer" />
            )}
            {ch.kind !== 'composite' ? (
              <button
                type="button"
                className="psy-channel-action"
                data-testid={channelSoloTestId(ch.id)}
                title="Solo"
                onClick={() => onSolo?.(ch.id)}
              >
                S
              </button>
            ) : (
              <span className="psy-channel-action-spacer" />
            )}
          </li>
        ))}
      </ul>
      <p className="psy-panel-hint psy-channels-footer">
        Split/Merge: structure plans only — full multi-channel paint-host docs later.
      </p>
    </div>
  );
}
