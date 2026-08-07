/**
 * `@psyclone/psd-ts` — PSD/PSB read/write (ADR-008).
 *
 * Phase 1: Tier 1 flattened read (P1-28) + Tier 2 layers (P1-29).
 */

export { PsdReadError } from './read/errors.js';
export {
  readPsdHeader,
  readPsdTier1,
  sniffPsdSignature,
  planarToRgba8,
} from './read/tier1.js';
export type {
  PsdBitDepth,
  PsdColorMode,
  PsdHeader,
  PsdTier1Result,
} from './read/tier1.js';
export { layersToTree, readPsdTier2 } from './read/tier2.js';
export type {
  LayerTreeNode,
  PsdChannelInfo,
  PsdLayerMask,
  PsdLayerRecord,
  PsdTier2Result,
} from './read/tier2.js';
export { ingestPsd, ingestedSummary } from './ingest.js';
export type {
  IngestedDocument,
  IngestedGroup,
  IngestedNode,
  IngestedPixelLayer,
} from './ingest.js';

export { normalizeEnumValue, readDescriptor } from './descriptor/read.js';
export type { DescItem, DescValue } from './descriptor/read.js';

export { writePsdTier2 } from './write/index.js';
export type { WriteDocument, WriteLayer } from './write/index.js';
export { writeDescriptor, KEY_OSTYPE_TABLE, uncoveredKeys } from './descriptor/write.js';
