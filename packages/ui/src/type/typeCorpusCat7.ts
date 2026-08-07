/**
 * Type corpus category 7 — structural fixtures for exit #5.
 * Non-text regions / structure only; composites vs PS not claimed.
 * Spec: docs/09 Phase 3 exit #5, 07 §13.3.1 gate 3.
 */

export type TypeCorpusKind =
  | 'point'
  | 'paragraph'
  | 'multi_style'
  | 'multi_paragraph'
  | 'rtl'
  | 'cjk_kinsoku'
  | 'warped'
  | 'on_path';

export interface TypeCorpusCase {
  readonly id: string;
  readonly kind: TypeCorpusKind;
  readonly text: string;
  readonly point: boolean;
  readonly styleRuns: readonly { readonly len: number; readonly font: string; readonly size: number }[];
  readonly paragraphRuns: readonly { readonly len: number; readonly align: 'left' | 'center' | 'right' | 'justify' }[];
  readonly warp?: { readonly style: string; readonly bend: number };
  readonly onPath?: boolean;
  readonly notes: string;
}

export function runsCoverText(
  text: string,
  runs: readonly { readonly len: number }[],
): boolean {
  const sum = runs.reduce((a, r) => a + r.len, 0);
  return sum === text.length;
}

export function typeCorpusCat7(): readonly TypeCorpusCase[] {
  return [
    {
      id: 't7-point',
      kind: 'point',
      text: 'Headline',
      point: true,
      styleRuns: [{ len: 8, font: 'sans', size: 32 }],
      paragraphRuns: [{ len: 8, align: 'left' }],
      notes: 'point text single run',
    },
    {
      id: 't7-paragraph',
      kind: 'paragraph',
      text: 'First line of body copy that wraps.',
      point: false,
      styleRuns: [{ len: 35, font: 'serif', size: 14 }],
      paragraphRuns: [{ len: 35, align: 'left' }],
      notes: 'box paragraph',
    },
    {
      id: 't7-multi-style',
      kind: 'multi_style',
      text: 'Bold and plain',
      point: true,
      styleRuns: [
        { len: 4, font: 'sans-bold', size: 16 },
        { len: 10, font: 'sans', size: 16 },
      ],
      paragraphRuns: [{ len: 14, align: 'left' }],
      notes: 'two style runs',
    },
    {
      id: 't7-multi-para',
      kind: 'multi_paragraph',
      text: 'Para one.\nPara two.',
      point: false,
      styleRuns: [{ len: 19, font: 'sans', size: 12 }],
      paragraphRuns: [
        { len: 9, align: 'left' },
        { len: 10, align: 'left' },
      ],
      notes: 'LF separates paragraphs; run lens include LF',
    },
    {
      id: 't7-rtl',
      kind: 'rtl',
      text: 'שלום עולם',
      point: true,
      styleRuns: [{ len: 9, font: 'hebrew', size: 18 }],
      paragraphRuns: [{ len: 9, align: 'right' }],
      notes: 'RTL structural only',
    },
    {
      id: 't7-cjk',
      kind: 'cjk_kinsoku',
      text: '禁則処理の試験。',
      point: false,
      styleRuns: [{ len: 8, font: 'cjk', size: 16 }],
      paragraphRuns: [{ len: 8, align: 'justify' }],
      notes: 'CJK structure',
    },
    {
      id: 't7-warp',
      kind: 'warped',
      text: 'Arc',
      point: true,
      styleRuns: [{ len: 3, font: 'sans', size: 48 }],
      paragraphRuns: [{ len: 3, align: 'center' }],
      warp: { style: 'arc', bend: 50 },
      notes: 'warp meta present',
    },
    {
      id: 't7-onpath',
      kind: 'on_path',
      text: 'On path',
      point: true,
      styleRuns: [{ len: 7, font: 'sans', size: 14 }],
      paragraphRuns: [{ len: 7, align: 'left' }],
      onPath: true,
      notes: 'on-path flag',
    },
  ];
}

export function validateTypeCorpusCase(c: TypeCorpusCase): string[] {
  const errs: string[] = [];
  if (!runsCoverText(c.text, c.styleRuns)) {
    errs.push(`${c.id}: styleRuns length sum ≠ text.length`);
  }
  if (!runsCoverText(c.text, c.paragraphRuns)) {
    errs.push(`${c.id}: paragraphRuns length sum ≠ text.length`);
  }
  if (c.kind === 'warped' && !c.warp) errs.push(`${c.id}: warped without warp meta`);
  if (c.kind === 'on_path' && !c.onPath) errs.push(`${c.id}: on_path without flag`);
  if (c.kind === 'point' && !c.point) errs.push(`${c.id}: point kind but point=false`);
  if (c.kind === 'paragraph' && c.point) errs.push(`${c.id}: paragraph kind but point=true`);
  return errs;
}
