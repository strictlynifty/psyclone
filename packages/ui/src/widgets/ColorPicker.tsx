/**
 * Colour picker — **P2-26**, `01` §6.
 */

import { useState, type ReactNode } from 'react';

import { t } from '../i18n/index.js';

export interface ColorPickerProps {
  readonly value?: string;
  readonly onChange?: (hex: string) => void;
}

export function ColorPicker(props: ColorPickerProps): ReactNode {
  const [hex, setHex] = useState(props.value ?? '#ff0000');
  return (
    <div className="psy-color-picker" data-testid="color-picker">
      <input
        type="color"
        value={hex}
        aria-label={t('a11y.fgColor')}
        onChange={(e) => {
          setHex(e.target.value);
          props.onChange?.(e.target.value);
        }}
      />
      <input
        type="text"
        value={hex}
        aria-label={t('a11y.hex')}
        onChange={(e) => {
          const v = e.target.value;
          setHex(v);
          if (/^#[0-9a-fA-F]{6}$/.test(v)) props.onChange?.(v);
        }}
        style={{ width: 80, marginLeft: 8 }}
      />
    </div>
  );
}

/** Sample size options for eyedropper. */
export const SAMPLE_SIZES = [1, 3, 5, 11, 31, 51, 101] as const;
export type SampleSize = (typeof SAMPLE_SIZES)[number];

export type EyedropperScope = 'active' | 'all' | 'currentAndBelow';
