// Before the one look: counts, names and last bars of 2024 to August 2026. No move and no range is worked out.
import { HOUR } from '../../../lab/crypto/panel.js';
import { load, hourOf, AGE } from './range.mjs';
const { coins } = load(), a = hourOf(Date.UTC(2024, 0, 1)), z = hourOf(Date.UTC(2026, 8, 1)), day = (H) => new Date(Date.UTC(2019, 8, 1) + H * HOUR).toISOString().slice(0, 10);
const times = new Map(), few = []; let days = 0, holes = 0, hours = 0;
for (let H = a; H + 24 <= z; H += 24) {
  days++;
  const live = coins.filter(c => { const i = H - c.first; return i >= AGE && i < c.n && c.c[i - 1] > 0; }).map(c => { const i = H - c.first; return [c, c.total.qv[i] - c.total.qv[i - 720]]; }).sort((x, y) => y[1] - x[1]).slice(0, 50);
  if (live.length < 50) few.push(day(H));
  for (const [c] of live) { times.set(c.sym, (times.get(c.sym) ?? 0) + 1); const i = H - c.first; for (let k = i; k < i + 24; k++) { hours++; if (!(k < c.n && c.c[k] > 0)) holes++; } }
}
console.log(`${days} days, ${few.length} with fewer than 50 coins, ${times.size} coins, ${holes} of ${hours} hours without a price`);
console.log([...times].sort((x, y) => y[1] - x[1]).map(([s, n]) => `${s.replace('USDT', '')} ${n}`).join(', '));
console.log('stopped before the end:', coins.filter(c => times.has(c.sym) && c.first + c.n < z).map(c => `${c.sym} ${day(c.first + c.n - 1)}`).join(', '));
