// ══════════════════════════════════════════════════════════════════
// STOCKS · INSTRUMENTS — Binance TradFi equity perps ↔ US tickers  (pure)
//
// Binance lists US equities as USDT-M contracts with contractType
// 'TRADIFI_PERPETUAL' and underlyingType 'EQUITY' (179 on 2026-10-11, the
// oldest TSLAUSDT from 2026-01-28). Crypto perps are 'PERPETUAL' / 'COIN';
// TradeRecon's universe filter never sees these, and this module never sees
// crypto. Other underlyings (HK_EQUITY, KR_EQUITY, CN_EQUITY, COMMODITY, FX,
// PREMARKET pre-IPO) trade on non-US sessions or have no tape at all, so
// they are out of scope for the US stock track.
// ══════════════════════════════════════════════════════════════════

export const US_EQUITY = { contractType: 'TRADIFI_PERPETUAL', underlyingType: 'EQUITY' };

// Binance base asset → US ticker, where they differ (class shares use a dot).
const TICKER_EXCEPTIONS = { BRKB: 'BRK.B' };
export const usTickerFor = (baseAsset) => TICKER_EXCEPTIONS[baseAsset] ?? baseAsset;

export const isUsEquityPerp = (s) =>
  s.contractType === US_EQUITY.contractType && s.underlyingType === US_EQUITY.underlyingType && s.quoteAsset === 'USDT';

/**
 * Leveraged and inverse ETPs, judged from the issuer's own fund name
 * (Alpaca asset name, e.g. "Direxion Daily Semiconductor Bull 3X ETF").
 * They decay by construction and are excluded from the research universe.
 */
const LEVERAGED_RE = /\b(?:[2-4](?:\.\d+)?x|-[1-3]x|ultra(?:pro|short)?|leveraged|inverse|bull|bear|short)\b/i;
export const isLeveragedName = (name = '') => LEVERAGED_RE.test(name);

/** parseEquityPerp(exchangeInfo symbol) → the contract facts the stock track needs. */
export function parseEquityPerp(s) {
  const f = Object.fromEntries((s.filters ?? []).map(x => [x.filterType, x]));
  return {
    symbol: s.symbol,
    base: s.baseAsset,
    ticker: usTickerFor(s.baseAsset),
    onboardDate: s.onboardDate ?? null,
    stepSize: Number(f.LOT_SIZE?.stepSize ?? f.MARKET_LOT_SIZE?.stepSize ?? 0.01),
    minQty: Number(f.LOT_SIZE?.minQty ?? 0.01),
    tickSize: Number(f.PRICE_FILTER?.tickSize ?? 0.01),
    minNotional: Number(f.MIN_NOTIONAL?.notional ?? 5),
    maintPct: Number(s.maintMarginPercent ?? 2.5) / 100,
  };
}
