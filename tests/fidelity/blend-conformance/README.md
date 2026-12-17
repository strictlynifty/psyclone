# 27-mode blend conformance (P1-33)

Authoritative vectors: `tests/fixtures/blend-vectors.json` (`05` §14).

- **CPU / table:** `cargo test -p psyclone-testkit --test blend_conformance`
- **CPU compositor:** `cargo test -p psyclone-core --lib composite::cpu`
- **Runner:** `pnpm test:fidelity`

GPU ΔE tiers require a real adapter (e2e).
