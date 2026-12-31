// How the order ticket writes its numbers. The words of a plan (./in-js.js) and the screen use the same forms.

export const usd = (v) => (Number.isFinite(v) ? `${v < 0 ? '−' : v > 0 ? '+' : ''}$${Math.abs(v).toFixed(2)}` : '—');
export const signedNum = (v, d = 2) => `${v < 0 ? '−' : v > 0 ? '+' : ''}${Math.abs(v).toFixed(d)}`;
export const hhmm = (ms) => new Date(ms).toISOString().slice(11, 16);
/** Decimals the step really has: 0.01 → 2, 0.25 → 2. */
export const decimals = (step) => { let d = 0; while (d < 10 && Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) > 1e-9) d++; return d; };
