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
  /**
   * Accordion stack index within the zone (0 = top).
   * Multiple stacks in one column = group-edge split (`02` §3.3 p3–4).
   */
  stack?: number;
  /**
   * Horizontal column index within left/right docks (0 = outer/edge).
   * Multi-column = column-edge split (`02` §3.3 p5). Bottom ignores (always 0).
   */
  column?: number;
}

export interface WorkspaceLayout {
  id: string;
  name: string;
  panels: DockPanelState[];
  capturedAtMs: number;
}

/** Collapsed dock columns render as 44 px icon rails (`02` §3.2). */
export type RailCollapsed = Partial<
  Record<'left' | 'right' | 'bottom', boolean>
>;

/**
 * Flex weights for accordion stacks in a zone (`02` §3.1).
 * Keys are stack indices as decimal strings; missing → weight 1.
 */
export type ZoneStackWeights = Partial<
  Record<"left" | "right" | "bottom", Readonly<Record<string, number>>>
>;

export interface DockModel {
  panels: DockPanelState[];
  workspaces: WorkspaceLayout[];
  activeWorkspaceId: string | null;
  /** When true, drag-dock / float tear-off disabled; tabs still switch. */
  lockDocking?: boolean;
  /** Per-edge column collapse → icon rail. */
  railCollapsed?: RailCollapsed;
  /** Accordion stack flex weights (vertical height share). */
  stackWeights?: ZoneStackWeights;
}

/** Right-dock panel catalogue for built-in workspaces (**P3-25** / `02` §3.4). */
const ALL_RIGHT: DockPanelState[] = [
  { id: "layers", zone: "right", order: 0, width: 280 },
  { id: "smartFilters", zone: "right", order: 1, width: 280 },
  { id: "channels", zone: "right", order: 2, width: 280 },
  { id: "histogram", zone: "right", order: 3, width: 280 },
  { id: "history", zone: "right", order: 4, width: 280 },
  { id: "actions", zone: "right", order: 5, width: 280 },
  { id: "comps", zone: "right", order: 6, width: 280 },
  { id: "artboards", zone: "right", order: 7, width: 280 },
  { id: "type", zone: "right", order: 8, width: 280 },
  { id: "paths", zone: "right", order: 9, width: 280 },
  { id: "properties", zone: "right", order: 10, width: 280 },
  { id: "cloneSource", zone: "right", order: 11, width: 280 },
  { id: "color", zone: "right", order: 12, width: 280 },
  { id: "patterns", zone: "right", order: 13, width: 280 },
  { id: "preferences", zone: "right", order: 14, width: 280 },
  { id: "info", zone: "right", order: 15, width: 280 },
  { id: "navigator", zone: "right", order: 16, width: 280 },
];

function layoutFromIds(
  ids: readonly string[],
  collapsedOthers = true,
): DockPanelState[] {
  const want = new Set(ids);
  let order = 0;
  return ALL_RIGHT.map((p) => {
    if (want.has(p.id)) {
      const o = order;
      order += 1;
      return { ...p, order: o, collapsed: false };
    }
    return { ...p, collapsed: collapsedOthers };
  });
}

/**
 * Built-in workspaces from mockup / `02` §3.4.
 * Ids are stable (`ws-builtin-*`) so merge is idempotent.
 */
export const BUILTIN_WORKSPACES: readonly WorkspaceLayout[] = [
  {
    id: "ws-builtin-essentials",
    name: "Essentials (Default)",
    panels: layoutFromIds(
      [
        "layers",
        "properties",
        "color",
        "history",
        "actions",
        "comps",
        "artboards",
        "info",
        "navigator",
      ],
      true,
    ),
    capturedAtMs: 0,
  },
  {
    id: "ws-builtin-painting",
    name: "Painting",
    // Spec `02` §3.4: left dock holds Clone Source (+ patterns stand-in for Tool Presets).
    panels: (() => {
      const base = layoutFromIds(
        ["layers", "color", "cloneSource", "patterns", "history", "navigator"],
        true,
      );
      return base.map((p) => {
        if (p.id === "cloneSource") {
          return { ...p, zone: "left" as const, order: 0, width: 260, collapsed: false };
        }
        if (p.id === "patterns") {
          return { ...p, zone: "left" as const, order: 1, width: 260, collapsed: false };
        }
        return p;
      });
    })(),
    capturedAtMs: 0,
  },
  {
    id: "ws-builtin-typography",
    name: "Typography",
    panels: layoutFromIds(
      ["layers", "type", "character", "paragraph", "properties", "info"],
      true,
    ),
    capturedAtMs: 0,
  },
  {
    id: "ws-builtin-photography",
    name: "Photography",
    // `02` §3.4: Histogram+Info · Adjustments stand-in · Layers · History
    panels: layoutFromIds(
      ["histogram", "info", "layers", "channels", "paths", "history", "properties"],
      true,
    ),
    capturedAtMs: 0,
  },
];

