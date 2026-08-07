/**
 * Open document by signature sniffing — **P1-32**, `01` §1, `07` §8.
 *
 * Extension is ignored. Heavy parse belongs off the main thread (`07` §7.6).
 */

import {
  ingestPsd,
  sniffPsdSignature,
  type IngestedDocument,
} from '@psyclone/psd-ts';

export type OpenFormat = 'psd' | 'png' | 'jpeg' | 'unknown';

export interface OpenResult {
  readonly format: OpenFormat;
  readonly psd?: IngestedDocument;
  readonly error?: string;
}

/** Sniff magic bytes only — never the file extension. */
export function sniffFormat(bytes: Uint8Array): OpenFormat {
  if (sniffPsdSignature(bytes)) return 'psd';
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  return 'unknown';
}

/**
 * Open a file buffer by content signature.
 * PSD → full Tier 2 ingest. PNG/JPEG → format detected; decode via core CodecHub.
 */
export function openBySignature(bytes: Uint8Array): OpenResult {
  const format = sniffFormat(bytes);
  switch (format) {
    case 'psd': {
      try {
        return { format, psd: ingestPsd(bytes) };
      } catch (e) {
        return {
          format,
          error: e instanceof Error ? e.message : String(e),
        };
      }
    }
    case 'png':
      return {
        format,
        error: 'PNG open: hand buffer to core CodecHub (P1-31 decode_auto)',
      };
    case 'jpeg':
      return {
        format,
        error: 'JPEG decode pending zune-jpeg workspace admission',
      };
    default:
      return { format: 'unknown', error: 'unrecognized file signature' };
  }
}