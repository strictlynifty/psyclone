#!/usr/bin/env node
// `pnpm test:fidelity` — the PSD conformance corpus round-trip.
//
// Spec: 10-Testing-Strategy.md §6, 07 §13.
//
// NOT IMPLEMENTED in Phase 0. There is no PSD code (09 §4 Phase 0 scope-out: "Any PSD
// code beyond a crate stub") and no corpus (10 §12.2: large binaries are fetched on
// demand, not committed).
//
// The three things this must get right when it is written, because each is a trap:
//   * `10` §6.5 — **compare the model, not the bytes.** A byte-diff of two PSDs written
//     by different implementations is noise; the fingerprint of the parsed document is
//     the signal.
//   * `10` §6.3 — the declared-skip mechanism. A file we knowingly cannot handle is
//     declared, with a reason, not silently excluded.
//   * `07` §13.1 — the private corpus tier has access control, and its artefacts are
//     retained 7 days with metadata only after.

console.error(
  'test:fidelity is not implemented in Phase 0.\n\n' +
    '  09 §4 Phase 0 scopes out "any PSD code beyond a crate stub", and 10 §12.2 keeps\n' +
    '  the corpus out of the repository (fetch-on-demand, not Git LFS).\n' +
    '  This becomes a blocking gate at G3, after Phase 4 (09 §6.3).',
);
process.exit(1);
