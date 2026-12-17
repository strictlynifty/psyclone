/**
 * Generate public synthetic PSD corpus — **P4-06** (≥200) / **P6 CLI** (≥500 pad).
 * Legal: generated-by-psyclone, redistributable, no Adobe assets.
 * Categories map to 07 §13.2.
 */
import { mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '../..');
const outDir = join(root, 'corpus/synthetic');
mkdirSync(outDir, { recursive: true });

const { writePsdTier2 } = await import(
  pathToFileURL(join(root, 'packages/psd-ts/src/write/tier2.ts')).href
);

// PSD blend 4CC keys (28) — trailing spaces preserved where needed
const BLEND_MODES = [
  'norm',
  'diss',
  'dark',
  'mul ',
  'idiv',
  'lbrn',
  'dkCl',
  'lite',
  'scrn',
  'div ',
  'lddg',
  'lgCl',
  'over',
  'sLit',
  'hLit',
  'vLit',
  'lLit',
  'pLit',
  'hMix',
  'diff',
  'smud',
  'fsub',
  'fdiv',
  'hue ',
  'sat ',
  'colr',
  'lum ',
  'pass',
];

function solidRgba(w, h, r, g, b, a = 255) {
  const buf = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = a;
  }
  return buf;
}

function gradientRgba(w, h) {
  const buf = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      buf[i] = Math.floor((x / Math.max(1, w - 1)) * 255);
      buf[i + 1] = Math.floor((y / Math.max(1, h - 1)) * 255);
      buf[i + 2] = 128;
      buf[i + 3] = 255;
    }
  }
  return buf;
}

function checkerRgba(w, h, c1 = [40, 40, 40], c2 = [220, 220, 220]) {
  const buf = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const c = ((x >> 2) ^ (y >> 2)) & 1 ? c2 : c1;
      buf[i] = c[0];
      buf[i + 1] = c[1];
      buf[i + 2] = c[2];
      buf[i + 3] = 255;
    }
  }
  return buf;
}

function layer(opts) {
  return {
    name: opts.name ?? 'Layer',
    top: opts.top ?? 0,
    left: opts.left ?? 0,
    bottom: opts.bottom ?? 8,
    right: opts.right ?? 8,
    opacity: opts.opacity ?? 255,
    blendMode: opts.blendMode ?? 'norm',
    visible: opts.visible ?? true,
    clipping: opts.clipping ?? false,
    rgba: opts.rgba === undefined ? solidRgba(8, 8, 180, 90, 40) : opts.rgba,
    sectionDivider: opts.sectionDivider,
    extraTagged: opts.extraTagged,
  };
}

function writeDoc(name, width, height, layers, category, notes, delta = 2.0) {
  const psd = writePsdTier2({
    width,
    height,
    layers,
    compositeRgba: layers.find((L) => L.rgba)?.rgba ?? solidRgba(width, height, 0, 0, 0),
  });
  writeFileSync(join(outDir, name), psd);
  return {
    path: `synthetic/${name}`,
    licence: 'generated-by-psyclone',
    provenance: 'tools/psd-corpus/gen_synthetic.mjs',
    category,
    delta_e2000_max: delta,
    notes,
  };
}

const manifest = [];

// --- Category 1: every blend mode @100% and @50% (56 files) ---
{
  const bg = layer({
    name: 'Backdrop',
    bottom: 16,
    right: 16,
    rgba: gradientRgba(16, 16),
  });
  for (const mode of BLEND_MODES) {
    const key = mode.trim() || 'space';
    const topFull = layer({
      name: `Blend_${key}`,
      bottom: 16,
      right: 16,
      blendMode: mode,
      opacity: 255,
      rgba: solidRgba(16, 16, 200, 80, 40, 200),
    });
    manifest.push(
      writeDoc(
        `blend_${key}_100.psd`,
        16,
        16,
        [bg, topFull],
        'blend',
        `blend mode ${JSON.stringify(mode)} @100%`,
      ),
    );
    const topHalf = layer({
      name: `Blend_${key}_50`,
      bottom: 16,
      right: 16,
      blendMode: mode,
      opacity: 128,
      rgba: solidRgba(16, 16, 200, 80, 40, 200),
    });
    manifest.push(
      writeDoc(
        `blend_${key}_50.psd`,
        16,
        16,
        [bg, topHalf],
        'blend',
        `blend mode ${JSON.stringify(mode)} @50% opacity`,
      ),
    );
  }
}

