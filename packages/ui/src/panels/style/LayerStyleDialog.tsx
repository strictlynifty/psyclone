/**
 * Layer Style dialog — **P3-07**.
 *
 * **Only effects with a paint-host path.** Distance / size / opacity override
 * default presets on OK.
 */
import { useMemo, useState } from "react";

import { t } from "../../i18n/index.js";
import { listPatterns } from "../../patterns/patternStore.js";

/** Effects the paint host understands today (**P3-03…P3-07**). */
export type PaintStyleEffect =
  | "none"
  | "dropShadow"
  | "innerShadow"
  | "outerGlow"
  | "innerGlow"
  | "stroke"
  | "colorOverlay"
  | "gradientOverlay"
  | "satin"
  | "bevelEmboss"
  | "patternOverlay";

export type StyleEffectTab = Exclude<PaintStyleEffect, "none">;

export interface StyleApplyParams {
  distance: number;
  size: number;
  /** 0–100 UI percent; core gets 0–255. */
  opacityPct: number;
  /** Hex colour for shadow/glow/overlay/stroke. */
  colorHex: string;
  /** Add to existing effects instead of replacing the stack. */
  merge?: boolean;
  /**
   * Pattern Overlay: id from Edit ▸ Define Pattern store (**P3-30**).
   * Empty → last defined pattern.
   */
  patternId?: string;
  /** Drop/outer glow spread % 0..100 (**P3-07**). */
  spread?: number;
  /** Inner shadow/glow choke % 0..100. */
  choke?: number;
  /** Noise % 0..100. */
  noise?: number;
  /** Local effect angle (when useGlobalLight is false). */
  angleDeg?: number;
  /** Prefer document global light (default true). */
  useGlobalLight?: boolean;
}

const TABS: { id: StyleEffectTab; label: string }[] = [
  { id: "dropShadow", label: "Drop Shadow" },
  { id: "innerShadow", label: "Inner Shadow" },
  { id: "outerGlow", label: "Outer Glow" },
  { id: "innerGlow", label: "Inner Glow" },
  { id: "stroke", label: "Stroke" },
  { id: "colorOverlay", label: "Color Overlay" },
  { id: "gradientOverlay", label: "Gradient Overlay" },
  { id: "satin", label: "Satin" },
  { id: "bevelEmboss", label: "Bevel & Emboss" },
  { id: "patternOverlay", label: "Pattern Overlay" },
];

export function tabToPaintEffect(tab: StyleEffectTab): PaintStyleEffect {
  return tab;
}

export interface LayerStyleDialogProps {
  open: boolean;
  onClose: () => void;
  /**
   * Apply style to the active paint layer.
   * `effect` null means clear; otherwise a wired preset + optional params.
   */
  onApply?: (
    effect: PaintStyleEffect,
    enabled: boolean,
    params?: StyleApplyParams,
  ) => void;
  /** Emits core command payloads; no pixel buffers. */
  onCommand?: (cmd: { type: string; payload: unknown }) => void;
}

