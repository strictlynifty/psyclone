import { beforeEach, describe, expect, it } from 'vitest';

import { useSessionStore } from '@psyclone/ui-state';

import { createUiScriptHandler } from '../src/scripting/uiScriptBridge.js';
import {
  clearCompsSession,
  listComps,
  newComp,
} from '../src/panels/comps/compsSession.js';
import {
  clearActionSteps,
  getActionSetsRaw,
  getCurrentActionNames,
  newBlankAction,
  toggleActionsRecording,
} from '../src/panels/actions/actionsSession.js';

describe('uiScriptBridge P6-05', () => {
  beforeEach(() => {
    clearCompsSession();
    useSessionStore.getState().newDocument(64, 64, 'ScriptTest');
    if (toggleActionsRecording()) toggleActionsRecording(); // ensure off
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

  it('applyLayerComp restores captured visibility', async () => {
    const st = useSessionStore.getState();
    const lid = st.document.activeLayerId!;
    st.setLayerVisible(lid, true);
    const cid = newComp('HideMe', new Map([[lid, false]]));
    const h = createUiScriptHandler();
    await h('applyLayerComp', { compId: cid });
    expect(useSessionStore.getState().document.layers[lid]?.visible).toBe(
      false,
    );
  });

  it('records applyLayerComp and newArtboard while Actions recording', async () => {
    newBlankAction('RecCompArt');
    const cur = getCurrentActionNames();
    clearActionSteps(cur.setName, cur.actionName);
    toggleActionsRecording();
    const h = createUiScriptHandler();
    const lid = useSessionStore.getState().document.activeLayerId!;
    const cid = newComp('R', new Map([[lid, true]]));
    await h('applyLayerComp', { compId: cid });
    await h('newArtboard', { name: 'AB', width: 100, height: 80 });
    toggleActionsRecording();
    const steps =
      getActionSetsRaw()
        .find((s) => s.name === cur.setName)
        ?.actions.find((a) => a.name === cur.actionName)?.steps ?? [];
    expect(steps.map((s) => s.commandId)).toEqual([
      'applyLayerComp',
      'newArtboard',
    ]);
    expect(steps[0]?.params.compId).toBe(cid);
  });

  it('resizeDocument updates session size without core', async () => {
    const h = createUiScriptHandler();
    await h('resizeDocument', { width: 120, height: 80 });
    const d = useSessionStore.getState().document;
    expect(d.width).toBe(120);
    expect(d.height).toBe(80);
  });

  it('convertProfile tags working space', async () => {
    const h = createUiScriptHandler();
    await h('convertProfile', { profileId: 'adobeRgb' });
    expect(useSessionStore.getState().document.colorSpace).toBe('adobeRgb');
  });

  it('records setLayerOpacity while Actions recording without core', async () => {
    newBlankAction('RecOp');
    const cur = getCurrentActionNames();
    clearActionSteps(cur.setName, cur.actionName);
    toggleActionsRecording();
    const h = createUiScriptHandler();
    const id = useSessionStore.getState().document.activeLayerId!;
    await h('setLayerOpacity', { layerId: id, opacity: 64 });
    toggleActionsRecording();
    const steps =
      getActionSetsRaw()
        .find((s) => s.name === cur.setName)
        ?.actions.find((a) => a.name === cur.actionName)?.steps ?? [];
    expect(steps.some((s) => s.commandId === 'setLayerOpacity')).toBe(true);
    expect(
      steps.find((s) => s.commandId === 'setLayerOpacity')?.params.opacity,
    ).toBe(64);
  });

  it('sets and records fill opacity (pixels only; styles unscaled)', async () => {
    newBlankAction('RecFill');
    const cur = getCurrentActionNames();
    clearActionSteps(cur.setName, cur.actionName);
    toggleActionsRecording();
    const h = createUiScriptHandler();
    const id = useSessionStore.getState().document.activeLayerId!;
    await h('setLayerFillOpacity', { layerId: id, fillOpacity: 51 });
    toggleActionsRecording();
    expect(
      useSessionStore.getState().document.layers[id!]?.fillOpacity,
    ).toBe(51);
    const steps =
      getActionSetsRaw()
        .find((s) => s.name === cur.setName)
        ?.actions.find((a) => a.name === cur.actionName)?.steps ?? [];
    expect(steps.some((s) => s.commandId === 'setLayerFillOpacity')).toBe(
      true,
    );
    expect(
      steps.find((s) => s.commandId === 'setLayerFillOpacity')?.params
        .fillOpacity,
    ).toBe(51);
    // Play restores fill without re-recording when Record is off
    await h('setLayerFillOpacity', { layerId: id, fillOpacity: 200 });
    expect(
      useSessionStore.getState().document.layers[id!]?.fillOpacity,
    ).toBe(200);
  });

  it('records setLayerColorLabel while Actions recording', async () => {
    newBlankAction('RecLabel');
    const cur = getCurrentActionNames();
    clearActionSteps(cur.setName, cur.actionName);
    const { addPixelLayer, newDocumentMirror } = await import(
      '@psyclone/ui-state'
    );
    let doc = newDocumentMirror(32, 32, 'Lab');
    doc = addPixelLayer(doc, 'L', '#555');
    const id = doc.activeLayerId!;
    useSessionStore.getState().openDocument(doc);
    toggleActionsRecording();
    const h = createUiScriptHandler();
    await h('setLayerColorLabel', { layerId: id, colorLabel: 5 });
    toggleActionsRecording();
    expect(useSessionStore.getState().document.layers[id!]?.colorLabel).toBe(5);
    const steps =
      getActionSetsRaw()
        .find((s) => s.name === cur.setName)
        ?.actions.find((a) => a.name === cur.actionName)?.steps ?? [];
    expect(steps.some((s) => s.commandId === 'setLayerColorLabel')).toBe(true);
  });

  it('records setLayerLocked while Actions recording', async () => {
    newBlankAction('RecLock');
    const cur = getCurrentActionNames();
    clearActionSteps(cur.setName, cur.actionName);
    useSessionStore.getState().newDocument(32, 32, 'LockDoc');
    // Active may be locked Background — add free layer
    const { addPixelLayer, newDocumentMirror } = await import(
      '@psyclone/ui-state'
    );
    let doc = newDocumentMirror(32, 32, 'LockDoc');
    doc = addPixelLayer(doc, 'Free', '#333');
    const id = doc.activeLayerId!;
    useSessionStore.getState().openDocument(doc);
    toggleActionsRecording();
    const h = createUiScriptHandler();
    await h('setLayerLocked', { layerId: id, locked: true });
    toggleActionsRecording();
    expect(useSessionStore.getState().document.layers[id!]?.locked).toBe(true);
    const steps =
      getActionSetsRaw()
        .find((s) => s.name === cur.setName)
        ?.actions.find((a) => a.name === cur.actionName)?.steps ?? [];
    expect(steps.some((s) => s.commandId === 'setLayerLocked')).toBe(true);
  });

  it('sets and records reorderLayer while Actions recording without core', async () => {
    newBlankAction('RecReorder');
    const cur = getCurrentActionNames();
    clearActionSteps(cur.setName, cur.actionName);
    // Need two layers
    const { addPixelLayer, newDocumentMirror } = await import(
      '@psyclone/ui-state'
    );
    let doc = newDocumentMirror(32, 32, 'R');
    doc = addPixelLayer(doc, 'A', '#111');
    doc = addPixelLayer(doc, 'B', '#222');
    const upper = doc.roots[doc.roots.length - 1]!;
    useSessionStore.getState().openDocument(doc);
    toggleActionsRecording();
    const h = createUiScriptHandler();
    await h('reorderLayer', { layerId: upper, towardTop: false });
    toggleActionsRecording();
    const steps =
      getActionSetsRaw()
        .find((s) => s.name === cur.setName)
        ?.actions.find((a) => a.name === cur.actionName)?.steps ?? [];
    expect(steps.some((s) => s.commandId === 'reorderLayer')).toBe(true);
    expect(
      steps.find((s) => s.commandId === 'reorderLayer')?.params.towardTop,
    ).toBe(false);
  });

  it('sets and records layer mask density/feather', async () => {
    newBlankAction('RecMask');
    const cur = getCurrentActionNames();
    clearActionSteps(cur.setName, cur.actionName);
    toggleActionsRecording();
    const h = createUiScriptHandler();
    const id = useSessionStore.getState().document.activeLayerId!;
    await h('setLayerMaskParams', {
      layerId: id,
      density: 128,
      feather: 2,
    });
    toggleActionsRecording();
    expect(
      useSessionStore.getState().document.layers[id!]?.maskDensity,
    ).toBe(128);
    expect(
      useSessionStore.getState().document.layers[id!]?.maskFeather,
    ).toBe(2);
    const steps =
      getActionSetsRaw()
        .find((s) => s.name === cur.setName)
        ?.actions.find((a) => a.name === cur.actionName)?.steps ?? [];
    expect(steps.some((s) => s.commandId === 'setLayerMaskParams')).toBe(true);
  });

  it('sets and records clipping mask membership', async () => {
    newBlankAction('RecClip');
    const cur = getCurrentActionNames();
    clearActionSteps(cur.setName, cur.actionName);
    toggleActionsRecording();
    const h = createUiScriptHandler();
    const id = useSessionStore.getState().document.activeLayerId!;
    await h('setLayerClipping', { layerId: id, clipping: true });
    toggleActionsRecording();
    expect(useSessionStore.getState().document.layers[id!]?.clipping).toBe(
      true,
    );
    const steps =
      getActionSetsRaw()
        .find((s) => s.name === cur.setName)
        ?.actions.find((a) => a.name === cur.actionName)?.steps ?? [];
    expect(steps.some((s) => s.commandId === 'setLayerClipping')).toBe(true);
    expect(
      steps.find((s) => s.commandId === 'setLayerClipping')?.params.clipping,
    ).toBe(true);
  });

  it('rejects unhandled allow-list miss only via throw on garbage', async () => {
    const h = createUiScriptHandler();
    await expect(h('notARealCommand', {})).rejects.toThrow(/unhandled/);
  });
});
