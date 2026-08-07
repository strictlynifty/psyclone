/**
 * Panel docking model — **P3-25**, `02` section 3.
 * Workspaces capture dock layout; floating panels live inside the window.
 */

export type DockZone = "left" | "right" | "bottom" | "float";

export interface DockPanelState {
  id: string;
  zone: DockZone;
  order: number;
  width?: number;
  height?: number;
  /** Float position in shell coords. */
  floatX?: number;
  floatY?: number;
  collapsed?: boolean;
}

export interface WorkspaceLayout {
  id: string;
  name: string;
  panels: DockPanelState[];
  capturedAtMs: number;
}

export interface DockModel {
  panels: DockPanelState[];
  workspaces: WorkspaceLayout[];
  activeWorkspaceId: string | null;
}

export const DEFAULT_DOCK: DockModel = {
  panels: [
    { id: "layers", zone: "right", order: 0, width: 280 },
    { id: "smartFilters", zone: "right", order: 1, width: 280 },
    { id: "channels", zone: "right", order: 2, width: 280 },
    { id: "history", zone: "right", order: 3, width: 280 },
    { id: "type", zone: "right", order: 4, width: 280 },
    { id: "paths", zone: "right", order: 5, width: 280 },
  ],
  workspaces: [],
  activeWorkspaceId: null,
};

/** Ordered panel ids for a zone (stable sort by `order`). */
export function panelsInZone(model: DockModel, zone: DockZone): DockPanelState[] {
  return model.panels
    .filter((p) => p.zone === zone && !p.collapsed)
    .sort((a, b) => a.order - b.order);
}

/** Collapse / expand a panel without removing it from the model. */
export function setPanelCollapsed(
  model: DockModel,
  panelId: string,
  collapsed: boolean,
): DockModel {
  return {
    ...model,
    panels: model.panels.map((p) =>
      p.id === panelId ? { ...p, collapsed } : p,
    ),
  };
}

/** Persist-friendly snapshot for session restore (no functions). */
export function serializeDock(model: DockModel): string {
  return JSON.stringify(model);
}

export function deserializeDock(json: string): DockModel | null {
  try {
    const v = JSON.parse(json) as DockModel;
    if (!v || !Array.isArray(v.panels)) return null;
    return {
      panels: v.panels,
      workspaces: Array.isArray(v.workspaces) ? v.workspaces : [],
      activeWorkspaceId: v.activeWorkspaceId ?? null,
    };
  } catch {
    return null;
  }
}

export function movePanel(model: DockModel, panelId: string, zone: DockZone, order: number): DockModel {
  const panels = model.panels.map((p) =>
    p.id === panelId
      ? {
          ...p,
          zone,
          order,
          ...(zone === "float"
            ? { floatX: p.floatX ?? 80, floatY: p.floatY ?? 80 }
            : { floatX: undefined, floatY: undefined }),
        }
      : p,
  );
  return { ...model, panels };
}

export function captureWorkspace(model: DockModel, id: string, name: string, nowMs: number): DockModel {
  const layout: WorkspaceLayout = {
    id,
    name,
    panels: model.panels.map((p) => ({ ...p })),
    capturedAtMs: nowMs,
  };
  const rest = model.workspaces.filter((w) => w.id !== id);
  return {
    ...model,
    workspaces: [...rest, layout],
    activeWorkspaceId: id,
  };
}

export function applyWorkspace(model: DockModel, workspaceId: string): DockModel {
  const ws = model.workspaces.find((w) => w.id === workspaceId);
  if (!ws) return model;
  return {
    ...model,
    panels: ws.panels.map((p) => ({ ...p })),
    activeWorkspaceId: workspaceId,
  };
}