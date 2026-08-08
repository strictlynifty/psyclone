/**
 * Command palette matching — pure scoring via re-export of filter logic.
 * Full dialog needs a DOM; we exercise registration + run path lightly.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import {
  allCommands,
  asCommandId,
  registerCommand,
  resetCommandRegistry,
  runCommand,
} from '@psyclone/ui-state';

describe('command registry for palette', () => {
  beforeEach(() => {
    resetCommandRegistry();
  });

  it('lists registered commands', () => {
    registerCommand({
      id: asCommandId('test.alpha'),
      label: 'Alpha Test',
      menuPath: ['Test'],
      accelerator: null,
      isEnabled: () => true,
      run: () => undefined,
    });
    registerCommand({
      id: asCommandId('test.beta'),
      label: 'Beta',
      menuPath: ['Test'],
      accelerator: 'CmdOrCtrl+B',
      isEnabled: () => false,
      run: () => undefined,
    });
    const list = allCommands();
    expect(list.some((c) => c.id === 'test.alpha')).toBe(true);
    expect(list.some((c) => c.label === 'Beta')).toBe(true);
  });

  it('runCommand respects isEnabled', async () => {
    let ran = false;
    registerCommand({
      id: asCommandId('test.run'),
      label: 'Run Me',
      menuPath: ['Test'],
      accelerator: null,
      isEnabled: () => false,
      run: () => {
        ran = true;
      },
    });
    expect(await runCommand(asCommandId('test.run'))).toBe(false);
    expect(ran).toBe(false);
  });
});
