/**
 * Tool icons — **P2-01** chrome.
 *
 * Sources:
 * - `design-mockup/icons.jpg` sliced sheet (brush, eraser, clone, eyedropper, marquee)
 * - Original neon SVG for remaining tools
 *
 * Legal: original Psyclone mark + original line icons. Not Adobe glyph copies.
 * Mockups under `mockup/` and `design-mockup/` are design reference; these assets
 * are the extracted/original icons wired into the live shell.
 */

import type { ReactNode } from 'react';

import sheetBrush from '../assets/icons/sheet-brush.png';
import sheetClone from '../assets/icons/sheet-clone.png';
import sheetEraser from '../assets/icons/sheet-eraser.png';
import sheetEyedropper from '../assets/icons/sheet-eyedropper.png';
import sheetMarquee from '../assets/icons/sheet-marquee.png';

const STROKE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function Svg({ children, label }: { children: ReactNode; label: string }): ReactNode {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      aria-hidden
      focusable="false"
      className="psy-tool-icon-svg"
      role="img"
    >
      <title>{label}</title>
      {children}
    </svg>
  );
}

function RasterIcon({ src, label }: { src: string; label: string }): ReactNode {
  return (
    <img
      src={src}
      alt=""
      width={20}
      height={20}
      className="psy-tool-icon-img"
      draggable={false}
      title={label}
    />
  );
}

const SHEET: Record<string, string> = {
  brush: sheetBrush,
  eraser: sheetEraser,
  clone: sheetClone,
  eyedropper: sheetEyedropper,
  marquee: sheetMarquee,
};

export function ToolIcon({ id, label }: { id: string; label: string }): ReactNode {
  const sheet = SHEET[id];
  if (sheet) return <RasterIcon src={sheet} label={label} />;

  switch (id) {
    case 'pencil':
      return (
        <Svg label={label}>
          <path {...STROKE} d="M4 20l1.5-5.5L16 4.5a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L9.5 18.5 4 20z" />
          <path {...STROKE} d="M13.5 7.5l3 3" />
        </Svg>
      );
    case 'smudge':
      return (
        <Svg label={label}>
          <path {...STROKE} d="M5 18c2-4 4-6 6-6s3 3 5 6" />
          <path {...STROKE} d="M8 8c1.5 2 3 3 4 3s2-2 4-4" />
          <circle {...STROKE} cx="7" cy="7" r="1.2" />
        </Svg>
      );
    case 'bucket':
      return (
        <Svg label={label}>
          <path {...STROKE} d="M4 11l6-6 8 8-4 4H8l-4-6z" />
          <path {...STROKE} d="M14 17c1.5 2 3 3 4 3s2-1 2-2.5" />
        </Svg>
      );
    case 'wand':
      return (
        <Svg label={label}>
          <path {...STROKE} d="M5 19L14 10" />
          <path {...STROKE} d="M14 10l2-5 2 2-5 2z" />
          <path {...STROKE} d="M17 5l1-2M20 7l2 1M18 9l1 2" />
        </Svg>
      );
    case 'gradient':
      return (
        <Svg label={label}>
          <rect {...STROKE} x="5" y="5" width="14" height="14" rx="1" />
          <path {...STROKE} d="M5 12h14" opacity={0.5} />
          <path d="M5 5h14v7H5z" fill="currentColor" opacity={0.35} stroke="none" />
        </Svg>
      );
    case 'ellipse':
      return (
        <Svg label={label}>
          <ellipse {...STROKE} cx="12" cy="12" rx="8" ry="6" />
        </Svg>
      );
    case 'lasso':
      return (
        <Svg label={label}>
          <path {...STROKE} d="M7 16c-2-3-1-8 3-9s7 2 7 6-3 6-6 5c-1 0-2 1-2 2" />
          <circle {...STROKE} cx="9" cy="18" r="1.2" />
        </Svg>
      );
    case 'hand':
      return (
        <Svg label={label}>
          <path
            {...STROKE}
            d="M8 11V7a1 1 0 0 1 2 0v3M10 10V5.5a1 1 0 0 1 2 0V10M12 10V6a1 1 0 0 1 2 0v5M14 11V8a1 1 0 0 1 2 0v6c0 3-2 5-5 5h-1c-2.5 0-4-1.5-4-4v-4a1 1 0 0 1 2 0"
          />
        </Svg>
      );
    case 'zoom':
      return (
        <Svg label={label}>
          <circle {...STROKE} cx="11" cy="11" r="6" />
          <path {...STROKE} d="M16 16l4 4" />
          <path {...STROKE} d="M11 8v6M8 11h6" />
        </Svg>
      );
    default:
      return (
        <Svg label={label}>
          <circle {...STROKE} cx="12" cy="12" r="7" />
        </Svg>
      );
  }
}
