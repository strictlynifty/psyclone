/**
 * Shallow lfx2 / lmfx / lrFX -> LayerStyle JSON -- P3-28 partial.
 *
 * Maps common Photoshop effect keys into the core LayerStyle camelCase shape
 * so ImportLayerStyle can re-apply on open. Not pixel-exact vs PS (+/-2/255 still
 * needs external goldens). Raw lfx2 is also preserved for re-emit.
 *
 * Never invents full multi-instance lmfx fidelity; adversarial parse never throws.
 */

import { readDescriptor, type DescItem, type DescValue } from '../descriptor/read.js';
import type { PsdLayerRecord } from './tier2.js';

const STYLE_RAW_KEYS = ['lfx2', 'lmfx', 'lfxs', 'lrFX'] as const;

export type Lfx2MapResult = {
  readonly json: string;
  readonly sourceKey: string;
  readonly effects: readonly string[];
  readonly masterEnabled: boolean;
};

function itemMap(items: readonly DescItem[]): Map<string, DescValue> {
  const m = new Map<string, DescValue>();
  for (const it of items) m.set(it.key, it.value);
  return m;
}

function asObj(v: DescValue | undefined): Map<string, DescValue> | null {
  if (!v || v.t !== 'Objc') return null;
  return itemMap(v.items);
}

function bool(v: DescValue | undefined, d = true): boolean {
  if (!v) return d;
  if (v.t === 'bool') return v.v;
  return d;
}

function num(v: DescValue | undefined, d = 0): number {
  if (!v) return d;
  if (v.t === 'long' || v.t === 'doub') return v.v;
  if (v.t === 'UntF') return v.v;
  return d;
}

/** Opacity unit may be percent 0..100 -> 0..255. */
function opacityU8(v: DescValue | undefined, d = 191): number {
  if (!v) return d;
  if (v.t === 'UntF') {
    if (v.unit.includes('Prc') || v.unit === '#Prc') {
      return Math.round(Math.max(0, Math.min(100, v.v)) * 2.55);
    }
    return Math.round(Math.max(0, Math.min(255, v.v)));
  }
  if (v.t === 'long' || v.t === 'doub') {
    const n = v.v;
    if (n <= 1) return Math.round(n * 255);
    if (n <= 100) return Math.round(n * 2.55);
    return Math.round(Math.max(0, Math.min(255, n)));
  }
  return d;
}

function colorRgb(
  v: DescValue | undefined,
  d: [number, number, number] = [0, 0, 0],
): [number, number, number] {
  const o = asObj(v);
  if (!o) return d;
  const r = num(o.get('Rd  ') ?? o.get('Rd') ?? o.get('red'), d[0]);
  const g = num(o.get('Grn ') ?? o.get('Grn') ?? o.get('green'), d[1]);
  const b = num(o.get('Bl  ') ?? o.get('Bl') ?? o.get('blue'), d[2]);
  return [
    Math.round(Math.max(0, Math.min(255, r))),
    Math.round(Math.max(0, Math.min(255, g))),
    Math.round(Math.max(0, Math.min(255, b))),
  ];
}

function blendMode(v: DescValue | undefined): string {
  if (!v || v.t !== 'enum') return 'norm';
  const raw = (v.value.includes('.') ? v.value.split('.').pop()! : v.value).toLowerCase();
  const map: Record<string, string> = {
    nrml: 'norm',
    normal: 'norm',
    mul: 'mul ',
    multiply: 'mul ',
    scrn: 'scrn',
    screen: 'scrn',
    over: 'over',
    overlay: 'over',
    softlight: 'sLit',
    hardlight: 'hLit',
    color: 'colr',
    luminosity: 'lum ',
    linearlight: 'lLit',
    colorburn: 'idiv',
    linearburn: 'lbrn',
  };
  return map[raw] ?? (raw.length === 4 ? raw : 'norm');
}

