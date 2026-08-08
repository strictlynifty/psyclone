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
});
