import { describe, expect, it } from 'vitest';

import {
  cycleNextMember,
  displayMemberId,
  flyoutGroupsFromSlots,
  slotForTool,
  TOOLBAR_SLOTS,
} from '../src/tools/toolbarSlots.js';
import { TOOL_FLYOUT_GROUPS, TOOL_LETTER_MAP } from '../src/tools/toolKeyboard.js';

describe('toolbarSlots', () => {
  it('collapses many pen tools into one slot', () => {
    const pen = TOOLBAR_SLOTS.find((s) => s.id === 'pen');
    expect(pen).toBeDefined();
    expect(pen!.members.map((m) => m.id)).toEqual([
      'pen',
      'freeformPen',
      'curvaturePen',
      'addAnchor',
      'deleteAnchor',
      'convertAnchor',
    ]);
  });

  it('has fewer slots than live tool members', () => {
    const members = TOOLBAR_SLOTS.flatMap((s) => s.members).length;
    expect(TOOLBAR_SLOTS.length).toBeLessThan(members);
    // Pen alone accounts for 6 → 1; overall should be well under flat count.
    expect(TOOLBAR_SLOTS.length).toBeLessThanOrEqual(20);
  });

  it('displayMemberId prefers active when in slot', () => {
    const pen = slotForTool('pen')!;
    expect(displayMemberId(pen, 'freeformPen', 'pen')).toBe('freeformPen');
    expect(displayMemberId(pen, 'brush', 'curvaturePen')).toBe('curvaturePen');
    expect(displayMemberId(pen, 'brush', undefined)).toBe('pen');
  });

  it('cycleNextMember wraps', () => {
    const heal = slotForTool('spotHeal')!;
    expect(cycleNextMember(heal, 'spotHeal')).toBe('heal');
    expect(cycleNextMember(heal, 'redEye')).toBe('spotHeal');
  });

  it('keyboard flyout groups stay in sync with slots', () => {
    expect(TOOL_FLYOUT_GROUPS).toEqual(flyoutGroupsFromSlots());
    // Group letter primary matches first member of that slot.
    for (const slot of TOOLBAR_SLOTS) {
      if (!slot.groupKey) continue;
      expect(TOOL_LETTER_MAP[slot.groupKey]).toBe(slot.members[0]!.id);
    }
  });

  it('separators only appear before intentional group breaks', () => {
    const seps = TOOLBAR_SLOTS.filter((s) => s.sepBefore).map((s) => s.id);
    expect(seps).toEqual(['crop', 'healing', 'pen', 'hand']);
  });
});
