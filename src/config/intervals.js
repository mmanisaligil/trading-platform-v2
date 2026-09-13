// ══════════════════════════════════════════════════════════════════
// CONFIG · KLINE INTERVALS — the one copy
//
// Browser-safe (no node imports), so the panel and the node harness share
// it. tools/lib/binance.js re-exports these for its existing consumers.
// ══════════════════════════════════════════════════════════════════

export const INTERVAL_MS = Object.freeze({
  '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000,
  '1h': 3_600_000, '2h': 7_200_000, '4h': 14_400_000, '6h': 21_600_000,
  '8h': 28_800_000, '12h': 43_200_000, '1d': 86_400_000, '3d': 259_200_000,
  '1w': 604_800_000,
});

export function intervalMs(interval) {
  const ms = INTERVAL_MS[interval];
  if (!ms) throw new Error(`[intervals] unknown interval "${interval}"`);
  return ms;
}