/** Merge missing built-in workspaces into a dock model (never overwrite user copies). */
export function ensureBuiltinWorkspaces(model: DockModel): DockModel {
  const have = new Set(model.workspaces.map((w) => w.id));
  const missing = BUILTIN_WORKSPACES.filter((w) => !have.has(w.id));
  if (missing.length === 0) return model;
  return {
    ...model,
    workspaces: [...missing, ...model.workspaces],
  };
}

/** Reset active layout to a built-in workspace by id (or essentials). */
export function resetToBuiltinWorkspace(
  model: DockModel,
  workspaceId = "ws-builtin-essentials",
): DockModel {
  const withBuiltins = ensureBuiltinWorkspaces(model);
  const ws =
    withBuiltins.workspaces.find((w) => w.id === workspaceId) ??
    BUILTIN_WORKSPACES[0]!;
  return {
    ...withBuiltins,
    panels: ws.panels.map((p) => ({ ...p })),
    activeWorkspaceId: ws.id,
  };
}

export const DEFAULT_DOCK: DockModel = {
  panels: ALL_RIGHT.map((p) => ({ ...p })),
  workspaces: [...BUILTIN_WORKSPACES],
  activeWorkspaceId: "ws-builtin-essentials",
};

/** Stack index for a panel (default 0). */
export function panelStack(p: DockPanelState): number {
  return p.stack ?? 0;
}

/** Column index for a panel (default 0). Bottom zone is always column 0. */
export function panelColumn(p: DockPanelState): number {
  if (p.zone === 'bottom' || p.zone === 'float') return 0;
  return p.column ?? 0;
}

/** Ordered panel ids for a zone (stable sort by column, stack, order). */
export function panelsInZone(model: DockModel, zone: DockZone): DockPanelState[] {
  return model.panels
    .filter((p) => p.zone === zone && !p.collapsed)
    .sort((a, b) => {
      const dc = panelColumn(a) - panelColumn(b);
      if (dc !== 0) return dc;
      const ds = panelStack(a) - panelStack(b);
      return ds !== 0 ? ds : a.order - b.order;
    });
}

/** Unique column indices present in a left/right zone (ascending). */
export function columnsInZone(
  model: DockModel,
  zone: 'left' | 'right',
): number[] {
  const set = new Set<number>();
  for (const p of model.panels) {
    if (p.zone === zone) set.add(panelColumn(p));
  }
  if (set.size === 0) return [0];
  return [...set].sort((a, b) => a - b);
}

/** Unique stack indices in a zone column (ascending). */
export function stacksInZone(
  model: DockModel,
  zone: Exclude<DockZone, 'float'>,
  column = 0,
): number[] {
  const set = new Set<number>();
  for (const p of model.panels) {
    if (p.zone !== zone) continue;
    if (zone !== 'bottom' && panelColumn(p) !== column) continue;
    set.add(panelStack(p));
  }
  return [...set].sort((a, b) => a - b);
}

/** Visible panels in one accordion stack within a zone column. */
export function panelsInStack(
  model: DockModel,
  zone: Exclude<DockZone, 'float'>,
  stack: number,
  column = 0,
): DockPanelState[] {
  return model.panels
    .filter((p) => {
      if (p.zone !== zone || p.collapsed || panelStack(p) !== stack) return false;
      if (zone === 'bottom') return true;
      return panelColumn(p) === column;
    })
    .sort((a, b) => a.order - b.order);
}

/** Icon rail width/height when a column is collapsed (`02` §2.3). */
export const ICON_RAIL_PX = 44;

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

/** sessionStorage + CustomEvent key for live dock apply (**P3-25**). */
export const DOCK_STORAGE_KEY = 'psy.dock';

