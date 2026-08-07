# Phase 6 progress — exit-criteria hardening

**Last updated:** 2026-08-07  
**Tip:** `git log -1`

| ID | Status | Notes |
|---|---|---|
| P6-01..22 | **DONE** (CAF OUT) | See prior depth pass |
| **Exit: Actions fidelity** | **DONE** | `history/actions.rs` 30-step play identical on two docs |
| **Exit: CLI 200** | **DONE** | `REQUIRE_CLI_200=1` processes 200 synthetic PSDs, 0 crashes |
| **Exit: Sandbox** | **DONE** | CLI + script host smoke |
| **Exit: Recordability CI** | **DONE** | report.mjs + rust seed_audits_clean |
| **Exit: Format matrix** | **DONE** | generated md |
| **Exit: Batch bound retain** | **DONE** | batchRunner O(1) retain smoke |
| **Exit: 32-bit linear** | **DONE** | A2 unit test |

## Verification
```
cargo test -p psyclone-core --lib   # 340+
cargo clippy -p psyclone-core --all-targets -- -D warnings
REQUIRE_CLI_200=1 node apps/cli/src/main.mjs --script x.ts --input corpus/synthetic --out target/cli-out --max-files 200
node packages/scripting/scripts/smoke.mjs
node tests/cli/batch-smoke.mjs
node tools/recordability/report.mjs
```
