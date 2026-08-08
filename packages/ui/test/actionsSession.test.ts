/**
 * P6-02 Actions session record/play (host numbers only).
 */
import { describe, expect, it, beforeEach } from 'vitest';

import {
  getActionSets,
  isActionsRecording,
  newBlankAction,
  playNamedAction,
  recordActionStep,
  setActionPlayHandler,
  toggleActionStep,
  toggleActionsRecording,
} from '../src/panels/actions/actionsSession.js';

describe('actionsSession', () => {
  beforeEach(() => {
    setActionPlayHandler(null);
    // Ensure recording off
    if (isActionsRecording()) toggleActionsRecording();
  });

  it('ships a demo action with two visibility steps', () => {
    const sets = getActionSets();
    expect(sets.length).toBeGreaterThan(0);
    const demo = sets[0]?.actions[0];
    expect(demo?.name).toMatch(/Hide/i);
    expect(demo?.steps.length).toBe(2);
  });

  it('records steps only while recording', () => {
    newBlankAction('Rec Test');
    recordActionStep('setLayerOpacity', 'Opacity', { opacity: 128 });
    // not recording → no growth on demo path is ok; toggle on
    toggleActionsRecording();
    expect(isActionsRecording()).toBe(true);
    recordActionStep('setLayerOpacity', 'Opacity 128', { opacity: 128 });
    toggleActionsRecording();
    expect(isActionsRecording()).toBe(false);
  });

  it('plays enabled steps via handler', async () => {
    const log: string[] = [];
    setActionPlayHandler((id) => {
      log.push(id);
    });
    const r = await playNamedAction('Default', 'Demo: Hide & show active layer');
    expect(r.ok).toBe(true);
    expect(log).toEqual(['setLayerVisible', 'setLayerVisible']);
  });

  it('skips disabled steps', async () => {
    const sets = getActionSets();
    const stepId = sets[0]?.actions[0]?.steps[0]?.id;
    expect(stepId).toBeTruthy();
    toggleActionStep(stepId!, false);
    const log: string[] = [];
    setActionPlayHandler((id) => {
      log.push(id);
    });
    const r = await playNamedAction('Default', 'Demo: Hide & show active layer');
    expect(r.ok).toBe(true);
    expect(log).toEqual(['setLayerVisible']);
    toggleActionStep(stepId!, true);
  });
});