/** Dispatched on `window` after workspace capture/apply so AppShell updates React state. */
export const DOCK_CHANGED_EVENT = 'psy:dock-changed';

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
      lockDocking: v.lockDocking === true,
      railCollapsed: v.railCollapsed && typeof v.railCollapsed === 'object'
        ? { ...v.railCollapsed }
        : undefined,
      stackWeights:
        v.stackWeights && typeof v.stackWeights === "object"
          ? { ...v.stackWeights }
          : undefined,
    };
  } catch {
    return null;
  }
}

/** Default flex weight for a stack with no stored value. */
export const DEFAULT_STACK_WEIGHT = 1;

/** Read flex weight for one stack in a zone (`02` §3.1 flexible height). */
export function getStackWeight(
  model: DockModel,
  zone: Exclude<DockZone, "float">,
  stack: number,
): number {
  const w = model.stackWeights?.[zone]?.[String(stack)];
  if (typeof w === "number" && Number.isFinite(w) && w > 0) return w;
  return DEFAULT_STACK_WEIGHT;
}

/**
 * Pure weight transfer for a seam drag (`02` §3.1 4 px splitters).
 * Positive `fracOfPair` grows the upper stack and shrinks the lower
 * (pointer moved toward lower along the main axis).
 * Weights stay positive and sum is preserved; each side ≥ `minWeight`.
 */
export function transferStackWeight(
  upper: number,
  lower: number,
  fracOfPair: number,
  minWeight = 0.15,
): { upper: number; lower: number } {
  const u0 = upper > 0 && Number.isFinite(upper) ? upper : DEFAULT_STACK_WEIGHT;
  const l0 = lower > 0 && Number.isFinite(lower) ? lower : DEFAULT_STACK_WEIGHT;
  const sum = u0 + l0;
  if (!(sum > 0) || !Number.isFinite(fracOfPair)) {
    return { upper: DEFAULT_STACK_WEIGHT, lower: DEFAULT_STACK_WEIGHT };
  }
  let u = u0 + fracOfPair * sum;
  let l = l0 - fracOfPair * sum;
  if (u < minWeight) {
    l += u - minWeight;
    u = minWeight;
  }
  if (l < minWeight) {
    u += l - minWeight;
    l = minWeight;
  }
  // Keep sum so other stacks' relative share is unchanged when only pair is edited.
  const s2 = u + l;
  if (!(s2 > 0)) return { upper: u0, lower: l0 };
  return { upper: (u / s2) * sum, lower: (l / s2) * sum };
}

/**
 * Apply a seam drag between two adjacent stacks.
 * `deltaPx` positive = pointer moved toward lower stack (down for left/right).
 * `pairSpanPx` is the sum of the two stack sizes along the main axis.
 */
export function resizeAdjacentStacks(
  model: DockModel,
  zone: Exclude<DockZone, "float">,
  upperStack: number,
  lowerStack: number,
  deltaPx: number,
  pairSpanPx: number,
  minWeight = 0.15,
): DockModel {
  if (!(pairSpanPx > 0) || !Number.isFinite(deltaPx) || deltaPx === 0) {
    return model;
  }
  const u0 = getStackWeight(model, zone, upperStack);
  const l0 = getStackWeight(model, zone, lowerStack);
  const { upper, lower } = transferStackWeight(
    u0,
    l0,
    deltaPx / pairSpanPx,
    minWeight,
  );
  const zoneMap: Record<string, number> = {
    ...(model.stackWeights?.[zone] ?? {}),
    [String(upperStack)]: upper,
    [String(lowerStack)]: lower,
  };
  return {
    ...model,
    stackWeights: {
      ...model.stackWeights,
      [zone]: zoneMap,
    },
  };
}

/** Toggle Lock Workspace — disables drag-dock while locked. */
export function setLockDocking(model: DockModel, locked: boolean): DockModel {
  return { ...model, lockDocking: locked };
}

/** Collapse / expand a whole dock column to icon rail. */
export function setRailCollapsed(
  model: DockModel,
  zone: 'left' | 'right' | 'bottom',
  collapsed: boolean,
): DockModel {
  const railCollapsed = { ...(model.railCollapsed ?? {}) };
  if (collapsed) railCollapsed[zone] = true;
  else delete railCollapsed[zone];
  return { ...model, railCollapsed };
}

