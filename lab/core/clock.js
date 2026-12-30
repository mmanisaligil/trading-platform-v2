// ══════════════════════════════════════════════════════════════════
// LAB · CLOCK   (pure)
//
// Every value is stored with the moment it became known. A theory gets a view
// at a moment and can only read what was known by then. There is no method that
// returns a later value, so a look-ahead fault needs a wrong `known` time, and
// that is checked in one place: the loaders.
//
// A price bar is known when it closes. A release date is known when it was
// announced, which is earlier than the release itself (`at` holds that).
// ══════════════════════════════════════════════════════════════════

export class World {
  #series = new Map();

  /** sealedFrom: rows known at or after this moment are dropped on entry. Required. */
  constructor({ sealedFrom }) {
    if (!Number.isFinite(sealedFrom)) throw new Error('a World needs sealedFrom (ms)');
    this.sealedFrom = sealedFrom;
  }

  /** add(name, rows): rows [{ known, … }] in any order. Equal `known` keeps the given order. */
  add(name, rows) {
    if (this.#series.has(name)) throw new Error(`series "${name}" already exists`);
    for (const r of rows) if (!Number.isFinite(r.known)) throw new Error(`"${name}" has a row without a known time`);
    const kept = rows.filter(r => r.known < this.sealedFrom).sort((a, b) => a.known - b.known);
    this.#series.set(name, { rows: kept.map(Object.freeze), known: Float64Array.from(kept, r => r.known) });
    return this;
  }

  get names() { return [...this.#series.keys()]; }

  /** The world as it stood at `now`. */
  at(now) {
    if (!(now < this.sealedFrom)) throw new Error('asked for a moment inside the sealed period');
    const get = (name) => {
      const s = this.#series.get(name);
      if (!s) throw new Error(`no series "${name}"`);
      return s;
    };
    const upto = (s) => {                                  // how many rows were known by `now`
      let lo = 0, hi = s.known.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (s.known[mid] <= now) lo = mid + 1; else hi = mid; }
      return lo;
    };
    return Object.freeze({
      now,
      has: (name) => this.#series.has(name),
      count: (name) => upto(get(name)),
      last: (name) => { const s = get(name); return s.rows[upto(s) - 1] ?? null; },
      /** The last n known rows, oldest first. Fewer when fewer were known. */
      tail: (name, n) => { const s = get(name), end = upto(s); return s.rows.slice(Math.max(0, end - n), end); },
      /** Rows known in (now − ms, now]. */
      since: (name, ms) => {
        const s = get(name), end = upto(s);
        let i = end;
        while (i > 0 && s.known[i - 1] > now - ms) i--;
        return s.rows.slice(i, end);
      },
    });
  }

  /** A copy in which every row known after `cut` is passed through `change`. For the change-the-future check. */
  withFutureChanged(cut, change) {
    const w = new World({ sealedFrom: this.sealedFrom });
    for (const [name, s] of this.#series) w.add(name, s.rows.map(r => (r.known > cut ? { ...change(r, name), known: r.known } : r)));
    return w;
  }

  /**
   * A copy whose calendar after `cut` is different, as if markets had closed without notice.
   *   'removed'  the first day after the cut is missing in every series, and so is about one later day in ten
   *   'moved'    everything after the cut comes a day later
   * Values stay as they are. For the same check: nobody can know such days in advance.
   */
  withFutureDates(cut, how, rand) {
    const w = new World({ sealedFrom: this.sealedFrom }), day = (r) => Math.floor(r.known / DAY), gone = new Map();
    let first = Infinity;
    for (const s of this.#series.values()) { const r = s.rows.find(x => x.known > cut); if (r) first = Math.min(first, day(r)); }
    const missing = (d) => { if (!gone.has(d)) gone.set(d, d === first || rand() < 0.1); return gone.get(d); };
    for (const [name, s] of this.#series) {
      w.add(name, s.rows.flatMap(r => (r.known <= cut ? [r] : how === 'moved' ? [aDayLater(r)] : missing(day(r)) ? [] : [r])));
    }
    return w;
  }
}

const DAY = 864e5;
function aDayLater(row) {
  const r = { ...row, known: row.known + DAY };
  for (const k of ['at', 't']) if (Number.isFinite(r[k])) r[k] += DAY;
  if (/^\d{4}-\d\d-\d\d$/.test(r.date)) r.date = new Date(Date.parse(r.date) + DAY).toISOString().slice(0, 10);
  return r;
}

/** Multiply every number in a row (except its times) by a random factor: a different future. */
export const scramble = (rand) => {
  const factor = () => 0.5 + rand();
  const change = (row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'number' && k !== 'known' && k !== 'at' && k !== 't' ? v * factor() : v]));
  return Object.assign(change, { factor });                // panels with typed arrays use the factor directly
};

/**
 * futureLeaks({ world, make, plan, times, cuts, rand }) → the decisions that changed although only the future did:
 * [{ cut, t, how }]. An empty list is a pass. The future is changed in its values and, where the world can do it, in its dates.
 * make(world) returns decide(view), so a rule that keeps a cache or fits a model builds it anew from each world.
 * decide returns anything JSON can hold. A bet that ends on a planned day has to name that day, or the plan can't be checked.
 * plan(world) returns every decision moment. Up to the cut they must stay the same: a rule that counts back from the last day
 * of a month over finished prices knows of closures before they happen (this fault was in T27).
 */
export function futureLeaks({ world, make, plan, times, cuts, rand }) {
  const decide = make(world), base = times.map(t => JSON.stringify(decide(world.at(t)) ?? null)), leaks = [], moments = plan?.(world);
  const futures = ['values', ...(world.withFutureDates ? ['removed', 'moved'] : [])];
  for (const cut of cuts) for (const how of futures) {
    const other = how === 'values' ? world.withFutureChanged(cut, scramble(rand)) : world.withFutureDates(cut, how, rand), again = make(other);
    times.forEach((t, i) => {
      if (t <= cut && JSON.stringify(again(other.at(t)) ?? null) !== base[i]) leaks.push({ cut, t, how });
    });
    if (!moments) continue;
    const before = new Set(moments.filter(t => t <= cut)), after = new Set(plan(other).filter(t => t <= cut));
    for (const t of new Set([...before, ...after])) if (before.has(t) !== after.has(t)) leaks.push({ cut, t, how: `moment ${how}` });
  }
  return leaks;
}
