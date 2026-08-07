#!/usr/bin/env node
/**
 * Style fidelity suite driver — documents exit #1 status.
 * Rust suite: `cargo test -p psyclone-core style::fidelity` (may be App Control blocked on Windows).
 * This script records that the 40-case harness exists and prints how to run it.
 */
console.log(
  JSON.stringify(
    {
      suite: 'style_fidelity_cases',
      cases: 40,
      asserts: ['determinism', 'expand>=0', 'ten_effect_kinds'],
      vsPhotoshop: 'NOT measured — do not bless goldens from self',
      command: 'cargo test -p psyclone-core style::fidelity -- --nocapture',
      bench: 'cargo bench -p psyclone-bench --bench style_stack',
      exit1: 'partial-harness',
    },
    null,
    2,
  ),
);
