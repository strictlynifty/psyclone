import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  BlurGalleryWorkspace,
  blurGalleryToPaintFilter,
} from '../src/modal/blurgallery/BlurGallery.js';

describe('blurGalleryToPaintFilter', () => {
  it('maps kinds to exact gallery paint filters', () => {
    expect(blurGalleryToPaintFilter('field')).toBe('fieldBlur');
    expect(blurGalleryToPaintFilter('iris')).toBe('irisBlur');
    expect(blurGalleryToPaintFilter('tiltShift')).toBe('tiltShift');
    expect(blurGalleryToPaintFilter('path')).toBe('pathBlur');
    expect(blurGalleryToPaintFilter('spin')).toBe('spinBlur');
  });
});

describe('BlurGalleryWorkspace', () => {
  it('renders kinds and radius when open', () => {
    const html = renderToStaticMarkup(
      createElement(BlurGalleryWorkspace, {
        open: true,
        kind: 'field',
        blurRadius: 12,
        onKind: () => undefined,
        onBlurRadius: () => undefined,
        onOk: () => undefined,
        onCancel: () => undefined,
      }),
    );
    expect(html).toContain('blur-gallery');
    expect(html).toContain('blur-gallery-kind-iris');
    expect(html).toContain('fieldBlur');
  });
});
