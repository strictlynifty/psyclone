import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  BlurGalleryWorkspace,
  blurGalleryToPaintFilter,
} from '../src/modal/blurgallery/BlurGallery.js';

describe('blurGalleryToPaintFilter', () => {
  it('maps kinds to paint filters', () => {
    expect(blurGalleryToPaintFilter('field')).toBe('boxBlur');
    expect(blurGalleryToPaintFilter('iris')).toBe('radialBlur');
    expect(blurGalleryToPaintFilter('tiltShift')).toBe('gaussianBlur');
    expect(blurGalleryToPaintFilter('path')).toBe('gaussianBlur');
    expect(blurGalleryToPaintFilter('spin')).toBe('motionBlur');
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
    expect(html).toContain('boxBlur');
  });
});
