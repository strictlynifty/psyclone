/**
 * Patterns library panel — **P3-30** define/list/fill chrome.
 * Pixel tiles stay in patternStore module (Rule 2).
 */

import { useCallback, useState, type ReactNode } from 'react';

import { asCommandId, runCommand, useSessionStore } from '@psyclone/ui-state';

import { t } from '../../i18n/index.js';
import {
  getPatternPixels,
  hasPatternPixels,
  listPatterns,
  setLastPatternId,
  type PatternEntry,
} from '../../patterns/patternStore.js';

export function PatternsPanel(): ReactNode {
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);
  void tick;
  const patterns = listPatterns();

  return (
    <div className="psy-patterns-panel" data-testid="patterns-panel">
      <h3 className="psy-panel-heading">{t('patterns.heading')}</h3>
      <p className="psy-panel-hint">{t('patterns.hint')}</p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
        <button
          type="button"
          className="psy-layer-blend"
          data-testid="patterns-define"
          onClick={() => {
            void runCommand(asCommandId('edit.definePattern'));
            // Re-render after define (command is async).
            globalThis.setTimeout(refresh, 200);
          }}
        >
          {t('patterns.define')}
        </button>
        <button
          type="button"
          className="psy-layer-blend"
          data-testid="patterns-fill"
          onClick={() => {
            void runCommand(asCommandId('edit.fillPattern'));
          }}
        >
          {t('patterns.fillLast')}
        </button>
        <button
          type="button"
          className="psy-layer-blend"
          data-testid="patterns-refresh"
          onClick={refresh}
        >
          {t('hist.refresh')}
        </button>
      </div>
      <ul
        data-testid="patterns-list"
        style={{ listStyle: 'none', margin: 0, padding: 0 }}
      >
        {patterns.length === 0 ? (
          <li className="psy-panel-hint">{t('patterns.empty')}</li>
        ) : (
          patterns.map((p: PatternEntry) => {
            const hasPx = hasPatternPixels(p.id);
            const thumb = hasPx ? getPatternPixels(p.id) : null;
            return (
              <li
                key={p.id}
                data-testid={`pattern-row-${p.id}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '4px 0',
                  borderBottom: '1px solid var(--psy-border, #333)',
                }}
              >
                <PatternThumb
                  width={p.width}
                  height={p.height}
                  rgba={thumb}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12 }}>{p.name}</div>
                  <div className="psy-panel-hint" style={{ margin: 0 }}>
                    {p.width}×{p.height}
                    {hasPx ? ' · tile' : ' · structure only'}
                  </div>
                </div>
                <button
                  type="button"
                  className="psy-layer-blend"
                  disabled={!hasPx}
                  title={
                    hasPx
                      ? 'Fill active layer with this pattern'
                      : 'No pixel tile'
                  }
                  onClick={() => {
                    setLastPatternId(p.id);
                    void runCommand(asCommandId('edit.fillPattern'));
                    useSessionStore
                      .getState()
                      .setStatusMessage(`Fill pattern “${p.name}”`);
                  }}
                >
                  Fill
                </button>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}

function PatternThumb({
  width,
  height,
  rgba,
}: {
  width: number;
  height: number;
  rgba: Uint8ClampedArray | null;
}): ReactNode {
  const size = 28;
  if (!rgba || width < 1 || height < 1) {
    return (
      <div
        style={{
          width: size,
          height: size,
          background: 'var(--psy-bg-control, #333)',
          border: '1px solid var(--psy-border, #555)',
        }}
      />
    );
  }
  // Imperative canvas thumb — not React state of pixels, just paint once.
  return (
    <canvas
      width={size}
      height={size}
      ref={(c) => {
        if (!c) return;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        try {
          const img = ctx.createImageData(width, height);
          img.data.set(rgba.subarray(0, width * height * 4));
          const off = document.createElement('canvas');
          off.width = width;
          off.height = height;
          const octx = off.getContext('2d');
          if (!octx) return;
          octx.putImageData(img, 0, 0);
          ctx.imageSmoothingEnabled = false;
          ctx.clearRect(0, 0, size, size);
          // Checker
          ctx.fillStyle = '#444';
          ctx.fillRect(0, 0, size, size);
          ctx.fillStyle = '#666';
          for (let y = 0; y < size; y += 4) {
            for (let x = 0; x < size; x += 4) {
              if (((x + y) / 4) % 2 === 0) ctx.fillRect(x, y, 4, 4);
            }
          }
          ctx.drawImage(off, 0, 0, size, size);
        } catch {
          /* thumb optional */
        }
      }}
      style={{
        width: size,
        height: size,
        border: '1px solid var(--psy-border, #555)',
      }}
    />
  );
}
