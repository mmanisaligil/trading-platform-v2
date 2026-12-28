#!/usr/bin/env node
// ══════════════════════════════════════════════════════════════════
// TOOL · EQUITY DIAGNOSTICS (stock track P1) — does the venue track the tape?
//
//   node tools/equity-diagnostics.js [--tickers NVDA,SPY] [--limit 60]
//
// The stock track researches on Alpaca SIP history (the real US tape) and
// executes on Binance TradFi perps. Before any strategy, measure what that
// split costs. Per universe ticker, over the perp's whole life:
//
//   1. TRACKING in regular hours — basis (perp close vs stock close on the
//      same 5m bar, bps), 5m return correlation, and lead/lag at one bar.
//      The same for pre-market (04:00–09:30 ET).
//   2. THE OPEN — the stock's overnight gap vs the perp's move from the
//      previous close to the bar before the open. Does the perp price the
//      gap before the bell (weekends split out)?
//   3. LIQUIDITY — the perp's share of quote volume inside regular hours,
//      and its 5m range relative to the stock's (a spread/noise proxy).
//   4. FUNDING — rate distribution. Settlements at 00/08/16 UTC; 16:00 UTC
//      falls INSIDE regular hours, so intraday holds can pay it.
//
// Diagnostics only: nothing here is a signal or a parameter. Output →
// results/equity-diagnostics.json (git-ignored); interpretation goes in
// docs/EQUITY-DIAGNOSTICS.md.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import path from 'node:path';
import { loadKlines } from './lib/binance.js';
import { updateFunding } from './lib/funding.js';
import { loadBars, loadCalendar, B } from './lib/alpaca.js';
import { normalizeCalendar } from '../src/markets/us-session.js';
import { UNIVERSE } from '../src/stocks/universe.js';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const pick = arg('tickers', null)?.split(',');
const LIMIT = Number(arg('limit', 60));
const STEP = 300_000;

const q = (a, p) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); const i = (s.length - 1) * p; const lo = Math.floor(i); return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo); };
const med = (a) => q(a, 0.5);
function corr(x, y) {
  const n = x.length; if (n < 3) return NaN;
  let mx = 0, my = 0; for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; } mx /= n; my /= n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const a = x[i] - mx, b = y[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
  return sxy / Math.sqrt(sxx * syy);
}
const slope = (x, y) => { const n = x.length; const mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n; let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; } return sxy / sxx; };

const universe = UNIVERSE.filter(u => !pick || pick.includes(u.ticker)).slice(0, LIMIT);
const days = normalizeCalendar(await loadCalendar('2025-12-01'));
const results = [];

// fapi drops the odd connection (ECONNRESET) over a long run; the caches make a retry cheap.
async function withRetry(fn, tries = 4) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (i >= tries - 1 || !/fetch failed|ECONNRESET|network/i.test(e.message)) throw e;
      await new Promise(r => setTimeout(r, 2000 * 2 ** i));
    }
  }
}