function common(o: Map<string, DescValue>, defaultOpacity = 191) {
  return {
    enabled: bool(o.get('enab'), true),
    blendMode: blendMode(o.get('Md  ') ?? o.get('Md') ?? o.get('mode')),
    opacity: opacityU8(o.get('Opct') ?? o.get('opacity'), defaultOpacity),
  };
}

function mapDropShadow(o: Map<string, DescValue>) {
  return {
    common: common(o, 191),
    angleDeg: num(o.get('lagl') ?? o.get('localLightingAngle'), 120),
    useGlobalLight: bool(o.get('uglg') ?? o.get('useGlobalAngle'), true),
    distance: num(o.get('Dstn') ?? o.get('distance'), 5),
    spread: num(o.get('Ckmt') ?? o.get('chokeMatte'), 0),
    size: num(o.get('blur') ?? o.get('size'), 5),
    color: colorRgb(o.get('Clr ') ?? o.get('Clr') ?? o.get('color')),
    layerKnocksOut: bool(o.get('layerConceals') ?? o.get('layerKnocksOut'), true),
    noise: num(o.get('Nose') ?? o.get('noise'), 0),
  };
}

function mapInnerShadow(o: Map<string, DescValue>) {
  return {
    common: common(o, 191),
    angleDeg: num(o.get('lagl') ?? o.get('localLightingAngle'), 120),
    useGlobalLight: bool(o.get('uglg') ?? o.get('useGlobalAngle'), true),
    distance: num(o.get('Dstn') ?? o.get('distance'), 5),
    choke: num(o.get('Ckmt') ?? o.get('chokeMatte'), 0),
    size: num(o.get('blur') ?? o.get('size'), 5),
    color: colorRgb(o.get('Clr ') ?? o.get('Clr') ?? o.get('color')),
    noise: num(o.get('Nose') ?? o.get('noise'), 0),
  };
}

function mapOuterGlow(o: Map<string, DescValue>) {
  return {
    base: {
      common: common(o, 191),
      color: colorRgb(o.get('Clr ') ?? o.get('Clr') ?? o.get('color'), [255, 255, 190]),
      technique: 'softer' as const,
      size: num(o.get('blur') ?? o.get('size'), 5),
      range: num(o.get('Inpr') ?? o.get('inputRange'), 50),
      jitter: num(o.get('ShdN') ?? o.get('shadingNoise'), 0),
      noise: num(o.get('Nose') ?? o.get('noise'), 0),
    },
    spread: num(o.get('Ckmt') ?? o.get('chokeMatte'), 0),
  };
}

function mapInnerGlow(o: Map<string, DescValue>) {
  return {
    base: {
      common: common(o, 191),
      color: colorRgb(o.get('Clr ') ?? o.get('Clr') ?? o.get('color'), [255, 255, 190]),
      technique: 'softer' as const,
      size: num(o.get('blur') ?? o.get('size'), 5),
      range: num(o.get('Inpr') ?? o.get('inputRange'), 50),
      jitter: 0,
      noise: num(o.get('Nose') ?? o.get('noise'), 0),
    },
    choke: num(o.get('Ckmt') ?? o.get('chokeMatte'), 0),
    source: 'edge' as const,
  };
}

function mapColorOverlay(o: Map<string, DescValue>) {
  return {
    common: common(o, 255),
    color: colorRgb(o.get('Clr ') ?? o.get('Clr') ?? o.get('color'), [255, 0, 0]),
  };
}

function mapStroke(o: Map<string, DescValue>) {
  const posEnum = o.get('Styl') ?? o.get('style');
  let position: 'outside' | 'inside' | 'center' = 'outside';
  if (posEnum && posEnum.t === 'enum') {
    const p = posEnum.value.toLowerCase();
    if (p.includes('ins') || p.includes('inset')) position = 'inside';
    else if (p.includes('ctr') || p.includes('center')) position = 'center';
  }
  return {
    common: common(o, 255),
    size: num(o.get('Sz  ') ?? o.get('Sz') ?? o.get('size'), 3),
    position,
    overprint: bool(o.get('overprint'), false),
    fill: { color: { color: colorRgb(o.get('Clr ') ?? o.get('Clr') ?? o.get('color')) } },
  };
}

