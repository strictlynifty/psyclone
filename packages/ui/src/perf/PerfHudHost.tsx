/**
 * The React shim that mounts the imperative perf HUD — **P0-31**.
 *
 * Spec: [`03-Architecture-Overview.md` §14.2] ("The HUD is an overlay canvas, not a
 * React tree — it is a per-frame path and Spine Rule 2 applies to it too"),
 * [`08` §B.4.3], `09` §4 Phase 0 **exit criterion 10**.
 *
 * # This component renders once per toggle, never per frame
 *
 * It returns exactly one empty `<div>` and mounts `createPerfHud()` into it from an
 * effect. Everything the HUD displays is written by `perfHud.ts` directly into DOM text
 * nodes and canvas pixels, outside React's knowledge — so React commits when the user
 * presses `Ctrl/⌘+Alt+P` and at no other time.
 *
 * The alternative — a component holding `useState<FrameStats>` updated from a
 * `requestAnimationFrame` callback — is the exact anti-pattern CLAUDE.md §9 names
 * ("a state update from a per-frame callback silently puts React in the render loop")
 * and `11` §6.10 lists. It would also be the *easier* thing to write, which is why the
 * property is asserted by a test (`packages/ui/test/perfHud.test.tsx`) rather than left
 * to review.
 *
 * # Subscription shape
 *
 * `perfHudOpen` is read with a **selector** (ADR-016, `03` §7.2). A whole-store
 * subscription here would re-render the host whenever the core banner changed, which is
 * harmless today and is the seed of the Phase 2 defect `03` R6 rates high/high.
 */

import { useEffect, useRef } from 'react';

import { CoreClient } from '@psyclone/core-bindings';
import { selectPerfHudOpen, useSessionStore } from '@psyclone/ui-state';

import { coreHandle } from '../app/coreConnection.js';
import { createHudSources } from './hud/hudSources.js';
import { createPerfHud, type PerfHud } from './hud/perfHud.js';

/**
 * `03` §14.2's "Job queue depth per tier", Phase 0 form.
 *
 * `CoreClient.pendingCommandTotal()` is the only queue that exists before P1-24's
 * scheduler: commands buffered in open batches, waiting for one of `03` §6.3's four
 * flush triggers. There is no document in Phase 0, so this is legitimately 0 and the
 * HUD says `0 pending` rather than pretending to a tier breakdown it cannot produce.
 *
 * `instanceof` rather than a cast: `coreHandle()` is typed as the `03` §6 contract
 * (`CoreHandle`), which does not — and should not — carry a diagnostic accessor.
 */
function jobQueueDepth(): number {
  const handle = coreHandle();
  return handle instanceof CoreClient ? handle.pendingCommandTotal() : 0;
}

/** Mounts and unmounts the HUD. Renders one element; never re-renders per frame. */
export function PerfHudHost() {
  const open = useSessionStore(selectPerfHudOpen);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hudRef = useRef<PerfHud | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!open || container === null) return;

    // P1-22 present session owns the frame ring — do not double-drive it.
    const hud = createPerfHud(container, createHudSources(jobQueueDepth), {
      driveFrameRing: false,
    });
    hudRef.current = hud;
    return () => {
      hudRef.current = null;
      hud.destroy();
    };
  }, [open]);

  // `03` §14.2: "off by default, no measurable cost when off (counters are updated
  // regardless — they are atomics — but nothing is formatted or rendered)". The empty
  // host div is the whole cost when closed.
  return <div ref={containerRef} className="psy-hud-host" data-testid="perf-hud-host" />;
}
