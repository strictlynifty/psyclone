#!/usr/bin/env node
/**
 * Unattended packaging — P0-27.
 *
 * `--validate` is the stage-0 gate: the config invariants a green per-OS build
 * would not catch. Without it, this runs electron-builder for the host OS with
 * publishing and signing discovery forced off.
 */
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ymlPath = resolve(root, 'apps/desktop/electron-builder.yml');
const pkgPath = resolve(root, 'apps/desktop/package.json');

function validate() {
  const yml = readFileSync(ymlPath, 'utf8');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const errors = [];
  const must = (ok, message) => {
    if (!ok) errors.push(message);
  };

  must(yml.includes('executableName: psyclone'), 'executableName must be psyclone');
  must(/\bpublish:\s*null\b/.test(yml), 'publish must be null');
  must(yml.includes('signAndEditExecutable: false'), 'Windows signing must be off');
  must(/\bidentity:\s*null\b/.test(yml), 'macOS identity must be null');
  must(/\bnotarize:\s*false\b/.test(yml), 'macOS notarize must be false');
  must(
    yml.includes('enableEmbeddedAsarIntegrityValidation: true'),
    'ASAR integrity fuse must be on',
  );
  must(yml.includes('onlyLoadAppFromAsar: true'), 'OnlyLoadAppFromAsar fuse must be on');
  must(yml.includes('native/**/*.node'), 'napi addon must be in files');
  must(yml.includes("'**/*.node'"), 'napi addon must be in asarUnpack');
  must(
    /ext:\s*psd[\s\S]*?rank:\s*Alternate/.test(yml),
    '.psd must be registered as rank Alternate',
  );
  must(/\bmaintainer:\s*\S/.test(yml), 'deb/rpm maintainer must be set');
  must(yml.includes('target: nsis'), 'Windows nsis target missing');
  must(yml.includes('target: dmg'), 'macOS dmg target missing');
  must(yml.includes('target: AppImage'), 'Linux AppImage target missing');
  must(yml.includes('target: deb'), 'Linux deb target missing');
  must(yml.includes('target: rpm'), 'Linux rpm target missing');
  must(typeof pkg.author === 'string' && pkg.author.includes('@'), 'package author missing');
  must(typeof pkg.homepage === 'string' && pkg.homepage.startsWith('https://'), 'homepage missing');
  must(pkg.desktopName === 'psyclone.desktop', 'desktopName must be psyclone.desktop');

  if (errors.length) {
    for (const error of errors) console.error(`package:validate: ${error}`);
    process.exit(1);
  }
  console.log('package:validate: ok');
}

if (process.argv.includes('--validate')) {
  validate();
} else {
  // On Windows `pnpm` is a `.cmd` shim. spawnSync without a shell returns
  // ENOENT and a null status, which is a silent exit 1 after the turbo build.
  const result = spawnSync(
    'pnpm',
    [
      '--filter',
      '@psyclone/desktop',
      'exec',
      'electron-builder',
      '--config',
      'electron-builder.yml',
      '--publish',
      'never',
    ],
    {
      cwd: root,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: 'false' },
    },
  );
  if (result.error) {
    console.error('package: failed to start electron-builder:', result.error.message);
  }
  process.exit(result.status ?? 1);
}
