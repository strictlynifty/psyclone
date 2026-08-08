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

export type OpenFormat =
  | 'psd'
  | 'png'
  | 'jpeg'
  | 'webp'
  | 'gif'
  | 'tiff'
  | 'bmp'
  | 'hdr'
  | 'tga'
  | 'ico'
  | 'svg'
  | 'unknown';

export interface OpenResult {
  readonly format: OpenFormat;
  readonly psd?: IngestedDocument;
  readonly error?: string;
  /**
   * When true, the UI may decode pixels with `createImageBitmap` / canvas
   * (PNG/JPEG/WEBP/GIF). PSD is handled by ingest only.
   */
  readonly browserDecode?: boolean;
  /**
   * Hand-rolled TIFF decode path (**P3-30**) when browser ImageBitmap fails
   * or for our own LE encoder output.
   */
  readonly tiffManual?: boolean;
  /**
   * Hand-rolled Radiance HDR / BMP path via core-bindings wasm when available
   * (**P6-11**); host may also decode HDR via `decodeHdrRgba8`.
   */
  readonly coreDecode?: boolean;
  /** SVG path geometry import (**P6-12**) — no resvg; path→shape host path. */
  readonly svgImport?: boolean;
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
  // RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }
  // GIF87a / GIF89a
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return 'gif';
  }
  // TIFF II*\0 or MM\0*
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 42 && bytes[3] === 0) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0 && bytes[3] === 42)
  ) {
    return 'tiff';
  }
  // BMP
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'bmp';
  }
  // Radiance HDR
  if (
    bytes.length >= 10 &&
    ((bytes[0] === 0x23 &&
      bytes[1] === 0x3f &&
      bytes[2] === 0x52 &&
      bytes[3] === 0x41) || // #?RA…
      (bytes[0] === 0x23 &&
        bytes[1] === 0x3f &&
        bytes[2] === 0x52 &&
        bytes[3] === 0x47)) // #?RG…
  ) {
    return 'hdr';
  }
  // ICO (before weak TGA sniff)
  if (
    bytes.length >= 6 &&
    bytes[0] === 0 &&
    bytes[1] === 0 &&
    bytes[2] === 1 &&
    bytes[3] === 0
  ) {
    return 'ico';
  }
  // SVG (ASCII/XML) — before weak TGA
  {
    const n = Math.min(bytes.length, 256);
    let ascii = '';
    for (let i = 0; i < n; i++) {
      const b = bytes[i] ?? 0;
      if (b === 0) break;
      ascii += String.fromCharCode(b);
    }
    const t = ascii.trimStart().toLowerCase();
    if (t.startsWith('<svg') || (t.startsWith('<?xml') && t.includes('<svg'))) {
      return 'svg';
    }
  }
  // TGA true-color (type 2 / 10) — weak sniff; after stronger magics.
  if (
    bytes.length >= 18 &&
    (bytes[2] === 2 || bytes[2] === 10) &&
    (bytes[16] === 16 || bytes[16] === 24 || bytes[16] === 32)
  ) {
    return 'tga';
  }
  return 'unknown';
}

/**
 * Open a file buffer by content signature.
 * PSD → full Tier 2 ingest. Raster formats → `browserDecode` for UI ImageBitmap path.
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
    case 'jpeg':
    case 'webp':
    case 'gif':
      return {
        format,
        browserDecode: true,
      };
    case 'tiff':
      return {
        format,
        browserDecode: true,
        tiffManual: true,
      };
    case 'bmp':
      return {
        format,
        browserDecode: true, // some browsers decode BMP via ImageBitmap
        coreDecode: true,
      };
    case 'hdr':
      return {
        format,
        coreDecode: true, // never browser ImageBitmap
      };
    case 'tga':
      return {
        format,
        coreDecode: true, // host/core hand-rolled TGA
      };
    case 'ico':
      return {
        format,
        coreDecode: true, // host BITMAP ICO
      };
    case 'svg':
      return {
        format,
        svgImport: true,
      };
    default:
      return { format: 'unknown', error: 'unrecognized file signature' };
  }
}