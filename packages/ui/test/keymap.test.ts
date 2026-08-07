import { beforeEach, describe, expect, it } from 'vitest';

import {
  acceleratorConflicts,
  allCommands,
  resetCommandRegistry,
} from '@psyclone/ui-state';

import { DEFAULT_KEYMAP, registerDefaultKeymap } from '../src/keymap/default.js';

beforeEach(() => {
  resetCommandRegistry();
});

describe('default keymap P2-04', () => {
  it('registers without accelerator conflicts', () => {
    registerDefaultKeymap();
    expect(allCommands().length).toBe(DEFAULT_KEYMAP.length);
    expect(acceleratorConflicts()).toEqual([]);
  });
});