import { describe, expect, it } from 'vitest';

import { normalizeEnumValue, readDescriptor } from '../src/descriptor/read.js';
import {
  KEY_OSTYPE_TABLE,
  uncoveredKeys,
  writeDescriptor,
} from '../src/descriptor/write.js';
import {
  buildAdjustmentDescriptor,
  buildSolidFillTagged,
} from '../src/write/layers.js';

describe('descriptor P2-31', () => {
  it('normalizes long-form enums', () => {
    expect(normalizeEnumValue('BlnM.colorBurn')).toBe('colorBurn');
    expect(normalizeEnumValue('ClrB')).toBe('ClrB');
  });
});

describe('descriptor writer P3-27', () => {
  it('round-trips bool/long/doub/enum items', () => {
    const bytes = writeDescriptor('null', [
      { key: 'enab', value: { t: 'bool', v: true } },
      { key: 'Brgh', value: { t: 'long', v: 12 } },
      { key: 'Rd  ', value: { t: 'doub', v: 0.5 } },
      {
        key: 'Md  ',
        value: { t: 'enum', type: 'BlnM', value: 'Nrml' },
      },
    ]);
    expect(bytes.byteLength).toBeGreaterThan(16);
    const { value } = readDescriptor(bytes, 0);
    expect(value.t).toBe('Objc');
    if (value.t !== 'Objc') return;
    expect(value.items).toHaveLength(4);
    expect(value.items[0]).toMatchObject({ key: 'enab', value: { t: 'bool', v: true } });
    expect(value.items[1]).toMatchObject({ key: 'Brgh', value: { t: 'long', v: 12 } });
  });

  it('strictKeys throws on uncovered non-4cc keys', () => {
    expect(() =>
      writeDescriptor(
        'null',
        [{ key: 'totallyUnknownKey', value: { t: 'bool', v: true } }],
        { strictKeys: true },
      ),
    ).toThrow(/uncovered descriptor key/);
  });

  it('uncoveredKeys walks nested Objc', () => {
    const missing = uncoveredKeys([
      {
        key: 'Clr ',
        value: {
          t: 'Objc',
          classId: 'RGBC',
          items: [
            { key: 'Rd  ', value: { t: 'doub', v: 1 } },
            { key: 'mysteryKeyX', value: { t: 'long', v: 1 } },
          ],
        },
      },
    ]);
    expect(missing).toContain('mysteryKeyX');
  });

  it('KEY_OSTYPE_TABLE covers brightness-contrast builder keys', () => {
    const payload = buildAdjustmentDescriptor('brightnessContrast', {
      brightness: 10,
      contrast: -5,
    });
    // version u16 prefix + descriptor
    expect(payload.byteLength).toBeGreaterThan(8);
    expect(KEY_OSTYPE_TABLE.Brgh).toBe('long');
    expect(KEY_OSTYPE_TABLE.Cntr).toBe('long');
  });

  it('solid fill tagged embeds RGB doubles', () => {
    const tag = buildSolidFillTagged([0.2, 0.4, 0.8]);
    expect(tag.byteLength).toBeGreaterThan(20);
  });
});