/**
 * Soft proof + gamut warning session — **P6-19**, mirrors `color/proof.rs`.
 * Numbers/flags only (Rule 2). Display ICC availability is host-reported.
 */

export interface ProofSettings {
  readonly enabled: boolean;
  readonly simulatePaperWhite: boolean;
  readonly gamutWarning: boolean;
  readonly proofProfileName: string;
}

const DEFAULT: ProofSettings = {
  enabled: false,
  simulatePaperWhite: false,
  gamutWarning: false,
  proofProfileName: 'sRGB',
};

let settings: ProofSettings = { ...DEFAULT };
/** Host probe: true when real display ICC bytes were read (desktop napi). */
let displayProfileAvailable = false;
let displayProfileNote =
  'Display profile unavailable — soft proof uses sRGB assumptions and may not match your calibrated screen.';
let displayIccByteLen = 0;

type Listener = () => void;
const listeners = new Set<Listener>();

function notify(): void {
  for (const l of listeners) l();
}

export function getProofSettings(): ProofSettings {
  return settings;
}

export function setProofSettings(patch: Partial<ProofSettings>): ProofSettings {
  settings = { ...settings, ...patch };
  notify();
  return settings;
}

export function toggleProofColors(): ProofSettings {
  return setProofSettings({ enabled: !settings.enabled });
}

export function toggleGamutWarning(): ProofSettings {
  return setProofSettings({ gamutWarning: !settings.gamutWarning });
}

export function toggleSimulatePaperWhite(): ProofSettings {
  return setProofSettings({ simulatePaperWhite: !settings.simulatePaperWhite });
}

export function softProofNote(): string {
  if (displayProfileAvailable) {
    return `Soft proofing against ${settings.proofProfileName} (display ICC ${displayIccByteLen} bytes available).`;
  }
  return displayProfileNote;
}

export function isDisplayProfileAvailable(): boolean {
  return displayProfileAvailable;
}

export function getDisplayIccByteLen(): number {
  return displayIccByteLen;
}

/** Host reports probe result (Electron napi or web honest default). */
export function setDisplayProfileProbe(args: {
  readonly available: boolean;
  readonly note: string;
  readonly byteLen?: number;
}): void {
  displayProfileAvailable = args.available;
  displayProfileNote = args.note;
  displayIccByteLen = args.byteLen ?? 0;
  notify();
}

/**
 * Web/host fallback probe without native ICC (browser cannot read display ICC).
 * R4: never claim calibrated soft-proof on Chromium alone.
 */
export function probeDisplayProfileWeb(): void {
  setDisplayProfileProbe({
    available: false,
    note: 'Display profile unavailable in browser — Chromium approximates ICC parametrically (R4). Soft proof uses sRGB assumptions.',
    byteLen: 0,
  });
}

export function subscribeProof(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Prefer reduced paper simulation when soft proof + paper white on. */
export function proofPresentActive(): boolean {
  return settings.enabled;
}

export function proofGamutWarningActive(): boolean {
  return settings.enabled && settings.gamutWarning;
}

export function proofPaperWhiteActive(): boolean {
  return settings.enabled && settings.simulatePaperWhite;
}

export function resetProofSessionForTests(): void {
  settings = { ...DEFAULT };
  displayProfileAvailable = false;
  displayProfileNote =
    'Display profile unavailable — soft proof uses sRGB assumptions and may not match your calibrated screen.';
  displayIccByteLen = 0;
  listeners.clear();
}
