/**
 * `@psyclone/psd-ts` — PSD/PSB read/write (ADR-008).
 *
 * Phase 1–2: Tier 1/2. Phase 3: Tier 3 tagged blocks + modelled write (P3-28/29).
 */

export { PsdReadError } from './read/errors.js';
export {
  packbitsDecodeRow,
  packbitsEncodeRow,
  encodeChannelRle8,
} from './read/binary.js';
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
export {
  DEEP_LAYER_KEYS,
  depthFromHeaderBits,
  unpredictZip16,
  unshuffleF32Planes,
  planes16ToRgba16,
  rgba16ToRgba8Preview,
  isDeepLayerKey,
} from './read/deep.js';
export type { DeepDepth } from './read/deep.js';
export type {
  LayerTreeNode,
  PsdChannelInfo,
  PsdLayerMask,
  PsdLayerRecord,
  PsdTier2Result,
} from './read/tier2.js';
export {
  enrichTier3,
  hasTier3Content,
  parseLayerTier3,
  readPsdTier3,
  tier3Summary,
} from './read/tier3.js';
export {
  encodeVmskRect,
  encodeVmskPolyline,
  polylineBounds,
  decodeVmskRect,
  vmskAxisBounds,
  vmskRecordCount,
  vmskRoundTripOk,
} from './read/vmsk.js';
export type { VmskRect } from './read/vmsk.js';
export type {
  PsdTier3LayerExtras,
  PsdTier3Result,
  Tier3SmartObject,
  Tier3StyleBlock,
  Tier3VectorData,
} from './read/tier3.js';
export { ingestPsd, ingestedSummary, extractPsyStyleJson, assembleUserMaskA8 } from './ingest.js';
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
  buildGradientFillTagged,
  buildSolidFillTagged,
  buildShapeFillStrokeTagged,
  encodeAlphaChannelNames,
  decodeAlphaChannelNames,
  encodeDisplayInfo,
  decodeDisplayInfo,
  encodeImageResource,
  buildCompsPairingFromSession,
  compsWritePairingComplete,
  decodeLayerCmls,
  decodeLayerCompsResource1065,
  encodeImageResource1065,
  encodeLayerCmls,
  encodeLayerCompsResource1065,
  extractCmlsFromShmd,
  wrapCmlsInShmd,
  backgroundToCode,
  buildArtboardGroupMarkers,
  codeToBackground,
  collectArtboardsFromTagged,
  collectMembershipFromLayerOrder,
  decodeArtb,
  decodeArtd,
  encodeArtb,
  encodeArtd,
  nestLayersIntoArtboardGroups,
} from './write/index.js';
export type { CompExport, LayerCompExportState } from './write/index.js';
export type {
  ArtboardBgExport,
  ArtboardExport,
  ArtboardGroupMarker,
} from './write/index.js';
export type {
  WriteDocument,
  WriteLayer,
  WriteExtraChannel,
  DecodedDisplayInfo,
  ModelledLayerKind,
  ModelledWriteDocument,
  ModelledWriteLayer,
} from './write/index.js';
export {
  applyPreserveToWriteLayers,
  bagFromTier3Other,
  countOpaque,
  emptyPreserveBag,
  extraTaggedByOwner,
  extraTaggedForOwner,
  forAttachment,
  MODELLED_TAGGED_KEYS,
  SHALLOW_REEMIT_TAGGED_KEYS,
  opaqueFromTagged,
  opaqueKeys,
  pushBlock,
} from './preserve.js';
export type { OpaqueAttachment, OpaqueBlock, PreserveBag } from './preserve.js';
export {
  extractLfx2StyleJson,
  mapLfxDescriptorToStyle,
  parseStyleDescriptorRoot,
  STYLE_REEMIT_RAW_KEYS,
} from './read/lfx2Style.js';
export type { Lfx2MapResult } from './read/lfx2Style.js';
export { readImageResources, resourcesToOpaque, MODELLED_RESOURCE_IDS } from './read/resources.js';
export type { ImageResource } from './read/resources.js';
export { writeOpaqueBlocks, parseOpaqueBlocksForTest } from './write/opaque.js';
export type { WriteOpaqueBlock } from './write/opaque.js';
export {
  isPsbHeader,
  lengthBytes,
  validateDimensions,
  vectorMaskKey,
  rleCountSize,
  forceLargeLengthKey,
  PSB_LARGE_LENGTH_KEYS,
  PSD_MAX_DIM,
  PSB_MAX_DIM,
} from './psb.js';
export type { LargeDocumentOptions } from './psb.js';
export { cmykPlanesToRgba, CMYK_PROVENANCE_NOTE } from './cmyk.js';
export type { CmykToRgbResult } from './cmyk.js';
export {
  isAbr,
  readAbrTips,
  isAse,
  readAseSwatches,
  writeAseSwatchesForTest,
} from './abr.js';
export type { AbrBrushTip, AseSwatch } from './abr.js';
export { skipUnknownOsType, rawDesc } from './descriptor/unknown.js';