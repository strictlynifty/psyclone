/**
 * Filter Gallery dialog — **P3-20 browse + apply**.
 * Lists paint-host filters; applies via existing ApplyPaintFilter path.
 * No pixels in React — preview is status-only until apply.
 */

import { useMemo, useState, type ReactNode } from 'react';

import { t } from '../i18n/index.js';

export interface FilterGalleryItem {
  readonly id: string;
  readonly label: string;
  readonly category: string;
  readonly filter: string;
  readonly param: number;
}

export const FILTER_GALLERY_ITEMS: readonly FilterGalleryItem[] = [
  { id: 'gblur', label: 'Gaussian Blur', category: 'Blur', filter: 'gaussianBlur', param: 2 },
  { id: 'bbox', label: 'Box Blur', category: 'Blur', filter: 'boxBlur', param: 2 },
  { id: 'motion', label: 'Motion Blur', category: 'Blur', filter: 'motionBlur', param: 8 },
  { id: 'radial', label: 'Radial Blur', category: 'Blur', filter: 'radialBlur', param: 12 },
  { id: 'surface', label: 'Surface Blur', category: 'Blur', filter: 'surfaceBlur', param: 2 },
  { id: 'usm', label: 'Unsharp Mask', category: 'Sharpen', filter: 'unsharpMask', param: 1 },
  { id: 'smart', label: 'Smart Sharpen', category: 'Sharpen', filter: 'smartSharpen', param: 1.5 },
  { id: 'hipass', label: 'High Pass', category: 'Other', filter: 'highPass', param: 2 },
  { id: 'noise', label: 'Add Noise', category: 'Noise', filter: 'addNoise', param: 15 },
  { id: 'reduce', label: 'Reduce Noise', category: 'Noise', filter: 'reduceNoise', param: 1 },
  { id: 'dust', label: 'Dust & Scratches', category: 'Noise', filter: 'dustAndScratches', param: 1 },
  { id: 'median', label: 'Median', category: 'Noise', filter: 'median', param: 1 },
  { id: 'mosaic', label: 'Mosaic', category: 'Pixelate', filter: 'mosaic', param: 8 },
  { id: 'find', label: 'Find Edges', category: 'Stylize', filter: 'findEdges', param: 1 },
  { id: 'emboss', label: 'Emboss', category: 'Stylize', filter: 'emboss', param: 1 },
  { id: 'solar', label: 'Solarize', category: 'Stylize', filter: 'solarize', param: 1 },
  { id: 'clouds', label: 'Clouds', category: 'Render', filter: 'clouds', param: 1 },
  { id: 'max', label: 'Maximum', category: 'Other', filter: 'maximum', param: 1 },
  { id: 'min', label: 'Minimum', category: 'Other', filter: 'minimum', param: 1 },
  { id: 'offset', label: 'Offset', category: 'Other', filter: 'offset', param: 16 },
  { id: 'invert', label: 'Invert', category: 'Adjust', filter: 'invert', param: 1 },
  { id: 'poster', label: 'Posterize', category: 'Adjust', filter: 'posterize', param: 4 },
  { id: 'thresh', label: 'Threshold', category: 'Adjust', filter: 'threshold', param: 128 },
  { id: 'equal', label: 'Equalize', category: 'Adjust', filter: 'equalize', param: 1 },
];

export function filterGalleryCategories(
  items: readonly FilterGalleryItem[] = FILTER_GALLERY_ITEMS,
): string[] {
  const s = new Set(items.map((i) => i.category));
  return [...s].sort();
}

export function filterGalleryByCategory(
  category: string | 'all',
  items: readonly FilterGalleryItem[] = FILTER_GALLERY_ITEMS,
): FilterGalleryItem[] {
  if (category === 'all') return [...items];
  return items.filter((i) => i.category === category);
}

export interface FilterGalleryProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onApply: (item: FilterGalleryItem, param: number) => void;
}

export function FilterGalleryDialog({
  open,
  onClose,
  onApply,
}: FilterGalleryProps): ReactNode {
  const cats = useMemo(() => ['all', ...filterGalleryCategories()], []);
  const [cat, setCat] = useState('all');
  const [selectedId, setSelectedId] = useState(FILTER_GALLERY_ITEMS[0]!.id);
  const [param, setParam] = useState(FILTER_GALLERY_ITEMS[0]!.param);
  const list = filterGalleryByCategory(cat);
  const selected =
    list.find((i) => i.id === selectedId) ?? list[0] ?? FILTER_GALLERY_ITEMS[0]!;

  if (!open) return null;

  return (
    <div
      className="psy-modal-backdrop"
      data-testid="filter-gallery"
      role="dialog"
      aria-label={t('dialog.filterGallery')}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.55)',
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: 480,
          maxHeight: '80vh',
          background: 'var(--psy-bg-panel, #1a1d21)',
          border: '1px solid var(--psy-border, #444)',
          borderRadius: 6,
          padding: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <header style={{ display: 'flex', justifyContent: 'space-between' }}>
          <strong>{t('dialog.filterGallery')}</strong>
          <button type="button" className="psy-layer-blend" onClick={onClose}>
            {t('common.close')}
          </button>
        </header>
        <label className="psy-prefs-row">
          {t('filterGallery.category')}
          <select
            data-testid="filter-gallery-cat"
            value={cat}
            onChange={(e) => setCat(e.target.value)}
          >
            {cats.map((c) => (
              <option key={c} value={c}>
                {c === 'all' ? t('filterGallery.all') : c}
              </option>
            ))}
          </select>
        </label>
        <ul
          data-testid="filter-gallery-list"
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            overflow: 'auto',
            maxHeight: 280,
            border: '1px solid var(--psy-border, #333)',
          }}
        >
          {list.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                data-testid={`filter-gallery-item-${item.id}`}
                data-selected={item.id === selected.id ? '1' : '0'}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '6px 8px',
                  border: 'none',
                  background:
                    item.id === selected.id
                      ? 'var(--bg-row-selected, #243036)'
                      : 'transparent',
                  color: 'inherit',
                  cursor: 'pointer',
                }}
                onClick={() => {
                  setSelectedId(item.id);
                  setParam(item.param);
                }}
              >
                {item.label}
                <span style={{ opacity: 0.55, marginLeft: 8 }}>
                  {item.category}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <label className="psy-prefs-row">
          {t('filterGallery.parameter')}
          <input
            type="number"
            data-testid="filter-gallery-param"
            value={param}
            step={0.5}
            onChange={(e) => setParam(Number(e.target.value))}
          />
        </label>
        <p className="psy-panel-hint">{t('filterGallery.hint')}</p>
        <footer style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="psy-layer-blend" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="psy-layer-blend"
            data-testid="filter-gallery-apply"
            onClick={() => {
              onApply(selected, param);
              onClose();
            }}
          >
            {t('filterGallery.apply', { name: selected.label })}
          </button>
        </footer>
      </div>
    </div>
  );
}
