/**
 * Non-dismissable Proxy View badge — **P5-08**, `08` §B.2.3 gate 4.
 * No pixels in React state; engagement is a boolean + pressure number only.
 */

import type { ReactNode } from 'react';

import {
  fullResolutionActionLabel,
  proxyViewBadgeText,
  type ProxyViewState,
} from '../services/proxyView.js';

export interface ProxyViewBadgeProps {
  readonly view: ProxyViewState;
  /** True after one-click full-res for this viewport. */
  readonly forceFullResolution: boolean;
  readonly onRequestFullResolution: () => void;
}

export function ProxyViewBadge({
  view,
  forceFullResolution,
  onRequestFullResolution,
}: ProxyViewBadgeProps): ReactNode {
  if (!view.engaged) return null;
  const label = proxyViewBadgeText();
  const action = fullResolutionActionLabel();
  return (
    <div
      className="psy-proxy-view-badge"
      role="status"
      aria-live="polite"
      data-testid="proxy-view-badge"
      data-pressure={view.pressure.toFixed(3)}
      data-force-full={forceFullResolution ? '1' : '0'}
    >
      <span className="psy-proxy-view-badge-text" data-testid="proxy-view-badge-text">
        {forceFullResolution ? `${label} · full-resolution override` : label}
      </span>
      {!forceFullResolution ? (
        <button
          type="button"
          className="psy-proxy-view-badge-action"
          data-testid="proxy-view-full-res"
          onClick={onRequestFullResolution}
        >
          {action}
        </button>
      ) : (
        <span className="psy-proxy-view-badge-hint" data-testid="proxy-view-full-res-active">
          Full resolution for this viewport
        </span>
      )}
    </div>
  );
}