export function isRailCollapsed(
  model: DockModel,
  zone: 'left' | 'right' | 'bottom',
): boolean {
  return model.railCollapsed?.[zone] === true;
}

/**
 * All panels assigned to a zone (including individually collapsed) for icon rail.
 * Excludes float.
 */
export function panelsForRail(
  model: DockModel,
  zone: 'left' | 'right' | 'bottom',
): DockPanelState[] {
  return model.panels
    .filter((p) => p.zone === zone)
    .sort((a, b) => a.order - b.order);
}

/**
 * Write dock model to sessionStorage + localStorage and notify live UI.
 * Commands must use this instead of writing storage alone (otherwise chrome stays stale).
 */
export function persistDockModel(model: DockModel): void {
  const json = serializeDock(model);
  try {
    sessionStorage.setItem(DOCK_STORAGE_KEY, json);
  } catch {
    /* private mode */
  }
  try {
    localStorage.setItem(DOCK_STORAGE_KEY, json);
  } catch {
    /* private / quota */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(DOCK_CHANGED_EVENT, { detail: model }),
    );
  }
}

/** Load dock: session first, then local (cross-reload workspace list). */
export function loadDockModel(): DockModel {
  try {
    const sess = sessionStorage.getItem(DOCK_STORAGE_KEY);
    const fromSess = sess ? deserializeDock(sess) : null;
    if (fromSess) return ensureBuiltinWorkspaces(fromSess);
  } catch {
    /* ignore */
  }
  try {
    const loc = localStorage.getItem(DOCK_STORAGE_KEY);
    const fromLoc = loc ? deserializeDock(loc) : null;
    if (fromLoc) return ensureBuiltinWorkspaces(fromLoc);
  } catch {
    /* ignore */
  }
  return DEFAULT_DOCK;
}

/** Resolve workspace by id or case-insensitive name substring (first match). */
export function findWorkspace(
  model: DockModel,
  query: string,
): WorkspaceLayout | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const byId = model.workspaces.find((w) => w.id === query.trim());
  if (byId) return byId;
  return (
    model.workspaces.find((w) => w.name.toLowerCase() === q) ??
    model.workspaces.find((w) => w.name.toLowerCase().includes(q)) ??
    null
  );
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

/** Tear a panel off the dock into a floating window at optional shell coords. */
export function floatPanel(
  model: DockModel,
  panelId: string,
  x = 96,
  y = 96,
): DockModel {
  const maxOrder = model.panels
    .filter((p) => p.zone === "float")
    .reduce((m, p) => Math.max(m, p.order), -1);
  const panels = model.panels.map((p) =>
    p.id === panelId
      ? {
          ...p,
          zone: "float" as const,
          order: maxOrder + 1,
          floatX: Math.max(0, Math.floor(x)),
          floatY: Math.max(0, Math.floor(y)),
          width: p.width ?? 280,
          height: p.height ?? 360,
          collapsed: false,
        }
      : p,
  );
  return { ...model, panels };
}

/** Re-dock a floating (or other-zone) panel into `zone` (default right). */
export function redockPanel(
  model: DockModel,
  panelId: string,
  zone: DockZone = "right",
): DockModel {
  const maxOrder = model.panels
    .filter((p) => p.zone === zone)
    .reduce((m, p) => Math.max(m, p.order), -1);
  return movePanel(model, panelId, zone, maxOrder + 1);
}

/**
 * Place `panelId` into `zone`/`column`/`stack` at 0-based tab index
 * (**P3-25** tab-insert / reorder — `02` §3.3 priority 1).
 */
export function placePanelAt(
  model: DockModel,
  panelId: string,
  zone: Exclude<DockZone, "float">,
  insertIndex: number,
  stack = 0,
  column = 0,
): DockModel {
  const col = zone === 'bottom' ? 0 : Math.max(0, Math.floor(column));
  const others = model.panels
    .filter((p) => {
      if (p.id === panelId || p.zone !== zone || panelStack(p) !== stack) {
        return false;
      }
      if (zone === 'bottom') return true;
      return panelColumn(p) === col;
    })
    .sort((a, b) => a.order - b.order);
  const clamped = Math.max(0, Math.min(Math.floor(insertIndex), others.length));
  const orderById = new Map<string, number>();
  let o = 0;
  for (let i = 0; i <= others.length; i++) {
    if (i === clamped) {
      orderById.set(panelId, o);
      o += 1;
    }
    const other = others[i];
    if (other) {
      orderById.set(other.id, o);
      o += 1;
    }
  }
  if (!orderById.has(panelId)) {
    orderById.set(panelId, o);
  }
  const panels = model.panels.map((p) => {
    if (p.id === panelId) {
      return {
        ...p,
        zone,
        stack,
        column: col,
        order: orderById.get(panelId) ?? clamped,
        collapsed: false,
        floatX: undefined,
        floatY: undefined,
      };
    }
    if (
      p.zone === zone &&
      panelStack(p) === stack &&
      (zone === 'bottom' || panelColumn(p) === col) &&
      orderById.has(p.id)
    ) {
      return { ...p, order: orderById.get(p.id)! };
    }
    return p;
  });
  return { ...model, panels };
}

