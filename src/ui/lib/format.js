// Display formatting. Everything time-related is UTC: the paper book, the
// 4h bar grid and the ledger are all UTC, and a local-time display would put
// a signal on the wrong bar in the operator's head.

const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD HH:mm' in UTC. */
export function utc(ms) {
  if (!Number.isFinite(ms)) return '—';
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
export const utcDate = (ms) => utc(ms).slice(0, 10);
export const utcClock = (ms = Date.now()) => new Date(ms).toISOString().slice(11, 19);

/** Signed R with fixed decimals: +1.57 / −1.13. Uses a true minus sign. */
export function r(v, d = 2) {
  if (!Number.isFinite(v)) return '—';
  const s = Math.abs(v).toFixed(d);
  return v > 0 ? `+${s}` : v < 0 ? `−${s}` : s;
}
export const signCls = (v) => (!Number.isFinite(v) || v === 0 ? '' : v > 0 ? 'pos' : 'neg');

/** Price at 6 significant digits, no exponent. */
export function px(v) {
  if (!Number.isFinite(v)) return '—';
  return Number(v.toPrecision(6)).toLocaleString('en-US', { maximumFractionDigits: 8 });
}

export function pct(v, d = 1) { return Number.isFinite(v) ? `${v.toFixed(d)}%` : '—'; }

/** '3m ago' style age. */
export function ago(ms, now = Date.now()) {
  if (!Number.isFinite(ms)) return '—';
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/** 'HH:MM:SS' countdown. */
export function countdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** Milliseconds until the next close of an interval grid (UTC-aligned). */
export function msToNextClose(stepMs, now = Date.now()) {
  return stepMs - (now % stepMs);
}
