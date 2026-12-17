import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'fs';
import { join } from 'path';

function walk(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (
      (name === 'estimates.json' && p.includes(`${join('base', 'estimates')}`)) ||
      p.endsWith(`base\\estimates.json`) ||
      p.endsWith('base/estimates.json')
    ) {
      acc.push(p);
    }
  }
  return acc;
}

const root = 'target/criterion';
const files = walk(root);
const out = { recordedAt: new Date().toISOString(), host: 'windows-amd-rx6400', benches: {} };
for (const f of files) {
  // path like target/criterion/tile-store/repeat-write/128/base/estimates.json
  const parts = f.replace(/\\/g, '/').split('/');
  const i = parts.indexOf('criterion');
  if (i < 0) continue;
  const rest = parts.slice(i + 1);
  // drop base/estimates.json
  const keyParts = rest.slice(0, -2);
  const key = keyParts.join('/');
  const j = JSON.parse(readFileSync(f, 'utf8'));
  const med = j.median?.point_estimate;
  const mean = j.mean?.point_estimate;
  if (med == null) continue;
  // criterion stores nanoseconds
  out.benches[key] = {
    medianNs: med,
    meanNs: mean,
    medianMs: med / 1e6,
    meanMs: mean / 1e6,
  };
}
writeFileSync('bench/host-measurement.json', JSON.stringify(out, null, 2));
console.log('wrote', Object.keys(out.benches).length, 'benches to bench/host-measurement.json');
for (const [k, v] of Object.entries(out.benches).slice(0, 12)) {
  console.log(k, v.medianMs.toFixed(6), 'ms');
}
