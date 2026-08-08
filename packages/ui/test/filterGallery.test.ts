import { describe, expect, it } from 'vitest';

import {
  FILTER_GALLERY_ITEMS,
  filterGalleryByCategory,
  filterGalleryCategories,
} from '../src/dialogs/FilterGallery.js';

describe('filterGallery', () => {
  it('has blur and adjust categories', () => {
    const cats = filterGalleryCategories();
    expect(cats).toContain('Blur');
    expect(cats).toContain('Adjust');
    expect(FILTER_GALLERY_ITEMS.length).toBeGreaterThan(10);
  });

  it('filters by category', () => {
    const blur = filterGalleryByCategory('Blur');
    expect(blur.every((i) => i.category === 'Blur')).toBe(true);
    expect(filterGalleryByCategory('all').length).toBe(
      FILTER_GALLERY_ITEMS.length,
    );
  });
});
