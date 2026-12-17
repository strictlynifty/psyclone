/**
 * Uniform panel contract — **P2-01**, `02` §3.2 / P4.
 *
 * Five states: open-tab, open-stacked, icon-rail, floating, closed.
 * MVP-0: fixed two-column shell — right dock tabs only (no free docking).
 */

import type { ReactNode } from 'react';

/** Stable panel ids — must match DockModel panel entries when present. */
export type PanelId =
  | 'layers'
  | 'channels'
  | 'properties'
  | 'history'
  | 'color'
  | 'adjustments'
  | 'preferences'
  | 'smartFilters'
  | 'type'
  | 'paths'
  | 'character'
  | 'paragraph'
  | 'actions'
  | 'comps'
  | 'cloneSource'
  | 'patterns'
  | 'histogram'
  | 'info'
  | 'navigator'
  | (string & {});

export type PanelState = 'tab' | 'stacked' | 'rail' | 'floating' | 'closed';

export interface PanelDescriptor {
  readonly id: PanelId;
  readonly title: string;
  readonly icon?: string;
  /** Render body — pure React chrome, never pixels. */
  readonly render: () => ReactNode;
}

export interface PanelHostModel {
  readonly tabs: readonly PanelId[];
  readonly active: PanelId;
}
