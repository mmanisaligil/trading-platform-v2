// The panel's modules, grouped into two hubs (2026-10-11): CRYPTO TRADING is
// the v0.9 panel (v0.8's names kept, content re-derived from the v0.9
// findings); STOCK TRADING is the US-equity track — Alpaca for the tape and
// history, Binance TradFi perps as the venue, manual entry.
// `ready: false` modules render a placeholder that states what they will be.

import { BOOK, BOOK_RUNS } from '../paper/book-end.js';

export const HUBS = [
  {
    id: 'crypto', icon: '₿', name: 'CRYPTO TRADING', color: 'var(--cyan)',
    desc: `Binance USDT-M majors · ${BOOK_RUNS ? `forward paper book ${BOOK.id}` : `paper book ${BOOK.id} ended ${BOOK.endedOn}`} · scenario scanner, deep view, compression watch`,
    tag: BOOK_RUNS ? 'PAPER TEST · DAY-BY-DAY' : 'RESEARCH · NO PAPER BOOK RUNNING',
  },
  {
    id: 'stocks', icon: '$', name: 'STOCK TRADING', color: 'var(--green)',
    desc: 'US equities on Binance TradFi perps · Alpaca tape · intraday, manual entry · $10 × 3x, 5 slots',
    tag: 'RESEARCH · NO SETUP HAS PASSED YET',
  },
];
export const hubById = (id) => HUBS.find(h => h.id === id) ?? null;

export const MODULES = [
  {
    hub: 'crypto', id: 'paper', icon: '◎', name: 'PAPER BOOK', color: 'var(--yellow)', ready: true,
    desc: `Forward test ${BOOK.id}${BOOK_RUNS ? '' : `, ended ${BOOK.endedOn} without a verdict`} · S2 core + S1 overlay · sleeve states, positions, closed trades, drift`,
    tag: `${BOOK_RUNS ? 'LIVE' : 'ENDED'} · READ-ONLY LEDGER`,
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
      'The coin’s tested 24-hour range beside each plan’s target and stop. Size only, no part of the verdict.',
      'Regime banner (volatility plus trend) and a working higher-timeframe filter. The score is collapsed telemetry.',
      'Links to the paper ledger when the current signal is already logged there.',
    ],
  },
  {
    hub: 'crypto', id: 'predictive', icon: '◬', name: 'PREDICTIVE ENGINE', color: 'var(--green)', ready: true, phase: 5,
    desc: 'How far each coin usually moves in 24 hours · compression before release (S2’s precondition) · live order flow',
    tag: 'LIVE · RANGE + WATCH LIST',
    plan: [
      'Each coin’s 24-hour range and how often it held in the last 30 days. Size only, no direction (tested: docs/research/2027-01-01-range/).',
      'Pairs in compression that have not released yet: S2’s precondition, the one idea from the old engine that survived.',
      'Live order flow (CVD, order-book imbalance, liquidations) with the v0.8 socket bugs fixed (M-02/M-03/M-04).',
      'The watch list and the order flow are labelled unvalidated. Nothing here is a signal.',
    ],
  },
  {
    hub: 'crypto', id: 'research', icon: '▤', name: 'RESEARCH', color: 'var(--orange)', ready: true,
    desc: 'Recorder status · the map’s questions and what each one found, gains beside costs',
    tag: 'READ-ONLY',
  },
  {
    hub: 'crypto', id: 'macro', icon: '⬡', name: 'MACRO', color: 'var(--orange)', ready: true,
    desc: 'Interest rates · dollar · VIX · gold · Fear & Greed · Bitcoin dominance · each with its past year',
    tag: 'BACKGROUND · NOT A SIGNAL',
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
    hub: 'stocks', id: 'stockwatch', icon: '◉', name: 'STOCK WATCHDOG', color: 'var(--purple)', ready: true,
    desc: 'One ticker, one session · candles and levels · every setup rule passed or failed',
    tag: 'RESEARCH · READ-ONLY',
  },
  {
    hub: 'stocks', id: 'stockbook', icon: '◎', name: 'STOCK PAPER BOOK', color: 'var(--orange)', ready: false, phase: 'P4',
    desc: 'Forward paper book paper-eq-v1 · pre-registered · 5-slot account simulation',
    tag: 'NO SETUP HAS PASSED YET',
    plan: [
      'A pre-registered, append-only book like paper-v1. It starts when a stock setup passes its registered test.',
      'E1, E2 and E3 did not pass (docs/STOCKS-P2-FINDINGS.md), so there is nothing to track yet.',
      'Simulates the real account: $10 margin × 3x per position, at most 5 open, flat before the close.',
      'The horizon is a trade count, not 180 days: intraday strategies produce trades quickly.',
    ],
  },
];

export const modulesOf = (hub) => MODULES.filter(m => m.hub === hub);

export const moduleById = (id) => MODULES.find(m => m.id === id) ?? null;
