// The panel is a local tool: bound to localhost only (audit M-12 — v0.8's
// servers listened on every interface with `Access-Control-Allow-Origin: *`).
// In dev, Vite serves the repo root, which is how the panel reads
// paper/ledger.json — read-only; the ledger is written by `npm run paper`.
import { defineConfig } from 'vite';

export default defineConfig({
  server: { host: '127.0.0.1', port: 5190, strictPort: true },
  preview: { host: '127.0.0.1', port: 5191, strictPort: true },
});
