/**
 * Smart Filters panel — **P3-10**, `01` §2.5.
 *
 * Toggle / reorder / remove filter entries; shared mask from selection.
 * No pixels in React — rebuilds via paint-host ReevalSmartFilters.
 */

import type { ReactNode } from 'react';

import {
  selectDocument,
  useSessionStore,
  type MirrorSmartFilter,
} from '@psyclone/ui-state';

import { t } from '../../i18n/index.js';

import {
  coreClearSmartFilterMask,
  coreFlattenToCanvas,
  coreReevalSmartFilters,
  coreSetSmartFilterMaskFromSelection,
  isCorePaintAvailable,
} from '../../viewport/corePaint.js';
import {
  reorderSmartFilter,
  setSmartFilterEnabled,
  setSmartFilterParam,
} from '../../layers/smartFilters.js';

function present(): void {
  const d = useSessionStore.getState().document;
  const canvas = document.querySelector<HTMLCanvasElement>(
    '[data-testid="document-canvas"]',
  );
  if (!canvas) return;
  const v = useSessionStore.getState().view;
  void coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY);
}

async function reevalStack(
  layerId: string,
  stack: readonly MirrorSmartFilter[],
): Promise<boolean> {
  const enabled = stack.filter((f) => f.enabled);
  return coreReevalSmartFilters(
    layerId,
    enabled.map((f) => ({ filter: f.filterType, param: f.param })),
  );
}

export function SmartFiltersPanel(): ReactNode {
  const doc = useSessionStore(selectDocument);
  const selection = useSessionStore((s) => s.selection);
  const setDocument = useSessionStore((s) => s.setDocument);
  const setStatusMessage = useSessionStore((s) => s.setStatusMessage);
  const id = doc.activeLayerId;
  const layer = id ? doc.layers[id] : null;
  const isSo = layer?.kind === 'smartObject';
  const stack = layer?.smartFilters ?? [];
  const hasMask = !!layer?.smartFilterMask;

  if (!id || !layer || !isSo) {
    return (
      <div className="psy-smart-filters" data-testid="smart-filters-panel">
        <p className="psy-panel-hint">
          Select a smart object layer. Convert via Layer ▸ Convert to Smart Object,
          then apply filters — they re-evaluate from the retained source.
        </p>
      </div>
    );
  }

  const updateStack = async (next: MirrorSmartFilter[]): Promise<void> => {
    if (!isCorePaintAvailable()) {
      setDocument({
        ...doc,
        layers: {
          ...doc.layers,
          [id]: { ...layer, smartFilters: next },
        },
        revision: doc.revision + 1,
        dirty: true,
      });
      return;
    }
    const ok = await reevalStack(id, next);
    const cur = useSessionStore.getState().document;
    const L = cur.layers[id] ?? layer;
    setDocument({
      ...cur,
      layers: {
        ...cur.layers,
        [id]: { ...L, smartFilters: next },
      },
      revision: cur.revision + 1,
      dirty: true,
    });
    present();
    setStatusMessage(
      ok
        ? `Smart filters · ${next.filter((f) => f.enabled).length}/${next.length} enabled`
        : 'Smart filter re-eval failed',
    );
  };

  return (
    <div className="psy-smart-filters" data-testid="smart-filters-panel">
      <p className="psy-panel-hint">
        ▣ {layer.name}
        {hasMask ? ' · mask on' : ''}
      </p>
      <div className="psy-sf-mask-row" style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
        <button
          type="button"
          className="psy-btn"
          data-testid="sf-mask-from-sel"
          disabled={!selection || !isCorePaintAvailable()}
          onClick={() => {
            void (async () => {
              const ok = await coreSetSmartFilterMaskFromSelection(id);
              if (ok) {
                const cur = useSessionStore.getState().document;
                const L = cur.layers[id];
                if (L) {
                  setDocument({
                    ...cur,
                    layers: {
                      ...cur.layers,
                      [id]: { ...L, smartFilterMask: true },
                    },
                    revision: cur.revision + 1,
                    dirty: true,
                  });
                }
                await reevalStack(id, stack);
                present();
                setStatusMessage('Smart filter mask set from selection');
              } else {
                setStatusMessage('Mask failed — need selection + SO source');
              }
            })();
          }}
        >
          Mask from selection
        </button>
        <button
          type="button"
          className="psy-btn"
          data-testid="sf-mask-clear"
          disabled={!hasMask || !isCorePaintAvailable()}
          onClick={() => {
            void (async () => {
              await coreClearSmartFilterMask(id);
              const cur = useSessionStore.getState().document;
              const L = cur.layers[id];
              if (L) {
                setDocument({
                  ...cur,
                  layers: {
                    ...cur.layers,
                    [id]: { ...L, smartFilterMask: false },
                  },
                  revision: cur.revision + 1,
                  dirty: true,
                });
              }
              await reevalStack(id, stack);
              present();
              setStatusMessage('Smart filter mask cleared');
            })();
          }}
        >
          Clear mask
        </button>
      </div>
      {stack.length === 0 ? (
        <p className="psy-panel-hint">No smart filters yet — use Filter menu.</p>
      ) : (
        <ul className="psy-sf-list" role="listbox" aria-label={t('a11y.smartFiltersList')}>
          {stack.map((f, i) => (
            <li
              key={f.id}
              className="psy-sf-row"
              data-testid={`sf-row-${f.id}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                opacity: f.enabled ? 1 : 0.45,
                padding: '4px 0',
              }}
            >
              <button
                type="button"
                className="psy-layer-vis"
                aria-label={f.enabled ? 'Disable filter' : 'Enable filter'}
                data-testid={`sf-toggle-${f.id}`}
                onClick={() => {
                  void updateStack(setSmartFilterEnabled(stack, f.id, !f.enabled));
                }}
              >
                {f.enabled ? '●' : '○'}
              </button>
              <span className="psy-sf-name" style={{ flex: 1, fontSize: 12 }}>
                {f.filterType}
                <span style={{ opacity: 0.6 }}> · {f.param}</span>
              </span>
              <button
                type="button"
                className="psy-btn"
                title="Edit parameter"
                data-testid={`sf-param-${f.id}`}
                onClick={() => {
                  void import('../../tools/type/selectAmount.js').then(
                    ({ promptSelectAmount }) => {
                      const n = promptSelectAmount(
                        `${f.filterType} param`,
                        f.param,
                        { min: 0, max: 256, integer: false },
                      );
                      if (n == null) return;
                      void updateStack(setSmartFilterParam(stack, f.id, n));
                    },
                  );
                }}
              >
                ⋯
              </button>
              <button
                type="button"
                className="psy-btn"
                title="Move up"
                disabled={i === 0}
                onClick={() => {
                  void updateStack(reorderSmartFilter(stack, i, i - 1));
                }}
              >
                ↑
              </button>
              <button
                type="button"
                className="psy-btn"
                title="Move down"
                disabled={i >= stack.length - 1}
                onClick={() => {
                  void updateStack(reorderSmartFilter(stack, i, i + 1));
                }}
              >
                ↓
              </button>
              <button
                type="button"
                className="psy-btn"
                title="Remove"
                data-testid={`sf-remove-${f.id}`}
                onClick={() => {
                  void updateStack(stack.filter((x) => x.id !== f.id));
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
