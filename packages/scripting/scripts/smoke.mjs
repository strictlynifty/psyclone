/**
 * Hostile + dispatch smoke for script host — **P6-05/06**.
 */
import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const hostMod = await import(pathToFileURL(join(root, 'src/host.ts')).href);
const { ScriptHost, isRecordableCommand, listRecordableCommands } = hostMod;
const { runHostileScriptChecks } = await import(
  pathToFileURL(join(root, 'sandbox/index.ts')).href
);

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
await hostFs.runCommand('setLayerVisible', { layerId: 'L1', visible: false });
await hostFs.runCommand('applyLayerComp', { compId: 1 });
await hostFs.runCommand('openDocument', { path: '/tmp/x.psd' });

const doc = await hostFs.openDocument('/tmp/y.psd');
await doc.setLayerName('L1', 'Renamed');
await doc.exportPng('/tmp/out.png');
await doc.close();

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

if (!isRecordableCommand('setLayerOpacity') || isRecordableCommand('viewPan')) {
  console.error('isRecordableCommand mismatch');
  process.exit(1);
}
const list = listRecordableCommands();
if (list.length < 15 || !list.includes('exportPng')) {
  console.error('recordable list too small', list.length);
  process.exit(1);
}

// Network still denied without grant
let netDenied = false;
try {
  await hostFs.tryFetch('https://example.com');
} catch {
  netDenied = true;
}
if (!netDenied) {
  console.error('network should be denied without capability');
  process.exit(1);
}

console.log('script host smoke OK', list.length, 'commands');
