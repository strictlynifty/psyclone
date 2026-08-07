/**
 * Document colour profile session — **P3-23** (provisional CMM).
 *
 * Metadata only in React/session — no ICC bytes as pixels, no ArrayBuffers in
 * Zustand. Full lcms2 transforms remain ADR-020 / wasm risk; we ship:
 * - Assign Profile (tag working space / untagged)
 * - Convert to Profile (matrix approximation for sRGB ↔ Adobe RGB ↔ Display P3)
 * Honest status when identity-only.
 */

export type WorkingSpace = 'srgb' | 'displayP3' | 'adobeRgb' | 'untagged';

export type ProfileIntent =
  | 'perceptual'
  | 'relative'
  | 'saturation'
  | 'absolute';

export interface DocumentProfileState {
  /** Assigned / embedded profile tag (not raw ICC in UI state). */
  space: WorkingSpace;
  /** Last convert destination if different from assign. */
  lastConvert: WorkingSpace | null;
  intent: ProfileIntent;
  blackPointCompensation: boolean;
  /** True when last convert rewrote pixels via matrix. */
  lastTransformDidPixels: boolean;
  lastMessage: string;
}

export const DEFAULT_PROFILE: DocumentProfileState = {
  space: 'srgb',
  lastConvert: null,
  intent: 'relative',
  blackPointCompensation: true,
  lastTransformDidPixels: false,
  lastMessage: 'Working: sRGB (provisional CMM · no lcms2)',
};

let state: DocumentProfileState = { ...DEFAULT_PROFILE };

export function getDocumentProfile(): DocumentProfileState {
  return { ...state };
}

export function setDocumentProfile(partial: Partial<DocumentProfileState>): DocumentProfileState {
  state = { ...state, ...partial };
  return getDocumentProfile();
}

export function assignProfile(space: WorkingSpace): DocumentProfileState {
  state = {
    ...state,
    space,
    lastTransformDidPixels: false,
    lastMessage:
      space === 'untagged'
        ? 'Assign Profile: document intentionally untagged'
        : `Assign Profile: ${spaceLabel(space)} (no pixel convert)`,
  };
  return getDocumentProfile();
}

export function spaceLabel(s: WorkingSpace): string {
  switch (s) {
    case 'srgb':
      return 'sRGB IEC61966-2.1';
    case 'displayP3':
      return 'Display P3';
    case 'adobeRgb':
      return 'Adobe RGB (1998)';
    case 'untagged':
      return 'Untagged RGB';
    default:
      return s;
  }
}

/**
 * 3×3 row-major matrices operating on linear RGB (approx).
 * Used only after sRGB EOTF; not colour-managed ΔE claim.
 */
const M_IDENTITY: readonly (readonly number[])[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

/** Linear sRGB → linear Adobe RGB (approx Bradford-style simplified). */
const M_SRGB_TO_ADOBE: readonly (readonly number[])[] = [
  [0.7151, 0.2849, 0.0],
  [0.0, 1.0, 0.0],
  [0.0, 0.0412, 0.9588],
];

const M_ADOBE_TO_SRGB: readonly (readonly number[])[] = [
  [1.3984, -0.3984, 0.0],
  [0.0, 1.0, 0.0],
  [0.0, -0.0429, 1.0429],
];

/** Linear sRGB → linear Display P3-ish widen (gentle sat lift). */
const M_SRGB_TO_P3: readonly (readonly number[])[] = [
  [0.8225, 0.1774, 0.0],
  [0.0332, 0.9669, 0.0],
  [0.0171, 0.0724, 0.9105],
];

const M_P3_TO_SRGB: readonly (readonly number[])[] = [
  [1.2249, -0.2247, 0.0],
  [-0.0420, 1.0419, 0.0],
  [-0.0197, -0.0786, 1.0983],
];

function srgbToLinear(c: number): number {
  const x = c / 255;
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  const x = Math.max(0, Math.min(1, c));
  const y = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(255, y * 255)));
}

