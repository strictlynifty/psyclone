/**
 * Select menu commands — **P2-17**, `01` §3.
 */

import { asCommandId, registerCommand } from '@psyclone/ui-state';

export type SelectionCommandHandler = {
  selectAll: () => void;
  deselect: () => void;
  reselect: () => void;
  inverse: () => void;
  expand: (px: number) => void;
  contract: (px: number) => void;
  feather: (px: number) => void;
  /** P3-21 — contiguous colour grow (≠ morph Expand). */
  grow: (fuzz: number) => void;
  /** P3-21 — morphological border ring. */
  border: (px: number) => void;
  /** P3-21 — majority-filter smooth (≠ Feather). */
  smooth: (px: number) => void;
  loadLayerTransparency: () => void;
  /** P3-21 — Colour Range from current FG colour (+ extra samples). */
  colourRangeFromFg: () => void;
  /** P3-21 — Colour Range hue/tonal/skin preset (`06` §3.8). */
  colourRangePreset: (preset: string) => void;
  /** Push current FG into multi-sample list. */
  colourRangeAddFgSample: () => void;
  colourRangeClearSamples: () => void;
  colourRangeToggleInvert: () => void;
  colourRangeToggleLocalized: () => void;
  /** P3-21 — expand selection by colour similarity on composite. */
  similar: (fuzz: number) => void;
};

export function registerSelectCommands(h: SelectionCommandHandler): void {
  const promptPx = (
    label: string,
    def: number,
    run: (n: number) => void,
    integer = true,
  ): void => {
    void import('../../tools/type/selectAmount.js').then(({ promptSelectAmount }) => {
      const n = promptSelectAmount(label, def, {
        min: 0,
        max: 500,
        integer,
      });
      if (n == null) return;
      run(n);
    });
  };

  const defs: Array<{
    id: string;
    label: string;
    accel: string | null;
    run: () => void;
  }> = [
    { id: 'select.all', label: 'Select All', accel: 'CmdOrCtrl+A', run: h.selectAll },
    { id: 'select.deselect', label: 'Deselect', accel: 'CmdOrCtrl+D', run: h.deselect },
    { id: 'select.reselect', label: 'Reselect', accel: 'CmdOrCtrl+Shift+D', run: h.reselect },
    { id: 'select.inverse', label: 'Inverse', accel: 'CmdOrCtrl+Shift+I', run: h.inverse },
    {
      id: 'select.expand',
      label: 'Expand…',
      accel: null,
      run: () => promptPx('Expand by', 1, (n) => h.expand(n)),
    },
    {
      id: 'select.atCanvasBounds',
      label: 'Apply Expand/Contract at Canvas Bounds',
      accel: null,
      run: () => {
        void import('../../viewport/selectionModify.js').then(
          async ({ getAtCanvasBounds, setAtCanvasBounds }) => {
            const next = !getAtCanvasBounds();
            setAtCanvasBounds(next);
            const { useSessionStore } = await import('@psyclone/ui-state');
            useSessionStore
              .getState()
              .setStatusMessage(
                next
                  ? 'Expand/Contract: Apply at canvas bounds ON'
                  : 'Expand/Contract: Apply at canvas bounds OFF (open)',
              );
          },
        );
      },
    },
    /**
     * Grow — contiguous colour from selected seeds (`06` §3.10), ≠ Expand.
     * Default fuzziness 32 (wand-class).
     */
    {
      id: 'select.grow',
      label: 'Grow',
      accel: null,
      run: () => promptPx('Grow fuzziness', 32, (n) => h.grow(n), true),
    },
    {
      id: 'select.contract',
      label: 'Contract…',
      accel: null,
      run: () => promptPx('Contract by', 1, (n) => h.contract(n)),
    },
    {
      id: 'select.feather',
      label: 'Feather…',
      accel: 'Shift+F6',
      run: () => promptPx('Feather radius', 2, (n) => h.feather(n)),
    },
    {
      id: 'select.border',
      label: 'Border…',
      accel: null,
      run: () => promptPx('Border width', 2, (n) => h.border(n)),
    },
    {
      id: 'select.smooth',
      label: 'Smooth…',
      accel: null,
      run: () => promptPx('Smooth radius', 2, (n) => h.smooth(n)),
    },
    {
      id: 'select.colourRange',
      label: 'Color Range…',
      accel: null,
      run: h.colourRangeFromFg,
    },
    {
      id: 'select.colourRangeAddSample',
      label: 'Color Range ▸ Add FG Sample',
      accel: null,
      run: h.colourRangeAddFgSample,
    },
    {
      id: 'select.colourRangeClearSamples',
      label: 'Color Range ▸ Clear Samples',
      accel: null,
      run: h.colourRangeClearSamples,
    },
    {
      id: 'select.colourRangeInvert',
      label: 'Color Range ▸ Toggle Invert',
      accel: null,
      run: h.colourRangeToggleInvert,
    },
    {
      id: 'select.colourRangeLocalized',
      label: 'Color Range ▸ Toggle Localized Clusters',
      accel: null,
      run: h.colourRangeToggleLocalized,
    },
    {
      id: 'select.similar',
      label: 'Similar…',
      accel: null,
      run: () => promptPx('Similar fuzziness', 32, (n) => h.similar(n), true),
    },
    {
      id: 'select.loadTransparency',
      label: 'Load Layer Transparency',
      accel: null,
      run: h.loadLayerTransparency,
    },
    {
      id: 'select.transformSelection',
      label: 'Transform Selection',
      accel: null,
      run: () => {
        void import('../../viewport/useTransformSelection.js').then(
          ({ beginTransformSelectionSession }) => {
            void beginTransformSelectionSession();
          },
        );
      },
    },
  ];
  for (const d of defs) {
    try {
      registerCommand({
        id: asCommandId(d.id),
        label: d.label,
        menuPath: ['Select'],
        accelerator: d.accel,
        isEnabled: () => true,
        run: d.run,
      });
    } catch {
      /* duplicate in tests */
    }
  }

  // Colour Range presets (`06` §3.8) — Select ▸ Color Range Preset ▸ …
  void import('../../color/colourRangePresets.js').then(({ COLOUR_RANGE_PRESETS }) => {
    for (const p of COLOUR_RANGE_PRESETS) {
      try {
        registerCommand({
          id: asCommandId(`select.colourRange.${p.key}`),
          label: p.label,
          menuPath: ['Select', 'Color Range Preset'],
          accelerator: null,
          isEnabled: () => true,
          run: () => h.colourRangePreset(p.key),
        });
      } catch {
        /* duplicate in tests */
      }
    }
  });
}