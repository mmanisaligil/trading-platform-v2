// The panel's modules. v0.8's names are kept; what each one shows has been
// re-derived from the v0.9 findings (see the plan in AGENT-HANDOFF.md).
// `ready: false` modules render a placeholder that states what they will be.

export const MODULES = [
  {
    id: 'paper', icon: '◎', name: 'PAPER BOOK', color: 'var(--yellow)', ready: true,
    desc: 'Forward test paper-v1 · S2 core + S1 overlay · sleeve states, positions, closed trades, drift',
    tag: 'LIVE · READ-ONLY LEDGER',
  },
  {
    id: 'traderecon', icon: '◈', name: 'TRADERECON', color: 'var(--cyan)', ready: true, phase: 3,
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
    id: 'watchdog', icon: '◉', name: 'WATCHDOG', color: 'var(--purple)', ready: true, phase: 4,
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
    id: 'predictive', icon: '◬', name: 'PREDICTIVE ENGINE', color: 'var(--green)', ready: true, phase: 5,
    desc: 'Compression before release (S2’s precondition) · live microstructure, display only',
    tag: 'LIVE · WATCH LIST',
    plan: [
      'Pairs in compression that have not released yet: S2’s precondition, the one idea from the old engine that survived.',
      'Live order flow (CVD, order-book imbalance, liquidations) with the v0.8 socket bugs fixed (M-02/M-03/M-04).',
      'Everything here is labelled unvalidated. It is a watch list, never a signal.',
    ],
  },
  {
    id: 'macro', icon: '⬡', name: 'MACRO', color: 'var(--orange)', ready: false, phase: 6,
    desc: 'DXY · 10Y · curve · Fed · gold · F&G · BTC.D · context only, unvalidated as a signal input',
    tag: 'OPTIONAL',
    plan: [
      'The v0.8 macro server works; it would be ported with its TTL bugs fixed (M-05/M-06) and bound to localhost.',
      'Shown as context. No scenario reads it, and none has been tested with it.',
    ],
  },
];

export const moduleById = (id) => MODULES.find(m => m.id === id) ?? null;
