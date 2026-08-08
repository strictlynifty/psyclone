/**
 * Reconcile UI document mirror with paint-host layer order after ImportPsy.
 *
 * **Not for Undo** — undo must never remirror (names/blends stay).
 * Tab restore / Image ▸ Duplicate may need structure aligned when host ids
 * diverge from the tab's cached mirror.
 */

import type { DocumentMirror, MirrorLayer } from '@psyclone/ui-state';

export interface HostLayerInfo {
  readonly width: number;
  readonly height: number;
  /** Bottom-first paint order (core WorkspaceInfo). */
  readonly layerIds: readonly string[];
}

/**
 * True when mirror roots match host layer ids (order-sensitive).
 */
export function mirrorMatchesHost(
  mirror: DocumentMirror,
  hostLayerIds: readonly string[],
): boolean {
  if (mirror.roots.length !== hostLayerIds.length) return false;
  for (let i = 0; i < hostLayerIds.length; i++) {
    if (mirror.roots[i] !== hostLayerIds[i]) return false;
  }
  return true;
}

/**
 * Align mirror structure to host layer ids.
 * - Matching ids keep name, blend, opacity, visibility, kind, meta.
 * - Host-only ids become new pixel layers.
 * - Mirror-only ids are dropped from roots (orphans not in paint host).
 * - Width/height always taken from host when provided.
 */
export function reconcileMirrorWithHost(
  mirror: DocumentMirror,
  host: HostLayerInfo,
): DocumentMirror {
  if (host.layerIds.length === 0) {
    return {
      ...mirror,
      width: host.width > 0 ? host.width : mirror.width,
      height: host.height > 0 ? host.height : mirror.height,
    };
  }

  if (
    mirrorMatchesHost(mirror, host.layerIds) &&
    mirror.width === host.width &&
    mirror.height === host.height
  ) {
    return mirror;
  }

  const colors = ['#cccccc', '#6ba3d6', '#e8a87c', '#85c1a0', '#c39bd3', '#f5b7b1'];
  const layers: Record<string, MirrorLayer> = {};
  const roots: string[] = [];

  host.layerIds.forEach((lid, i) => {
    if (!lid) return;
    roots.push(lid);
    const prev = mirror.layers[lid];
    if (prev) {
      layers[lid] = prev;
    } else {
      layers[lid] = {
        id: lid,
        name: `Layer ${i + 1}`,
        visible: true,
        locked: i === 0 && roots.length === 1,
        kind: 'pixel',
        opacity: 255,
        blendMode: 'norm',
        clipping: false,
        parent: null,
        colorLabel: 0,
        previewColor: colors[i % colors.length],
      };
    }
  });

  let active = mirror.activeLayerId;
  if (!active || !layers[active]) {
    active = roots.length > 0 ? roots[roots.length - 1]! : null;
  }

  return {
    ...mirror,
    width: host.width > 0 ? host.width : mirror.width,
    height: host.height > 0 ? host.height : mirror.height,
    roots,
    layers,
    activeLayerId: active,
    revision: mirror.revision + 1,
  };
}
