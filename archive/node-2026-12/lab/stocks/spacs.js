// ══════════════════════════════════════════════════════════════════
// STOCKS 12 · BLANK-CHECK COMPANIES BOUGHT BELOW THEIR CASH        PREPARED, NEVER LOCKED
//
// Not finished, because the count showed first that it can't be proven: before 2020 at most five names are held and 14% of the money is at work on
// average until 2021. The scatter measured with averages left out needs an excess of about 4 bp a week on the whole book in the first period;
// funds that do this support about 0.3 (docs/LAB-FINDINGS.md, round 15). Discounts beyond about 6% are errors in the trust value.
//
// The idea. Reason: a blank-check company keeps its holders' money in Treasury bills in a trust, and every holder may hand the share back for its
//      part before a merger, at an extension or at the end. Below that value a share has a floor that grows with the bills, and a
//      free chance of a jump when a deal is liked. It stays below because the money is tied up for months, nobody knows the day, and
//      one share takes only a few thousand dollars. Funds that did mostly this (CrossingBridge, Robinson, RiverNorth) beat Treasury
//      bills by about 1.0, 0.9 and −0.7 points in 2022, 2023 and 2024 after a fee of 0.9, with worst quarters of −0.1 to −0.2%.
//
// Which      every company in the SEC's quarterly tables of money held in trust, as it was then: merged and dissolved ones too. Common
//            shares only, at least 15 of the last 20 sessions with trades, $100,000 on the middle one of them
// Trust      the redemption value a share in the last report, or the trust divided by the shares that may be redeemed, whichever is lower
//            (left out when they differ by more than 2%). Known from the session after filing, at most 200 days old. From the day of the report on
//            it grows with 80% of the bill rate, because the interest is taxed
// Comes in   when yesterday's close was at least 1% below the trust
// Goes out   when yesterday's close was at least 1% above the trust; after the papers for a merger are filed (DEFM14A, or 424B3 or a tender
//            offer), because the right to the cash ends days before the vote; or when the trust is no longer known. Never bought again
//            after such papers
// Book       up to 50 at a fiftieth of the money each, the largest discounts first; those held stay. The rest of the money is in bills
// Clock      decided ten minutes before the close of every fifth session from closed sessions, traded at that close
// Cost       on every dollar traded: half the usual quoted spread (SPREAD below), 0.05% for slipping, 0.05% commission
// The end    a share that stops trading is worth its last price. Shares are never handed back: that costs $100 at some brokers
// Must beat  three-month Treasury bills on the same money
//
// First period 2016 to 2021, second 2022 to 2024. The judge resamples 13 weeks at a time.
// Holds for months. The user's rule for real stock trades is intraday only, so a pass would need that rule to change.
// ══════════════════════════════════════════════════════════════════

import fs from 'node:fs';
import { SEALED } from '../core/sealed.js';
import { usCalendar } from '../macro/sessions.js';
import { macroRows } from '../macro/data.js';

