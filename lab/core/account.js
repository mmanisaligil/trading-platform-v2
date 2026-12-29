// ══════════════════════════════════════════════════════════════════
// LAB · ACCOUNT   (pure)
//
// One set of rules for what a small margin account can really do. Both engines
// use it, so a slot, a margin or a fee means the same thing in both markets.
//
// Four faults from v0.9 are ruled out here:
//   - a resting order holds its slot from placement until it fills and closes,
//     or is cancelled; nobody knows in advance that it won't fill (S1)
//   - a slot is free only once the exit is known, not at the start of that bar
//   - a position needs margin the account still has
//   - funding is charged once per settlement crossed (fundingPaid)
// ══════════════════════════════════════════════════════════════════

/**
 * runAccount(orders, rules) → { end, taken, unfilled, noSlot, noMargin, busy, maxDrawdown, trades, curve }
 *
 * order: { key, placed, released, filled, ret, notional?, rank? }
 *   placed    when the order was sent
 *   released  when its slot is known to be free: the exit, or the cancel if it never filled
 *   ret       net return on notional after all costs (ignored when !filled)
 *   rank      higher goes first when two orders arrive together
 * rules: { start, slots, notional, margin, onePerKey }
 */
export function runAccount(orders, { start, slots, notional, margin = 0, onePerKey = false }) {
  for (const o of orders) if (!(o.released >= o.placed)) throw new Error(`order ${o.key} is released before it is placed`);
  const queue = [...orders].sort((a, b) => a.placed - b.placed || (b.rank ?? 0) - (a.rank ?? 0));
  let open = [], equity = start, peak = start, maxDrawdown = 0;
  const out = { taken: 0, unfilled: 0, noSlot: 0, noMargin: 0, busy: 0 }, trades = [], curve = [];
  const settle = (until) => {
    for (const o of open.filter(o => o.released <= until).sort((a, b) => a.released - b.released)) {
      if (!o.filled) continue;
      equity += (o.notional ?? notional) * o.ret;
      peak = Math.max(peak, equity);
      maxDrawdown = Math.max(maxDrawdown, peak - equity);
      curve.push([o.released, equity]);
      trades.push(o);
    }
    open = open.filter(o => o.released > until);
  };
  for (const o of queue) {
    settle(o.placed);
    if (onePerKey && open.some(x => x.key === o.key)) { out.busy++; continue; }
    if (open.length >= slots) { out.noSlot++; continue; }
    if (equity < margin * (open.length + 1)) { out.noMargin++; continue; }
    open.push(o);
    if (o.filled) out.taken++; else out.unfilled++;
  }
  settle(Infinity);
  return { ...out, end: equity, maxDrawdown, trades, curve };
}

/** Funding paid by a position (long +1, short −1) over (from, to]. rows [{ t, rate }] ascending. */
export function fundingPaid(rows, side, from, to) {
  let sum = 0;
  for (const r of rows) if (r.t > from && r.t <= to) sum += side * r.rate;
  return sum;
}