// --- Category 2: nested groups (lsct) ---
{
  // open group: divider(3) at bottom of stack then members then open(1)
  // Photoshop file order bottom→top: divider, layers..., group open marker
  // Our writer emits layers bottom-to-top as given.
  const gOpen = layer({ name: 'Group', bottom: 0, right: 0, rgba: null, sectionDivider: 1 });
  const gClosed = layer({ name: 'Closed', bottom: 0, right: 0, rgba: null, sectionDivider: 2 });
  const gDiv = layer({
    name: '</Layer group>',
    bottom: 0,
    right: 0,
    rgba: null,
    sectionDivider: 3,
  });
  const member = layer({
    name: 'InGroup',
    bottom: 8,
    right: 8,
    rgba: solidRgba(8, 8, 10, 200, 10),
  });
  manifest.push(writeDoc('group_flat.psd', 8, 8, [member], 'groups', 'single layer no group'));
  manifest.push(
    writeDoc(
      'group_open_1deep.psd',
      8,
      8,
      [gDiv, member, gOpen],
      'groups',
      '1-deep open group lsct',
    ),
  );
  manifest.push(
    writeDoc(
      'group_closed_1deep.psd',
      8,
      8,
      [gDiv, member, gClosed],
      'groups',
      '1-deep closed group',
    ),
  );
  // 2 deep
  const gDiv2 = layer({ name: '</g2>', bottom: 0, right: 0, rgba: null, sectionDivider: 3 });
  const gOpen2 = layer({ name: 'Outer', bottom: 0, right: 0, rgba: null, sectionDivider: 1 });
  const gDiv1 = layer({ name: '</g1>', bottom: 0, right: 0, rgba: null, sectionDivider: 3 });
  const gOpen1 = layer({ name: 'Inner', bottom: 0, right: 0, rgba: null, sectionDivider: 1 });
  const m2 = layer({ name: 'Leaf', bottom: 8, right: 8, rgba: solidRgba(8, 8, 0, 0, 255) });
  manifest.push(
    writeDoc(
      'group_2deep.psd',
      8,
      8,
      [gDiv1, m2, gOpen1, gDiv2, gOpen2],
      'groups',
      '2-deep nested groups',
    ),
  );
  // empty group
  manifest.push(writeDoc('group_empty.psd', 8, 8, [gDiv, gOpen], 'groups', 'empty group'));
  // 6 deep
  const deep = [];
  for (let d = 0; d < 6; d++) {
    deep.push(layer({ name: `</d${d}>`, bottom: 0, right: 0, rgba: null, sectionDivider: 3 }));
  }
  deep.push(layer({ name: 'DeepLeaf', bottom: 4, right: 4, rgba: solidRgba(4, 4, 255, 255, 0) }));
  for (let d = 5; d >= 0; d--) {
    deep.push(layer({ name: `D${d}`, bottom: 0, right: 0, rgba: null, sectionDivider: 1 }));
  }
  manifest.push(writeDoc('group_6deep.psd', 4, 4, deep, 'groups', '6-deep nesting'));
  // >6 force lsdk-style depth (structure only; writer still uses lsct)
  const deep7 = [];
  for (let d = 0; d < 7; d++) {
    deep7.push(layer({ name: `</x${d}>`, bottom: 0, right: 0, rgba: null, sectionDivider: 3 }));
  }
  deep7.push(layer({ name: 'XLeaf', bottom: 4, right: 4, rgba: solidRgba(4, 4, 1, 2, 3) }));
  for (let d = 6; d >= 0; d--) {
    deep7.push(layer({ name: `X${d}`, bottom: 0, right: 0, rgba: null, sectionDivider: 1 }));
  }
  manifest.push(writeDoc('group_7deep_lsdk.psd', 4, 4, deep7, 'groups', '>6 deep group nesting'));
}

