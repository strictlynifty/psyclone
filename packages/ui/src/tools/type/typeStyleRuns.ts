/**
 * Multi-style type runs — **P3-15 / P3-17** authoring model (UI half).
 * Pure helpers; tiles still bake via canvas (not EngineData grammar — Phase 4).
 */

export type TypeStyleRun = {
  readonly start: number;
  readonly len: number;
  readonly family: string;
  readonly sizePx: number;
  readonly bold?: boolean;
  readonly italic?: boolean;
};

export type TypeStylePatch = {
  readonly family?: string;
  readonly sizePx?: number;
  readonly bold?: boolean;
  readonly italic?: boolean;
};

/** Single run covering full text (legacy typeMeta). */
export function singleStyleRun(
  text: string,
  family: string,
  sizePx: number,
): TypeStyleRun[] {
  if (!text) return [];
  return [{ start: 0, len: text.length, family, sizePx }];
}

export function runsCoverText(
  text: string,
  runs: readonly TypeStyleRun[],
): boolean {
  if (text.length === 0) return runs.length === 0;
  if (runs.length === 0) return false;
  const sorted = [...runs].sort((a, b) => a.start - b.start);
  let expect = 0;
  for (const r of sorted) {
    if (r.start !== expect || r.len < 1) return false;
    expect += r.len;
  }
  return expect === text.length;
}

/** Merge adjacent runs with identical style. */
export function mergeAdjacentRuns(runs: readonly TypeStyleRun[]): TypeStyleRun[] {
  if (runs.length === 0) return [];
  const sorted = [...runs].sort((a, b) => a.start - b.start);
  const out: TypeStyleRun[] = [{ ...sorted[0]! }];
  for (let i = 1; i < sorted.length; i++) {
    const prev = out[out.length - 1]!;
    const cur = sorted[i]!;
    if (
      prev.start + prev.len === cur.start &&
      prev.family === cur.family &&
      prev.sizePx === cur.sizePx &&
      !!prev.bold === !!cur.bold &&
      !!prev.italic === !!cur.italic
    ) {
      out[out.length - 1] = { ...prev, len: prev.len + cur.len };
    } else {
      out.push({ ...cur });
    }
  }
  return out;
}

/**
 * Apply character style to [selStart, selEnd) (UTF-16 indices).
 * Replaces overlapping runs; preserves outside.
 */
export function applyStyleToRange(
  text: string,
  runsIn: readonly TypeStyleRun[],
  selStart: number,
  selEnd: number,
  patch: TypeStylePatch,
): TypeStyleRun[] {
  const n = text.length;
  let a = Math.max(0, Math.min(selStart, selEnd));
  let b = Math.max(0, Math.max(selStart, selEnd));
  a = Math.min(a, n);
  b = Math.min(b, n);
  if (a >= b || n === 0) {
    return mergeAdjacentRuns(
      runsIn.length ? runsIn : singleStyleRun(text, patch.family ?? 'sans-serif', patch.sizePx ?? 12),
    );
  }
  const base =
    runsIn.length && runsCoverText(text, runsIn)
      ? [...runsIn].sort((x, y) => x.start - y.start)
      : singleStyleRun(text, patch.family ?? 'sans-serif', patch.sizePx ?? 12);

  // Expand runs to a flat per-code-unit style array.
  const fam = new Array<string>(n);
  const size = new Array<number>(n);
  const bold = new Array<boolean>(n);
  const ital = new Array<boolean>(n);
  for (const r of base) {
    for (let i = r.start; i < r.start + r.len && i < n; i++) {
      fam[i] = r.family;
      size[i] = r.sizePx;
      bold[i] = !!r.bold;
      ital[i] = !!r.italic;
    }
  }
  // Fill gaps with defaults.
  for (let i = 0; i < n; i++) {
    if (fam[i] === undefined) {
      fam[i] = patch.family ?? 'sans-serif';
      size[i] = patch.sizePx ?? 12;
      bold[i] = false;
      ital[i] = false;
    }
  }
  for (let i = a; i < b; i++) {
    if (patch.family !== undefined) fam[i] = patch.family;
    if (patch.sizePx !== undefined) size[i] = patch.sizePx;
    if (patch.bold !== undefined) bold[i] = patch.bold;
    if (patch.italic !== undefined) ital[i] = patch.italic;
  }
  // Compress back to runs.
  const out: TypeStyleRun[] = [];
  let s = 0;
  for (let i = 1; i <= n; i++) {
    if (
      i === n ||
      fam[i] !== fam[s] ||
      size[i] !== size[s] ||
      bold[i] !== bold[s] ||
      ital[i] !== ital[s]
    ) {
      out.push({
        start: s,
        len: i - s,
        family: fam[s]!,
        sizePx: size[s]!,
        bold: bold[s] || undefined,
        italic: ital[s] || undefined,
      });
      s = i;
    }
  }
  return mergeAdjacentRuns(out);
}

/** When text is edited, rebuild runs by mapping old coverage (simple: re-single if lengths diverge). */
export function coerceRunsForText(
  text: string,
  runs: readonly TypeStyleRun[] | undefined,
  fallbackFamily: string,
  fallbackSize: number,
): TypeStyleRun[] {
  if (!text) return [];
  if (runs && runsCoverText(text, runs)) return mergeAdjacentRuns(runs);
  return singleStyleRun(text, fallbackFamily, fallbackSize);
}

export function primaryRunStyle(
  runs: readonly TypeStyleRun[],
): { family: string; sizePx: number } {
  const r = runs[0];
  return {
    family: r?.family ?? 'sans-serif',
    sizePx: r?.sizePx ?? 12,
  };
}
