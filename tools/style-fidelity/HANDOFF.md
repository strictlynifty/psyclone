# Style fidelity handoff — exit #1

**Never self-bless.** Spine trap: do not rename `case-NN.out.rgba` → `case-NN.rgba`.

## Ready on this machine

```bash
# Determinism (always):
cargo test -p psyclone-core --lib style::fidelity

# Emit candidates only:
node tools/style-fidelity/emit-candidates.mjs

# Checksum manifest for operators:
node tools/style-fidelity/manifest-candidates.mjs
```

## Operator steps (Photoshop licence required)

1. Point Photoshop at a 64×64 (or `PSYCLONE_STYLE_SIZE`) document matching each of the 40 cases in the style fidelity suite (see `crates/psyclone-core/src/style/fidelity.rs` case table).
2. Export **raw straight RGBA8** bytes as `case-00.rgba` … `case-39.rgba`.
3. Place them in a directory next to optional `case-NN.out.rgba` candidates.
4. Compare:

```bash
set PSYCLONE_STYLE_GOLDENS=D:\path\to\goldens
node tools/style-fidelity/run.mjs
```

Pass only if **max |Δ| ≤ 2** on all compared cases.

## Product-complete claim

Exit #1 stays **Partial** until this handoff is run on a Photoshop-equipped machine. The repo only ships candidates + determinism + tooling.
