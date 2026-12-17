/**
 * Descriptor value tree. Split out of `read.ts` so the unknown-OSType helper
 * can build a raw value without importing the reader (that import was a cycle).
 */

export type DescValue =
  | { readonly t: 'str'; readonly v: string }
  | { readonly t: 'enum'; readonly type: string; readonly value: string }
  | { readonly t: 'long'; readonly v: number }
  | { readonly t: 'doub'; readonly v: number }
  | { readonly t: 'bool'; readonly v: boolean }
  | { readonly t: 'Objc'; readonly classId: string; readonly items: readonly DescItem[] }
  | { readonly t: 'VlLs'; readonly items: readonly DescValue[] }
  | { readonly t: 'UntF'; readonly unit: string; readonly v: number }
  | { readonly t: 'raw'; readonly key: string; readonly bytes: Uint8Array };

export interface DescItem {
  readonly key: string;
  readonly value: DescValue;
}
