/**
 * The generated wire contract, asserted as an artifact.
 *
 * Spec: [`03-Architecture-Overview.md` §6.7] (the contract is "an artifact, not a
 * convention"), [`09-Implementation-Roadmap.md`] §4 Phase 0 **exit criterion 14** —
 * "`packages/shared-types` exports `LayerId`, `FracIndex`, `LayerPosition` and `Patch`
 * **from the generator rather than by hand** (P0-30)" — and **ADR-032**.
 *
 * Why this exists alongside CI's codegen-drift check: drift catches a *stale* file, not a
 * *missing* one. Delete a type from `export_ts.rs`, re-run the generator, commit, and the
 * drift check is perfectly happy. These assertions are the part that notices.
 *
 * They are deliberately assertions about the emitted text. Type-level assertions would be
 * stronger, but the generated types are erased at runtime and the test directories are
 * outside `tsc -b`'s project includes, so a type-level test here would compile nothing and
 * assert nothing — a green check that means nothing, which the CI header already warns
 * against.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src');
const GENERATED = join(SRC, 'generated');

const read = (name: string): string => readFileSync(join(GENERATED, name), 'utf8');

describe('the generated wire contract', () => {
  it('exports the four types Phase 0 exit criterion 14 names', () => {
    const barrel = readFileSync(join(SRC, 'index.ts'), 'utf8');
    for (const name of ['LayerId', 'FracIndex', 'LayerPosition', 'Patch']) {
      expect(barrel, `${name} is missing from the barrel`).toContain(`./generated/${name}`);
      expect(read(`${name}.ts`)).toContain(`export type ${name}`);
    }
  });

  it('every generated file says it is generated', () => {
    // 03 §6.7 / CLAUDE.md §10: hand-editing this package is a build failure, so every
    // file has to say so where a reader will actually see it.
    for (const entry of readdirSync(GENERATED)) {
      if (!entry.endsWith('.ts')) continue;
      expect(read(entry).startsWith('// GENERATED FILE'), `${entry} lacks the banner`).toBe(true);
    }
  });

  it('ids are branded strings, not bare strings (Spine §6, ADR-029)', () => {
    for (const name of ['LayerId', 'DocumentId', 'HistoryEntryId', 'FracIndex']) {
      expect(read(`${name}.ts`)).toContain(`__brand: '${name}'`);
    }
  });

  it('a layer position carries parent and frac as one type (ADR-030)', () => {
    const position = read('LayerPosition.ts');
    expect(position).toContain('parent: LayerId | null');
    expect(position).toContain('frac: FracIndex');
  });

  it('the patch vocabulary is exactly five members (ADR-032)', () => {
    // ADR-032's revisit clause names the failure mode: "the exhaustiveness test becomes a
    // rubber stamp because a `Patch::Opaque` escape hatch gets added". A sixth `op:` here
    // is that, arriving.
    const ops = [...read('Patch.ts').matchAll(/^\s*op: '(\w+)';$/gm)].map((m) => m[1]);
    expect(ops).toEqual(['SetProperty', 'SetPosition', 'SetBlobRef', 'Insert', 'Delete']);
  });

  it('no arena handle reached TypeScript (ADR-029 rule 4, INV-41)', () => {
    // The Rust type has no Serialize and no TS impl, so this cannot happen by accident.
    // It can happen on purpose, which is what this notices. `tools/arch-check` asserts the
    // same thing from the other side.
    for (const entry of readdirSync(GENERATED)) {
      if (!entry.endsWith('.ts')) continue;
      expect(read(entry), `${entry} mentions LayerHandle`).not.toMatch(/\bLayerHandle\b/);
    }
  });
});
