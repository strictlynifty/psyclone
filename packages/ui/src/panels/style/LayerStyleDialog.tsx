/**
 * Layer Style dialog — **P3-07** UI half.
 *
 * Wired presets (`dropShadow`, `outerGlow`, `stroke`, `colorOverlay`) hit the
 * paint host via `SetPaintLayerStyle` and affect FlattenRgba. Other tabs remain
 * UI-only until their presets land.
 */
import { useState } from "react";

export type StyleEffectTab =
  | "dropShadow"
  | "innerShadow"
  | "outerGlow"
  | "innerGlow"
  | "bevel"
  | "satin"
  | "colorOverlay"
  | "gradientOverlay"
  | "patternOverlay"
  | "stroke";

/** Effects the paint host understands today. */
export type PaintStyleEffect =
  | "none"
  | "dropShadow"
  | "outerGlow"
  | "stroke"
  | "colorOverlay";

const TABS: { id: StyleEffectTab; label: string; wired: boolean }[] = [
  { id: "dropShadow", label: "Drop Shadow", wired: true },
  { id: "innerShadow", label: "Inner Shadow", wired: false },
  { id: "outerGlow", label: "Outer Glow", wired: true },
  { id: "innerGlow", label: "Inner Glow", wired: false },
  { id: "bevel", label: "Bevel & Emboss", wired: false },
  { id: "satin", label: "Satin", wired: false },
  { id: "colorOverlay", label: "Color Overlay", wired: true },
  { id: "gradientOverlay", label: "Gradient Overlay", wired: false },
  { id: "patternOverlay", label: "Pattern Overlay", wired: false },
  { id: "stroke", label: "Stroke", wired: true },
];

export function tabToPaintEffect(tab: StyleEffectTab): PaintStyleEffect | null {
  switch (tab) {
    case "dropShadow":
      return "dropShadow";
    case "outerGlow":
      return "outerGlow";
    case "stroke":
      return "stroke";
    case "colorOverlay":
      return "colorOverlay";
    default:
      return null;
  }
}

export interface LayerStyleDialogProps {
  open: boolean;
  onClose: () => void;
  /**
   * Apply style to the active paint layer.
   * `effect` null means clear; otherwise a wired preset.
   */
  onApply?: (effect: PaintStyleEffect, enabled: boolean) => void;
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
  const wired = TABS.find((t) => t.id === tab)?.wired ?? false;

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Layer Style"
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
            borderBottom: "1px solid #444",
          }}
        >
          <strong>Layer Style</strong>
          <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => {
                setEnabled(e.target.checked);
                onCommand?.({ type: "SetLayerStyleEnabled", payload: { enabled: e.target.checked } });
              }}
            />
            Enabled
          </label>
        </header>
        <div style={{ display: "flex", minHeight: 280 }}>
          <nav style={{ width: 160, borderRight: "1px solid #444", overflow: "auto" }}>
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "6px 10px",
                  background: tab === t.id ? "#3a3a3a" : "transparent",
                  border: "none",
                  color: "inherit",
                  cursor: "pointer",
                }}
              >
                {t.label}
              </button>
            ))}
          </nav>
          <div style={{ flex: 1, padding: 12 }}>
            <p style={{ opacity: 0.7, fontSize: 12, marginTop: 0 }}>
              Effect: <code>{tab}</code>
              {wired
                ? " — applies on FlattenRgba via paint host (default params)."
                : " — UI only until this effect preset is wired."}
            </p>
            {!wired ? (
              <p style={{ fontSize: 12, color: "#c90" }}>
                Unwired tabs do not change pixels yet. Use Drop Shadow, Outer Glow,
                Stroke, or Color Overlay.
              </p>
            ) : null}
          </div>
        </div>
        <footer
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            padding: 10,
            borderTop: "1px solid #444",
          }}
        >
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            data-testid="layer-style-ok"
            onClick={() => {
              const effect = tabToPaintEffect(tab);
              if (effect && enabled) {
                onApply?.(effect, true);
                onCommand?.({
                  type: "SetPaintLayerStyle",
                  payload: { effect, enabled: true },
                });
              } else {
                onApply?.("none", false);
                onCommand?.({
                  type: "SetPaintLayerStyle",
                  payload: { effect: "none", enabled: false },
                });
              }
              onClose();
            }}
          >
            OK
          </button>
        </footer>
      </div>
    </div>
  );
}