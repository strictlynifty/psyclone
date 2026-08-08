/**
 * Toolbar slots with flyout members — `02` §5.1 + mockup TOOL_SLOTS.
 *
 * Only **live** tools (those with a viewport/paint path) appear here.
 * A slot with >1 member shows a triangle and opens a flyout (long-press /
 * right-click / drag); Alt-click cycles without opening the flyout.
 */

export type ToolLabelKey = `tool.${string}`;

export type ToolbarMember = {
  readonly id: string;
  readonly labelKey: ToolLabelKey;
  readonly cursor: string;
};

export type ToolbarSlot = {
  /** Stable slot id (group), not necessarily the active tool id. */
  readonly id: string;
  /** Group accelerator letter (`02` §5.1), lowercase; null = no letter. */
  readonly groupKey: string | null;
  /** Visual separator before this slot. */
  readonly sepBefore?: boolean;
  readonly members: readonly ToolbarMember[];
};

/**
 * Canonical toolbar order. Flyout membership matches keyboard groups in
 * `toolKeyboard.ts` (kept in sync via tests).
 */
export const TOOLBAR_SLOTS: readonly ToolbarSlot[] = [
  {
    id: 'move',
    groupKey: 'v',
    members: [{ id: 'move', labelKey: 'tool.move', cursor: 'move' }],
  },
  {
    id: 'marquee',
    groupKey: 'm',
    members: [
      { id: 'marquee', labelKey: 'tool.marquee', cursor: 'crosshair' },
      { id: 'ellipse', labelKey: 'tool.ellipse', cursor: 'crosshair' },
    ],
  },
  {
    id: 'lasso',
    groupKey: 'l',
    members: [
      { id: 'lasso', labelKey: 'tool.lasso', cursor: 'crosshair' },
      { id: 'magneticLasso', labelKey: 'tool.magneticLasso', cursor: 'crosshair' },
    ],
  },
  {
    id: 'quickSelect',
    groupKey: 'w',
    members: [
      { id: 'wand', labelKey: 'tool.wand', cursor: 'cell' },
      { id: 'quickSelect', labelKey: 'tool.quickSelect', cursor: 'crosshair' },
    ],
  },
  {
    id: 'crop',
    groupKey: 'c',
    sepBefore: true,
    members: [{ id: 'crop', labelKey: 'tool.crop', cursor: 'crosshair' }],
  },
  {
    id: 'eyedropper',
    groupKey: 'i',
    members: [
      { id: 'eyedropper', labelKey: 'tool.eyedropper', cursor: 'crosshair' },
      { id: 'colorSampler', labelKey: 'tool.colorSampler', cursor: 'crosshair' },
    ],
  },
  {
    id: 'healing',
    groupKey: 'j',
    sepBefore: true,
    members: [
      { id: 'spotHeal', labelKey: 'tool.spotHeal', cursor: 'crosshair' },
      { id: 'heal', labelKey: 'tool.heal', cursor: 'crosshair' },
      { id: 'patch', labelKey: 'tool.patch', cursor: 'crosshair' },
      { id: 'redEye', labelKey: 'tool.redEye', cursor: 'crosshair' },
    ],
  },
  {
    id: 'brush',
    groupKey: 'b',
    members: [
      { id: 'brush', labelKey: 'tool.brush', cursor: 'crosshair' },
      { id: 'pencil', labelKey: 'tool.pencil', cursor: 'crosshair' },
    ],
  },
  {
    id: 'clone',
    groupKey: 's',
    members: [{ id: 'clone', labelKey: 'tool.clone', cursor: 'crosshair' }],
  },
  {
    id: 'eraser',
    groupKey: 'e',
    members: [
      { id: 'eraser', labelKey: 'tool.eraser', cursor: 'cell' },
      { id: 'backgroundEraser', labelKey: 'tool.backgroundEraser', cursor: 'cell' },
      { id: 'magicEraser', labelKey: 'tool.magicEraser', cursor: 'cell' },
    ],
  },
  {
    id: 'gradient',
    groupKey: 'g',
    members: [
      { id: 'gradient', labelKey: 'tool.gradient', cursor: 'crosshair' },
      { id: 'bucket', labelKey: 'tool.bucket', cursor: 'cell' },
    ],
  },
  {
    id: 'smudge',
    groupKey: null,
    members: [{ id: 'smudge', labelKey: 'tool.smudge', cursor: 'cell' }],
  },
  {
    id: 'pen',
    groupKey: 'p',
    sepBefore: true,
    members: [
      { id: 'pen', labelKey: 'tool.pen', cursor: 'crosshair' },
      { id: 'freeformPen', labelKey: 'tool.freeformPen', cursor: 'crosshair' },
      { id: 'curvaturePen', labelKey: 'tool.curvaturePen', cursor: 'crosshair' },
      { id: 'addAnchor', labelKey: 'tool.addAnchor', cursor: 'crosshair' },
      { id: 'deleteAnchor', labelKey: 'tool.deleteAnchor', cursor: 'crosshair' },
      { id: 'convertAnchor', labelKey: 'tool.convertAnchor', cursor: 'crosshair' },
    ],
  },
  {
    id: 'type',
    groupKey: 't',
    members: [
      { id: 'type', labelKey: 'tool.typeHorizontal', cursor: 'text' },
      { id: 'typeVertical', labelKey: 'tool.typeVertical', cursor: 'text' },
      { id: 'typeMask', labelKey: 'tool.typeMask', cursor: 'text' },
      { id: 'typeVerticalMask', labelKey: 'tool.typeVerticalMask', cursor: 'text' },
    ],
  },
  {
    id: 'pathSelect',
    groupKey: 'a',
    members: [{ id: 'pathSelect', labelKey: 'tool.pathSelect', cursor: 'default' }],
  },
  {
    id: 'shape',
    groupKey: 'u',
    members: [
      { id: 'shape', labelKey: 'tool.shapeRect', cursor: 'crosshair' },
      { id: 'shapeEllipse', labelKey: 'tool.shapeEllipse', cursor: 'crosshair' },
      { id: 'shapePolygon', labelKey: 'tool.shapePolygon', cursor: 'crosshair' },
      { id: 'shapeLine', labelKey: 'tool.shapeLine', cursor: 'crosshair' },
    ],
  },
  {
    id: 'hand',
    groupKey: 'h',
    sepBefore: true,
    members: [{ id: 'hand', labelKey: 'tool.hand', cursor: 'grab' }],
  },
  {
    id: 'zoom',
    groupKey: 'z',
    members: [{ id: 'zoom', labelKey: 'tool.zoom', cursor: 'zoom-in' }],
  },
] as const;

