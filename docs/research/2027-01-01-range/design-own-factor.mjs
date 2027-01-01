// The first idea for PLAN-CALM-COINS.md, a factor for each coin, dropped there. On 2020 to 2023 only (years already seen). Opens nothing newer; proves nothing.
//   node docs/research/2027-01-01-range/design-own-factor.mjs     from the repository's folder
import { HOUR } from '../../../lab/crypto/panel.js';
import { load, prepareAll, momentRows, quantile, hourOf, byDay, average, LEVEL, SHUT } from './range.mjs';

const SPAN = 24, panel = load(), pc = (x) => (100 * x).toFixed(1), YEARS = [2021, 2022, 2023], HEADS = ['BTCUSDT', 'ETHUSDT'];
const yearOf = (H) => new Date(Date.UTC(2019, 8, 1) + H * HOUR).getUTCFullYear(), mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
function rowsFrom(start, coins = panel.coins) {
  const ready = prepareAll({ coins: coins.map(c => ({ ...c, first: c.first - start })) }), out = [];
  for (let H = Math.ceil((hourOf(Date.UTC(2020, 0, 1)) - start) / SPAN) * SPAN; H + start + SPAN <= hourOf(SHUT); H += SPAN) {
    const rows = momentRows(ready, H, SPAN).filter(r => r.later.path >= 0);
    for (const r of rows) out.push({ sym: r.sym, H, year: yearOf(H + start), x: r.later.path / r.sigma, rel: r.sigma / r.month, w: 1 / rows.length });
  }
  return out;
}
const rows = rowsFrom(0), pinball = (y, q) => (y > q ? LEVEL * (y - q) : (1 - LEVEL) * (q - y));

/** One factor for all coins; each coin's own past only; or both, where the shared past weighs as much as 365 days of the coin's own. */
function factors(year) {
  const old = rows.filter(r => r.year < year), all = quantile(old.map(r => r.x), LEVEL, old.map(r => r.w)), total = old.reduce((s, r) => s + r.w, 0), own = Map.groupBy(old, r => r.sym);
  const mix = (sym, prior) => { const a = own.get(sym) ?? []; return quantile([...a.map(r => r.x), ...old.map(r => r.x)], LEVEL, [...a.map(() => 1), ...old.map(r => r.w * prior / total)]); };
  return { shared: () => all, own: (s) => ((own.get(s)?.length ?? 0) >= 180 ? quantile(own.get(s).map(r => r.x), LEVEL) : all), mixed: (s) => mix(s, 365) };
}
const scored = [];
for (const y of YEARS) {
  const f = factors(y), memo = new Map();
  for (const r of rows.filter(q => q.year === y)) {
    if (!memo.has(r.sym)) memo.set(r.sym, { shared: f.shared(r.sym), own: f.own(r.sym), mixed: f.mixed(r.sym) });
    scored.push({ ...r, k: memo.get(r.sym) });
  }
  console.log(y, HEADS.map(s => `${s.slice(0, 3)} ${Object.entries(memo.get(s)).map(([n, k]) => `${n} ${k.toFixed(3)}`).join(' ')}`).join(' | '));
}
const of = (s) => scored.filter(r => r.sym === s), held = (a, m, wider = 1) => average(byDay(a, r => (r.x <= r.k[m] * wider ? 1 : 0)));
const loss = (m) => average(byDay(scored, r => pinball(r.x, r.k[m]) * r.rel)), base = loss('shared');
for (const m of ['shared', 'own', 'mixed']) {
  const coins = [...Map.groupBy(scored, r => r.sym)].filter(([, a]) => a.length >= 180).map(([, a]) => a.filter(r => r.x <= r.k[m]).length / a.length);
  console.log(m.padEnd(7), `all ${pc(held(scored, m))}  BTC ${pc(held(of(HEADS[0]), m))}  ETH ${pc(held(of(HEADS[1]), m))}  average distance of a coin from 80%: ${pc(mean(coins.map(x => Math.abs(x - 0.8))))}  loss against shared ${pc(loss(m) / base - 1)}%`);
}

// Is narrowness a lasting trait? A coin's miss in one year against its miss in the next, all under the shared factor.
const miss = (sym, y) => { const a = scored.filter(r => r.sym === sym && r.year === y); return a.length >= 180 ? mean(a.map(r => (r.x <= r.k.shared ? 1 : 0))) - held(scored.filter(r => r.year === y), 'shared') : null; };
const pairs = [];
for (const sym of new Set(scored.map(r => r.sym))) for (const y of [2021, 2022]) { const a = miss(sym, y), b = miss(sym, y + 1); if (a !== null && b !== null) pairs.push([a, b]); }
const mid = [0, 1].map(i => mean(pairs.map(p => p[i]))), cov = (i, j) => mean(pairs.map(p => (p[i] - mid[i]) * (p[j] - mid[j])));
console.log(`lasting? ${pairs.length} pairs of years, correlation ${(cov(0, 1) / Math.sqrt(cov(0, 0) * cov(1, 1))).toFixed(2)};`, HEADS.map(s => `${s.slice(0, 3)} against all coins ${YEARS.map(y => pc(miss(s, y))).join('/')}`).join('  '));
for (const wider of [1.03, 1.06, 1.1]) console.log(`${pc(wider - 1)}% wider: BTC ${pc(held(of(HEADS[0]), 'shared', wider))}  ETH ${pc(held(of(HEADS[1]), 'shared', wider))}`);

// How exact is the share after N days? From its scatter over stretches of that length, each coin with the width that holds 80% over the three years.
const series = {};
for (const sym of HEADS) {
  const right = quantile(of(sym).map(r => r.x), LEVEL), days = new Map();
  for (const start of [0, 4, 8, 12, 16, 20]) for (const r of rowsFrom(start, [panel.byName.get(sym)])) if (r.year >= 2021) { if (!days.has(r.H)) days.set(r.H, []); days.get(r.H).push(r.x <= right ? 1 : 0); }
  series[sym] = [...days].sort((a, b) => a[0] - b[0]).map(([, a]) => a).filter(a => a.length === 6);
}
const scatter = (s, n) => { const a = []; for (let i = 0; i + n <= s.length; i += n) a.push(mean(s.slice(i, i + n))); const m = mean(s); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
const [btc, eth] = HEADS.map(s => series[s]), six = (s) => s.map(mean), one = (s) => s.map(a => a[0]), both = btc.map((a, i) => (mean(a) + mean(eth[i])) / 2);
for (const n of [30, 60, 120]) console.log(`${n} days, points: BTC one start a day ${pc(scatter(one(btc), n))}, six ${pc(scatter(six(btc), n))}; ETH ${pc(scatter(one(eth), n))}, ${pc(scatter(six(eth), n))}; both coins, six starts ${pc(scatter(both, n))}`);
