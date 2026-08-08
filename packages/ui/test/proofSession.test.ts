/**
 * P6-19 soft proof session + P5-11 display probe honesty.
 */
import { describe, expect, it, beforeEach } from 'vitest';

import {
  getProofSettings,
  isDisplayProfileAvailable,
  probeDisplayProfileWeb,
  resetProofSessionForTests,
  setDisplayProfileProbe,
  softProofNote,
  toggleGamutWarning,
  toggleProofColors,
  toggleSimulatePaperWhite,
  proofGamutWarningActive,
  proofPaperWhiteActive,
  proofPresentActive,
} from '../src/color/proofSession.js';

describe('proofSession', () => {
  beforeEach(() => {
    resetProofSessionForTests();
  });

  it('web probe is honest (never claims calibrated ICC)', () => {
    probeDisplayProfileWeb();
    expect(isDisplayProfileAvailable()).toBe(false);
    expect(softProofNote().toLowerCase()).toContain('unavailable');
  });

  it('host can inject real ICC availability', () => {
    setDisplayProfileProbe({
      available: true,
      note: 'windows-icm',
      byteLen: 3144,
    });
    expect(isDisplayProfileAvailable()).toBe(true);
    expect(softProofNote()).toContain('3144');
  });

  it('toggles proof, paper, gamut', () => {
    expect(proofPresentActive()).toBe(false);
    toggleProofColors();
    expect(getProofSettings().enabled).toBe(true);
    expect(proofPresentActive()).toBe(true);
    toggleSimulatePaperWhite();
    expect(proofPaperWhiteActive()).toBe(true);
    toggleGamutWarning();
    expect(proofGamutWarningActive()).toBe(true);
  });
});
