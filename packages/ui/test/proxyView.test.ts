/**
 * P5-08 Proxy View — pure evaluate + session + badge (Rule 2 numbers only).
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  DEFAULT_PROXY_VIEW_THRESHOLD,
  estimatePinnedAtZoom,
  evaluateProxyView,
  fullResolutionActionLabel,
  proxyModeIsProxy,
  proxyModeScale,
  proxyViewBadgeText,
  suggestProxyMode,
} from '../src/services/proxyView.js';
import {
  clearProxyFullResolution,
  getProxySession,
  proxyPresentReduced,
  requestProxyFullResolution,
  resetProxySessionForTests,
  setProxyBudgetBytes,
  setProxyMode,
  setProxyPinnedBytes,
  setProxyThreshold,
} from '../src/services/proxySession.js';
import { ProxyViewBadge } from '../src/viewport/ProxyViewBadge.js';

describe('evaluateProxyView (matches composite/proxy.rs)', () => {
  it('engages above threshold 0.8', () => {
    const s = evaluateProxyView(900, 1000, 0.8);
    expect(s.engaged).toBe(true);
    expect(s.pressure).toBeCloseTo(0.9, 5);
    expect(s.threshold).toBeCloseTo(0.8, 5);
  });

  it('does not engage at or below threshold', () => {
    expect(evaluateProxyView(700, 1000, 0.8).engaged).toBe(false);
    expect(evaluateProxyView(800, 1000, 0.8).engaged).toBe(false);
  });

  it('budget zero → full pressure engaged', () => {
    const s = evaluateProxyView(0, 0, 0.8);
    expect(s.pressure).toBe(1);
    expect(s.engaged).toBe(true);
  });

  it('clamps threshold to 0.05..0.99', () => {
    expect(evaluateProxyView(100, 1000, 0).threshold).toBeCloseTo(0.05, 5);
    expect(evaluateProxyView(100, 1000, 2).threshold).toBeCloseTo(0.99, 5);
  });

  it('default threshold matches OQ-08-06', () => {
    expect(DEFAULT_PROXY_VIEW_THRESHOLD).toBe(0.8);
  });
});

describe('suggestProxyMode', () => {
  it('scales like Rust', () => {
    expect(suggestProxyMode(100, 1000)).toBe('full');
    expect(suggestProxyMode(2000, 1000)).toBe('half');
    expect(suggestProxyMode(10_000, 1000)).toBe('quarter');
    expect(suggestProxyMode(1, 0)).toBe('quarter');
  });

  it('scale factors', () => {
    expect(proxyModeScale('half')).toBe(0.5);
    expect(proxyModeIsProxy('quarter')).toBe(true);
    expect(proxyModeIsProxy('full')).toBe(false);
  });
});

describe('estimatePinnedAtZoom', () => {
  it('grows with layer count and shrinks with zoom-out', () => {
    const full = estimatePinnedAtZoom({
      docW: 1000,
      docH: 1000,
      zoom: 1,
      layerCount: 2,
    });
    const half = estimatePinnedAtZoom({
      docW: 1000,
      docH: 1000,
      zoom: 0.5,
      layerCount: 2,
    });
    const oneLayer = estimatePinnedAtZoom({
      docW: 1000,
      docH: 1000,
      zoom: 1,
      layerCount: 1,
    });
    expect(full).toBe(1000 * 1000 * 4 * 2);
    expect(half).toBe(Math.floor(1000 * 1000 * 0.25 * 4 * 2));
    expect(oneLayer).toBe(full / 2);
  });
});

describe('proxySession', () => {
  beforeEach(() => {
    resetProxySessionForTests();
  });

  it('engages and prefers reduced present until full-res override', () => {
    setProxyBudgetBytes(1000);
    setProxyPinnedBytes(900);
    const snap = getProxySession();
    expect(snap.view.engaged).toBe(true);
    expect(proxyPresentReduced()).toBe(true);

    requestProxyFullResolution();
    expect(getProxySession().forceFullResolution).toBe(true);
    expect(proxyPresentReduced()).toBe(false);

    clearProxyFullResolution();
    expect(proxyPresentReduced()).toBe(true);
  });

  it('clears force when pressure drops', () => {
    setProxyBudgetBytes(1000);
    setProxyPinnedBytes(900);
    requestProxyFullResolution();
    expect(getProxySession().forceFullResolution).toBe(true);
    setProxyPinnedBytes(100);
    expect(getProxySession().view.engaged).toBe(false);
    expect(getProxySession().forceFullResolution).toBe(false);
  });

  it('ignores full-res request when not engaged', () => {
    setProxyBudgetBytes(1000);
    setProxyPinnedBytes(100);
    requestProxyFullResolution();
    expect(getProxySession().forceFullResolution).toBe(false);
  });

  it('records document Proxy Mode', () => {
    setProxyMode('half');
    expect(getProxySession().mode).toBe('half');
  });

  it('setProxyThreshold affects engagement', () => {
    setProxyBudgetBytes(1000);
    setProxyPinnedBytes(500);
    setProxyThreshold(0.4);
    expect(getProxySession().view.engaged).toBe(true);
    setProxyThreshold(0.8);
    expect(getProxySession().view.engaged).toBe(false);
  });
});

describe('ProxyViewBadge', () => {
  it('renders nothing when idle', () => {
    const html = renderToStaticMarkup(
      createElement(ProxyViewBadge, {
        view: { engaged: false, pressure: 0.1, threshold: 0.8 },
        forceFullResolution: false,
        onRequestFullResolution: () => undefined,
      }),
    );
    expect(html).toBe('');
  });

  it('renders non-dismissable badge + full-res action when engaged', () => {
    const html = renderToStaticMarkup(
      createElement(ProxyViewBadge, {
        view: { engaged: true, pressure: 0.95, threshold: 0.8 },
        forceFullResolution: false,
        onRequestFullResolution: () => undefined,
      }),
    );
    expect(html).toContain('proxy-view-badge');
    expect(html).toContain(proxyViewBadgeText());
    expect(html).toContain(fullResolutionActionLabel());
    expect(html).toContain('proxy-view-full-res');
    // No dismiss/close control — non-dismissable.
    expect(html).not.toMatch(/close|dismiss|×/i);
  });

  it('hides action button when force full is active', () => {
    const html = renderToStaticMarkup(
      createElement(ProxyViewBadge, {
        view: { engaged: true, pressure: 0.95, threshold: 0.8 },
        forceFullResolution: true,
        onRequestFullResolution: () => undefined,
      }),
    );
    expect(html).toContain('full-resolution override');
    expect(html).toContain('proxy-view-full-res-active');
    expect(html).not.toContain('proxy-view-full-res"');
  });
});
