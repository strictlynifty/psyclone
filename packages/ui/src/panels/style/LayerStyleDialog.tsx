/**
 * Layer Style dialog scaffold — **P3-07** UI half.
 * Effect params live in core; this panel only sends commands.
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

const TABS: { id: StyleEffectTab; label: string }[] = [
  { id: "dropShadow", label: "Drop Shadow" },
  { id: "innerShadow", label: "Inner Shadow" },
  { id: "outerGlow", label: "Outer Glow" },
  { id: "innerGlow", label: "Inner Glow" },
  { id: "bevel", label: "Bevel & Emboss" },
  { id: "satin", label: "Satin" },
  { id: "colorOverlay", label: "Color Overlay" },
  { id: "gradientOverlay", label: "Gradient Overlay" },
  { id: "patternOverlay", label: "Pattern Overlay" },
  { id: "stroke", label: "Stroke" },
];

export interface LayerStyleDialogProps {
  open: boolean;
  onClose: () => void;
  /** Emits core command payloads; no pixel buffers. */
  onCommand?: (cmd: { type: string; payload: unknown }) => void;
}

export function LayerStyleDialog({ open, onClose, onCommand }: LayerStyleDialogProps) {
  const [tab, setTab] = useState<StyleEffectTab>("dropShadow");
  const [enabled, setEnabled] = useState(true);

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
            <p style={{ opacity: 0.7, fontSize: 12 }}>
              Effect: <code>{tab}</code> — params bind to core LayerStyle in a follow-up.
            </p>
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
            onClick={() => {
              onCommand?.({ type: "CommitLayerStyle", payload: {} });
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