/**
 * Production static server for ps.strictlynifty.xyz.
 * COOP/COEP required for crossOriginIsolated / wasm threads (C6).
 * Bind loopback only — nginx terminates TLS.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const DIST = join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.map': 'application/json',
  '.woff2': 'font/woff2',
};

const CORP = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
};

function safeJoin(root, reqPath) {
  const decoded = decodeURIComponent(reqPath.split('?')[0]);
  const cleaned = normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  const full = join(root, cleaned);
  if (!full.startsWith(root)) return null;
  return full;
}

const server = createServer((req, res) => {
  try {
    let urlPath = req.url || '/';
    if (urlPath === '/') urlPath = '/index.html';
    let file = safeJoin(DIST, urlPath);
    if (!file || !existsSync(file) || statSync(file).isDirectory()) {
      // SPA fallback
      file = join(DIST, 'index.html');
    }
    if (!existsSync(file)) {
      res.writeHead(404, CORP);
      res.end('not found');
      return;
    }
    const ext = extname(file);
    const type = MIME[ext] || 'application/octet-stream';
    const body = readFileSync(file);
    res.writeHead(200, { ...CORP, 'Content-Type': type, 'Content-Length': body.length });
    res.end(body);
  } catch (e) {
    res.writeHead(500, CORP);
    res.end(String(e));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`psyclone-web listening http://${HOST}:${PORT} (COOP/COEP on)`);
});
