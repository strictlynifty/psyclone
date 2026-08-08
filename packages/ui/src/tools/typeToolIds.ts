/**
 * Type toolbar flyout → typeToolSettings flags (`02` §5.1 Type slot).
 */

export const TYPE_TOOL_IDS = [
  'type',
  'typeVertical',
  'typeMask',
  'typeVerticalMask',
] as const;

export type TypeToolId = (typeof TYPE_TOOL_IDS)[number];

export function isTypeToolId(toolId: string): boolean {
  return (TYPE_TOOL_IDS as readonly string[]).includes(toolId);
}

export function applyTypeToolIdToSettings(
  toolId: string,
  settings: { vertical: boolean; typeMask: boolean },
): void {
  switch (toolId) {
    case 'typeVertical':
      settings.vertical = true;
      settings.typeMask = false;
      break;
    case 'typeMask':
      settings.vertical = false;
      settings.typeMask = true;
      break;
    case 'typeVerticalMask':
      settings.vertical = true;
      settings.typeMask = true;
      break;
    case 'type':
    default:
      settings.vertical = false;
      settings.typeMask = false;
      break;
  }
}

export function toolIdFromTypeSettings(vertical: boolean, typeMask: boolean): TypeToolId {
  if (vertical && typeMask) return 'typeVerticalMask';
  if (vertical) return 'typeVertical';
  if (typeMask) return 'typeMask';
  return 'type';
}