/**
 * Open a new accordion stack and place the panel there
 * (`02` §3.3 group-edge split).
 * @param insertBeforeStack — new stack index is this value; higher stacks shift up.
 */
export function placePanelInNewStack(
  model: DockModel,
  panelId: string,
  zone: Exclude<DockZone, "float">,
  insertBeforeStack: number,
  column = 0,
): DockModel {
  const before = Math.max(0, Math.floor(insertBeforeStack));
  const col = zone === 'bottom' ? 0 : Math.max(0, Math.floor(column));
  // Shift stacks >= before up by 1 within the same column (except moving panel).
  const shifted = model.panels.map((p) => {
    if (p.id === panelId) return p;
    if (p.zone !== zone) return p;
    if (zone !== 'bottom' && panelColumn(p) !== col) return p;
    const s = panelStack(p);
    if (s >= before) return { ...p, stack: s + 1 };
    return p;
  });
  const withShift: DockModel = { ...model, panels: shifted };
  return placePanelAt(withShift, panelId, zone, 0, before, col);
}

/**
 * Open a new dock column and place the panel there (`02` §3.3 p5 column-edge).
 * @param insertBeforeColumn — new column index; higher columns shift up.
 */
export function placePanelInNewColumn(
  model: DockModel,
  panelId: string,
  zone: 'left' | 'right',
  insertBeforeColumn: number,
): DockModel {
  const before = Math.max(0, Math.floor(insertBeforeColumn));
  const shifted = model.panels.map((p) => {
    if (p.id === panelId) return p;
    if (p.zone !== zone) return p;
    const c = panelColumn(p);
    if (c >= before) return { ...p, column: c + 1 };
    return p;
  });
  const withShift: DockModel = { ...model, panels: shifted };
  return placePanelAt(withShift, panelId, zone, 0, 0, before);
}

/** Normalize stack indices in a zone to 0..n-1 dense. */
export function compactStacks(
  model: DockModel,
  zone: Exclude<DockZone, "float">,
): DockModel {
  const present = stacksInZone(model, zone);
  if (present.length === 0) return model;
  const map = new Map<number, number>();
  present.forEach((s, i) => map.set(s, i));
  return {
    ...model,
    panels: model.panels.map((p) => {
      if (p.zone !== zone) return p;
      const s = panelStack(p);
      const n = map.get(s);
      return n === undefined || n === s ? p : { ...p, stack: n };
    }),
  };
}

/** True when the model has any non-collapsed panels in `zone`. */
export function hasPanelsInZone(model: DockModel, zone: DockZone): boolean {
  return panelsInZone(model, zone).length > 0;
}

/** Preferred width for a vertical dock (left/right) from panel metadata. */
export function dockColumnWidth(
  model: DockModel,
  zone: "left" | "right",
  fallback = 280,
): number {
  const list = panelsInZone(model, zone);
  if (list.length === 0) return 0;
  return list.reduce((m, p) => Math.max(m, p.width ?? fallback), fallback);
}

/** Preferred height for the bottom dock. */
export function dockRowHeight(model: DockModel, fallback = 180): number {
  const list = panelsInZone(model, "bottom");
  if (list.length === 0) return 0;
  return list.reduce((m, p) => Math.max(m, p.height ?? fallback), fallback);
}

/** Update floating window position after drag. */
export function setFloatPosition(
  model: DockModel,
  panelId: string,
  floatX: number,
  floatY: number,
): DockModel {
  return {
    ...model,
    panels: model.panels.map((p) =>
      p.id === panelId
        ? {
            ...p,
            floatX: Math.max(0, Math.floor(floatX)),
            floatY: Math.max(0, Math.floor(floatY)),
          }
        : p,
    ),
  };
}

