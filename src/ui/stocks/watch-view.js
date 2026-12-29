// ══════════════════════════════════════════════════════════════════
// UI · STOCK WATCHDOG — what the screen says about one ticker's day (pure)
//
// Reads the day through src/stocks/strategies.js, the functions the backtest
// ran, so the screen can't hold its own version of a rule.
// ══════════════════════════════════════════════════════════════════

import { TRIALS, SLOT_MS, MAX_STOP_ATR, MIN_COVERAGE, tooThin, minStopPct, levelsOf } from '../../stocks/strategies.js';

export const SLIPPAGE = 0.0003;                           // docs/STOCKS-P2-SPEC.md, section 3
const MAIN = TRIALS.filter(t => t.main);

/** The last slot whose close can still give this candidate a signal. */
const lastSlotOf = (t, day) => (t.code === 'E1' ? t.p.lastSlot : t.code === 'E2' ? day.n - 1 - t.p.endGapSlots : t.p.slot);

/** Bars present and expected up to a slot. Below the tested coverage, "no trigger" can't be claimed. */
export function coverage(day, slot = day.c.length - 1) {
  const i = Math.min(slot, day.c.length - 1), need = i + 1;
  return i < 0 ? { have: 0, need: 0, thin: false } : { have: need - day.stats.missing[i], need, thin: tooThin(day.stats.missing[i], need) };
}

/** The rules a signal was held against: → [{ id, label, ok, value }]. */
function rulesOf(t, sig, day) {
  const risk = Math.abs(sig.close - sig.stop), has = (v) => sig.vetoes.includes(v);
  return [
    { id: 'volume', label: 'Volume', ok: !has('volume'), value: `${sig.relVol.toFixed(1)}× usual, needs ${t.p.minRelVol.toFixed(1)}×` },
    { id: 'too-tight', label: 'Room for costs', ok: !has('too-tight'), value: `stop ${(risk / sig.close * 100).toFixed(2)}% away, needs ${(minStopPct(SLIPPAGE) * 100).toFixed(2)}%` },
    { id: 'too-wide', label: 'Stop within reach', ok: !has('too-wide'), value: `${(risk / day.atr).toFixed(2)} ATR, at most ${MAX_STOP_ATR.toFixed(1)}` },
    ...(t.code === 'E3' ? [{ id: 'gap-given-back', label: 'Gap held', ok: !has('gap-given-back'), value: has('gap-given-back') ? 'more than half given back' : 'less than half given back' }] : []),
  ];
}

/**
 * candidateViews(day, market) → one per main candidate:
 *   { code, label, state, sig, rules, levels, at, until }
 *   state: 'setup' (every rule passed) · 'vetoed' · 'waiting' (still possible) · 'over' (its window passed without one)
 *          'thin' (too many bars missing to say)
 */
export function candidateViews(day, market) {
  return MAIN.map((t) => {
    const sig = t.find(day, day.stats, t.p, SLIPPAGE, market), last = lastSlotOf(t, day);
    const base = { code: t.code, label: t.label, until: day.open + (last + 1) * SLOT_MS };
    if (!sig) return { ...base, state: coverage(day, last).thin || (t.code === 'E2' && !market) ? 'thin' : day.c.length > last ? 'over' : 'waiting', sig: null, rules: [], levels: null, at: null };
    return { ...base, state: sig.vetoes.length ? 'vetoed' : 'setup', sig, rules: rulesOf(t, sig, day), levels: levelsOf(sig), at: day.open + (sig.slot + 1) * SLOT_MS };
  });
}

/** Reference prices of the day, highest first: → [{ id, label, price }]. */
export function dayLevels(day) {
  const seen = (a, pick, to = a.length) => { const v = Array.from(a.slice(0, to)).filter(Number.isFinite); return v.length ? pick(...v) : NaN; };
  const range = day.c.length >= 3;
  return [
    { id: 'prev-high', label: 'Previous high', price: day.prevHigh }, { id: 'prev-close', label: 'Previous close', price: day.prevClose }, { id: 'prev-low', label: 'Previous low', price: day.prevLow },
    { id: 'range-high', label: 'Opening range high', price: range ? seen(day.h, Math.max, 3) : NaN }, { id: 'range-low', label: 'Opening range low', price: range ? seen(day.l, Math.min, 3) : NaN },
    { id: 'vwap', label: 'VWAP', price: day.stats.vwap.at(-1) ?? NaN },
  ].filter(l => Number.isFinite(l.price)).sort((a, b) => b.price - a.price);
}

/** Last traded price of the day so far, or NaN. */
export const lastPrice = (day) => { for (let i = day.c.length - 1; i >= 0; i--) if (Number.isFinite(day.c[i])) return day.c[i]; return NaN; };

const NAMES = { E1: 'opening-range breakout', E2: 'relative-strength pullback', E3: 'gap continuation' };
/** The answer line: → { kind, head, detail }. `running` is whether this session is still open. */
export function watchAnswer(ticker, views, verdicts, running, cover = null) {
  const setups = views.filter(v => v.state === 'setup'), list = (vs) => vs.map(v => `${NAMES[v.code]} ${v.sig.dir.toLowerCase()}`).join(', ');
  if (setups.length) {
    const live = setups.filter(v => verdicts[v.code].status === 'paper');
    return live.length
      ? { kind: 'signal', head: `${ticker}: ${list(live)}`, detail: 'This candidate is in the forward paper book.' }
      : { kind: 'refused', head: `${ticker}: ${list(setups)}, not a signal`, detail: setups.map(v => verdicts[v.code].text).filter((t, i, a) => a.indexOf(t) === i).join(' ') };
  }
  const thin = views.filter(v => v.state === 'thin');
  if (thin.length) return { kind: 'refused', head: `${ticker}: can't be judged`, detail: cover?.thin ? `The free IEX feed has ${cover.have} of the ${cover.need} bars so far. A setup needs ${MIN_COVERAGE * 100}%.` : `Not enough bars to read ${thin.map(v => NAMES[v.code]).join(' or ')}.` };
  const vetoed = views.filter(v => v.state === 'vetoed');
  if (vetoed.length) return { kind: 'plain', head: `${ticker}: no setup`, detail: `Refused by its own rules: ${list(vetoed)}.` };
  return running && views.some(v => v.state === 'waiting')
    ? { kind: 'plain', head: `${ticker}: no setup yet`, detail: 'Nothing has triggered so far.' }
    : { kind: 'plain', head: `${ticker}: no setup`, detail: running ? 'Every entry window has passed.' : 'Nothing triggered in this session.' };
}
