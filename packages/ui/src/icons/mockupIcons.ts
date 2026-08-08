/**
 * Icon paths from `mockup/psyclone-components.html` (`window.PYS.icons`).
 *
 * Flat monochrome `currentColor` strokes — §6.2: no glow, not the cyan
 * design-mockup/icons.jpg raster sheet.
 */

export type MockupIconId =
  | 'brush'
  | 'eraser'
  | 'clone-source'
  | 'pen'
  | 'transform'
  | 'marquee'
  | 'layers'
  | 'layer-duplicate'
  | 'crop'
  | 'move'
  | 'lasso'
  | 'magic-wand'
  | 'eyedropper'
  | 'healing'
  | 'history-brush'
  | 'gradient'
  | 'dodge'
  | 'type'
  | 'path-select'
  | 'shape'
  | 'hand'
  | 'zoom'
  | 'blur'
  | 'stamp'
  | 'chevron-down'
  | 'chevron-right'
  | 'check'
  | 'close'
  | 'plus'
  | 'search'
  | 'gear'
  | 'lock'
  | 'eye'
  | 'warning-triangle'
  | 'kebab'
  | 'drag-handle'
  | 'info-circle'
  | 'bucket'
  | 'ellipse';

/** Inner SVG markup (paths) for viewBox 0 0 24 24. */
export const MOCKUP_ICONS: Record<MockupIconId, string> = {
  brush:
    '<path d="M5 19.5 12.5 12"/><path d="M12.5 12 18.8 5.7a2.4 2.4 0 0 1 3.4 3.4L15.9 15.4"/><path d="M12.5 12c1.4 1.4 1.4 3.7 0 5.1-1.2 1.2-3.1 1.4-4.5.5"/>',
  eraser:
    '<path d="M8 20h9l6-6-8-8-11 11z"/><path d="M12 20 6 14"/>',
  'clone-source':
    '<circle cx="7" cy="15" r="3.1"/><circle cx="17" cy="8" r="3.1"/><path d="M9.7 12.9 14.3 10.1" stroke-dasharray="1.8 1.8"/>',
  pen: '<path d="M4 20 6 15 15 6l3 3-9 9-5 2z"/><path d="M13 8l3 3"/>',
  transform:
    '<rect x="6" y="6" width="12" height="12" fill="none"/><circle cx="6" cy="6" r="1.1" stroke="none" fill="currentColor"/><circle cx="12" cy="6" r="1.1" stroke="none" fill="currentColor"/><circle cx="18" cy="6" r="1.1" stroke="none" fill="currentColor"/><circle cx="6" cy="12" r="1.1" stroke="none" fill="currentColor"/><circle cx="18" cy="12" r="1.1" stroke="none" fill="currentColor"/><circle cx="6" cy="18" r="1.1" stroke="none" fill="currentColor"/><circle cx="12" cy="18" r="1.1" stroke="none" fill="currentColor"/><circle cx="18" cy="18" r="1.1" stroke="none" fill="currentColor"/>',
  marquee:
    '<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 2.2"/><path d="M13 13 20 20"/><path d="M13 13l7.5 2.2-2.2 2.2z" stroke="none" fill="currentColor"/>',
  layers:
    '<path d="M12 4 21 9 12 14 3 9z"/><path d="M3 13l9 5 9-5"/><path d="M3 17l9 5 9-5"/>',
  'layer-duplicate':
    '<rect x="4" y="4" width="11" height="11" rx="1.5"/><rect x="9" y="9" width="11" height="11" rx="1.5"/><path d="M14.5 12v5M12 14.5h5"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
  move: '<path d="M12 3v18M3 12h18"/><path d="M12 3l-2.3 2.3M12 3l2.3 2.3M12 21l-2.3-2.3M12 21l2.3-2.3M3 12l2.3-2.3M3 12l2.3 2.3M21 12l-2.3-2.3M21 12l-2.3 2.3"/>',
  lasso:
    '<path d="M12 4c-4.4 0-8 2.7-8 6s3.6 6 8 6c1 0 2-.1 2.8-.4"/><path d="M14 15.5c1 .3 1.6 1.1 1.5 2-.1 1.1-1.2 1.9-2.5 1.7-1-.1-1.7-.9-1.6-1.8"/><circle cx="6" cy="18" r="1.3" stroke="none" fill="currentColor"/>',
  'magic-wand':
    '<path d="M5 19 15 9"/><path d="M17 4l.6 1.7L19 6.3l-1.4.6-.6 1.6-.6-1.6L15 6.3l1.4-.6z" stroke="none" fill="currentColor"/><path d="M20.2 10l.4 1 1 .4-1 .4-.4 1-.4-1-1-.4 1-.4z" stroke="none" fill="currentColor"/>',
  eyedropper:
    '<path d="M14.5 6.5 17 4a2.1 2.1 0 0 1 3 3l-2.5 2.5"/><path d="M17.5 9 8 18.5 4 20l1.5-4L15 6.5z"/>',
  healing:
    '<circle cx="12" cy="12" r="8"/><path d="M12 9v6M9 12h6"/>',
  'history-brush':
    '<path d="M5 19.5 10.5 14"/><path d="M10.5 14 15 9.5a1.9 1.9 0 0 1 2.7 2.7L13.5 16.5"/><path d="M17 3.2a8 8 0 1 1-6.6 3.4"/><path d="M17 2v3.4h-3.2"/>',
  gradient:
    '<rect x="4" y="7" width="16" height="10" rx="1.5"/><path d="M8 7v10M12 7v10M16 7v10" stroke-opacity=".55"/>',
  dodge: '<circle cx="9" cy="9" r="4"/><path d="M12 12 19 19"/>',
  type: '<path d="M6 6h12"/><path d="M12 6v13"/><path d="M9 19h6"/>',
  'path-select':
    '<path d="M5 3v14l3.3-2.3L11 20l2.3-1.2-2.5-4.6L15 14z" stroke="none" fill="currentColor"/><circle cx="17.5" cy="5.5" r="1.4"/>',
  shape:
    '<rect x="4" y="4" width="8" height="8" rx="1"/><circle cx="16" cy="16" r="4.3"/>',
  hand: '<path d="M8 13V6.2a1.5 1.5 0 0 1 3 0V12"/><path d="M11 12V4.7a1.5 1.5 0 0 1 3 0V12"/><path d="M14 12V5.7a1.5 1.5 0 0 1 3 0V13"/><path d="M17 13v-2.3a1.5 1.5 0 0 1 3 0V16c0 3.3-2.2 6-6 6h-1.5c-2 0-3-.6-4.2-2.1L5.6 16.8c-.6-.8-.4-1.7.3-2.2.7-.5 1.6-.4 2.2.3L9 16"/>',
  zoom: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3 21 21"/><path d="M10.5 7.5v6M7.5 10.5h6"/>',
  blur: '<path d="M12 3c3 4 6 7.5 6 11a6 6 0 1 1-12 0c0-3.5 3-7 6-11z"/>',
  stamp:
    '<path d="M8 14h8l2 6H6z"/><rect x="9" y="8" width="6" height="6"/><path d="M12 8V4M9 4h6"/>',
  'chevron-down': '<path d="M6 9l6 6 6-6"/>',
  'chevron-right': '<path d="M9 6l6 6-6 6"/>',
  check: '<path d="M5 13l5 5 9-11"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search:
    '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3 21 21"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M21 12h-2.5M5.5 12H3M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8M18.4 18.4l-1.8-1.8M7.4 7.4 5.6 5.6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  'warning-triangle':
    '<path d="M12 3.5 22 20H2z"/><path d="M12 10v5"/><circle cx="12" cy="17.6" r="0.9" stroke="none" fill="currentColor"/>',
  kebab:
    '<circle cx="12" cy="6" r="1.3" stroke="none" fill="currentColor"/><circle cx="12" cy="12" r="1.3" stroke="none" fill="currentColor"/><circle cx="12" cy="18" r="1.3" stroke="none" fill="currentColor"/>',
  'drag-handle':
    '<circle cx="9" cy="7" r="1.2" stroke="none" fill="currentColor"/><circle cx="15" cy="7" r="1.2" stroke="none" fill="currentColor"/><circle cx="9" cy="12" r="1.2" stroke="none" fill="currentColor"/><circle cx="15" cy="12" r="1.2" stroke="none" fill="currentColor"/><circle cx="9" cy="17" r="1.2" stroke="none" fill="currentColor"/><circle cx="15" cy="17" r="1.2" stroke="none" fill="currentColor"/>',
  'info-circle':
    '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.5" r="0.9" stroke="none" fill="currentColor"/>',
  // Psyclone extensions matching mockup stroke language
  bucket:
    '<path d="M5 11 11 5l8 8-3 3H8z"/><path d="M14 16c1.2 1.8 2.6 3 3.8 3 1.2 0 2.2-.8 2.2-2"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="9" ry="6.5"/>',
};

