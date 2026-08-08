/**
 * Paragraph panel depth — P3-18.
 */
import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { useState } from 'react';

import {
  DEFAULT_PARAGRAPH,
  ParagraphPanel,
  type ParagraphStyleVM,
} from '../src/panels/type/ParagraphPanel.js';

function Harness() {
  const [v, setV] = useState<ParagraphStyleVM>(DEFAULT_PARAGRAPH);
  return <ParagraphPanel value={v} onChange={setV} />;
}

describe('ParagraphPanel P3-18', () => {
  it('exposes space before/after and hyphenate', () => {
    render(<Harness />);
    expect(screen.getByTestId('paragraph-panel')).toBeTruthy();
    fireEvent.change(screen.getByTestId('para-space-before'), {
      target: { value: '8' },
    });
    fireEvent.change(screen.getByTestId('para-space-after'), {
      target: { value: '12' },
    });
    fireEvent.click(screen.getByTestId('para-hyphenate'));
    expect((screen.getByTestId('para-space-before') as HTMLInputElement).value).toBe(
      '8',
    );
    expect((screen.getByTestId('para-space-after') as HTMLInputElement).value).toBe(
      '12',
    );
    expect((screen.getByTestId('para-hyphenate') as HTMLInputElement).checked).toBe(
      true,
    );
  });

  it('exposes left/right indent', () => {
    render(<Harness />);
    fireEvent.change(screen.getByTestId('para-left-indent'), {
      target: { value: '16' },
    });
    fireEvent.change(screen.getByTestId('para-right-indent'), {
      target: { value: '24' },
    });
    expect((screen.getByTestId('para-left-indent') as HTMLInputElement).value).toBe(
      '16',
    );
    expect((screen.getByTestId('para-right-indent') as HTMLInputElement).value).toBe(
      '24',
    );
  });
});
