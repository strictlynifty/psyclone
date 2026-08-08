/**
 * Session flags for Proxy View present path — **P5-08**.
 *
 * Module state (not React): present/blit path and shell share one source of truth.
 * React may subscribe via a poll or callback; never stores pixels (Rule 2).
 */

import {
  DEFAULT_PROXY_VIEW_THRESHOLD,
  evaluateProxyView,
  type ProxyMode,
  type ProxyViewState,
} from './proxyView.js';

export interface ProxySessionSnapshot {
  readonly view: ProxyViewState;
  /** One-click full-res override for this viewport (clears on zoom-out / explicit clear). */
  readonly forceFullResolution: boolean;
  /** Document-level Proxy Mode (gate 3). */
  readonly mode: ProxyMode;
  readonly budgetBytes: number;
  readonly pinnedBytes: number;
}

type Listener = () => void;

let budgetBytes = 1024 * 1024 * 1024;
let pinnedBytes = 0;
let threshold = DEFAULT_PROXY_VIEW_THRESHOLD;
let forceFullResolution = false;
let mode: ProxyMode = 'full';
let lastView: ProxyViewState = evaluateProxyView(0, budgetBytes, threshold);
const listeners = new Set<Listener>();

function recompute(): void {
  lastView = evaluateProxyView(pinnedBytes, budgetBytes, threshold);
  // Force full res only meaningful while engaged; auto-clear when pressure drops.
  if (!lastView.engaged && forceFullResolution) {
    forceFullResolution = false;
  }
  for (const l of listeners) l();
}

export function getProxySession(): ProxySessionSnapshot {
  return {
    view: lastView,
    forceFullResolution,
    mode,
    budgetBytes,
    pinnedBytes,
  };
}

/** Prefer reduced-fidelity present when engaged and not overridden. */
export function proxyPresentReduced(): boolean {
  return lastView.engaged && !forceFullResolution;
}

export function setProxyBudgetBytes(bytes: number): void {
  const next = Math.max(0, Math.floor(bytes));
  if (next === budgetBytes) return;
  budgetBytes = next;
  recompute();
}

export function setProxyPinnedBytes(bytes: number): void {
  const next = Math.max(0, Math.floor(bytes));
  if (next === pinnedBytes) return;
  pinnedBytes = next;
  recompute();
}

export function setProxyThreshold(t: number): void {
  const next = Math.min(0.99, Math.max(0.05, t));
  if (next === threshold) return;
  threshold = next;
  recompute();
}

export function setProxyMode(m: ProxyMode): void {
  if (m === mode) return;
  mode = m;
  for (const l of listeners) l();
}

/** One-click full-resolution action (`08` §B.2.3 gate 4). */
export function requestProxyFullResolution(): void {
  if (!lastView.engaged) return;
  forceFullResolution = true;
  for (const l of listeners) l();
}

export function clearProxyFullResolution(): void {
  if (!forceFullResolution) return;
  forceFullResolution = false;
  for (const l of listeners) l();
}

export function subscribeProxySession(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test helper — reset module state. */
export function resetProxySessionForTests(): void {
  budgetBytes = 1024 * 1024 * 1024;
  pinnedBytes = 0;
  threshold = DEFAULT_PROXY_VIEW_THRESHOLD;
  forceFullResolution = false;
  mode = 'full';
  lastView = evaluateProxyView(0, budgetBytes, threshold);
  listeners.clear();
}
