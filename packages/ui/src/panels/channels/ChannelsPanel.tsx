/**
 * Channels panel — **P3-24**, `01` section 6.
 *
 * Structure + isolate/visibility/load-as-selection chrome.
 * Display isolation is applied on the present path (viewPresent / flatten
 * filters) — React never holds channel pixel buffers (Spine Rule 2).
 * Split → Red/Green/Blue grayscale layers; Merge when those layer names exist.
 */

import type { ReactNode } from 'react';

import { t } from '../../i18n/index.js';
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
  /** Spot solidity 0..=100 (print plate). */
  solidity?: number;
  /** Spot overlay RGB 0..=255. */
  colorRgb?: readonly [number, number, number];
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
  /** Save current selection into this alpha/spot channel. */
  onSaveSelection?: (id: string) => void;
  /** Spot solidity 0..=100. */
  onSetSolidity?: (id: string, solidity: number) => void;
  /** Duplicate active alpha/spot (plane + row). */
  onDuplicate?: () => void;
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
  onSaveSelection,
  onSetSolidity,
  onDuplicate,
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
      <p className="psy-panel-hint">{t('channels.hint')}</p>
      <div className="psy-channels-toolbar">
        <button type="button" className="psy-layer-blend" onClick={onShowAll} data-testid="channel-show-all">
          {t('channels.showRgb')}
        </button>
        <button type="button" className="psy-layer-blend" onClick={onNewAlpha} data-testid="channel-new-alpha">
          {t('channels.newAlpha')}
        </button>
        <button type="button" className="psy-layer-blend" onClick={onNewSpot} data-testid="channel-new-spot">
          {t('channels.newSpot')}
        </button>
        <button
          type="button"
          className="psy-layer-blend"
          onClick={onDuplicate}
          disabled={!deleteEnabled}
          data-testid="channel-duplicate"
          title={
            deleteEnabled
              ? t('channels.dupTitle')
              : t('channels.dupDisabled')
          }
        >
          {t('channels.dup')}
        </button>
        <button
          type="button"
          className="psy-layer-blend"
          onClick={onDelete}
          disabled={!deleteEnabled}
          data-testid="channel-delete"
          title={
            deleteEnabled
              ? t('channels.deleteTitle')
              : t('channels.deleteDisabled')
          }
        >
          {t('common.delete')}
        </button>
        <button
          type="button"
          className="psy-layer-blend"
          onClick={onSplit}
          disabled={!splitEnabled}
          data-testid="channel-split"
          title={
            splitEnabled
              ? t('channels.splitTitle')
              : t('channels.splitDisabled')
          }
        >
          {t('channels.split')}
        </button>
        <button
          type="button"
          className="psy-layer-blend"
          onClick={onMerge}
          disabled={!mergeEnabled}
          data-testid="channel-merge"
          title={
            mergeEnabled
              ? t('channels.mergeTitle')
              : t('channels.mergeDisabled')
          }
        >
          {t('channels.merge')}
        </button>
      </div>
      <ul className="psy-channels-list" role="listbox" aria-label={t('a11y.channelsList')}>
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
              title={ch.visible ? t('channels.hide') : t('channels.show')}
              aria-label={ch.visible ? t('channels.hide') : t('channels.show')}
              aria-pressed={ch.visible}
              onClick={() => onToggleVisible(ch.id)}
            >
              <MockupIcon
                id="eye"
                size={14}
                label={ch.visible ? t('props.visible') : t('channels.hidden')}
              />
            </button>
            <button
              type="button"
              className="psy-channel-select"
              onClick={() => onSelect(ch.id)}
              onDoubleClick={() => onSolo?.(ch.id)}
              title={t('channels.selectTitle')}
            >
              <span className="psy-channel-name">{ch.name}</span>
              <span className="psy-layer-meta">
                {ch.kind}
                {ch.kind === 'spot'
                  ? ` · ${ch.solidity ?? 100}%`
                  : ''}
              </span>
            </button>
            {ch.kind === 'spot' && onSetSolidity ? (
              <input
                type="number"
                className="psy-channel-solidity"
                data-testid={`channel-solidity-${ch.id}`}
                min={0}
                max={100}
                value={ch.solidity ?? 100}
                title={t('channels.solidity')}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) onSetSolidity(ch.id, v);
                }}
                onClick={(e) => e.stopPropagation()}
                style={{ width: 44, fontSize: 11 }}
              />
            ) : null}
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
            {ch.kind === 'alpha' || ch.kind === 'spot' ? (
              <button
                type="button"
                className="psy-channel-action"
                data-testid={`channel-save-sel-${ch.id}`}
                title="Save selection into this channel"
                onClick={() => onSaveSelection?.(ch.id)}
              >
                ⬇
              </button>
            ) : null}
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
        Alpha/spot: paint-host A8 planes · Split → R/G/B layers · Merge by name.
      </p>
    </div>
  );
}
