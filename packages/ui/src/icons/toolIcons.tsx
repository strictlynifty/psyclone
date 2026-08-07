/**
 * Tool icons — paths from `mockup/psyclone-components.html` (monochrome SVG).
 * currentColor only — no raster cyan sheet, no glow.
 */

import type { ReactNode } from 'react';

import { MOCKUP_ICONS, TOOL_TO_ICON, type MockupIconId } from './mockupIcons.js';

export function MockupIcon({
  id,
  label,
  size = 20,
}: {
  id: MockupIconId;
  label?: string;
  size?: number;
}): ReactNode {
  const inner = MOCKUP_ICONS[id];
  if (!inner) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      focusable="false"
      className="psy-tool-icon-svg"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
    >
      {label ? <title>{label}</title> : null}
      <g
        // Paths authored for currentColor; fill="currentColor" where needed in markup.
        dangerouslySetInnerHTML={{ __html: inner }}
      />
    </svg>
  );
}

export function ToolIcon({ id, label }: { id: string; label: string }): ReactNode {
  const iconId = TOOL_TO_ICON[id] ?? 'brush';
  return <MockupIcon id={iconId} label={label} size={20} />;
}

export { MOCKUP_ICONS, TOOL_TO_ICON } from './mockupIcons.js';
export type { MockupIconId } from './mockupIcons.js';
