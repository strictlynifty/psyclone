/**
 * Paragraph panel — **P3-18**.
 */

export type ParagraphAlign = "left" | "center" | "right" | "justify";

export interface ParagraphStyleVM {
  align: ParagraphAlign;
  firstLineIndent: number;
  spaceBefore: number;
  spaceAfter: number;
  hyphenate: boolean;
}

export const DEFAULT_PARAGRAPH: ParagraphStyleVM = {
  align: "left",
  firstLineIndent: 0,
  spaceBefore: 0,
  spaceAfter: 0,
  hyphenate: false,
};

export interface ParagraphPanelProps {
  value: ParagraphStyleVM;
  onChange: (next: ParagraphStyleVM) => void;
}

export function ParagraphPanel({ value, onChange }: ParagraphPanelProps) {
  return (
    <div className="psy-paragraph-panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <label>
        Align
        <select
          value={value.align}
          onChange={(e) => onChange({ ...value, align: e.target.value as ParagraphAlign })}
        >
          <option value="left">Left</option>
          <option value="center">Center</option>
          <option value="right">Right</option>
          <option value="justify">Justify</option>
        </select>
      </label>
      <label>
        First-line indent
        <input
          type="number"
          value={value.firstLineIndent}
          onChange={(e) => onChange({ ...value, firstLineIndent: Number(e.target.value) || 0 })}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.hyphenate}
          onChange={(e) => onChange({ ...value, hyphenate: e.target.checked })}
        />
        Hyphenate
      </label>
    </div>
  );
}