export const RULE = Object.freeze({ below: 0.01, above: 0.01, places: 50, dollars: 1e5, taxed: 0.8, old: 200, step: 5, before: 600_000 });
const DAY = 864e5, day = (t) => new Date(t + DAY / 2).toISOString().slice(0, 10), TRUST = ['AssetsHeldInTrustNoncurrent', 'AssetsHeldInTrust', 'AssetsHeldInTrustCurrent'];
const PAPERS = /^(DEFM14A|SC TO-[IT])/, MERGER_PLAN = /^(S-4|F-4)/;
const floats = (file) => { const b = fs.readFileSync(file); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

/** Reported redemption values a share: [{ end, filed, value }], by the day they were filed. */
export function values(facts) {
  const cash = new Map(), shares = new Map(), told = new Map(), out = [];
  for (const tag of [...TRUST].reverse()) for (const [end, v, filed] of facts[tag] ?? []) if (v > 1e6) cash.set(`${end} ${filed}`, v);
  for (const [end, v, filed] of facts.TemporaryEquitySharesOutstanding ?? []) if (v > 1e5) shares.set(`${end} ${filed}`, v);
  for (const [end, v, filed] of facts.TemporaryEquityRedemptionPricePerShare ?? []) told.set(`${end} ${filed}`, v);
  const sane = (v) => (v >= 9.7 && v <= 13) || (v >= 19.7 && v <= 21);
  for (const k of new Set([...told.keys(), ...cash.keys()])) {
    const [end, filed] = k.split(' '), a = told.get(k), b = cash.has(k) && shares.has(k) ? cash.get(k) / shares.get(k) : undefined, good = [a, b].filter(x => x !== undefined && sane(x));
    if (!good.length || (good.length === 2 && Math.abs(good[0] / good[1] - 1) > 0.02)) continue;
    out.push({ end, filed, value: Math.min(...good) });
  }
  return out.sort((x, y) => (x.filed < y.filed ? -1 : x.filed > y.filed ? 1 : x.end < y.end ? -1 : 1));
}

/** The day the papers for a merger went out: the first proxy or tender offer for one, or the first 424B3 after a merger plan was filed. null when none. */
export function papers(filings) {
  let plan = false;
  for (const [form, filed] of filings) {
    if (MERGER_PLAN.test(form)) plan = true;
    if (PAPERS.test(form) || (plan && /^424B3/.test(form))) return filed;
  }
  return null;
}

/** The share's ticker: the one that began to trade between ten days before and 150 days after the prospectus, near the price of a new share. */
function shareOf(tickers, ipo) {
  const from = Date.parse(ipo) - 10 * DAY, to = Date.parse(ipo) + 150 * DAY, found = [];
  for (const t of tickers) {
    if (!/^[A-Z]{1,4}$/.test(t) || !fs.existsSync(`data/equity/spac/${t}.bin`)) continue;
    const a = floats(`data/equity/spac/${t}.bin`), first = [];
    for (let r = 0; r < a.length && first.length < 20; r += 6) if (a[r] >= from) first.push([a[r], a[r + 4]]);
    if (first.length === 20 && first[0][0] <= to && first.every(([, c]) => (c > 8.8 && c < 16) || (c > 18 && c < 26)) && !(a[0] < from - 90 * DAY)) found.push({ t, at: first[0][0], a });
  }
  return found.sort((x, y) => x.at - y.at || (x.t < y.t ? -1 : 1))[0] ?? null;
}

export class SpacPanel {
  constructor(days, list, bills) { this.sealedFrom = SEALED.stocks; this.days = days; this.list = list; this.bills = bills; this.byName = new Map(list.map(n => [n.sym, n])); }

  static load() {
    const days = usCalendar(), at = new Map(days.map((d, i) => [d.date, i])), D = days.length, names = JSON.parse(fs.readFileSync('data/sec/names.json', 'utf8')), list = [], used = new Set();
    for (const [cik, s] of Object.entries(JSON.parse(fs.readFileSync('data/sec/spacs.json', 'utf8')))) {
      const told = values(s.facts ?? {}), ipo = s.filings?.find(([form, filed]) => /^424B4/.test(form) && (!told.length || filed <= told[0].filed))?.[1];
      if (!told.length || !ipo) continue;
      const tickers = new Set([...(s.tickers ?? []), ...(names[cik] ?? []).flatMap(x => x[1])]);
      for (const t of [...tickers]) if (/^[A-Z]{3,4}U$/.test(t)) tickers.add(t.slice(0, -1));
      const x = shareOf(tickers, ipo);
      if (!x || used.has(x.t)) continue;
      used.add(x.t);
      const n = { sym: x.t, name: s.name, told, papers: papers(s.filings.filter(f => f[1] > ipo)), c: new Float64Array(D).fill(NaN), d: new Float64Array(D) };
      for (let r = 0; r < x.a.length; r += 6) { const i = at.get(day(x.a[r])); if (i !== undefined && x.a[r + 5] > 0) { n.c[i] = x.a[r + 4]; n.d[i] = x.a[r + 4] * x.a[r + 5]; } }
      list.push(n);
    }
    return new SpacPanel(days, list, macroRows('DTB3').sort((a, b) => a.known - b.known).map(r => ({ known: r.known, v: r.v })));
  }

  at(now) {
    if (!(now < this.sealedFrom)) throw new Error('asked for a moment inside the sealed period');
    let lo = 0, hi = this.days.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.days[mid].close <= now) lo = mid + 1; else hi = mid; }
    const known = lo, today = day(now - DAY / 2);          // filings count from the day after they were made
    return Object.freeze({ now, known, today, bill: rate(this.bills, now), list: this.list.map(n => ({ sym: n.sym, c: n.c.subarray(0, known), d: n.d.subarray(0, known), told: n.told.filter(x => x.filed < today), papers: n.papers !== null && n.papers < today })) });
  }

  withFutureChanged(cut, change) {
    const from = this.days.findIndex(d => d.close > cut), D = this.days.length, date = day(cut - DAY / 2);
    return new SpacPanel(this.days, this.list.map(n => {
      const c = n.c.slice(), d = n.d.slice();
      for (let i = from; i >= 0 && i < D; i++) { const r = change({ c: c[i], d: d[i] }); c[i] = r.c; d[i] = r.d; }
      return { ...n, c, d, told: n.told.map(x => (x.filed < date ? x : { ...x, value: x.value * change.factor() })), papers: n.papers !== null && n.papers < date ? n.papers : null };
    }), this.bills.map(b => (b.known <= cut ? b : { ...b, v: b.v * change.factor() })));
  }
}
/** The last bill rate known at a moment, as a yearly yield. */
export function rate(bills, now) {
  let v = 0;
  for (const b of bills) { if (b.known > now) break; v = b.v; }
  return (3.65 * v) / (360 - 0.91 * v);
}

const middle = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
const lastPrice = (c, i) => { while (i >= 0 && !(c[i] > 0)) i--; return i >= 0 ? c[i] : NaN; };

/** Every share whose trust is known and that still trades: { sym, below, dollars, papers }. below: how far under its cash it closed. */
export function shares(view) {
  const out = [], i = view.known - 1;
  for (const n of view.list) {
    const last = n.told.reduce((a, x) => (!a || x.end >= a.end ? x : a), null), days = last ? (Date.parse(view.today) - Date.parse(last.end)) / DAY : Infinity;
    if (days > RULE.old || i < 20) continue;
    const tail = n.d.subarray(i - 19, i + 1), traded = tail.reduce((k, x) => k + (x > 0 ? 1 : 0), 0);
    if (traded < 15) continue;
    out.push({ sym: n.sym, below: 1 - lastPrice(n.c, i) / (last.value * (1 + (RULE.taxed * view.bill * days) / 365)), dollars: middle(tail), papers: n.papers });
  }
  return out;
}

/** The book from the one before: names, the largest discounts first in the free places. */
export function choose(rows, held) {
  const keep = rows.filter(x => held.has(x.sym) && !x.papers && x.below > -RULE.above);
  const fresh = rows.filter(x => !held.has(x.sym) && !x.papers && x.below >= RULE.below && x.dollars >= RULE.dollars).sort((a, b) => b.below - a.below || (a.sym < b.sym ? -1 : 1));
  return [...keep, ...fresh.slice(0, Math.max(0, RULE.places - keep.length))].map(x => x.sym).sort();
}
