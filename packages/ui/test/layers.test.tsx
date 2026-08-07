import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { resetSessionStore } from '@psyclone/ui-state';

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
});