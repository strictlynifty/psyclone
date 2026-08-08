/**
 * Windows host font presence probe — Phase 3 exit #6 partial.
 * Scans C:\Windows\Fonts for emoji + CJK candidates. Does not open face bytes
 * (no fontparse dep); presence of known OS faces is the adversarial signal.
 *
 * Usage: node tools/font-tofu-host/run.mjs
 * Exit 0 when emoji AND CJK candidate faces exist (Windows host).
 * Non-Windows: exit 0 with skipped=true.
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const isWin = process.platform === 'win32';
const fontsDir = process.env.WINDIR
  ? join(process.env.WINDIR, 'Fonts')
  : 'C:\\Windows\\Fonts';

/** Filenames that imply emoji coverage on stock Windows. */
const EMOJI_HINTS = [
  /seguiemj/i,
  /segoeuiemoji/i,
  /seguiemoji/i,
  /NotoColorEmoji/i,
  /seguiemj\.ttf/i,
];
/** Filenames that imply CJK coverage. */
const CJK_HINTS = [
  /msyh/i, // Microsoft YaHei
  /msjh/i, // Microsoft JhengHei
  /simsun/i,
  /simhei/i,
  /msgothic/i,
  /yu\s*gothic/i,
  /malgun/i,
  /NotoSans(CJK|SC|TC|JP|KR)/i,
  /SourceHan/i,
  /DengXian/i,
  /fangsong/i,
  /kaiti/i,
];
const LATIN_HINTS = [/segoeui/i, /arial/i, /calibri/i, /tahoma/i];

const report = {
  suite: 'font_tofu_host_exit6',
  platform: process.platform,
  fontsDir,
  skipped: !isWin,
  emojiFaces: [],
  cjkFaces: [],
  latinFaces: [],
  zeroTofuLikelyWindows: false,
  note: 'Filename heuristic only — not glyph coverage. Full 3-OS proof still open.',
};

if (isWin && existsSync(fontsDir)) {
  const names = readdirSync(fontsDir);
  for (const n of names) {
    if (EMOJI_HINTS.some((re) => re.test(n))) report.emojiFaces.push(n);
    if (CJK_HINTS.some((re) => re.test(n))) report.cjkFaces.push(n);
    if (LATIN_HINTS.some((re) => re.test(n))) report.latinFaces.push(n);
  }
  report.zeroTofuLikelyWindows =
    report.emojiFaces.length > 0 && report.cjkFaces.length > 0 && report.latinFaces.length > 0;
}

console.log(JSON.stringify(report, null, 2));
if (isWin && !report.zeroTofuLikelyWindows) {
  process.exit(1);
}
process.exit(0);