/** Map live tool ids → mockup icon ids. */
export const TOOL_TO_ICON: Record<string, MockupIconId> = {
  brush: 'brush',
  pencil: 'pen',
  eraser: 'eraser',
  backgroundEraser: 'eraser',
  magicEraser: 'eraser',
  clone: 'clone-source',
  spotHeal: 'healing',
  heal: 'healing',
  patch: 'healing',
  redEye: 'eyedropper',
  smudge: 'blur',
  move: 'move',
  bucket: 'bucket',
  wand: 'magic-wand',
  quickSelect: 'magic-wand',
  gradient: 'gradient',
  eyedropper: 'eyedropper',
  colorSampler: 'eyedropper',
  marquee: 'marquee',
  ellipse: 'ellipse',
  lasso: 'lasso',
  magneticLasso: 'lasso',
  pen: 'pen',
  freeformPen: 'pen',
  curvaturePen: 'pen',
  addAnchor: 'pen',
  deleteAnchor: 'pen',
  convertAnchor: 'pen',
  pathSelect: 'move',
  type: 'type',
  shape: 'shape',
  shapeEllipse: 'ellipse',
  shapePolygon: 'shape',
  shapeLine: 'shape',
  typeVertical: 'type',
  typeMask: 'type',
  typeVerticalMask: 'type',
  hand: 'hand',
  zoom: 'zoom',
};
