import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Browser shell for deployment. Loads wasm at runtime from /wasm/ (03 §13.1).
export default defineConfig({
  root: resolve(import.meta.dirname),
  plugins: [react()],
  publicDir: 'public',
  server: {
    port: 3001,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  },
  preview: {
    port: 3001,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'esnext',
    assetsInlineLimit: 0,
  },
  assetsInclude: ['**/*.wasm'],
  optimizeDeps: {
    exclude: ['@psyclone/core-bindings'],
  },
  worker: {
    format: 'es',
  },
});
