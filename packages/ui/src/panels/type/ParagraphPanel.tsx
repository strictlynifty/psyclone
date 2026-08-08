/**
 * Paragraph panel — **P3-18**.
 */

import { t } from '../../i18n/index.js';

export type ParagraphAlign = "left" | "center" | "right" | "justify";

export interface ParagraphStyleVM {
  align: ParagraphAlign;
  firstLineIndent: number;
  leftIndent: number;
  rightIndent: number;
  spaceBefore: number;
  spaceAfter: number;
  hyphenate: boolean;
}

export const DEFAULT_PARAGRAPH: ParagraphStyleVM = {
  align: "left",
  firstLineIndent: 0,
  leftIndent: 0,
  rightIndent: 0,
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
    <div
      className="psy-paragraph-panel"
      data-testid="paragraph-panel"
      style={{ display: "flex", flexDirection: "column", gap: 8 }}
    >
      <label>
        {t('para.align')}
        <select
          data-testid="para-align"
          value={value.align}
          onChange={(e) => onChange({ ...value, align: e.target.value as ParagraphAlign })}
        >
          <option value="left">{t('para.left')}</option>
          <option value="center">{t('para.center')}</option>
          <option value="right">{t('para.right')}</option>
          <option value="justify">{t('para.justify')}</option>
        </select>
      </label>
      <label>
        {t('para.firstIndent')}
        <input
          type="number"
          data-testid="para-first-indent"
          value={value.firstLineIndent}
          onChange={(e) => onChange({ ...value, firstLineIndent: Number(e.target.value) || 0 })}
        />
      </label>
      <label>
        {t('para.leftIndent')}
        <input
          type="number"
          data-testid="para-left-indent"
          value={value.leftIndent}
          onChange={(e) =>
            onChange({ ...value, leftIndent: Number(e.target.value) || 0 })
          }
        />
      </label>
      <label>
        {t('para.rightIndent')}
        <input
          type="number"
          data-testid="para-right-indent"
          value={value.rightIndent}
          onChange={(e) =>
            onChange({ ...value, rightIndent: Number(e.target.value) || 0 })
          }
        />
      </label>
      <label>
        {t('para.spaceBefore')}
        <input
          type="number"
          data-testid="para-space-before"
          value={value.spaceBefore}
          onChange={(e) => onChange({ ...value, spaceBefore: Number(e.target.value) || 0 })}
        />
      </label>
      <label>
        {t('para.spaceAfter')}
        <input
          type="number"
          data-testid="para-space-after"
          value={value.spaceAfter}
          onChange={(e) => onChange({ ...value, spaceAfter: Number(e.target.value) || 0 })}
        />
      </label>
      <label>
        <input
          type="checkbox"
          data-testid="para-hyphenate"
          checked={value.hyphenate}
          onChange={(e) => onChange({ ...value, hyphenate: e.target.checked })}
        />
        {t('para.hyphenate')}
      </label>
    </div>
  );
}