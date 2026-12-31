// The US session as the stock hub displays it (pure): state, what the next
// boundary is, and how far. The phases come with the calendar (./answers.js,
// tradingDays), so every tick only looks one up and subtracts.

export const SESSION_TEXT = {
  RTH: 'MARKET OPEN', PRE: 'PRE-MARKET', POST: 'AFTER-HOURS', CLOSED: 'MARKET CLOSED',
};
export const SESSION_CLS = { RTH: 'dot-green', PRE: 'dot-cyan', POST: 'dot-cyan', CLOSED: 'dot-red' };

/** Fill every running countdown under root, so the text around it never repaints. */
export function tickCounts(root, sv) {
  root.querySelectorAll('[data-count]').forEach(n => { n.textContent = longCountdown(sv.inMs); });
}

/** Countdown that stays readable past a day: '1d 14:02:09' / '00:41:30'. */
export function longCountdown(ms) {
  if (!Number.isFinite(ms)) return '—';
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const hms = [h, m, sec].map(v => String(v).padStart(2, '0')).join(':');
  return d ? `${d}d ${hms}` : hms;
}

/** The phase a moment falls in, or null without a calendar. */
export const phaseAt = (phases, now) => phases?.findLast(p => p.from === null || p.from <= now) ?? null;

/**
 * sessionView(market, now) → { ready, state, text, cls, boundary: 'CLOSE'|'OPEN', inMs, earlyClose, error }
 * `market` is appState.market. During RTH the boundary is the close (intraday
 * positions must be flat by then); otherwise it is the next open.
 */
export function sessionView(market, now = Date.now()) {
  if (!market?.phases?.length) {
    return { ready: false, state: null, text: market?.status === 'error' ? 'CALENDAR UNAVAILABLE' : 'LOADING CALENDAR', cls: market?.status === 'error' ? 'dot-red' : 'dot-yellow', error: market?.error ?? null };
  }
  const s = phaseAt(market.phases, now);
  const toClose = s.state === 'RTH';
  const target = toClose ? s.nextClose : s.nextOpen;
  return {
    ready: true, state: s.state, text: SESSION_TEXT[s.state], cls: SESSION_CLS[s.state],
    boundary: toClose ? 'CLOSE' : 'OPEN', inMs: target != null ? target - now : null,
    earlyClose: !!(s.day?.earlyClose), day: s.day, error: null,
  };
}
