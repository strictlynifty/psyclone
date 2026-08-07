/**
 * `@psyclone/psd-ts` — PSD/PSB read/write (ADR-008).
 *
 * Phase 1–2: Tier 1/2. Phase 3: Tier 3 tagged blocks + modelled write (P3-28/29).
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
export { enrichTier3, parseLayerTier3, readPsdTier3, tier3Summary } from './read/tier3.js';
export type {
  PsdTier3LayerExtras,
  PsdTier3Result,
  Tier3SmartObject,
  Tier3StyleBlock,
  Tier3VectorData,
} from './read/tier3.js';
export { ingestPsd, ingestedSummary } from './ingest.js';
export type {
  IngestedDocument,
  IngestedGroup,
  IngestedNode,
  IngestedPixelLayer,
} from './ingest.js';

export { normalizeEnumValue, readDescriptor } from './descriptor/read.js';
export type { DescItem, DescValue } from './descriptor/read.js';
export { writeDescriptor, KEY_OSTYPE_TABLE, uncoveredKeys } from './descriptor/write.js';

export {
  writePsdTier2,
  writeModelledPsd,
  writePsdWithModelledLayers,
  buildAdjustmentDescriptor,
  buildSolidFillTagged,
} from './write/index.js';
export type {
  WriteDocument,
  WriteLayer,
  ModelledLayerKind,
  ModelledWriteDocument,
  ModelledWriteLayer,
} from './write/index.js';
export { emptyPreserveBag, forAttachment, opaqueFromTagged, pushBlock } from './preserve.js';
export type { OpaqueAttachment, OpaqueBlock, PreserveBag } from './preserve.js';