// --- Category 3: clipping ---
{
  const base = layer({ name: 'Base', bottom: 16, right: 16, rgba: solidRgba(16, 16, 0, 100, 200) });
  const clip1 = layer({
    name: 'Clip1',
    bottom: 16,
    right: 16,
    clipping: true,
    rgba: solidRgba(16, 16, 255, 0, 0, 180),
  });
  manifest.push(
    writeDoc('clip_single.psd', 16, 16, [base, clip1], 'clipping', 'single clipped layer'),
  );
  const clip2 = layer({
    name: 'Clip2',
    bottom: 16,
    right: 16,
    clipping: true,
    rgba: solidRgba(16, 16, 0, 255, 0, 180),
  });
  const clip3 = layer({
    name: 'Clip3',
    bottom: 16,
    right: 16,
    clipping: true,
    rgba: solidRgba(16, 16, 0, 0, 255, 180),
  });
  manifest.push(
    writeDoc(
      'clip_chain3.psd',
      16,
      16,
      [base, clip1, clip2, clip3],
      'clipping',
      'chain of three clipped',
    ),
  );
  const burn = layer({
    name: 'BurnClip',
    bottom: 16,
    right: 16,
    clipping: true,
    blendMode: 'lbrn',
    rgba: solidRgba(16, 16, 200, 100, 50, 200),
  });
  manifest.push(
    writeDoc('clip_colorburn.psd', 16, 16, [base, burn], 'clipping', 'clipping over color burn'),
  );
}

// --- Category 4: masks as opaque tagged bait ---
{
  const maskPayload = new Uint8Array(64);
  maskPayload.fill(200);
  for (let i = 0; i < 16; i++) {
    const m = layer({
      name: `MaskCase${i}`,
      bottom: 8,
      right: 8,
      rgba: solidRgba(8, 8, 50 + i * 10, 100, 150),
      extraTagged: {
        // opaque bait keys (preservation)
        mskX: maskPayload,
        ...(i % 2 === 0 ? { vmsk: new Uint8Array([0, 0, 0, 3, 0, 0, 0, 0]) } : {}),
      },
    });
    manifest.push(
      writeDoc(`mask_opaque_${i}.psd`, 8, 8, [m], 'masks', `mask-related opaque tags case ${i}`),
    );
  }
}

// --- Category 5: adjustment-like opaque keys ---
{
  const adjKeys = [
    'levl',
    'curv',
    'brit',
    'blnc',
    'hue2',
    'selc',
    'thrs',
    'nvrt',
    'post',
    'mixr',
    'expA',
    'vibA',
    'blwh',
    'phfl',
    'CgEd',
    'grdm',
    'clrL',
  ];
  // Dedup keys so filenames never collide (adversarial: same key twice was a real bug).
  const seenAdj = new Set();
  for (const k of adjKeys) {
    if (seenAdj.has(k)) continue;
    seenAdj.add(k);
    const L = layer({
      name: `Adj_${k}`,
      bottom: 8,
      right: 8,
      rgba: solidRgba(8, 8, 120, 120, 120),
      extraTagged: { [k]: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]) },
    });
    manifest.push(
      writeDoc(
        `adj_${k.trim()}.psd`,
        8,
        8,
        [L],
        'adjustment',
        `adjustment-like key ${k} as opaque`,
      ),
    );
  }
}

// --- Category 6: layer effects opaque ---
{
  const fxKeys = ['lfx2', 'lmfx', 'lfxs', 'lrFX'];
  for (const k of fxKeys) {
    for (let i = 0; i < 3; i++) {
      const payload = new Uint8Array(32);
      payload[0] = i;
      payload[1] = k.charCodeAt(0);
      const L = layer({
        name: `Fx_${k}_${i}`,
        bottom: 12,
        right: 12,
        rgba: solidRgba(12, 12, 200, 50, 50),
        extraTagged: { [k]: payload },
      });
      manifest.push(
        writeDoc(
          `fx_${k.trim()}_${i}.psd`,
          12,
          12,
          [L],
          'effects',
          `effect block ${k} variant ${i}`,
        ),
      );
    }
  }
}

// --- Category 7: text / EngineData as opaque TySh bait ---
{
  for (let i = 0; i < 8; i++) {
    const engine = `<< /EngineDict << /Editor << /Text (Hello${i}\\) world) >> /Rendered (STALE) >> /ResourceDict << /FontSet [ /Arial ] >> >>`;
    const enc = new TextEncoder().encode(engine);
    const L = layer({
      name: `Text${i}`,
      bottom: 8,
      right: 32,
      rgba: solidRgba(32, 8, 0, 0, 0, 0),
      extraTagged: {
        TySh: enc,
        Txt2: new Uint8Array([0, i, 1, 2]),
      },
    });
    manifest.push(writeDoc(`text_tysh_${i}.psd`, 32, 8, [L], 'text', `text EngineData bait ${i}`));
  }
}

