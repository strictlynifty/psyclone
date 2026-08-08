import { describe, expect, it, beforeEach } from 'vitest';

import {
  exportLayerFileNames,
  substituteVariables,
} from '../src/dialogs/Variables.js';
import {
  addVariableBinding,
  clearVariablesSession,
  getVariableBindings,
  getVariableRows,
  setVariableRows,
} from '../src/variables/variablesSession.js';

describe('variables P6-08', () => {
  beforeEach(() => {
    clearVariablesSession();
  });

  it('substitutes tokens', () => {
    expect(
      substituteVariables('Hello {name}!', [{ name: 'name', value: 'World' }]),
    ).toBe('Hello World!');
    expect(
      substituteVariables('{x}-{x}', [{ name: 'x', value: '1' }]),
    ).toBe('1-1');
    // unknown stays
    expect(substituteVariables('{missing}', [])).toBe('{missing}');
  });

  it('plans export layer names', () => {
    const names = exportLayerFileNames(
      ['Sky', 'Ground'],
      '{index}_{layer}_{sku}.png',
      [{ name: 'sku', value: 'A1' }],
    );
    expect(names[0]).toBe('001_Sky_A1.png');
    expect(names[1]).toBe('002_Ground_A1.png');
  });

  it('session bindings', () => {
    setVariableRows([{ name: 'name', value: 'Item' }]);
    addVariableBinding({
      variable: 'name',
      target: 'layerName',
      layerId: 'L1',
    });
    expect(getVariableRows()).toHaveLength(1);
    expect(getVariableBindings()).toHaveLength(1);
    // no duplicate
    addVariableBinding({
      variable: 'name',
      target: 'layerName',
      layerId: 'L1',
    });
    expect(getVariableBindings()).toHaveLength(1);
  });
});
