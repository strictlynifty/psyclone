/**
 * `@psyclone/psd-ts` — PSD/PSB read/write (ADR-008).
 *
 * Phase 1: Tier 1 flattened read (P1-28). Tier 2 layers (P1-29) next.
 */

export {
  PsdReadError,
  readPsdHeader,
  readPsdTier1,
  sniffPsdSignature,
} from './read/tier1.js';
export type {
  PsdBitDepth,
  PsdColorMode,
  PsdHeader,
  PsdTier1Result,
} from './read/tier1.js';