/** Update floating window size after SE-corner resize (**P3-25** / `02` §3.1). */
export function setFloatSize(
  model: DockModel,
  panelId: string,
  width: number,
  height: number,
): DockModel {
  const w = Math.max(160, Math.floor(width));
  const h = Math.max(120, Math.floor(height));
  return {
    ...model,
    panels: model.panels.map((p) =>
      p.id === panelId ? { ...p, width: w, height: h } : p,
    ),
  };
}

/** Ensure every descriptor id exists in the dock model (merge defaults). */
export function ensureDockPanels(
  model: DockModel,
  ids: readonly string[],
): DockModel {
  const have = new Set(model.panels.map((p) => p.id));
  let maxRight = model.panels
    .filter((p) => p.zone === "right")
    .reduce((m, p) => Math.max(m, p.order), -1);
  const extra: DockPanelState[] = [];
  for (const id of ids) {
    if (have.has(id)) continue;
    maxRight += 1;
    extra.push({ id, zone: "right", order: maxRight, width: 280 });
  }
  if (extra.length === 0) return model;
  return { ...model, panels: [...model.panels, ...extra] };
}

export type CaptureWorkspaceOptions = {
  /** When false, floating panels are re-docked to right on capture (default true = keep floats). */
  readonly includeFloating?: boolean;
  /** When false, strip width/height so defaults apply on restore (default true). */
  readonly includePanelSizes?: boolean;
  /** When false, drop rail-collapse flags (default true = capture). */
  readonly includeRailState?: boolean;
  /** When false, drop lock-docking flag (default true = capture). */
  readonly includeLockState?: boolean;
};

export function captureWorkspace(
  model: DockModel,
  id: string,
  name: string,
  nowMs: number,
  opts: CaptureWorkspaceOptions = {},
): DockModel {
  const includeFloating = opts.includeFloating !== false;
  const includePanelSizes = opts.includePanelSizes !== false;
  const includeRailState = opts.includeRailState !== false;
  const includeLockState = opts.includeLockState !== false;
  let panels = model.panels.map((p) => ({ ...p }));
  if (!includeFloating) {
    let order = panels
      .filter((p) => p.zone === 'right')
      .reduce((m, p) => Math.max(m, p.order), -1);
    panels = panels.map((p) => {
      if (p.zone !== 'float') return p;
      order += 1;
      return {
        ...p,
        zone: 'right' as const,
        order,
        floatX: undefined,
        floatY: undefined,
      };
    });
  }
  if (!includePanelSizes) {
    panels = panels.map((p) => {
      const { width: _w, height: _h, ...rest } = p;
      return rest;
    });
  }
  const layout: WorkspaceLayout = {
    id,
    name,
    panels,
    capturedAtMs: nowMs,
  };
  // Note: keyboard shortcuts / menu customizations are not yet a captured
  // domain (`02` §3.4 checkboxes) — only dock chrome is modeled here.
  const rest = model.workspaces.filter((w) => w.id !== id);
  return {
    ...model,
    workspaces: [...rest, layout],
    activeWorkspaceId: id,
    railCollapsed: includeRailState ? model.railCollapsed : undefined,
    lockDocking: includeLockState ? model.lockDocking : false,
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

/** Remove a named workspace capture. */
export function deleteWorkspace(model: DockModel, workspaceId: string): DockModel {
  const workspaces = model.workspaces.filter((w) => w.id !== workspaceId);
  return {
    ...model,
    workspaces,
    activeWorkspaceId:
      model.activeWorkspaceId === workspaceId ? null : model.activeWorkspaceId,
  };
}

/** Rename a workspace; no-op if id missing. */
export function renameWorkspace(
  model: DockModel,
  workspaceId: string,
  name: string,
): DockModel {
  return {
    ...model,
    workspaces: model.workspaces.map((w) =>
      w.id === workspaceId ? { ...w, name } : w,
    ),
  };
}

/** List workspaces newest-first (by capturedAtMs). */
export function listWorkspacesNewestFirst(
  model: DockModel,
): readonly WorkspaceLayout[] {
  return [...model.workspaces].sort((a, b) => b.capturedAtMs - a.capturedAtMs);
}