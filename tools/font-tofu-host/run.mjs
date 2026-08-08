/**
 * Host font presence probe — Phase 3 exit #6 partial.
 * Scans OS font directories for emoji + CJK + Latin candidates.
 * Does not open face bytes (no fontparse dep); filename heuristics only.
 *
 * Usage: node tools/font-tofu-host/run.mjs
 * Exit 0 when emoji AND CJK AND Latin candidates exist on this host.
 * Unknown OS: exit 0 with skipped=true.
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const platform = process.platform;

function collectFontFiles(dirs, maxDepth = 2) {
  const out = [];
  const walk = (dir, depth) => {
    if (depth < 0 || !existsSync(dir)) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = join(dir, e.name);
      if (e.isDirectory()) {
        walk(p, depth - 1);
      } else if (/\.(ttf|otf|ttc|woff2?)$/i.test(e.name)) {
        out.push(e.name);
      } else if (e.isFile?.() === false) {
        // Node without withFileTypes fallback
        try {
          if (statSync(p).isDirectory()) walk(p, depth - 1);
          else if (/\.(ttf|otf|ttc|woff2?)$/i.test(e.name)) out.push(e.name);
        } catch {
          /* */
        }
      }
    }
  };
  for (const d of dirs) walk(d, maxDepth);
  return out;
}

function fontDirsForPlatform() {
  if (platform === 'win32') {
    const windir = process.env.WINDIR || 'C:\\Windows';
    return [join(windir, 'Fonts')];
  }
  if (platform === 'darwin') {
    return [
      '/System/Library/Fonts',
      '/Library/Fonts',
      join(homedir(), 'Library/Fonts'),
    ];
  }
  if (platform === 'linux') {
    return [
      '/usr/share/fonts',
      '/usr/local/share/fonts',
      join(homedir(), '.local/share/fonts'),
      join(homedir(), '.fonts'),
    ];
  }
  return [];
}

/** Filenames that imply emoji coverage. */
const EMOJI_HINTS = [
  /seguiemj/i,
  /segoeuiemoji/i,
  /seguiemoji/i,
  /NotoColorEmoji/i,
  /AppleColorEmoji/i,
  /EmojiOne/i,
  /Twemoji/i,
];
/** Filenames that imply CJK coverage. */
const CJK_HINTS = [
  /msyh/i,
  /msjh/i,
  /simsun/i,
  /simhei/i,
  /msgothic/i,
  /yu.?gothic/i,
  /malgun/i,
  /NotoSans(CJK|SC|TC|JP|KR)/i,
  /SourceHan/i,
  /DengXian/i,
  /fangsong/i,
  /kaiti/i,
  /Hiragino/i,
  /PingFang/i,
  /STHeiti/i,
  /WenQuanYi/i,
  /DroidSansFallback/i,
];
const LATIN_HINTS = [
  /segoeui/i,
  /arial/i,
  /calibri/i,
  /tahoma/i,
  /Helvetica/i,
  /Times/i,
  /DejaVuSans/i,
  /LiberationSans/i,
  /FreeSans/i,
  /Ubuntu/i,
  /NotoSans(?!CJK)/i,
];

const dirs = fontDirsForPlatform();
const names = collectFontFiles(dirs);

const report = {
  suite: 'font_tofu_host_exit6',
  platform,
  fontsDirs: dirs,
  scannedFiles: names.length,
  skipped: dirs.length === 0,
  emojiFaces: [],
  cjkFaces: [],
  latinFaces: [],
  zeroTofuLikely: false,
  note:
    'Filename heuristic only — not glyph coverage. Full glyph rendering proof still open.',
};

if (!report.skipped && names.length > 0) {
  for (const n of names) {
    if (EMOJI_HINTS.some((re) => re.test(n))) report.emojiFaces.push(n);
    if (CJK_HINTS.some((re) => re.test(n))) report.cjkFaces.push(n);
    if (LATIN_HINTS.some((re) => re.test(n))) report.latinFaces.push(n);
  }
  // Dedupe
  report.emojiFaces = [...new Set(report.emojiFaces)].slice(0, 20);
  report.cjkFaces = [...new Set(report.cjkFaces)].slice(0, 20);
  report.latinFaces = [...new Set(report.latinFaces)].slice(0, 20);
  report.zeroTofuLikely =
    report.emojiFaces.length > 0 &&
    report.cjkFaces.length > 0 &&
    report.latinFaces.length > 0;
}

console.log(JSON.stringify(report, null, 2));
if (report.skipped) {
  process.exit(0);
}
if (!report.zeroTofuLikely) {
  process.exit(1);
}
process.exit(0);