/**
 * Parse a style tagged-block buffer into a descriptor root map.
 * Tries offsets 0 / 4 / 8 (version prefixes).
 */
export function parseStyleDescriptorRoot(raw: Uint8Array): Map<string, DescValue> | null {
  if (raw.byteLength < 8) return null;
  for (const start of [0, 4, 8]) {
    if (start >= raw.byteLength) break;
    try {
      const { value } = readDescriptor(raw.subarray(start));
      if (value.t === 'Objc') return itemMap(value.items);
    } catch {
      /* try next */
    }
  }
  return null;
}

/**
 * Map descriptor items to LayerStyle-shaped object (camelCase serde).
 */
export function mapLfxDescriptorToStyle(root: Map<string, DescValue>): {
  style: Record<string, unknown>;
  effects: string[];
  masterEnabled: boolean;
} {
  const masterEnabled = bool(
    root.get('masterFXSwitch') ?? root.get('masterFXSwitc') ?? root.get('enab'),
    true,
  );
  const effects: string[] = [];
  const style: Record<string, unknown> = {
    enabled: masterEnabled,
    scale: 100,
    dropShadow: [] as unknown[],
    innerShadow: [] as unknown[],
    outerGlow: null,
    innerGlow: null,
    satin: null,
    colorOverlay: [] as unknown[],
    gradientOverlay: [] as unknown[],
    patternOverlay: null,
    stroke: [] as unknown[],
    bevelEmboss: null,
  };

  const take = (
    keys: string[],
    kind: string,
    mapFn: (o: Map<string, DescValue>) => unknown,
  ): unknown | null => {
    for (const k of keys) {
      const o = asObj(root.get(k));
      if (!o) continue;
      effects.push(kind);
      return mapFn(o);
    }
    return null;
  };

  const ds = take(['DrSh', 'dropShadow', 'DrpS'], 'dropShadow', mapDropShadow);
  if (ds) (style.dropShadow as unknown[]).push(ds);

  const is = take(['IrSh', 'innerShadow'], 'innerShadow', mapInnerShadow);
  if (is) (style.innerShadow as unknown[]).push(is);

  const og = take(['OrGl', 'outerGlow'], 'outerGlow', mapOuterGlow);
  if (og) style.outerGlow = og;

  const ig = take(['IrGl', 'innerGlow'], 'innerGlow', mapInnerGlow);
  if (ig) style.innerGlow = ig;

  const co = take(['SoFi', 'solidFill', 'colorOverlay'], 'colorOverlay', mapColorOverlay);
  if (co) (style.colorOverlay as unknown[]).push(co);

  const st = take(['FrFX', 'frameFX', 'stroke'], 'stroke', mapStroke);
  if (st) (style.stroke as unknown[]).push(st);

  const sat = take(['ChFX', 'satin'], 'satin', (o) => ({
    common: common(o, 128),
    color: colorRgb(o.get('Clr ') ?? o.get('Clr') ?? o.get('color')),
    angleDeg: num(o.get('lagl'), 19),
    distance: num(o.get('Dstn'), 11),
    size: num(o.get('blur'), 14),
    invert: bool(o.get('Invr'), false),
  }));
  if (sat) style.satin = sat;

  // P3-08: bevel params preserved; render is Smooth only.
  const bev = take(['ebbl', 'bevelEmboss', 'Bevl'], 'bevelEmboss', (o) => {
    const styleEnum = o.get('bvlS') ?? o.get('bevelStyle');
    let bstyle = 'innerBevel';
    if (styleEnum && styleEnum.t === 'enum') {
      const v = styleEnum.value.toLowerCase();
      // PS keys: OtrB / outerBevel, InrB / innerBevel, Embs, PlEb, strokeEmboss…
      if (v.includes('outer') || v.includes('otrb') || v === 'otrb') bstyle = 'outerBevel';
      else if (v.includes('pillow') || v.includes('pleb')) bstyle = 'pillowEmboss';
      else if (v.includes('stroke')) bstyle = 'strokeEmboss';
      else if (
        (v.includes('emboss') || v.includes('embs')) &&
        !v.includes('inner') &&
        !v.includes('inrb')
      ) {
        bstyle = 'emboss';
      } else if (v.includes('inner') || v.includes('inrb')) bstyle = 'innerBevel';
    }
    return {
      common: common(o, 255),
      style: bstyle,
      technique: 'smooth', // MVP-0: Chisel not implemented
      depth: num(o.get('srgR') ?? o.get('strengthRatio') ?? o.get('depth'), 100),
      direction: 'up',
      size: num(o.get('blur') ?? o.get('size'), 5),
      soften: num(o.get('Sftn') ?? o.get('softness'), 0),
      angleDeg: num(o.get('lagl') ?? o.get('localLightingAngle'), 120),
      useGlobalLight: bool(o.get('uglg') ?? o.get('useGlobalAngle'), true),
      altitudeDeg: num(o.get('Lald') ?? o.get('localLightingAltitude'), 30),
      highlightColor: colorRgb(
        o.get('hglC') ?? o.get('highlightColor'),
        [255, 255, 255],
      ),
      highlightOpacity: opacityU8(o.get('hglO') ?? o.get('highlightOpacity'), 191),
      shadowColor: colorRgb(o.get('sdwC') ?? o.get('shadowColor'), [0, 0, 0]),
      shadowOpacity: opacityU8(o.get('sdwO') ?? o.get('shadowOpacity'), 191),
    };
  });
  if (bev) style.bevelEmboss = bev;

  // Pattern overlay: name/id only (bitmap not resolved Phases 1–3).
  const po = take(['patternFill', 'patternOverlay', 'PtFl'], 'patternOverlay', (o) => {
    const pat = asObj(o.get('Ptrn') ?? o.get('pattern'));
    let patternName = 'Pattern';
    let patternId = '';
    if (pat) {
      const nm = pat.get('Nm  ') ?? pat.get('Nm') ?? pat.get('name');
      if (nm && nm.t === 'str') patternName = nm.v;
      const id = pat.get('Idnt') ?? pat.get('Id') ?? pat.get('id');
      if (id && id.t === 'str') patternId = id.v;
    }
    return {
      common: common(o, 255),
      patternId,
      patternName,
      angleDeg: num(o.get('Angl') ?? o.get('angle'), 0),
      scale: num(o.get('Scl ') ?? o.get('Scl') ?? o.get('scale'), 100),
      linkWithLayer: bool(o.get('Algn') ?? o.get('align'), true),
      offset: [0, 0],
    };
  });
  if (po) style.patternOverlay = po;

  return { style, effects, masterEnabled };
}

/** Prefer psyS elsewhere; this is lfx2/lmfx/lrFX only. */
export function extractLfx2StyleJson(L: PsdLayerRecord): Lfx2MapResult | null {
  for (const key of STYLE_RAW_KEYS) {
    const raw = L.taggedBlocks[key];
    if (!raw || raw.length < 8) continue;
    const root = parseStyleDescriptorRoot(raw);
    if (!root) continue;
    const { style, effects, masterEnabled } = mapLfxDescriptorToStyle(root);
    if (effects.length === 0 && !root.has('masterFXSwitch')) continue;
    try {
      return {
        json: JSON.stringify(style),
        sourceKey: key,
        effects,
        masterEnabled,
      };
    } catch {
      continue;
    }
  }
  return null;
}

/** Keys that are shallow-modelled but still re-emitted as raw OpaqueBlocks. */
export const STYLE_REEMIT_RAW_KEYS: ReadonlySet<string> = new Set(STYLE_RAW_KEYS);
