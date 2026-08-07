/**
 * Colour settings panel — **P4-21**.
 */

import type { ReactNode } from 'react';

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
        Working RGB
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
        Profile policy
        <select
          value={value.policy}
          onChange={(e) =>
            onChange({ ...value, policy: e.target.value as ProfilePolicy })
          }
        >
          <option value="preserve">Preserve</option>
          <option value="convertToWorking">Convert to working</option>
          <option value="off">Off</option>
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
        Black point compensation
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.proofDisplayP3}
          onChange={(e) => onChange({ ...value, proofDisplayP3: e.target.checked })}
        />
        Soft-proof Display P3
      </label>
    </div>
  );
}