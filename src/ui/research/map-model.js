// The map's 88 questions as the Research screen shows them. The verdicts come from the map's own program
// (map/results.json, written by rust/crates/map-core/examples/screen.rs). Nothing here judges.

export const FAMILIES = {
  money: { name: 'Money', about: 'gain over an hour or more' },
  timing: { name: 'Timing', about: 'gain over a quarter of an hour or less' },
  risk: { name: 'Risk', about: 'volatility, spread between coins, chances' },
};

/** The columns of the summary. Together they cover every standing. */
export const GROUPS = {
  real: { name: 'Real', has: ['real'] },
  promising: { name: 'Promising', has: ['promising'] },
  not: { name: 'Not a finding', has: ['not'] },
  unanswered: { name: 'No answer', has: ['none', 'void', 'open'] },
};
const USES = { trade: 'a trade of its own', input: 'an input to a forecast', timing: 'timing an order', size: 'position size' };

export function isMap(data) { return Array.isArray(data?.questions) && data.questions.length > 0; }

export const pick = (questions, { family, group }) =>
  questions.filter(q => (family === 'all' || q.family === family) && (group === 'all' || GROUPS[group].has.includes(q.standing)));

/** One row a family, and all of them together. A count is the number of rows its button opens. */
export function summary(questions) {
  return ['all', ...Object.keys(FAMILIES)].map(family => ({
    family,
    counts: Object.fromEntries(['all', ...Object.keys(GROUPS)].map(group => [group, pick(questions, { family, group }).length])),
  }));
}

/** The map in one sentence. */
export function mapSentence(questions) {
  const real = questions.filter(q => q.standing === 'real'), trades = real.filter(q => q.use === 'trade');
  const asked = `${questions.length} questions`;
  if (trades.length) return `Map: ${trades.length} of ${asked} may be a trade of its own`;
  if (!real.length) return `Map: nothing real in ${asked}`;
  const timing = real.every(q => q.use === 'timing') ? ', all only for timing an order' : '';
  return `Map: no trade found in ${asked}. ${real.length} small real effects${timing}`;
}

/** As short as its size allows, with a true minus sign. */
export function num(x) {
  if (!Number.isFinite(x)) return '—';
  const a = Math.abs(x), two = Number(a.toPrecision(2));
  const places = a === 0 ? 0 : two < 0.1 ? 1 - Math.floor(Math.log10(two)) : a < 10 ? 2 : a < 100 ? 1 : 0;
  const s = a.toFixed(places);
  return x < 0 ? `−${s}` : s;
}
const share = (p) => (p >= 0.1 ? `${(p * 100).toFixed(0)}%` : `${num(p * 100)}%`);

export function rowView(q) {
  const answered = Number.isFinite(q.mean);
  const words = {
    real: () => `Real. Only useful for ${USES[q.use] ?? 'something not named'}.`,
    promising: () => 'Promising. It needs more months before every check is possible.',
    not: () => `Not met: ${(q.failed ?? []).map(f => f[0].toLowerCase() + f.slice(1)).join('; ') || 'no reason given'}.${q.too_imprecise ? ' Too imprecise to rule out a tradable effect.' : ''}`,
    none: () => `Can't be answered: ${q.why}`,
    void: () => `Void: ${q.why}`,
    open: () => 'Not asked yet.',
  }[q.standing];
  const unit = q.measure === 'bp' ? 'bp' : q.measure;
  return {
    id: q.id, asks: q.asks, span: q.span, standing: q.standing,
    family: FAMILIES[q.family]?.name ?? q.family,
    gain: answered ? `${q.mean > 0 ? '+' : ''}${num(q.mean)}` : '—',
    error: answered ? `± ${num(q.error)} ${unit}` : '',
    cost: Number.isFinite(q.cost) ? `${num(q.cost)} bp` : '—',
    p: answered ? share(q.p) : '—',
    quarters: answered ? `${q.quarters[0]} of ${q.quarters[1]}` : '—',
    lastYear: Number.isFinite(q.last_year_kept) ? `${(q.last_year_kept * 100).toFixed(0)}%`.replace('-', '−') : '—',
    result: words ? words() : `Unknown standing: ${q.standing}`,
  };
}