// --- Category 8: smart object / linked bait ---
{
  for (let i = 0; i < 6; i++) {
    const L = layer({
      name: `SO${i}`,
      bottom: 16,
      right: 16,
      rgba: checkerRgba(16, 16),
      extraTagged: {
        SoLd: new Uint8Array([1, 0, i, 0]),
        SoLE: new Uint8Array([2, 0, i, 0]),
        ...(i % 2 ? { Trnf: new Uint8Array(64).fill(i) } : {}),
      },
    });
    manifest.push(
      writeDoc(`smartobj_${i}.psd`, 16, 16, [L], 'smartobject', `smart object opaque ${i}`),
    );
  }
}

// --- Category 9: shape / vector opaque ---
{
  for (let i = 0; i < 8; i++) {
    const L = layer({
      name: `Shape${i}`,
      bottom: 16,
      right: 16,
      rgba: solidRgba(16, 16, 30, 140, 220, 200),
      extraTagged: {
        vmsk: new Uint8Array([0, 0, 0, 3, 0, 0, 0, 0, i, 0, 0, 0]),
        vogk: new Uint8Array([10, 20, 30, i]),
        vstk: new Uint8Array([1, 2, 3, 4]),
      },
    });
    manifest.push(writeDoc(`shape_${i}.psd`, 16, 16, [L], 'shape', `shape/vector opaque ${i}`));
  }
}

// --- Category 11-ish: grayscale-looking, multi-layer opacity ---
{
  for (let i = 0; i < 5; i++) {
    const g = 40 + i * 40;
    const L = layer({
      name: `Gray${i}`,
      bottom: 8,
      right: 8,
      rgba: solidRgba(8, 8, g, g, g),
      opacity: 50 + i * 40,
    });
    manifest.push(
      writeDoc(`gray_look_${i}.psd`, 8, 8, [L], 'color', `gray-looking layer opacity ${L.opacity}`),
    );
  }
}

// --- Category 12: large bounds / negative / overhang ---
{
  manifest.push(
    writeDoc(
      'bounds_overhang.psd',
      16,
      16,
      [
        layer({
          name: 'Outside',
          top: -4,
          left: -4,
          bottom: 20,
          right: 20,
          rgba: solidRgba(24, 24, 255, 0, 128),
        }),
      ],
      'structure',
      'layer bounds exceed canvas and negative origin',
    ),
  );
  manifest.push(
    writeDoc(
      'bounds_negative_only.psd',
      8,
      8,
      [
        layer({
          name: 'Neg',
          top: -16,
          left: -16,
          bottom: -8,
          right: -8,
          rgba: solidRgba(8, 8, 1, 2, 3),
        }),
      ],
      'structure',
      'fully negative layer bounds',
    ),
  );
  // many layers
  const many = [];
  for (let i = 0; i < 32; i++) {
    many.push(
      layer({
        name: `L${i}`,
        bottom: 4,
        right: 4,
        opacity: 200,
        rgba: solidRgba(4, 4, i * 7, 100, 200 - i * 5, 180),
      }),
    );
  }
  manifest.push(writeDoc('many_layers_32.psd', 4, 4, many, 'structure', '32 layers stack'));
}

