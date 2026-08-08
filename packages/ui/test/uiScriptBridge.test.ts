import { beforeEach, describe, expect, it } from 'vitest';

import { useSessionStore } from '@psyclone/ui-state';

import { createUiScriptHandler } from '../src/scripting/uiScriptBridge.js';
import {
  clearCompsSession,
  listComps,
} from '../src/panels/comps/compsSession.js';

describe('uiScriptBridge P6-05', () => {
  beforeEach(() => {
    clearCompsSession();
    useSessionStore.getState().newDocument(64, 64, 'ScriptTest');
  });

  it('sets layer opacity and renames', async () => {
    const h = createUiScriptHandler();
    const st = useSessionStore.getState();
    const id = st.document.activeLayerId;
    expect(id).toBeTruthy();
    await h('setLayerOpacity', { layerId: id, opacity: 128 });
    expect(useSessionStore.getState().document.layers[id!]?.opacity).toBe(128);
    await h('setLayerName', { layerId: id, name: 'Renamed' });
    expect(useSessionStore.getState().document.layers[id!]?.name).toBe(
      'Renamed',
    );
  });

  it('creates a layer comp via script', async () => {
    const h = createUiScriptHandler();
    await h('newLayerComp', { name: 'ScriptComp' });
    expect(listComps().some((c) => c.name === 'ScriptComp')).toBe(true);
  });

  it('resizeDocument updates session size without core', async () => {
    const h = createUiScriptHandler();
    await h('resizeDocument', { width: 120, height: 80 });
    const d = useSessionStore.getState().document;
    expect(d.width).toBe(120);
    expect(d.height).toBe(80);
  });

  it('rejects unhandled allow-list miss only via throw on garbage', async () => {
    const h = createUiScriptHandler();
    await expect(h('notARealCommand', {})).rejects.toThrow(/unhandled/);
  });
});
