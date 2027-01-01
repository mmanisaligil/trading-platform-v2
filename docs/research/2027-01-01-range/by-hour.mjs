// Added after the result, without a rule: does the 4-hour range hold at every starting time? Changes nothing in range.mjs.
import { load, prepareAll, table, score, byDay, average, interval, SHUT } from './range.mjs';

const { rows } = score(table(prepareAll(load()), 4, Date.UTC(2020, 0, 1), SHUT), 4, [2021, 2022, 2023]), pc = (x) => (100 * x).toFixed(1);
for (let h = 0; h < 24; h += 4) {
  const at = rows.filter(r => r.H % 24 === h), share = (a, kind) => average(byDay(a, r => (r.later[kind] <= r.range[kind].plain ? 1 : 0)));
  const e = interval(byDay(at, r => (r.later.path <= r.range.path.plain ? 1 : 0)));
  console.log(`${String(h).padStart(2, '0')}:00 UTC  whole way ${pc(share(at, 'path'))} [${pc(e.low)}, ${pc(e.high)}]  by year ${[2021, 2022, 2023].map(y => pc(share(at.filter(r => r.year === y), 'path'))).join('/')}  BTC ${pc(share(at.filter(r => r.sym === 'BTCUSDT'), 'path'))}  ETH ${pc(share(at.filter(r => r.sym === 'ETHUSDT'), 'path'))}  at the end ${pc(share(at, 'end'))}`);
}