/** Flat: tool id → slot. */
const SLOT_BY_TOOL = new Map<string, ToolbarSlot>();
for (const slot of TOOLBAR_SLOTS) {
  for (const m of slot.members) {
    SLOT_BY_TOOL.set(m.id, slot);
  }
}

export function slotForTool(toolId: string): ToolbarSlot | undefined {
  return SLOT_BY_TOOL.get(toolId);
}

export function primaryMember(slot: ToolbarSlot): ToolbarMember {
  return slot.members[0]!;
}

/**
 * Which tool icon a slot should show.
 * If the active tool is in this slot, show it; else last-used; else primary.
 */
export function displayMemberId(
  slot: ToolbarSlot,
  activeToolId: string,
  lastUsedId: string | undefined,
): string {
  if (slot.members.some((m) => m.id === activeToolId)) {
    return activeToolId;
  }
  if (lastUsedId && slot.members.some((m) => m.id === lastUsedId)) {
    return lastUsedId;
  }
  return primaryMember(slot).id;
}

export function cycleNextMember(
  slot: ToolbarSlot,
  currentToolId: string,
): string {
  const ids = slot.members.map((m) => m.id);
  const idx = ids.indexOf(currentToolId);
  const base = idx >= 0 ? idx : 0;
  return ids[(base + 1) % ids.length]!;
}

/** All live tool ids (for keyboard allow-list). */
export function allLiveToolIds(): readonly string[] {
  return TOOLBAR_SLOTS.flatMap((s) => s.members.map((m) => m.id));
}

/**
 * Flyout groups for Shift+letter cycling — multi-member slots only,
 * single-member slots omitted (plain letter still works via letter map).
 */
export function flyoutGroupsFromSlots(): ReadonlyArray<readonly string[]> {
  return TOOLBAR_SLOTS.filter((s) => s.members.length > 1).map((s) =>
    s.members.map((m) => m.id),
  );
}
