import { beforeEach, describe, expect, it } from 'vitest';

import {
  addPixelLayer,
  newDocumentMirror,
  useSessionStore,
} from '@psyclone/ui-state';

import {
  applyActionStepsToSessionMirror,
  clearActionSteps,
  deleteAction,
  exportActionJson,
  getCurrentActionNames,
  importActionJson,
  isActionsRecording,
  newBlankAction,
  playNamedAction,
  recordActionStep,
  setActionPlayHandler,
  setCurrentAction,
  toggleActionsRecording,
  getActionSetsRaw,
} from '../src/panels/actions/actionsSession.js';

describe('actionsSession P6-02', () => {
  beforeEach(() => {
    // Reset by deleting extras and clearing demo steps carefully.
    // Demo action always exists on module load — work on a fresh blank action.
    if (toggleActionsRecording()) toggleActionsRecording(); // ensure off
    newBlankAction('TestAction');
    const cur = getCurrentActionNames();
    clearActionSteps(cur.setName, cur.actionName);
  });

  it('records steps only while recording', () => {
    const cur = getCurrentActionNames();
    recordActionStep('setLayerVisible', 'vis', { visible: true });
    expect(
      getActionSetsRaw()
        .find((s) => s.name === cur.setName)
        ?.actions.find((a) => a.name === cur.actionName)?.steps.length ?? -1,
    ).toBe(0);
    toggleActionsRecording();
    recordActionStep('setLayerVisible', 'vis', { visible: true });
    toggleActionsRecording();
    const steps =
      getActionSetsRaw()
        .find((s) => s.name === cur.setName)
        ?.actions.find((a) => a.name === cur.actionName)?.steps ?? [];
    expect(steps.length).toBe(1);
    expect(steps[0]?.commandId).toBe('setLayerVisible');
  });

  it('export/import round-trips steps', () => {
    const cur = getCurrentActionNames();
    toggleActionsRecording();
    recordActionStep('setLayerOpacity', 'op', { opacity: 128 });
    recordActionStep('newLayerComp', 'comp', { name: 'A' });
    recordActionStep('applyLayerComp', 'apply', { compId: 1 });
    recordActionStep('newArtboard', 'ab', { name: 'Board', width: 200 });
    toggleActionsRecording();
    const json = exportActionJson(cur.setName, cur.actionName);
    expect(json).toBeTruthy();
    expect(json!).toContain('setLayerOpacity');
    expect(json!).toContain('applyLayerComp');
    expect(json!).toContain('newArtboard');
    const r = importActionJson(json!);
    expect(r.ok).toBe(true);
    const names = getCurrentActionNames();
    expect(names.actionName).not.toBe(cur.actionName);
  });

  it('delete action', () => {
    newBlankAction('Doomed');
    setCurrentAction('Default', 'Doomed');
    expect(deleteAction('Default', 'Doomed')).toBe(true);
    expect(deleteAction('Default', 'Doomed')).toBe(false);
  });

  it('applyActionStepsToSessionMirror updates layer chrome after core play', () => {
    useSessionStore.getState().newDocument(64, 64, 'MirrorPlay');
    const id = useSessionStore.getState().document.activeLayerId!;
    useSessionStore.getState().setLayerVisible(id, true);
    useSessionStore.getState().setLayerOpacity(id, 255);
    const n = applyActionStepsToSessionMirror([
      {
        id: 's1',
        label: 'hide',
        enabled: true,
        modal: false,
        commandId: 'setLayerVisible',
        params: { layerId: id, visible: false },
      },
      {
        id: 's2',
        label: 'op',
        enabled: true,
        modal: false,
        commandId: 'setLayerOpacity',
        params: { layerId: id, opacity: 77 },
      },
      {
        id: 's3',
        label: 'fill',
        enabled: true,
        modal: false,
        commandId: 'setLayerFillOpacity',
        params: { layerId: id, fillOpacity: 40 },
      },
      {
        id: 's4',
        label: 'disabled',
        enabled: false,
        modal: false,
        commandId: 'setLayerVisible',
        params: { layerId: id, visible: true },
      },
    ]);
    expect(n).toBe(3);
    const L = useSessionStore.getState().document.layers[id!]!;
    expect(L.visible).toBe(false);
    expect(L.opacity).toBe(77);
    expect(L.fillOpacity).toBe(40);
  });

  it('session mirror newLayer with fixed layerId is idempotent', () => {
    useSessionStore.getState().newDocument(32, 32, 'NewL');
    const n1 = applyActionStepsToSessionMirror([
      {
        id: 'n1',
        label: 'new',
        enabled: true,
        modal: false,
        commandId: 'newLayer',
        params: {
          layerId: 'L-fixed-new',
          name: 'Recorded',
          previewColor: '#abcabc',
        },
      },
    ]);
    expect(n1).toBe(1);
    expect(useSessionStore.getState().document.layers['L-fixed-new']?.name).toBe(
      'Recorded',
    );
    const n2 = applyActionStepsToSessionMirror([
      {
        id: 'n2',
        label: 'new again',
        enabled: true,
        modal: false,
        commandId: 'newLayer',
        params: { layerId: 'L-fixed-new', name: 'Recorded' },
      },
    ]);
    expect(n2).toBe(1);
    expect(
      Object.keys(useSessionStore.getState().document.layers).filter(
        (k) => k === 'L-fixed-new',
      ),
    ).toHaveLength(1);
  });

  it('session mirror setLayerColorLabel and setSmartPlacement', () => {
    let doc = newDocumentMirror(32, 32, 'LabelSO');
    doc = addPixelLayer(doc, 'SO-like', '#444');
    const id = doc.activeLayerId!;
    useSessionStore.getState().openDocument(doc);
    const n = applyActionStepsToSessionMirror([
      {
        id: 'c1',
        label: 'label',
        enabled: true,
        modal: false,
        commandId: 'setLayerColorLabel',
        params: { layerId: id, colorLabel: 3 },
      },
      {
        id: 's1',
        label: 'place',
        enabled: true,
        modal: false,
        commandId: 'setSmartPlacement',
        params: {
          layerId: id,
          x: 10,
          y: 20,
          width: 40,
          height: 50,
          rotationDeg: 15,
        },
      },
    ]);
    expect(n).toBe(2);
    const L = useSessionStore.getState().document.layers[id!]!;
    expect(L.colorLabel).toBe(3);
    expect(L.smartPlacement).toEqual({
      x: 10,
      y: 20,
      width: 40,
      height: 50,
      rotationDeg: 15,
    });
  });

  it('session mirror flattenVisible and setLayerLocked after core play', () => {
    let doc = newDocumentMirror(32, 32, 'FlatPlay');
    doc = addPixelLayer(doc, 'Keep', '#111');
    doc = addPixelLayer(doc, 'Drop', '#222');
    const keep = doc.roots[doc.roots.length - 2]!;
    const drop = doc.roots[doc.roots.length - 1]!;
    useSessionStore.getState().openDocument(doc);

    const nFlat = applyActionStepsToSessionMirror([
      {
        id: 'f1',
        label: 'flat',
        enabled: true,
        modal: false,
        commandId: 'flattenVisible',
        params: { destLayerId: keep },
      },
    ]);
    expect(nFlat).toBe(1);
    expect(useSessionStore.getState().document.layers[drop]).toBeUndefined();
    expect(useSessionStore.getState().document.layers[keep]).toBeTruthy();
    expect(useSessionStore.getState().document.activeLayerId).toBe(keep);

    const nLock = applyActionStepsToSessionMirror([
      {
        id: 'k1',
        label: 'lock',
        enabled: true,
        modal: false,
        commandId: 'setLayerLocked',
        params: { layerId: keep, locked: true },
      },
    ]);
    expect(nLock).toBe(1);
    expect(useSessionStore.getState().document.layers[keep]?.locked).toBe(true);
  });

  it('session mirror deleteLayer / duplicateLayer / mergeDown after core play', () => {
    let doc = newDocumentMirror(32, 32, 'StructPlay');
    doc = addPixelLayer(doc, 'Lower', '#111');
    doc = addPixelLayer(doc, 'Upper', '#222');
    const lower = doc.roots[doc.roots.length - 2]!;
    const upper = doc.roots[doc.roots.length - 1]!;
    useSessionStore.getState().openDocument(doc);

    const nDup = applyActionStepsToSessionMirror([
      {
        id: 'd1',
        label: 'dup',
        enabled: true,
        modal: false,
        commandId: 'duplicateLayer',
        params: { layerId: upper, destLayerId: 'L-dest-play' },
      },
    ]);
    expect(nDup).toBe(1);
    expect(useSessionStore.getState().document.layers['L-dest-play']).toBeTruthy();

    const nMerge = applyActionStepsToSessionMirror([
      {
        id: 'm1',
        label: 'merge',
        enabled: true,
        modal: false,
        commandId: 'mergeDown',
        params: { layerId: upper },
      },
    ]);
    expect(nMerge).toBe(1);
    expect(useSessionStore.getState().document.layers[upper]).toBeUndefined();
    expect(useSessionStore.getState().document.layers[lower]?.name).toMatch(
      /\+/,
    );

    const nDel = applyActionStepsToSessionMirror([
      {
        id: 'x1',
        label: 'del',
        enabled: true,
        modal: false,
        commandId: 'deleteLayer',
        params: { layerId: 'L-dest-play' },
      },
    ]);
    expect(nDel).toBe(1);
    expect(
      useSessionStore.getState().document.layers['L-dest-play'],
    ).toBeUndefined();
  });

  it('session mirror newGroup with fixed groupId is idempotent', () => {
    useSessionStore.getState().newDocument(32, 32, 'NewG');
    const n1 = applyActionStepsToSessionMirror([
      {
        id: 'g1',
        label: 'group',
        enabled: true,
        modal: false,
        commandId: 'newGroup',
        params: { groupId: 'G-fixed', name: 'Recorded Group' },
      },
    ]);
    expect(n1).toBe(1);
    expect(useSessionStore.getState().document.layers['G-fixed']?.kind).toBe(
      'group',
    );
    expect(useSessionStore.getState().document.layers['G-fixed']?.name).toBe(
      'Recorded Group',
    );
    const n2 = applyActionStepsToSessionMirror([
      {
        id: 'g2',
        label: 'group again',
        enabled: true,
        modal: false,
        commandId: 'newGroup',
        params: { groupId: 'G-fixed', name: 'Recorded Group' },
      },
    ]);
    expect(n2).toBe(1);
    expect(
      Object.keys(useSessionStore.getState().document.layers).filter(
        (k) => k === 'G-fixed',
      ),
    ).toHaveLength(1);
  });

  it('session mirror cropDocument resizes canvas and clears selection', () => {
    useSessionStore.getState().newDocument(64, 48, 'CropPlay');
    useSessionStore.getState().setSelection({
      x: 0,
      y: 0,
      width: 10,
      height: 10,
    });
    const n = applyActionStepsToSessionMirror([
      {
        id: 'c1',
        label: 'crop',
        enabled: true,
        modal: false,
        commandId: 'cropDocument',
        params: { x: 8, y: 4, width: 20, height: 16 },
      },
    ]);
    expect(n).toBe(1);
    const d = useSessionStore.getState().document;
    expect(d.width).toBe(20);
    expect(d.height).toBe(16);
    expect(useSessionStore.getState().selection).toBeNull();
  });

  it('session mirror rotateDocument swaps canvas on odd quarters', () => {
    useSessionStore.getState().newDocument(64, 32, 'RotPlay');
    const n = applyActionStepsToSessionMirror([
      {
        id: 'r1',
        label: 'rot',
        enabled: true,
        modal: false,
        commandId: 'rotateDocument',
        params: { quarters: 1 },
      },
    ]);
    expect(n).toBe(1);
    const d = useSessionStore.getState().document;
    expect(d.width).toBe(32);
    expect(d.height).toBe(64);
  });

  it('session mirror selectAll / deselect / selectRect', () => {
    useSessionStore.getState().newDocument(64, 48, 'SelPlay');
    let n = applyActionStepsToSessionMirror([
      {
        id: 'a1',
        label: 'all',
        enabled: true,
        modal: false,
        commandId: 'selectAll',
        params: {},
      },
    ]);
    expect(n).toBe(1);
    expect(useSessionStore.getState().selection).toEqual({
      x: 0,
      y: 0,
      width: 64,
      height: 48,
    });
    n = applyActionStepsToSessionMirror([
      {
        id: 'r1',
        label: 'rect',
        enabled: true,
        modal: false,
        commandId: 'selectRect',
        params: { x: 4, y: 8, width: 10, height: 12 },
      },
    ]);
    expect(n).toBe(1);
    expect(useSessionStore.getState().selection).toEqual({
      x: 4,
      y: 8,
      width: 10,
      height: 12,
    });
    n = applyActionStepsToSessionMirror([
      {
        id: 'd1',
        label: 'off',
        enabled: true,
        modal: false,
        commandId: 'deselect',
        params: {},
      },
    ]);
    expect(n).toBe(1);
    expect(useSessionStore.getState().selection).toBeNull();
  });

  it('session mirror selectEllipse and layer mask meta', () => {
    useSessionStore.getState().newDocument(32, 32, 'EllMask');
    let doc = useSessionStore.getState().document;
    const id = doc.activeLayerId!;
    let n = applyActionStepsToSessionMirror([
      {
        id: 'e1',
        label: 'ell',
        enabled: true,
        modal: false,
        commandId: 'selectEllipse',
        params: { x: 2, y: 4, width: 10, height: 8 },
      },
    ]);
    expect(n).toBe(1);
    expect(useSessionStore.getState().selection).toEqual({
      x: 2,
      y: 4,
      width: 10,
      height: 8,
    });
    n = applyActionStepsToSessionMirror([
      {
        id: 'm1',
        label: 'mask',
        enabled: true,
        modal: false,
        commandId: 'revealAllLayerMask',
        params: { layerId: id },
      },
    ]);
    expect(n).toBe(1);
    expect(
      useSessionStore.getState().document.layers[id]?.hasLayerMask,
    ).toBe(true);
    n = applyActionStepsToSessionMirror([
      {
        id: 'd1',
        label: 'del',
        enabled: true,
        modal: false,
        commandId: 'deleteLayerMask',
        params: { layerId: id },
      },
    ]);
    expect(n).toBe(1);
    expect(
      useSessionStore.getState().document.layers[id]?.hasLayerMask,
    ).toBe(false);
  });

  it('session mirror selectModify expand/contract adjusts AABB', () => {
    useSessionStore.getState().newDocument(64, 64, 'ModSel');
    useSessionStore.getState().setSelection({ x: 10, y: 10, width: 20, height: 20 });
    const n = applyActionStepsToSessionMirror([
      {
        id: 'e1',
        label: 'exp',
        enabled: true,
        modal: false,
        commandId: 'selectModify',
        params: { op: 'expand', param: 2 },
      },
    ]);
    expect(n).toBe(1);
    expect(useSessionStore.getState().selection).toEqual({
      x: 8,
      y: 8,
      width: 24,
      height: 24,
    });
    const n2 = applyActionStepsToSessionMirror([
      {
        id: 'c1',
        label: 'con',
        enabled: true,
        modal: false,
        commandId: 'selectModify',
        params: { op: 'contract', param: 2 },
      },
    ]);
    expect(n2).toBe(1);
    expect(useSessionStore.getState().selection).toEqual({
      x: 10,
      y: 10,
      width: 20,
      height: 20,
    });
  });

  it('session mirror flipDocument marks dirty without size change', () => {
    useSessionStore.getState().newDocument(40, 40, 'FlipPlay');
    const n = applyActionStepsToSessionMirror([
      {
        id: 'f1',
        label: 'flip',
        enabled: true,
        modal: false,
        commandId: 'flipDocument',
        params: { horizontal: true, vertical: false },
      },
    ]);
    expect(n).toBe(1);
    const d = useSessionStore.getState().document;
    expect(d.width).toBe(40);
    expect(d.height).toBe(40);
    expect(d.dirty).toBe(true);
  });

  it('play does not re-record even when Record is on', async () => {
    const cur = getCurrentActionNames();
    clearActionSteps(cur.setName, cur.actionName);
    toggleActionsRecording();
    recordActionStep('setLayerVisible', 'vis', { visible: true });
    // Leave recording ON (adversarial: Play must not append more steps).
    const played: string[] = [];
    setActionPlayHandler(async (commandId) => {
      played.push(commandId);
    });
    // Force host path: no core in unit test.
    const r = await playNamedAction(cur.setName, cur.actionName);
    expect(r.ok).toBe(true);
    expect(played).toEqual(['setLayerVisible']);
    const steps =
      getActionSetsRaw()
        .find((s) => s.name === cur.setName)
        ?.actions.find((a) => a.name === cur.actionName)?.steps ?? [];
    expect(steps.length).toBe(1);
    // Recording flag restored after play.
    expect(isActionsRecording()).toBe(true);
    toggleActionsRecording(); // off for other tests
    setActionPlayHandler(null);
  });
});
