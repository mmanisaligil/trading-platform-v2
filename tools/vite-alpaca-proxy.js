// ══════════════════════════════════════════════════════════════════
// VITE PLUGIN · ALPACA READ-ONLY PROXY   (dev + preview server only)
//
// The panel needs Alpaca market data, and Alpaca needs the account keys on
// every request. Keys in the browser bundle would be readable by anything
// that loads the page, so the browser calls this local proxy instead:
//
//     /alpaca/data/v2/stocks/snapshots?…  → https://data.alpaca.markets/…
//     /alpaca/api/v2/calendar?…           → https://paper-api.alpaca.markets/…
//
// The proxy reads the keys from .env on the server side and adds them.
// It is deliberately NARROW: GET only, and only the paths in ALLOW — market
// data, the clock, the calendar, the asset list. The trading host also
// serves orders and positions; those paths are refused here, so the panel
// still has no order path even though the keys could place paper orders.
// The server is bound to 127.0.0.1 (vite.config.js).
// ══════════════════════════════════════════════════════════════════

import { loadEnv } from './lib/env.js';

const ROUTES = [
  { prefix: '/alpaca/data', host: 'https://data.alpaca.markets',
    allow: /^\/v2\/stocks\/(?:bars|bars\/latest|snapshots|trades\/latest|quotes\/latest)$/ },
  { prefix: '/alpaca/api', host: 'https://paper-api.alpaca.markets',
    allow: /^\/v2\/(?:clock|calendar|assets\/[A-Z0-9.]{1,10})$/ },
];

/** resolveAlpaca(url) → upstream URL string, or null when the path is not allowed. Exported for tests. */
export function resolveAlpaca(url) {
  const u = new URL(url, 'http://local');
  for (const r of ROUTES) {
    if (!u.pathname.startsWith(`${r.prefix}/`)) continue;
    const rest = u.pathname.slice(r.prefix.length);
    return r.allow.test(rest) ? `${r.host}${rest}${u.search}` : null;
  }
  return null;
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

async function handle(req, res, next) {
  if (!req.url?.startsWith('/alpaca/')) return next();
  if (req.method !== 'GET') return send(res, 405, { message: 'read-only proxy: GET only' });
  const upstream = resolveAlpaca(req.url);
  if (!upstream) return send(res, 403, { message: 'path not on the read-only allowlist' });
  loadEnv();
  const id = process.env.ALPACA_KEY_ID, secret = process.env.ALPACA_SECRET_KEY;
  if (!id || !secret) return send(res, 503, { message: 'ALPACA_KEY_ID / ALPACA_SECRET_KEY missing from .env' });
  try {
    const r = await fetch(upstream, { headers: { 'APCA-API-KEY-ID': id, 'APCA-API-SECRET-KEY': secret }, signal: AbortSignal.timeout(20_000) });
    send(res, r.status, await r.text());
  } catch (e) {
    send(res, 502, { message: `upstream failed: ${e.message}` });
  }
}

export function alpacaProxy() {
  return {
    name: 'alpaca-readonly-proxy',
    configureServer(server) { server.middlewares.use(handle); },
    configurePreviewServer(server) { server.middlewares.use(handle); },
  };
}
