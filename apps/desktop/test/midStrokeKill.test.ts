/**
 * Mid-stroke kill scenario — recovery.ts writeMidStrokeKillScenario.
 */
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import {
  writeMidStrokeKillScenario,
  scanRecoveryOnLaunch,
  journalNeedsRecoveryFromJson,
} from '../src/main/services/recovery.js';

describe('writeMidStrokeKillScenario exit #9', () => {
  let userData: string;
  beforeEach(() => {
    userData = mkdtempSync(join(tmpdir(), 'psy-mid-'));
  });
  afterEach(() => {
    try {
      rmSync(userData, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  it('creates dirty journal + checkpoint blob', async () => {
    const scen = writeMidStrokeKillScenario(userData, 'killed-doc', {
      commits: 3,
      withCheckpoint: true,
      checkpointBytes: new Uint8Array([7, 7, 7]),
    });
    expect(journalNeedsRecoveryFromJson(scen.json)).toBe(true);
    expect(scen.checkpointPath && existsSync(scen.checkpointPath)).toBe(true);
    const scan = await scanRecoveryOnLaunch(userData);
    expect(scan.needsRecovery).toBe(1);
    expect(scan.candidates[0]!.documentId).toBe('killed-doc');
  });
});
