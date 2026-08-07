/**
 * Layer style clipboard ? P3-07.
 */
import { describe, expect, it, beforeEach } from 'vitest';

import {
  copyStyleJson,
  pasteStyleJson,
  hasStyleClipboard,
  clearStyleClipboard,
  styleClipboardSummary,
  EMPTY_LAYER_STYLE_JSON,
} from '../src/layers/styleClipboard.js';

beforeEach(() => {
  clearStyleClipboard();
});

describe('styleClipboard P3-07', () => {
  it('starts empty', () => {
    expect(hasStyleClipboard()).toBe(false);
    expect(pasteStyleJson()).toBeNull();
    expect(styleClipboardSummary()).toBe('empty');
  });

  it('copies valid LayerStyle JSON', () => {
    const json = JSON.stringify({
      enabled: true,
      dropShadow: [{ distance: 5, size: 4 }],
      stroke: [{ size: 2 }],
    });
    expect(copyStyleJson(json)).toBe(true);
    expect(hasStyleClipboard()).toBe(true);
    expect(pasteStyleJson()).toBe(json);
    expect(styleClipboardSummary()).toContain('2');
  });

  it('rejects non-object JSON', () => {
    expect(copyStyleJson('[1,2]')).toBe(false);
    expect(copyStyleJson('null')).toBe(false);
    expect(copyStyleJson('not-json')).toBe(false);
    expect(hasStyleClipboard()).toBe(false);
  });

  it('EMPTY_LAYER_STYLE_JSON is parseable clear payload', () => {
    const v = JSON.parse(EMPTY_LAYER_STYLE_JSON) as { dropShadow: unknown[] };
    expect(v.dropShadow).toEqual([]);
    expect(copyStyleJson(EMPTY_LAYER_STYLE_JSON)).toBe(true);
  });
});
