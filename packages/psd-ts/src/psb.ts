/**
 * PSB large-document flag — **P4-10**, `07` section 2.7.
 * Single `large: boolean` threaded through reader/writer decisions.
 */

export interface LargeDocumentOptions {
  /** True for PSB (version 2). */
  readonly large: boolean;
}

/** Max dimension for PSD (version 1); PSB allows larger. */
export const PSD_MAX_DIM = 30_000;
export const PSB_MAX_DIM = 300_000;

export function isPsbHeader(version: number): boolean {
  return version === 2;
}

/** Choose length encoding: 8-byte when large or forceLargeKeys. */
export function lengthBytes(
  size: number,
  opts: LargeDocumentOptions,
  forceLargeKey = false,
): 4 | 8 {
  if (opts.large || forceLargeKey || size > 0xffff_ffff) return 8;
  return 4;
}

/** Map vector mask key for write: PSB uses vsms. */
export function vectorMaskKey(opts: LargeDocumentOptions): 'vmsk' | 'vsms' {
  return opts.large ? 'vsms' : 'vmsk';
}

/** Validate document dimensions for format. */
export function validateDimensions(
  width: number,
  height: number,
  opts: LargeDocumentOptions,
): { ok: true } | { ok: false; reason: string } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    return { ok: false, reason: 'dimensions must be positive finite' };
  }
  const max = opts.large ? PSB_MAX_DIM : PSD_MAX_DIM;
  if (width > max || height > max) {
    return {
      ok: false,
      reason: `dimension exceeds ${opts.large ? 'PSB' : 'PSD'} limit ${max}`,
    };
  }
  // Adversarial: PSD with PSB-sized doc without large flag
  if (!opts.large && (width > PSD_MAX_DIM || height > PSD_MAX_DIM)) {
    return { ok: false, reason: 'use large:true (PSB) for documents over 30000 px' };
  }
  return { ok: true };
}

/** RLE pack count field size. */
export function rleCountSize(opts: LargeDocumentOptions): 2 | 4 {
  return opts.large ? 4 : 2;
}

/** Keys that always use 8-byte lengths in PSB (07 §2.7 large-length set). */
export const PSB_LARGE_LENGTH_KEYS: ReadonlySet<string> = new Set([
  'LMsk',
  'Lr16',
  'Lr32',
  'Layr',
  'Mt16',
  'Mt32',
  'Mtrn',
  'Alph',
  'FMsk',
  'lnk2',
  'FEid',
  'FXid',
  'PxSD',
  'cinf', // [UNVERIFIED] same guess as ag-psd
]);

export function forceLargeLengthKey(key: string, opts: LargeDocumentOptions): boolean {
  if (!opts.large) return false;
  return PSB_LARGE_LENGTH_KEYS.has(key);
}