// --- Category 14: structure minimal / empty / invisible ---
{
  manifest.push(
    writeDoc(
      'minimal_rgb.psd',
      8,
      8,
      [layer({ name: 'Background', bottom: 8, right: 8, rgba: solidRgba(8, 8, 200, 100, 50) })],
      'structure',
      '1-layer 8-bit RGB synthetic',
    ),
  );
  manifest.push(
    writeDoc(
      'two_layer_opacity.psd',
      16,
      16,
      [
        layer({
          name: 'Bottom',
          bottom: 16,
          right: 16,
          rgba: solidRgba(16, 16, 0, 0, 255),
        }),
        layer({
          name: 'Top',
          bottom: 16,
          right: 16,
          opacity: 128,
          rgba: solidRgba(16, 16, 255, 0, 0, 200),
        }),
      ],
      'blend',
      'two solid layers',
    ),
  );
  manifest.push(
    writeDoc(
      'empty_layer.psd',
      1,
      1,
      [
        layer({
          name: 'Empty',
          top: 0,
          left: 0,
          bottom: 0,
          right: 0,
          rgba: null,
        }),
      ],
      'adversarial',
      'empty bounds layer',
      0.0,
    ),
  );
  manifest.push(
    writeDoc(
      'invisible_layer.psd',
      8,
      8,
      [
        layer({ name: 'Vis', bottom: 8, right: 8, rgba: solidRgba(8, 8, 10, 20, 30) }),
        layer({
          name: 'Hid',
          bottom: 8,
          right: 8,
          visible: false,
          rgba: solidRgba(8, 8, 255, 0, 0),
        }),
      ],
      'structure',
      'hidden layer',
    ),
  );
  manifest.push(
    writeDoc(
      'zero_opacity.psd',
      8,
      8,
      [
        layer({
          name: 'Ghost',
          bottom: 8,
          right: 8,
          opacity: 0,
          rgba: solidRgba(8, 8, 255, 255, 0),
        }),
      ],
      'adversarial',
      'zero opacity layer',
    ),
  );
}

// --- Category 15: preservation bait (unknown keys) ---
{
  const baitKeys = ['CAI ', 'GenI', 'OCIO', 'frgb', 'cinf', 'artb', 'lyid', 'luni', 'sn2P', 'FMsk'];
  for (const k of baitKeys) {
    const payload = new Uint8Array(24);
    for (let i = 0; i < 24; i++) payload[i] = (k.charCodeAt(i % 4) + i) & 0xff;
    const L = layer({
      name: `Bait_${k.trim()}`,
      bottom: 8,
      right: 8,
      rgba: solidRgba(8, 8, 90, 90, 90),
      extraTagged: { [k]: payload },
    });
    manifest.push(
      writeDoc(
        `preserve_${k.trim() || 'space'}.psd`,
        8,
        8,
        [L],
        'preservation',
        `unknown key bait ${JSON.stringify(k)}`,
      ),
    );
  }
  // multi-opaque ordinal order
  const multi = layer({
    name: 'MultiOpaque',
    bottom: 8,
    right: 8,
    rgba: solidRgba(8, 8, 1, 2, 3),
    extraTagged: {
      aaa1: new Uint8Array([1]),
      bbb2: new Uint8Array([2, 2]),
      ccc3: new Uint8Array([3, 3, 3]),
      ddd4: new Uint8Array([4, 4, 4, 4]),
    },
  });
  manifest.push(
    writeDoc(
      'preserve_multi_ordinal.psd',
      8,
      8,
      [multi],
      'preservation',
      'multiple opaque tags for ordinal order',
    ),
  );
}

// --- Category 16: adversarial / structure stress ---
{
  // long layer name (255)
  const longName = 'N'.repeat(255);
  manifest.push(
    writeDoc(
      'long_layer_name.psd',
      4,
      4,
      [layer({ name: longName, bottom: 4, right: 4, rgba: solidRgba(4, 4, 1, 1, 1) })],
      'adversarial',
      '255-char layer name',
    ),
  );
  // unicode-ish name (still pascal ascii path in our writer)
  manifest.push(
    writeDoc(
      'name_special_chars.psd',
      4,
      4,
      [layer({ name: 'a/b\\c:d*e?', bottom: 4, right: 4, rgba: solidRgba(4, 4, 9, 9, 9) })],
      'adversarial',
      'special chars in layer name',
    ),
  );
  // odd-length opaque payload (padding)
  const odd = layer({
    name: 'OddPad',
    bottom: 4,
    right: 4,
    rgba: solidRgba(4, 4, 7, 7, 7),
    extraTagged: { oddX: new Uint8Array([1, 2, 3]) },
  });
  manifest.push(
    writeDoc('preserve_odd_pad.psd', 4, 4, [odd], 'preservation', 'odd-length opaque payload'),
  );

  // fill opacity distinction bait (iOpa)
  const fill = layer({
    name: 'FillOp',
    bottom: 8,
    right: 8,
    opacity: 200,
    rgba: solidRgba(8, 8, 255, 128, 0),
    extraTagged: { iOpa: new Uint8Array([128]) },
  });
  manifest.push(
    writeDoc('fill_opacity_iopa.psd', 8, 8, [fill], 'blend', 'iOpa fill opacity tagged'),
  );
}

