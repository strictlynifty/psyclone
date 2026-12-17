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
  readonly styleRuns: readonly {
    readonly len: number;
    readonly font: string;
    readonly size: number;
  }[];
  readonly paragraphRuns: readonly {
    readonly len: number;
    readonly align: 'left' | 'center' | 'right' | 'justify';
  }[];
  readonly warp?: { readonly style: string; readonly bend: number };
  readonly onPath?: boolean;
  readonly notes: string;
  /**
   * Shallow EngineData-shaped composite bag for exit #5 structural coverage.
   * Not a full Adobe grammar — keys mirror TySh/EngineData display fields only.
   * Phase 4 owns full EngineData read/write.
   */
  readonly engineDataComposite?: TypeEngineDataComposite;
}

/** Structural subset of EngineData / TySh text descriptor fields. */
export interface TypeEngineDataComposite {
  readonly Editor?: { readonly Text?: string };
  readonly ParagraphRun?: {
    readonly DefaultFillValues?: readonly number[];
    readonly RunArray?: readonly { readonly Adjustments?: unknown }[];
  };
  readonly StyleRun?: {
    readonly RunArray?: readonly {
      readonly StyleSheet?: { readonly Font?: number; readonly FontSize?: number };
    }[];
  };
  readonly ResourceDict?: { readonly FontSet?: readonly { readonly Name?: string }[] };
  /** Adversarial: Rendered* subtree present means "must invalidate on edit". */
  readonly Rendered?: { readonly Shapes?: unknown };
}

export function runsCoverText(text: string, runs: readonly { readonly len: number }[]): boolean {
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
  if (c.engineDataComposite) {
    errs.push(...validateEngineDataComposite(c.id, c.engineDataComposite, c.text));
  }
  return errs;
}

/**
 * Validate shallow EngineData composite shape (exit #5 structural).
 * On edit, Rendered* must be treated as invalid (Phase 4 write path).
 */
export function validateEngineDataComposite(
  id: string,
  ed: TypeEngineDataComposite,
  text: string,
): string[] {
  const errs: string[] = [];
  if (ed.Editor?.Text !== undefined && ed.Editor.Text !== text) {
    errs.push(`${id}: Editor.Text ≠ case text`);
  }
  if (ed.StyleRun?.RunArray) {
    const n = ed.StyleRun.RunArray.length;
    if (n < 1) errs.push(`${id}: StyleRun.RunArray empty`);
  }
  if (ed.ResourceDict?.FontSet && ed.ResourceDict.FontSet.length < 1) {
    errs.push(`${id}: FontSet empty when present`);
  }
  // Presence of Rendered is legal for open/display; flag for invalidate-on-edit policy.
  if (ed.Rendered && Object.keys(ed.Rendered).length === 0) {
    errs.push(`${id}: Rendered present but empty (adversarial)`);
  }
  return errs;
}

/** Attach EngineData composites to corpus cases (structural fidelity). */
export function typeCorpusCat7WithEngineData(): readonly TypeCorpusCase[] {
  return typeCorpusCat7().map((c) => ({
    ...c,
    engineDataComposite: {
      Editor: { Text: c.text },
      StyleRun: {
        RunArray: c.styleRuns.map((r) => ({
          StyleSheet: { Font: 0, FontSize: r.size },
        })),
      },
      ResourceDict: {
        FontSet: [...new Set(c.styleRuns.map((r) => r.font))].map((Name) => ({ Name })),
      },
      // Opened PS files often carry Rendered* — must not be regenerated by us (P4).
      ...(c.kind === 'warped' || c.kind === 'on_path'
        ? { Rendered: { Shapes: { note: 'invalidate-on-edit' } } }
        : {}),
    },
  }));
}

/** True when edit should strip Rendered* (Phase 4 invalidate rule preview). */
export function shouldInvalidateRendered(ed: TypeEngineDataComposite | undefined): boolean {
  return Boolean(ed?.Rendered);
}
