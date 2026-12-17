#!/usr/bin/env node
/**
 * Smoke-test the built napi addon (ADR-012 fill-my-buffer, ADR-021 rule 1).
 *
 * Asserts the caps report, the version-banner fill pair, the refusal of a short
 * buffer, and that a deliberate Rust panic is contained rather than killing Node.
 */
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dir = resolve(root, 'apps/desktop/native');
const files = readdirSync(dir).filter((name) => name.endsWith('.node'));
if (files.length !== 1) {
  console.error(`smoke-napi: expected one .node in ${dir}, found ${files.length}`);
  process.exit(1);
}

const require = createRequire(import.meta.url);
const addon = require(resolve(dir, files[0]));

const caps = addon.caps();
if (caps.addonVersion !== '0.1.0' || caps.coreVersion !== '0.1.0') {
  console.error('smoke-napi: caps versions', caps);
  process.exit(1);
}
if (caps.panicContainment !== true) {
  console.error('smoke-napi: panic containment must be real on native', caps);
  process.exit(1);
}
if (!Array.isArray(caps.features) || !caps.features.includes('displayProfile')) {
  console.error('smoke-napi: caps.features', caps.features);
  process.exit(1);
}

const banner = addon.versionBanner();
const needed = addon.versionBannerByteLen();
if (needed !== banner.length || needed < 1) {
  console.error('smoke-napi: banner length', { needed, banner });
  process.exit(1);
}

const dest = new Uint8Array(needed);
const written = addon.fillVersionBanner(dest);
if (written !== needed || Buffer.from(dest).toString('utf8') !== banner) {
  console.error('smoke-napi: fill mismatch', { written, needed, banner });
  process.exit(1);
}

const short = new Uint8Array(Math.max(0, needed - 1));
let refused = false;
try {
  addon.fillVersionBanner(short);
} catch (error) {
  refused = String(error && error.message).includes('BudgetExceeded');
}
if (!refused) {
  console.error('smoke-napi: a short buffer must be refused');
  process.exit(1);
}

let contained = false;
try {
  addon.debugForcePanic();
} catch (error) {
  contained = String(error && error.message).includes('deliberate panic');
}
if (!contained) {
  console.error('smoke-napi: debugForcePanic must return an error, not abort');
  process.exit(1);
}

console.log('smoke-napi: ok', caps.target);
