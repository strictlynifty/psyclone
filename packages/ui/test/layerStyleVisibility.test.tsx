/**
 * Per-effect visibility — P3-07.
 */
import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { LayerStyleDialog } from '../src/panels/style/LayerStyleDialog.js';

describe('LayerStyleDialog effect visibility P3-07', () => {
  it('renders per-effect visibility checkboxes for all tabs', () => {
    render(
      <LayerStyleDialog open onClose={() => {}} onApply={() => {}} onCommand={() => {}} />,
    );
    expect(screen.getByTestId('style-vis-dropShadow')).toBeTruthy();
    expect(screen.getByTestId('style-vis-bevelEmboss')).toBeTruthy();
    expect(screen.getByTestId('global-light-panel')).toBeTruthy();
  });

  it('emits SetEffectVisibility when unchecking an effect', () => {
    const cmds: { type: string; payload: unknown }[] = [];
    render(
      <LayerStyleDialog
        open
        onClose={() => {}}
        onApply={() => {}}
        onCommand={(c) => cmds.push(c)}
      />,
    );
    fireEvent.click(screen.getByTestId('style-vis-outerGlow'));
    expect(cmds.some((c) => c.type === 'SetEffectVisibility')).toBe(true);
  });
});