export function LayerStyleDialog({
  open,
  onClose,
  onApply,
  onCommand,
}: LayerStyleDialogProps) {
  const [tab, setTab] = useState<StyleEffectTab>("dropShadow");
  const [enabled, setEnabled] = useState(true);
  const [distance, setDistance] = useState(5);
  /** For Pattern Overlay this is scale % (default 100); otherwise blur/size px. */
  const [size, setSize] = useState(5);
  const [opacityPct, setOpacityPct] = useState(75);
  const [colorHex, setColorHex] = useState('#000000');
  const [merge, setMerge] = useState(false);
  const [globalAngle, setGlobalAngle] = useState(30);
  const [globalAltitude, setGlobalAltitude] = useState(30);
  const [spread, setSpread] = useState(0);
  const [choke, setChoke] = useState(0);
  const [noise, setNoise] = useState(0);
  const [angleDeg, setAngleDeg] = useState(120);
  const [useGlobalLight, setUseGlobalLight] = useState(true);
  const [patternId, setPatternId] = useState("");
  /** Per-effect visibility checkmarks (**P3-07**). Master `enabled` still gates OK apply. */
  const [effectVis, setEffectVis] = useState<Record<StyleEffectTab, boolean>>(() => {
    const m = {} as Record<StyleEffectTab, boolean>;
    for (const t of TABS) m[t.id] = true;
    return m;
  });
  // Re-read pattern store when dialog is open (module singleton — not React state).
  const patterns = useMemo(
    () => (open ? listPatterns() : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional open-tick refresh
    [open, tab],
  );

  if (!open) return null;

  const params: StyleApplyParams = {
    distance,
    size,
    opacityPct,
    colorHex,
    merge,
    patternId: patternId || undefined,
    spread,
    choke,
    noise,
    angleDeg,
    useGlobalLight,
  };

  return (
    <div
      role="dialog"
      aria-label={t('dialog.layerStyle')}
      data-testid="layer-style-dialog"
      style={{
        position: "fixed",
        inset: 0,
        display: "grid",
        placeItems: "center",
        background: "rgba(0,0,0,0.4)",
        zIndex: 1000,
      }}
    >
      <div
        style={{
          width: 520,
          maxHeight: "80vh",
          background: "var(--psy-panel-bg, #2a2a2a)",
          color: "var(--psy-fg, #eee)",
          borderRadius: 6,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            padding: "8px 12px",
            borderBottom: "1px solid var(--psy-border-subtle, #444)",
          }}
        >
          <strong>{t('dialog.layerStyle')}</strong>
          <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => {
                setEnabled(e.target.checked);
                onCommand?.({
                  type: "SetLayerStyleEnabled",
                  payload: { enabled: e.target.checked },
                });
              }}
            />
            {t('layerStyle.enabled')}
          </label>
        </header>
        <div style={{ display: "flex", minHeight: 280 }}>
          <nav
            style={{
              width: 160,
              borderRight: "1px solid var(--psy-border-subtle, #444)",
              overflow: "auto",
            }}
          >
            {TABS.map((row) => (
              <div
                key={row.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  background: tab === row.id ? 'var(--psy-bg-control, #3a3a3a)' : 'transparent',
                }}
              >
                <input
                  type="checkbox"
                  checked={effectVis[row.id] !== false}
                  data-testid={`style-vis-${row.id}`}
                  title={`${t('layerStyle.show')} ${row.label}`}
                  aria-label={`${row.label} ${t('layerStyle.visibility')}`}
                  onChange={(e) => {
                    const on = e.target.checked;
                    setEffectVis((prev) => ({ ...prev, [row.id]: on }));
                    onCommand?.({
                      type: 'SetEffectVisibility',
                      payload: { effect: row.id, visible: on },
                    });
                  }}
                  style={{ marginLeft: 6 }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setTab(row.id);
                    // Pattern Overlay uses Size as scale % — default 100 not shadow-ish 5.
                    if (row.id === 'patternOverlay') {
                      setSize((s) => (s <= 10 ? 100 : s));
                      setDistance((d) => (d === 5 ? 0 : d));
                    } else if (row.id === 'gradientOverlay') {
                      setSize((s) => (s <= 10 ? 100 : s));
                      setDistance((d) => (d === 5 ? 90 : d));
                    }
                  }}
                  style={{
                    display: 'block',
                    flex: 1,
                    textAlign: 'left',
                    padding: '6px 8px',
                    background: 'transparent',
                    border: 'none',
                    color: 'inherit',
                    cursor: 'pointer',
                    opacity: effectVis[row.id] === false ? 0.45 : 1,
                  }}
                >
                  {row.label}
                </button>
              </div>
            ))}
          </nav>
          <div style={{ flex: 1, padding: 12 }}>
            <p style={{ opacity: 0.7, fontSize: 12, marginTop: 0 }}>
              Effect: <code>{tab}</code> — applied on FlattenRgba.
              {tab === "bevelEmboss"
                ? " (P3-08 Smooth only; Chisel not implemented.)"
                : tab === "patternOverlay"
                  ? " (tiles defined pattern; Size=scale%, Distance=angle°.)"
                  : tab === "gradientOverlay"
                    ? " (Size=scale%, Distance=angle°.)"
                    : null}
            </p>
            {tab === "patternOverlay" ? (
              <label
                className="psy-options-control"
                style={{ display: "flex", gap: 8, marginBottom: 8, alignItems: "center" }}
              >
                <span className="psy-options-label" style={{ minWidth: 72 }}>
                  Pattern
                </span>
                <select
                  data-testid="style-pattern-id"
                  value={patternId}
                  onChange={(e) => setPatternId(e.target.value)}
                  style={{ flex: 1 }}
                >
                  <option value="">
                    {patterns.length === 0
                      ? "(none defined — Edit ▸ Define Pattern)"
                      : "Last defined"}
                  </option>
                  {patterns.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.width}×{p.height})
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label
              className="psy-options-control"
              style={{ display: "flex", gap: 8, marginBottom: 8, alignItems: "center" }}
            >
              <span className="psy-options-label" style={{ minWidth: 72 }}>
                {tab === "patternOverlay" || tab === "gradientOverlay"
                  ? "Angle"
                  : "Distance"}
              </span>
              <input
                type="range"
                min={0}
                max={
                  tab === "patternOverlay" || tab === "gradientOverlay" ? 359 : 100
                }
                value={distance}
                data-testid="style-distance"
                onChange={(e) => setDistance(Number(e.target.value))}
                style={{ flex: 1 }}
              />
              <span className="psy-options-label">
                {distance}
                {tab === "patternOverlay" || tab === "gradientOverlay" ? "°" : "px"}
              </span>
            </label>
            <label
              className="psy-options-control"
              style={{ display: "flex", gap: 8, marginBottom: 8, alignItems: "center" }}
            >
              <span className="psy-options-label" style={{ minWidth: 72 }}>
                {tab === "patternOverlay" || tab === "gradientOverlay"
                  ? "Scale"
                  : "Size"}
              </span>
              <input
                type="range"
                min={
                  tab === "patternOverlay" || tab === "gradientOverlay" ? 1 : 0
                }
                max={
                  tab === "patternOverlay"
                    ? 400
                    : tab === "gradientOverlay"
                      ? 150
                      : 100
                }
                value={size}
                data-testid="style-size"
                onChange={(e) => setSize(Number(e.target.value))}
                style={{ flex: 1 }}
              />
              <span className="psy-options-label">
                {size}
                {tab === "patternOverlay" || tab === "gradientOverlay" ? "%" : "px"}
              </span>
            </label>
            <label
              className="psy-options-control"
              style={{ display: "flex", gap: 8, marginBottom: 8, alignItems: "center" }}
            >
              <span className="psy-options-label" style={{ minWidth: 72 }}>
                Opacity
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={opacityPct}
                data-testid="style-opacity"
                onChange={(e) => setOpacityPct(Number(e.target.value))}
                style={{ flex: 1 }}
              />
              <span className="psy-options-label">{opacityPct}%</span>
            </label>
            {tab === "dropShadow" || tab === "outerGlow" ? (
              <label
                className="psy-options-control"
                style={{ display: "flex", gap: 8, marginBottom: 8, alignItems: "center" }}
              >
                <span className="psy-options-label" style={{ minWidth: 72 }}>
                  Spread
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={spread}
                  data-testid="style-spread"
                  onChange={(e) => setSpread(Number(e.target.value))}
                  style={{ flex: 1 }}
                />
                <span className="psy-options-label">{spread}%</span>
              </label>
            ) : null}
            {tab === "innerShadow" || tab === "innerGlow" ? (
              <label
                className="psy-options-control"
                style={{ display: "flex", gap: 8, marginBottom: 8, alignItems: "center" }}
              >
                <span className="psy-options-label" style={{ minWidth: 72 }}>
                  Choke
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={choke}
                  data-testid="style-choke"
                  onChange={(e) => setChoke(Number(e.target.value))}
                  style={{ flex: 1 }}
                />
                <span className="psy-options-label">{choke}%</span>
              </label>
            ) : null}
            {tab === "dropShadow" ||
            tab === "innerShadow" ||
            tab === "outerGlow" ||
            tab === "innerGlow" ? (
              <label
                className="psy-options-control"
                style={{ display: "flex", gap: 8, marginBottom: 8, alignItems: "center" }}
              >
                <span className="psy-options-label" style={{ minWidth: 72 }}>
                  Noise
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={noise}
                  data-testid="style-noise"
                  onChange={(e) => setNoise(Number(e.target.value))}
                  style={{ flex: 1 }}
                />
                <span className="psy-options-label">{noise}%</span>
              </label>
            ) : null}
            {tab === "dropShadow" || tab === "innerShadow" ? (
              <>
                <label
                  className="psy-options-control"
                  style={{ display: "flex", gap: 8, marginBottom: 8, alignItems: "center" }}
                >
                  <input
                    type="checkbox"
                    checked={useGlobalLight}
                    data-testid="style-use-global-light"
                    onChange={(e) => setUseGlobalLight(e.target.checked)}
                  />
                  <span className="psy-options-label">Use Global Light</span>
                </label>
                {!useGlobalLight ? (
                  <label
                    className="psy-options-control"
                    style={{ display: "flex", gap: 8, marginBottom: 8, alignItems: "center" }}
                  >
                    <span className="psy-options-label" style={{ minWidth: 72 }}>
                      Angle
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={359}
                      value={angleDeg}
                      data-testid="style-angle"
                      onChange={(e) => setAngleDeg(Number(e.target.value))}
                      style={{ flex: 1 }}
                    />
                    <span className="psy-options-label">{angleDeg}°</span>
                  </label>
                ) : null}
              </>
            ) : null}
            <label
              className="psy-options-control"
              style={{ display: "flex", gap: 8, marginBottom: 8, alignItems: "center" }}
            >
              <span className="psy-options-label" style={{ minWidth: 72 }}>
                Color
              </span>
              <input
                type="color"
                value={colorHex}
                data-testid="style-color"
                onChange={(e) => setColorHex(e.target.value)}
              />
            </label>
            <label
              style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12 }}
            >
              <input
                type="checkbox"
                checked={merge}
                data-testid="style-merge"
                onChange={(e) => setMerge(e.target.checked)}
              />
              {t('layerStyle.merge')}
            </label>
            <p style={{ fontSize: 12, opacity: 0.65 }}>{t('layerStyle.clearHint')}</p>
            <div
              data-testid="global-light-panel"
              style={{
                marginTop: 12,
                paddingTop: 10,
                borderTop: '1px solid var(--psy-border-subtle, #444)',
              }}
            >
              <strong style={{ fontSize: 12 }}>{t('layerStyle.globalLight')}</strong>
              <label
                className="psy-options-control"
                style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}
              >
                <span className="psy-options-label" style={{ minWidth: 72 }}>
                  Angle
                </span>
                <input
                  type="range"
                  min={0}
                  max={359}
                  value={globalAngle}
                  data-testid="global-light-angle"
                  onChange={(e) => setGlobalAngle(Number(e.target.value))}
                  style={{ flex: 1 }}
                />
                <span className="psy-options-label">{globalAngle}°</span>
              </label>
              <label
                className="psy-options-control"
                style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}
              >
                <span className="psy-options-label" style={{ minWidth: 72 }}>
                  Altitude
                </span>
                <input
                  type="range"
                  min={0}
                  max={90}
                  value={globalAltitude}
                  data-testid="global-light-altitude"
                  onChange={(e) => setGlobalAltitude(Number(e.target.value))}
                  style={{ flex: 1 }}
                />
                <span className="psy-options-label">{globalAltitude}°</span>
              </label>
              <button
                type="button"
                data-testid="global-light-apply"
                onClick={() => {
                  onCommand?.({
                    type: 'SetGlobalLight',
                    payload: { angleDeg: globalAngle, altitudeDeg: globalAltitude },
                  });
                }}
                style={{ fontSize: 12, padding: '4px 10px' }}
              >
                {t('layerStyle.applyGlobalLight')}
              </button>
            </div>
          </div>
        </div>
        <footer
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            padding: 10,
            borderTop: "1px solid var(--psy-border-subtle, #444)",
          }}
        >
          <button type="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            data-testid="layer-style-ok"
            onClick={() => {
              if (enabled && effectVis[tab] !== false) {
                const effect = tabToPaintEffect(tab);
                const applyParams = { ...params, merge };
                onApply?.(effect, true, applyParams);
                onCommand?.({
                  type: "SetPaintLayerStyle",
                  payload: { effect, enabled: true, ...applyParams },
                });
              } else if (!enabled) {
                onApply?.("none", false);
                onCommand?.({
                  type: "SetPaintLayerStyle",
                  payload: { effect: "none", enabled: false },
                });
              } else {
                // Tab effect hidden: apply clear for that slot (do not clear whole stack).
                onCommand?.({
                  type: "SetEffectVisibility",
                  payload: { effect: tab, visible: false },
                });
              }
              onClose();
            }}
          >
            {t('common.ok')}
          </button>
        </footer>
      </div>
    </div>
  );
}
