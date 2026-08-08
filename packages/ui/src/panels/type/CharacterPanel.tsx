/**
 * Character panel — **P3-18**.
 * Emits commands only; no font rasterization in React.
 */

export interface CharacterStyleVM {
  fontFamily: string;
  fontSize: number;
  leading: number;
  tracking: number;
  fauxBold: boolean;
  fauxItalic: boolean;
  allCaps: boolean;
  antiAlias: "none" | "sharp" | "crisp" | "strong" | "smooth";
  fill: string;
}

export const DEFAULT_CHARACTER: CharacterStyleVM = {
  fontFamily: "sans-serif",
  fontSize: 12,
  leading: 0,
  tracking: 0,
  fauxBold: false,
  fauxItalic: false,
  allCaps: false,
  antiAlias: "smooth",
  fill: "#000000",
};

export interface CharacterPanelProps {
  value: CharacterStyleVM;
  onChange: (next: CharacterStyleVM) => void;
}

export function CharacterPanel({ value, onChange }: CharacterPanelProps) {
  return (
    <div className="psy-character-panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <label>
        Font
        <input
          value={value.fontFamily}
          onChange={(e) => onChange({ ...value, fontFamily: e.target.value })}
        />
      </label>
      <label>
        Size
        <input
          type="number"
          value={value.fontSize}
          onChange={(e) => onChange({ ...value, fontSize: Number(e.target.value) || 12 })}
        />
      </label>
      <label>
        Leading
        <input
          type="number"
          value={value.leading}
          onChange={(e) => onChange({ ...value, leading: Number(e.target.value) || 0 })}
        />
      </label>
      <label>
        Tracking
        <input
          type="number"
          value={value.tracking}
          onChange={(e) => onChange({ ...value, tracking: Number(e.target.value) || 0 })}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.fauxBold}
          onChange={(e) => onChange({ ...value, fauxBold: e.target.checked })}
        />
        Faux Bold
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.fauxItalic}
          onChange={(e) => onChange({ ...value, fauxItalic: e.target.checked })}
        />
        Faux Italic
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.allCaps}
          onChange={(e) => onChange({ ...value, allCaps: e.target.checked })}
        />
        All Caps
      </label>
      <label>
        Anti-alias
        <select
          data-testid="char-antialias"
          value={value.antiAlias}
          onChange={(e) =>
            onChange({
              ...value,
              antiAlias: e.target.value as CharacterStyleVM["antiAlias"],
            })
          }
        >
          <option value="none">None</option>
          <option value="sharp">Sharp</option>
          <option value="crisp">Crisp</option>
          <option value="strong">Strong</option>
          <option value="smooth">Smooth</option>
        </select>
      </label>
      <p style={{ fontSize: 11, opacity: 0.7, margin: 0 }}>
        Type ▸ Convert to Shape / Work Path for vector handoff (P3-18).
      </p>
    </div>
  );
}