for (const u of universe) {
  try {
    const info = await withRetry(() => fetch(`https://fapi.binance.com/fapi/v1/klines?symbol=${u.perp}&interval=1d&limit=1&startTime=0`).then(r => r.json()));
    const listed = info[0]?.[0];
    if (!listed) { console.log(`${u.ticker}: no perp history`); continue; }
    const perp = await withRetry(() => loadKlines({ market: 'perp', symbol: u.perp, interval: '5m', startMs: listed, quiet: true }));
    const stock = await withRetry(() => loadBars({ symbol: u.ticker, timeframe: '5Min', startMs: listed, quiet: true }));
    const funding = await withRetry(() => updateFunding(u.perp, listed));

    const P = new Map(perp.map(k => [k[0], { o: +k[1], h: +k[2], l: +k[3], c: +k[4], qv: +k[7] }]));
    const S = new Map(stock.map(r => [r[B.T], r]));
    const allDays = days.filter(d => d.open >= listed && d.close <= (stock.at(-1)?.[B.T] ?? 0) + STEP);
    // Corporate actions: Alpaca bars are split-adjusted, Binance perp klines are NOT
    // (CRWD's 4:1 split on 2026-07-02 leaves the perp at ~4× the adjusted tape for
    // every earlier day). A day whose median perp/tape ratio is off by > 5% is a
    // price-basis mismatch, not tracking; it is excluded and counted.
    const caDays = [];
    const lifeDays = allDays.filter(d => {
      const ratios = [];
      for (let t = d.open; t < d.close; t += STEP) { const p = P.get(t), s = S.get(t); if (p && s) ratios.push(p.c / s[B.C]); }
      const m = med(ratios);
      if (Number.isFinite(m) && Math.abs(m - 1) > 0.05) { caDays.push({ date: d.date, ratio: Number(m.toFixed(4)) }); return false; }
      return true;
    });

    // 1 + 3: regular-hours pairs
    const basis = [], rp = [], rs = [], rpLag = [], rsLag = [], rangeRatio = [];
    let qvRth = 0;
    for (const d of lifeDays) {
      let prev = null;
      for (let t = d.open; t < d.close; t += STEP) {
        const p = P.get(t), s = S.get(t);
        if (p) qvRth += p.qv;
        if (!p || !s) { prev = null; continue; }
        basis.push((p.c / s[B.C] - 1) * 1e4);
        if (s[B.H] > s[B.L]) rangeRatio.push(((p.h - p.l) / p.c) / ((s[B.H] - s[B.L]) / s[B.C]));
        if (prev) {
          const a = Math.log(p.c / prev.p.c), b = Math.log(s[B.C] / prev.s[B.C]);
          rp.push(a); rs.push(b);
        }
        prev = { p, s };
      }
    }
    for (let i = 1; i < rp.length; i++) { rpLag.push(rp[i - 1]); rsLag.push(rs[i - 1]); }

    // 1b: pre-market (04:00–09:30 ET) — thin tape on both sides
    const preBasis = [], prp = [], prs = [];
    for (const d of lifeDays) {
      let prev = null;
      for (let t = d.preOpen; t < d.open; t += STEP) {
        const p = P.get(t), s = S.get(t);
        if (!p || !s) { prev = null; continue; }
        preBasis.push((p.c / s[B.C] - 1) * 1e4);
        if (prev) { prp.push(Math.log(p.c / prev.p.c)); prs.push(Math.log(s[B.C] / prev.s[B.C])); }
        prev = { p, s };
      }
    }
    const qvAll = perp.reduce((sum, k) => sum + +k[7], 0);

    // 2: the open
    const gaps = [];
    const kept = new Set(lifeDays.map(d => d.date));
    for (let i = 1; i < allDays.length; i++) {
      const pd = allDays[i - 1], d = allDays[i];
      if (!kept.has(pd.date) || !kept.has(d.date)) continue;
      const sPrev = S.get(pd.close - STEP), sOpen = S.get(d.open);
      const pPrev = P.get(pd.close - STEP), pPre = P.get(d.open - STEP);
      if (!sPrev || !sOpen || !pPrev || !pPre) continue;
      gaps.push({
        weekend: d.open - pd.close > 24 * 3_600_000,
        gap: Math.log(sOpen[B.O] / sPrev[B.C]) * 1e4,
        pre: Math.log(pPre.c / pPrev.c) * 1e4,
      });
    }
    const gapStats = (g) => g.length < 5 ? { n: g.length } : {
      n: g.length,
      corr: corr(g.map(x => x.pre), g.map(x => x.gap)),
      slope: slope(g.map(x => x.pre), g.map(x => x.gap)),
      medAbsGapBps: med(g.map(x => Math.abs(x.gap))),
      medAbsMissBps: med(g.map(x => Math.abs(x.gap - x.pre))),
    };

    // 4: funding
    const fr = funding.filter(f => f.fundingTime >= listed).map(f => f.fundingRate);

    const row = {
      ticker: u.ticker, perp: u.perp, listed: new Date(listed).toISOString().slice(0, 10),
      rthPairs: basis.length,
      corporateActionDays: caDays.length ? { count: caDays.length, first: caDays[0], last: caDays.at(-1) } : null,
      basisBps: { p05: q(basis, 0.05), median: med(basis), p95: q(basis, 0.95), medAbs: med(basis.map(Math.abs)) },
      ret5mCorr: corr(rp, rs),
      pre: { pairs: preBasis.length, basisMedAbsBps: med(preBasis.map(Math.abs)), basisP05: q(preBasis, 0.05), basisP95: q(preBasis, 0.95), ret5mCorr: corr(prp, prs) },
      lag: { perpLeads: corr(rpLag, rs.slice(1)), stockLeads: corr(rsLag, rp.slice(1)) },
      rangeRatioMedian: med(rangeRatio),
      perpQuoteVolShareRth: qvAll ? qvRth / qvAll : NaN,
      open: { all: gapStats(gaps), weekdays: gapStats(gaps.filter(g => !g.weekend)), weekends: gapStats(gaps.filter(g => g.weekend)) },
      funding: { n: fr.length, meanPct: fr.reduce((s, v) => s + v, 0) / (fr.length || 1) * 100, medAbsPct: med(fr.map(Math.abs)) * 100, maxAbsPct: Math.max(0, ...fr.map(Math.abs)) * 100, nonzeroShare: fr.filter(v => v !== 0).length / (fr.length || 1) },
    };
    results.push(row);
    const f2 = (v, d = 2) => Number.isFinite(v) ? v.toFixed(d) : '—';
    if (caDays.length) console.log(`${u.ticker.padEnd(6)} ⚠ ${caDays.length} day(s) excluded: perp/tape ratio ${caDays[0].ratio} (${caDays[0].date} → ${caDays.at(-1).date}) — unadjusted perp vs split-adjusted tape`);
    console.log(`${u.ticker.padEnd(6)} n=${String(row.rthPairs).padStart(6)}  basis med ${f2(row.basisBps.median, 1).padStart(6)}bp [${f2(row.basisBps.p05, 1)}, ${f2(row.basisBps.p95, 1)}]  ρ5m ${f2(row.ret5mCorr)} pre ${f2(row.pre.ret5mCorr)}  lead p→s ${f2(row.lag.perpLeads)} s→p ${f2(row.lag.stockLeads)}  open ρ ${f2(row.open.all.corr)} β ${f2(row.open.all.slope)} miss ${f2(row.open.all.medAbsMissBps, 0)}/${f2(row.open.all.medAbsGapBps, 0)}bp  RTHvol ${f2(row.perpQuoteVolShareRth * 100, 0)}%  fund |med| ${f2(row.funding.medAbsPct, 4)}%`);
  } catch (e) {
    console.log(`${u.ticker}: ERROR ${e.message}`);
  }
}

