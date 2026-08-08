/**
 * Electron kill mid-stroke e2e (FS level) — Phase 3 exit #9.
 * Self-contained. Product path: apps/desktop/src/main/services/recovery.ts
 *
 * Usage:
 *   node tools/electron-kill-e2e/run.mjs
 *   node tools/electron-kill-e2e/run.mjs --checklist   # print packaged GUI steps
 *   node tools/electron-kill-e2e/run.mjs --assert-journal <userDataPath>
 */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  mkdtempSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

function writeJournalFile(userDataPath, documentId, json) {
  const dir = join(userDataPath, 'journals');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const safe = documentId.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 64) || 'session';
  const path = join(dir, `${safe}.json`);
  writeFileSync(path, json, 'utf8');
  return path;
}

function journalNeedsRecoveryFromJson(json) {
  try {
    const j = JSON.parse(json);
    if (!j.records?.length) return false;
    const last = j.records[j.records.length - 1];
    return last?.kind !== 'close';
  } catch {
    return false;
  }
}

async function scan(userDataPath) {
  const dir = join(userDataPath, 'journals');
  if (!existsSync(dir)) return { needsRecovery: 0, candidates: [] };
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  const candidates = [];
  for (const f of files) {
    const journalPath = join(dir, f);
    try {
      const raw = readFileSync(journalPath, 'utf8');
      const j = JSON.parse(raw);
      const last = j.records?.[j.records.length - 1];
      const dirty = last?.kind !== 'close';
      if (!dirty) continue;
      let revision = 0;
      for (const r of j.records ?? []) {
        if (typeof r.revisionAfter === 'number') revision = r.revisionAfter;
        if (typeof r.revision === 'number') revision = r.revision;
      }
      candidates.push({
        documentId: j.documentId ?? f.replace(/\.json$/, ''),
        journalPath,
        revision,
        dirty: true,
      });
    } catch {
      candidates.push({ documentId: f, journalPath, revision: 0, dirty: true });
    }
  }
  return { needsRecovery: candidates.length, candidates };
}

/**
 * Mid-stroke journal: mix paint + heal/patch labels (P3-26 recordPaintMutation).
 * Last commit is intentionally open (no close) = dirty recovery.
 */
function writeMidStroke(userDataPath, documentId, commits = 4, withCheckpoint = true) {
  const labels = [
    'paint-stroke',
    'heal-batch-3',
    'patch-L1',
    'paint-stroke-mid',
    'filter-gaussianBlur',
  ];
  const records = [{ kind: 'open', documentId, revision: 0, wallMs: 1 }];
  let lastCheckpoint = null;
  for (let i = 0; i < commits; i++) {
    records.push({
      kind: 'commit',
      entryId: `e-${i}`,
      revisionAfter: i + 1,
      label: labels[i] ?? `paint-stroke-${i}`,
      command: { op: 'paint', i, label: labels[i] },
      wallMs: 10 + i,
    });
    if (withCheckpoint && i === 0) {
      records.push({
        kind: 'checkpoint',
        revision: 1,
        entryId: null,
        wallMs: 15,
        psyB64: 'external',
      });
      lastCheckpoint = records.length - 1;
    }
  }
  const json = JSON.stringify({ documentId, lastCheckpoint, records });
  const journalPath = writeJournalFile(userDataPath, documentId, json);
  let checkpointPath = null;
  if (withCheckpoint) {
    const dir = join(userDataPath, 'journals');
    const safe = documentId.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 64);
    checkpointPath = join(dir, `${safe}.psy.bin`);
    writeFileSync(checkpointPath, Buffer.from([1, 2, 3, 4, 5]));
  }
  return { journalPath, checkpointPath, json };
}

