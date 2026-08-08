/**
 * P6-16 Liquify warp mesh + modal session (Rule 2: no pixels in React state).
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { beginLiquify } from '../src/modal/ModalSession.js';
import { LiquifyWorkspace } from '../src/modal/liquify/Liquify.js';
import {
  beginLiquifySession,
  endLiquifySession,
  getLiquifySession,
  liquifyDabAtDoc,
  liquifyReconstructAll,
  takeLiquifyMesh,
} from '../src/modal/liquify/liquifySession.js';
import {
  applyMeshDab,
  identityMesh,
  meshHasDisplacement,
  sampleWarpedRgba8,
} from '../src/modal/liquify/warpMesh.js';

describe('ModalSession beginLiquify', () => {
  it('opens liquify kind with blocked merge', () => {
    const s = beginLiquify();
    expect(s.kind).toBe('liquify');
    expect(s.phase).toBe('active');
    expect(s.blockedCommands).toContain('layer.mergeDown');
  });
});

describe('warpMesh', () => {
  it('forward warp displaces and sample moves opaque blob', () => {
    const mesh = identityMesh(8, 8);
    applyMeshDab(mesh, 'forwardWarp', 4, 4, 3, 1, 0);
    expect(meshHasDisplacement(mesh)).toBe(true);

    const w = 16;
    const h = 16;
    const src = new Uint8ClampedArray(w * h * 4);
    // Opaque white at (8,8)
    const si = (8 * w + 8) * 4;
    src[si] = 255;
    src[si + 1] = 255;
    src[si + 2] = 255;
    src[si + 3] = 255;
    const dst = new Uint8ClampedArray(w * h * 4);
    sampleWarpedRgba8(src, dst, w, h, mesh);
    // Destination should not be all-zero after warp (some sampling moved).
    let maxA = 0;
    for (let i = 3; i < dst.length; i += 4) maxA = Math.max(maxA, dst[i]!);
    expect(maxA).toBeGreaterThan(0);
  });

  it('reconstruct all zeros mesh', () => {
    const mesh = identityMesh(4, 4);
    applyMeshDab(mesh, 'bloat', 2, 2, 2, 1, 0);
    expect(meshHasDisplacement(mesh)).toBe(true);
    mesh.dx.fill(0);
    mesh.dy.fill(0);
    expect(meshHasDisplacement(mesh)).toBe(false);
  });
});

describe('liquifySession', () => {
  beforeEach(() => {
    endLiquifySession();
  });

  it('dabs mark displacement and reconstruct clears', () => {
    beginLiquifySession(128, 128);
    expect(getLiquifySession().active).toBe(true);
    liquifyDabAtDoc(64, 64, 0);
    expect(getLiquifySession().hasDisplacement).toBe(true);
    const mesh = takeLiquifyMesh();
    expect(mesh).not.toBeNull();
    expect(meshHasDisplacement(mesh!)).toBe(true);
    liquifyReconstructAll();
    expect(getLiquifySession().hasDisplacement).toBe(false);
    endLiquifySession();
    expect(getLiquifySession().active).toBe(false);
  });
});

describe('LiquifyWorkspace', () => {
  it('renders pad and tools when open', () => {
    const html = renderToStaticMarkup(
      createElement(LiquifyWorkspace, {
        open: true,
        tool: 'forwardWarp',
        size: 64,
        density: 50,
        pressure: 50,
        docW: 100,
        docH: 100,
        hasDisplacement: false,
        onTool: () => undefined,
        onSize: () => undefined,
        onDensity: () => undefined,
        onPressure: () => undefined,
        onDab: () => undefined,
        onOk: () => undefined,
        onCancel: () => undefined,
        onReconstructAll: () => undefined,
      }),
    );
    expect(html).toContain('liquify-workspace');
    expect(html).toContain('liquify-pad');
    expect(html).toContain('liquify-tool-forwardWarp');
    expect(html).toContain('No Face tool');
  });

  it('hidden when closed', () => {
    const html = renderToStaticMarkup(
      createElement(LiquifyWorkspace, {
        open: false,
        tool: 'forwardWarp',
        size: 64,
        density: 50,
        pressure: 50,
        docW: 100,
        docH: 100,
        hasDisplacement: false,
        onTool: () => undefined,
        onSize: () => undefined,
        onDensity: () => undefined,
        onPressure: () => undefined,
        onDab: () => undefined,
        onOk: () => undefined,
        onCancel: () => undefined,
        onReconstructAll: () => undefined,
      }),
    );
    expect(html).toBe('');
  });
});