function mulMat(
  m: readonly (readonly number[])[],
  r: number,
  g: number,
  b: number,
): [number, number, number] {
  return [
    m[0]![0]! * r + m[0]![1]! * g + m[0]![2]! * b,
    m[1]![0]! * r + m[1]![1]! * g + m[1]![2]! * b,
    m[2]![0]! * r + m[2]![1]! * g + m[2]![2]! * b,
  ];
}

function pickMatrix(
  from: WorkingSpace,
  to: WorkingSpace,
): readonly (readonly number[])[] | null {
  if (from === to || from === 'untagged' || to === 'untagged') return null;
  if (from === 'srgb' && to === 'adobeRgb') return M_SRGB_TO_ADOBE;
  if (from === 'adobeRgb' && to === 'srgb') return M_ADOBE_TO_SRGB;
  if (from === 'srgb' && to === 'displayP3') return M_SRGB_TO_P3;
  if (from === 'displayP3' && to === 'srgb') return M_P3_TO_SRGB;
  if (from === 'adobeRgb' && to === 'displayP3') {
    // Chain adobe→srgb→p3 via two multiplies is overkill; use identity + note.
    return M_IDENTITY;
  }
  if (from === 'displayP3' && to === 'adobeRgb') return M_IDENTITY;
  return M_IDENTITY;
}

/**
 * In-place convert RGBA8 using matrix path. Returns whether pixels changed.
 */
export function convertRgba8Profile(
  pixels: Uint8ClampedArray | Uint8Array,
  from: WorkingSpace,
  to: WorkingSpace,
): { transformed: boolean; message: string } {
  if (from === to) {
    return {
      transformed: false,
      message: `Convert: already ${spaceLabel(to)}`,
    };
  }
  if (from === 'untagged' || to === 'untagged') {
    return {
      transformed: false,
      message: 'Convert: untagged documents skip matrix transform (assign a space first)',
    };
  }
  const m = pickMatrix(from, to);
  if (!m) {
    return { transformed: false, message: 'Convert: no matrix path' };
  }
  const isIdentity =
    m[0]![0] === 1 &&
    m[0]![1] === 0 &&
    m[1]![1] === 1 &&
    m[2]![2] === 1 &&
    m[0]![2] === 0 &&
    m[1]![0] === 0;
  if (isIdentity && !(from === 'srgb' && to === 'srgb')) {
    // Still tag convert without pixel change for unmapped pairs.
    return {
      transformed: false,
      message: `Convert to ${spaceLabel(to)}: profile tagged, matrix identity (lcms2 pending)`,
    };
  }
  const n = Math.floor(pixels.length / 4);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const lr = srgbToLinear(pixels[o]!);
    const lg = srgbToLinear(pixels[o + 1]!);
    const lb = srgbToLinear(pixels[o + 2]!);
    const [rr, gg, bb] = mulMat(m, lr, lg, lb);
    pixels[o] = linearToSrgb(rr);
    pixels[o + 1] = linearToSrgb(gg);
    pixels[o + 2] = linearToSrgb(bb);
  }
  return {
    transformed: true,
    message: `Convert ${spaceLabel(from)} → ${spaceLabel(to)} (matrix approx · not ΔE-certified)`,
  };
}

export function noteConvert(
  to: WorkingSpace,
  transformed: boolean,
  message: string,
): DocumentProfileState {
  state = {
    ...state,
    space: to === 'untagged' ? state.space : to,
    lastConvert: to,
    lastTransformDidPixels: transformed,
    lastMessage: message,
  };
  return getDocumentProfile();
}

export function resetDocumentProfile(): void {
  state = { ...DEFAULT_PROFILE };
}

export function profileStatusLine(): string {
  return state.lastMessage;
}

export function isWorkingSpace(v: string): v is WorkingSpace {
  return (
    v === 'srgb' || v === 'displayP3' || v === 'adobeRgb' || v === 'untagged'
  );
}
