#!/usr/bin/env node
/**
 * Pack apps/web dist and upload to vultr for pm2 "ps".
 * Usage: node tools/web-deploy.mjs
 * Requires: ssh Host vultr configured; apps/web already built.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const staging = join(root, 'target/psyclone-web-deploy');
const tar = join(root, 'target/psyclone-web-deploy.tar');
const dist = join(root, 'apps/web/dist');
const server = join(root, 'apps/web/server.mjs');

if (!existsSync(dist)) {
  console.error('missing apps/web/dist — run: npx pnpm@10 --filter @psyclone/web build');
  process.exit(1);
}
rmSync(staging, { recursive: true, force: true });
mkdirSync(staging, { recursive: true });
cpSync(dist, join(staging, 'dist'), { recursive: true });
cpSync(server, join(staging, 'server.mjs'));

const tarR = spawnSync('tar', ['-cf', tar, '-C', staging, '.'], { stdio: 'inherit' });
if (tarR.status !== 0) process.exit(tarR.status ?? 1);

const scp = spawnSync('scp', ['-o', 'BatchMode=yes', tar, 'vultr:/home/deploy/psyclone-web-deploy.tar'], {
  stdio: 'inherit',
});
if (scp.status !== 0) process.exit(scp.status ?? 1);

const remote = spawnSync(
  'ssh',
  [
    '-o',
    'BatchMode=yes',
    'vultr',
    'set -e; mkdir -p /home/deploy/psyclone-web; cd /home/deploy/psyclone-web; tar -xf /home/deploy/psyclone-web-deploy.tar; pm2 reload ps || (PORT=3001 HOST=127.0.0.1 pm2 start server.mjs --name ps --time && pm2 save); curl -sI http://127.0.0.1:3001/ | head -5',
  ],
  { stdio: 'inherit', shell: false },
);
process.exit(remote.status ?? 0);
