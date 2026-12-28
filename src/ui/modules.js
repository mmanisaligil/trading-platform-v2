// The panel's modules, grouped into two hubs (2026-10-11): CRYPTO TRADING is
// the v0.9 panel (v0.8's names kept, content re-derived from the v0.9
// findings); STOCK TRADING is the US-equity track — Alpaca for the tape and
// history, Binance TradFi perps as the venue, manual entry.
// `ready: false` modules render a placeholder that states what they will be.

export const HUBS = [
  {
    id: 'crypto', icon: '₿', name: 'CRYPTO TRADING', color: 'var(--cyan)',
    desc: 'Binance USDT-M majors · forward paper book paper-v1 · scenario scanner, deep view, compression watch',
    tag: 'PAPER TEST · DAY-BY-DAY',
  },
  {
    id: 'stocks', icon: '$', name: 'STOCK TRADING', color: 'var(--green)',
    desc: 'US equities on Binance TradFi perps · Alpaca tape · intraday, manual entry · $10 × 3x, 5 slots',
    tag: 'RESEARCH · P0–P1',
  },
];
export const hubById = (id) => HUBS.find(h => h.id === id) ?? null;

export const MODULES = [
  {
    hub: 'crypto', id: 'paper', icon: '◎', name: 'PAPER BOOK', color: 'var(--yellow)', ready: true,
    desc: 'Forward test paper-v1 · S2 core + S1 overlay · sleeve states, positions, closed trades, drift',
    tag: 'LIVE · READ-ONLY LEDGER',
  },
  {
    hub: 'crypto', id: 'traderecon', icon: '◈', name: 'TRADERECON', color: 'var(--cyan)', ready: true, phase: 3,
    desc: 'Scenario scanner · eligibility pips S1–S10 across the USDT-M universe · veto reasons',
    tag: 'LIVE · READ-ONLY',
    plan: [
      'One analyze() per pair and timeframe; every scenario is evaluated from that cached state.',
      'Eligibility pips per scenario: lit when eligible, dimmed when vetoed (hover shows which veto), grey for parked or retired.',
      'S1 and S2 show direction and the geometry reward-to-risk. No conviction score column.',
      'Default timeframe 4h: the only one with forward evidence. Other timeframes are labelled untested.',
    ],
  },
  {
    hub: 'crypto', id: 'watchdog', icon: '◉', name: 'WATCHDOG', color: 'var(--purple)', ready: true, phase: 4,
    desc: 'Scenario deep view · every veto passed or failed · the backtest’s own geometry · regime',
    tag: 'LIVE · READ-ONLY',
    plan: [
      'Live ticker, candle strip and structural map, from Binance only (no mixed exchanges).',
      'Scenario board: each scenario’s vetoes with pass or fail, instead of a conviction scorecard.',
      'Entry, stop and targets from s1Geometry and s2Geometry: the same functions the paper book trades.',
      'Regime banner (volatility plus trend) and a working higher-timeframe filter. The score is collapsed telemetry.',
      'Links to the paper ledger when the current signal is already logged there.',
    ],
  },
  {
    hub: 'crypto', id: 'predictive', icon: '◬', name: 'PREDICTIVE ENGINE', color: 'var(--green)', ready: true, phase: 5,
    desc: 'Compression before release (S2’s precondition) · live microstructure, display only',
    tag: 'LIVE · WATCH LIST',
    plan: [
      'Pairs in compression that have not released yet: S2’s precondition, the one idea from the old engine that survived.',
      'Live order flow (CVD, order-book imbalance, liquidations) with the v0.8 socket bugs fixed (M-02/M-03/M-04).',
      'Everything here is labelled unvalidated. It is a watch list, never a signal.',
    ],
  },
  {
    hub: 'crypto', id: 'macro', icon: '⬡', name: 'MACRO', color: 'var(--orange)', ready: false, phase: 6,
    desc: 'DXY · 10Y · curve · Fed · gold · F&G · BTC.D · context only, unvalidated as a signal input',
    tag: 'OPTIONAL',
    plan: [
      'The v0.8 macro server works; it would be ported with its TTL bugs fixed (M-05/M-06) and bound to localhost.',
      'Shown as context. No scenario reads it, and none has been tested with it.',
    ],
  },
  {
    hub: 'stocks', id: 'stockrecon', icon: '▣', name: 'STOCK RECON', color: 'var(--green)', ready: true,
    desc: 'Universe us-eq-v1 · US session · Binance perp vs the tape · sizing at $10 × 3x',
    tag: 'LIVE · READ-ONLY',
  },
  {
    hub: 'stocks', id: 'ticket', icon: '✎', name: 'ORDER TICKET', color: 'var(--yellow)', ready: true,
    desc: 'Manual entry plan · qty per leg · SL, TP1 50%, TP2 50% · dollars at each outcome',
    tag: 'MANUAL · NO ORDER PATH',
  },
  {
    hub: 'stocks', id: 'stockwatch', icon: '◉', name: 'STOCK WATCHDOG', color: 'var(--purple)', ready: false, phase: 'P3',
    desc: 'Per-ticker price action · opening range · levels · the strategy verdict',
    tag: 'AFTER P2',
    plan: [
      '5-minute candles from the session open, the opening range, prior-day high/low/close and VWAP.',
      'Every veto of the stock strategies marked passed or fired, and the geometry (entry, SL, TP1, TP2).',
      'One click to the Order Ticket with the levels filled in.',
      'Built after P2 decides which strategies survive the backtest.',
    ],
  },
  {
    hub: 'stocks', id: 'stockbook', icon: '◎', name: 'STOCK PAPER BOOK', color: 'var(--orange)', ready: false, phase: 'P4',
    desc: 'Forward paper book paper-eq-v1 · pre-registered · 5-slot account simulation',
    tag: 'AFTER P2',
    plan: [
      'A pre-registered, append-only book like paper-v1, for whatever survives P2.',
      'Simulates the real account: $10 margin × 3x per position, at most 5 open, flat before the close.',
      'The horizon is a trade count, not 180 days: intraday strategies produce trades quickly.',
    ],
  },
];

export const modulesOf = (hub) => MODULES.filter(m => m.hub === hub);

export const moduleById = (id) => MODULES.find(m => m.id === id) ?? null;
