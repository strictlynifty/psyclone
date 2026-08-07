/**
 * Hostile + dispatch smoke for script host.
 */
import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { ScriptHost } = await import(pathToFileURL(join(root, 'src/host.ts')).href);
const { runHostileScriptChecks } = await import(pathToFileURL(join(root, 'sandbox/index.ts')).href);

const h = runHostileScriptChecks();
if (!h.fetchDenied || !h.fsDenied) {
  console.error('hostile fail', h);
  process.exit(1);
}

const host = new ScriptHost(async () => {}, []);
let denied = false;
try {
  await host.runCommand('openDocument', { path: '/tmp/x.psd' });
} catch {
  denied = true;
}
if (!denied) {
  console.error('openDocument should need filesystem');
  process.exit(1);
}

const hostFs = new ScriptHost(async () => {}, ['filesystem']);
await hostFs.runCommand('setLayerOpacity', { layerId: 'L1', opacity: 128 });
await hostFs.runCommand('openDocument', { path: '/tmp/x.psd' });

let badCmd = false;
try {
  await hostFs.runCommand('viewPan', {});
} catch {
  badCmd = true;
}
if (!badCmd) {
  console.error('viewPan should be rejected');
  process.exit(1);
}

console.log('script host smoke OK');
