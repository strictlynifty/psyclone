/**
 * Colour settings panel — **P4-21**.
 */

import type { ReactNode } from 'react';

import { t } from '../../i18n/index.js';

export type WorkingSpace = 'srgb' | 'displayP3' | 'adobeRgb';
export type ProfilePolicy = 'preserve' | 'convertToWorking' | 'off';
export type Intent = 'perceptual' | 'relative' | 'saturation' | 'absolute';

export interface ColourSettingsVM {
  workingRgb: WorkingSpace;
  policy: ProfilePolicy;
  intent: Intent;
  blackPointCompensation: boolean;
  proofDisplayP3: boolean;
}

export const DEFAULT_COLOUR_SETTINGS: ColourSettingsVM = {
  workingRgb: 'srgb',
  policy: 'preserve',
  intent: 'relative',
  blackPointCompensation: true,
  proofDisplayP3: false,
};

export interface ColourSettingsPanelProps {
  value: ColourSettingsVM;
  onChange: (v: ColourSettingsVM) => void;
}

export function ColourSettingsPanel({ value, onChange }: ColourSettingsPanelProps): ReactNode {
  return (
    <div data-testid="colour-settings">
      <label>
        {t('colour.workingRgb')}
        <select
          value={value.workingRgb}
          onChange={(e) =>
            onChange({ ...value, workingRgb: e.target.value as WorkingSpace })
          }
        >
          <option value="srgb">sRGB</option>
          <option value="displayP3">Display P3</option>
          <option value="adobeRgb">Adobe RGB</option>
        </select>
      </label>
      <label>
        {t('colour.profilePolicy')}
        <select
          value={value.policy}
          onChange={(e) =>
            onChange({ ...value, policy: e.target.value as ProfilePolicy })
          }
        >
          <option value="preserve">{t('colour.preserve')}</option>
          <option value="convertToWorking">{t('colour.convertWorking')}</option>
          <option value="off">{t('colour.off')}</option>
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.blackPointCompensation}
          onChange={(e) =>
            onChange({ ...value, blackPointCompensation: e.target.checked })
          }
        />
        {t('colour.bpc')}
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.proofDisplayP3}
          onChange={(e) => onChange({ ...value, proofDisplayP3: e.target.checked })}
        />
        {t('colour.proofP3')}
      </label>
    </div>
  );
}