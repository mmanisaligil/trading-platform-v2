// The panel is a local tool: bound to localhost only (audit M-12 — v0.8's
// servers listened on every interface with `Access-Control-Allow-Origin: *`).
// In dev, Vite serves the repo root, which is how the panel reads
// paper/ledger.json — read-only; the ledger is written by `npm run paper`.
// The stock track's Alpaca data goes through a read-only, allowlisted proxy
// on this same server, so the API keys stay in .env and never reach the
// browser (tools/vite-alpaca-proxy.js).
// The desktop program (rust/app) has none of this: it carries the built page
// and answers the same questions itself (src/adapters/host.js).
import { defineConfig } from 'vite';
import { alpacaProxy } from './tools/vite-alpaca-proxy.js';

export default defineConfig({
  plugins: [alpacaProxy()],
  server: { host: '127.0.0.1', port: 5190, strictPort: true, watch: { ignored: ['**/rust/**', '**/data/**'] } },
  preview: { host: '127.0.0.1', port: 5191, strictPort: true },
});