const pooled = (f) => med(results.map(f).filter(Number.isFinite));
const summary = {
  tickers: results.length,
  corporateActionTickers: results.filter(r => r.corporateActionDays).map(r => ({ ticker: r.ticker, ...r.corporateActionDays })),
  medianOf: {
    basisMedAbsBps: pooled(r => r.basisBps.medAbs),
    basisP05: pooled(r => r.basisBps.p05), basisP95: pooled(r => r.basisBps.p95),
    ret5mCorr: pooled(r => r.ret5mCorr),
    preBasisMedAbsBps: pooled(r => r.pre.basisMedAbsBps), preRet5mCorr: pooled(r => r.pre.ret5mCorr),
    perpLeads: pooled(r => r.lag.perpLeads), stockLeads: pooled(r => r.lag.stockLeads),
    rangeRatio: pooled(r => r.rangeRatioMedian),
    rthVolShare: pooled(r => r.perpQuoteVolShareRth),
    openCorrWeekday: pooled(r => r.open.weekdays.corr), openSlopeWeekday: pooled(r => r.open.weekdays.slope),
    openCorrWeekend: pooled(r => r.open.weekends.corr), openSlopeWeekend: pooled(r => r.open.weekends.slope),
    openMissBps: pooled(r => r.open.all.medAbsMissBps), openGapBps: pooled(r => r.open.all.medAbsGapBps),
    fundingMedAbsPct: pooled(r => r.funding.medAbsPct), fundingNonzero: pooled(r => r.funding.nonzeroShare),
  },
};
fs.mkdirSync('results', { recursive: true });
fs.writeFileSync(path.join('results', 'equity-diagnostics.json'), JSON.stringify({ generatedAt: new Date().toISOString(), summary, results }, null, 2));
console.log('\nPOOLED (median across tickers):');
console.log(JSON.stringify(summary, null, 2));
