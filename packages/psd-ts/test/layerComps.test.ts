/**
 * P6-14 layer comps 1065 + cmls pairing.
 */
import { describe, expect, it } from 'vitest';

import {
  buildCompsPairingFromSession,
  compsWritePairingComplete,
  decodeLayerCmls,
  decodeLayerCompsResource1065,
  encodeImageResource1065,
  encodeLayerCmls,
  encodeLayerCompsResource1065,
  extractCmlsFromShmd,
  wrapCmlsInShmd,
} from '../src/write/layerComps.js';

describe('layer comps write pairing', () => {
  it('requires both halves', () => {
    expect(compsWritePairingComplete(true, false)).toBe(false);
    expect(compsWritePairingComplete(false, true)).toBe(false);
    expect(compsWritePairingComplete(true, true)).toBe(true);
  });

  it('encodes resource 1065 with version 16 prefix', () => {
    const data = encodeLayerCompsResource1065([
      { id: 1, name: 'Comp A', capturedInfo: 1 },
    ]);
    expect(data[0]).toBe(0);
    expect(data[3]).toBe(16);
    expect(data.length).toBeGreaterThan(8);
    const ir = encodeImageResource1065([
      { id: 1, name: 'Comp A', capturedInfo: 1 },
    ]);
    // 8BIM + id 0x0429
    expect(String.fromCharCode(ir[0]!, ir[1]!, ir[2]!, ir[3]!)).toBe('8BIM');
    expect(ir[4]).toBe(0x04);
    expect(ir[5]).toBe(0x29);
  });

  it('encodes cmls + shmd wrapper', () => {
    const cmls = encodeLayerCmls(
      7,
      new Map([
        [1, true],
        [2, false],
      ]),
    );
    expect(cmls[3]).toBe(16);
    const shmd = wrapCmlsInShmd(cmls);
    expect(String.fromCharCode(shmd[4]!, shmd[5]!, shmd[6]!, shmd[7]!)).toBe(
      '8BIM',
    );
    expect(String.fromCharCode(shmd[8]!, shmd[9]!, shmd[10]!, shmd[11]!)).toBe(
      'cmls',
    );
    const back = extractCmlsFromShmd(shmd);
    expect(back).not.toBeNull();
    expect(back!.length).toBe(cmls.length);
    expect(decodeLayerCmls(back!)?.layerId).toBe(7);
  });

  it('buildCompsPairingFromSession produces both halves', () => {
    const states = new Map([
      ['L1', true],
      ['L2', false],
    ]);
    const { resource1065, cmlsByLayer, pairingOk } = buildCompsPairingFromSession(
      [
        {
          id: 1,
          name: 'Hide L2',
          visibility: true,
          position: false,
          appearance: false,
          states,
        },
      ],
      ['L1', 'L2'],
    );
    expect(pairingOk).toBe(true);
    expect(resource1065.length).toBeGreaterThan(20);
    expect(cmlsByLayer.size).toBe(2);
    expect(cmlsByLayer.get('L2')!.length).toBeGreaterThan(12);
  });

  it('1065 + cmls self-round-trip', () => {
    const payload = encodeLayerCompsResource1065([
      { id: 42, name: 'Comp B', capturedInfo: 1, comment: 'note' },
    ]);
    const decoded = decodeLayerCompsResource1065(payload);
    expect(decoded).toHaveLength(1);
    expect(decoded[0]!.id).toBe(42);
    expect(decoded[0]!.name).toBe('Comp B');
    expect(decoded[0]!.capturedInfo).toBe(1);

    const cmls = encodeLayerCmls(
      3,
      new Map([
        [42, false],
        [7, true],
      ]),
    );
    const d = decodeLayerCmls(cmls);
    expect(d).not.toBeNull();
    expect(d!.layerId).toBe(3);
    expect(d!.enabledByComp.get(42)).toBe(false);
    expect(d!.enabledByComp.get(7)).toBe(true);
  });
});
