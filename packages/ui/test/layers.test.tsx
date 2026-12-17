import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { resetSessionStore, useSessionStore } from '@psyclone/ui-state';

import { LayersPanel } from '../src/panels/layers/LayersPanel.js';

beforeEach(() => {
  resetSessionStore();
});

describe('LayersPanel P2-02', () => {
  it('renders demo layers', () => {
    render(<LayersPanel />);
    expect(screen.getByTestId('layers-panel')).toBeTruthy();
    expect(screen.getByText('Sky')).toBeTruthy();
    expect(screen.getByText('Background')).toBeTruthy();
  });

  it('selects a layer on click', () => {
    render(<LayersPanel />);
    fireEvent.click(screen.getByTestId('layer-row-L-bg'));
    expect(screen.getByTestId('layer-row-L-bg').getAttribute('data-active')).toBe('1');
  });

  it('shows mask density/feather sliders when active layer has mask', () => {
    useSessionStore.getState().setLayerMaskMeta('L-bg', {
      hasLayerMask: true,
      maskDensity: 200,
      maskFeather: 2,
    });
    useSessionStore.getState().setActiveLayer('L-bg');
    render(<LayersPanel />);
    expect(screen.getByTestId('layer-mask-chip-L-bg')).toBeTruthy();
    expect(screen.getByTestId('layer-mask-params-L-bg')).toBeTruthy();
    expect(screen.getByTestId('layer-mask-density-L-bg')).toBeTruthy();
    expect(screen.getByTestId('layer-mask-feather-L-bg')).toBeTruthy();
    fireEvent.change(screen.getByTestId('layer-mask-density-L-bg'), {
      target: { value: '50' },
    });
    const L = useSessionStore.getState().document.layers['L-bg'];
    expect(L?.maskDensity).toBe(128);
  });
});