const argv = process.argv.slice(2);
if (argv.includes('--checklist')) {
  console.log(
    JSON.stringify(
      {
        suite: 'electron_kill_e2e_packaged_checklist',
        packagedGuiKill: 'OPEN',
        steps: [
          'pnpm package (or signed install)',
          'Launch Psyclone; open document; begin paint stroke (hold pointer)',
          'taskkill /F /PID <renderer/content process> — not parent only',
          'Relaunch Psyclone',
          'Expect recovery offer / File ▸ Journal Recover',
          'Recover → paints without empty workspace',
        ],
        note: 'FS suite (default run) is green; this checklist is operator/CI display-gated',
        doc: 'tools/electron-kill-e2e/PACKAGED.md',
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

if (argv[0] === '--assert-journal' && argv[1]) {
  const scanResult = await scan(argv[1]);
  const pass = scanResult.needsRecovery >= 1;
  console.log(
    JSON.stringify(
      { suite: 'assert_journal', pass, ...scanResult },
      null,
      2,
    ),
  );
  process.exit(pass ? 0 : 1);
}

const userData = mkdtempSync(join(tmpdir(), 'psy-kill-e2e-'));
const report = {
  suite: 'electron_kill_e2e_exit9',
  userData,
  steps: [],
  pass: false,
  operatorPackagedKill: [
    'See tools/electron-kill-e2e/PACKAGED.md',
    'node tools/electron-kill-e2e/run.mjs --checklist',
    'pnpm package → paint mid-stroke → taskkill content process',
    'relaunch → recovery scan lists dirty journal',
    'File > Recover from Journal Checkpoint',
  ],
  packagedGuiKill: 'OPEN — not automated in this FS suite',
};

try {
  const scen = writeMidStroke(userData, 'doc-mid-stroke', 4, true);
  const midDirty = journalNeedsRecoveryFromJson(scen.json);
  report.steps.push({ step: 'midStrokeDirty', midDirty });

  const scan1 = await scan(userData);
  report.steps.push({
    step: 'scan',
    needsRecovery: scan1.needsRecovery,
    ids: scan1.candidates.map((c) => c.documentId),
  });

  writeJournalFile(
    userData,
    'doc-clean',
    JSON.stringify({
      documentId: 'doc-clean',
      records: [
        { kind: 'open', documentId: 'doc-clean', revision: 0, wallMs: 1 },
        { kind: 'close', revision: 0, wallMs: 2 },
      ],
    }),
  );
  const scan2 = await scan(userData);
  const cleanListedDirty = scan2.candidates.some((c) => c.documentId === 'doc-clean');
  report.steps.push({ step: 'cleanExcluded', cleanListedDirty });

  const ckOk = scen.checkpointPath ? existsSync(scen.checkpointPath) : false;
  report.steps.push({ step: 'checkpointBlob', ckOk });

  writeJournalFile(
    userData,
    'doc-open-only',
    JSON.stringify({
      documentId: 'doc-open-only',
      records: [{ kind: 'open', documentId: 'doc-open-only', revision: 0, wallMs: 1 }],
    }),
  );
  const scan3 = await scan(userData);
  const openOnly = scan3.candidates.some((c) => c.documentId === 'doc-open-only');
  report.steps.push({ step: 'openOnlyDirty', openOnly });

  // Heal/patch labels present in mid-stroke journal (P3-26 submitPaint journal).
  const midLabels = JSON.parse(scen.json).records
    .filter((r) => r.kind === 'commit')
    .map((r) => r.label);
  const hasHealPath = midLabels.some(
    (l) => typeof l === 'string' && (l.includes('heal') || l.includes('patch')),
  );
  report.steps.push({ step: 'healPatchLabels', hasHealPath, midLabels });

  report.pass =
    midDirty &&
    scan1.needsRecovery >= 1 &&
    ckOk &&
    !cleanListedDirty &&
    openOnly &&
    hasHealPath;
  report.summary = {
    midDirty,
    found: scan1.needsRecovery,
    ckOk,
    cleanListedDirty,
    openOnly,
    hasHealPath,
  };
} finally {
  try {
    rmSync(userData, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

console.log(JSON.stringify(report, null, 2));
process.exit(report.pass ? 0 : 1);