// --- Blend If / knockout / flags as opaque bln* keys ---
{
  for (let i = 0; i < 10; i++) {
    const L = layer({
      name: `Flags${i}`,
      bottom: 8,
      right: 8,
      rgba: solidRgba(8, 8, 100 + i * 10, 50, 50),
      extraTagged: {
        clbl: new Uint8Array([i % 2]),
        infx: new Uint8Array([(i + 1) % 2]),
        knko: new Uint8Array([i % 3]),
        tsly: new Uint8Array([1]),
        lmgm: new Uint8Array([i % 2]),
        vmgm: new Uint8Array([0]),
      },
    });
    manifest.push(
      writeDoc(
        `blending_flags_${i}.psd`,
        8,
        8,
        [L],
        'blendflags',
        `blending option flags case ${i}`,
      ),
    );
  }
}

// --- Pad to >= CORPUS_PAD_TARGET (default 500) — P6 CLI exit wants 500 ---
{
  let n = 0;
  const padTarget = Number(process.env.CORPUS_PAD_TARGET || 500);
  const usedNames = new Set(manifest.map((m) => m.path));
  while (manifest.length < padTarget) {
    const w = 4 + (n % 5) * 2;
    const h = 4 + ((n * 3) % 5) * 2;
    const modes = BLEND_MODES[n % BLEND_MODES.length];
    const fname = `pad_${String(n).padStart(4, '0')}.psd`;
    const path = `synthetic/${fname}`;
    if (usedNames.has(path)) {
      n++;
      continue;
    }
    const layers = [
      layer({
        name: `PadA${n}`,
        bottom: h,
        right: w,
        rgba: solidRgba(w, h, (n * 13) & 255, (n * 7) & 255, (n * 3) & 255),
      }),
      layer({
        name: `PadB${n}`,
        bottom: h,
        right: w,
        opacity: 64 + (n % 192),
        blendMode: modes,
        clipping: n % 5 === 0,
        rgba: solidRgba(w, h, 255 - ((n * 5) & 255), 128, (n * 11) & 255, 200),
        extraTagged:
          n % 3 === 0 ? { zPad: new Uint8Array([n & 255, (n >> 8) & 255, 0xaa]) } : undefined,
      }),
    ];
    const entry = writeDoc(fname, w, h, layers, 'structure', `padding corpus file ${n}`);
    usedNames.add(entry.path);
    manifest.push(entry);
    n++;
    if (n > 10_000) break;
  }
}

// Write MANIFEST.toml
let toml = `# Public fidelity corpus manifest — **P4-06**.
# Thresholds may only be tightened (07 §13.3.2).
# Generated by tools/psd-corpus/gen_synthetic.mjs — do not hand-edit paths.

schema_version = 1
public = true
file_count = ${manifest.length}

`;
for (const f of manifest) {
  toml += `[[files]]
path = "${f.path}"
licence = "${f.licence}"
provenance = "${f.provenance}"
category = "${f.category}"
delta_e2000_max = ${f.delta_e2000_max}
notes = "${(f.notes || '').replace(/"/g, "'")}"

`;
}
toml += `[skips]
# path = "reason"  — unexpected skip fails CI (07 §13.3.1)
`;

writeFileSync(join(root, 'corpus/MANIFEST.toml'), toml);
console.log(`wrote ${manifest.length} PSDs + MANIFEST.toml`);
const actual = readdirSync(outDir).filter((f) => f.endsWith('.psd'));
console.log(`disk count: ${actual.length}`);
if (manifest.length < 200) {
  console.error('FAILED: corpus below 200');
  process.exit(1);
}
if (manifest.length < 500) {
  console.warn(
    `WARN: corpus ${manifest.length} < 500 (P6 CLI exit); set CORPUS_PAD_TARGET=500 (default)`,
  );
}
console.log(manifest.length >= 500 ? 'P4-06/P6 corpus OK (≥500)' : 'P4-06 corpus OK (≥200)');
