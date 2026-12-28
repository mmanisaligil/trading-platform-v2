// ══════════════════════════════════════════════════════════════════
// MARKETS · US EQUITY SESSION MODEL   (pure — browser and node)
//
// The trading day comes from Alpaca's calendar (/v2/calendar), never from
// hard-coded hours: it carries holidays and early closes (13:00 ET on the
// day after Thanksgiving, Christmas Eve), and US daylight-saving time moves
// the regular session between 13:30–20:00 and 14:30–21:00 UTC.
//
// Calendar times are New York wall-clock. The offset is taken per date from
// Intl (America/New_York) — DST switches at 02:00 on a Sunday, when no
// session is open, so one offset per trading date is exact.
//
// States: PRE (04:00–09:30 ET) · RTH (regular hours) · POST (to 20:00 ET,
// 17:00 on early-close days) · CLOSED (overnight, weekends, holidays).
// ══════════════════════════════════════════════════════════════════

const OFFSET_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'shortOffset' });

/** Minutes east of UTC for New York on a date ('YYYY-MM-DD'), e.g. -240 (EDT) or -300 (EST). */
export function nyOffsetMinutes(date) {
  const [y, m, d] = date.split('-').map(Number);
  const noon = Date.UTC(y, m - 1, d, 16);                // 12:00 EDT / 11:00 EST
  const tz = OFFSET_FMT.formatToParts(new Date(noon)).find(p => p.type === 'timeZoneName').value; // 'GMT-4'
  const mt = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(tz);
  if (!mt) return 0;
  return (mt[1] === '-' ? -1 : 1) * (Number(mt[2]) * 60 + Number(mt[3] ?? 0));
}

/** New York wall-clock ('YYYY-MM-DD', 'HH:MM' or 'HHMM') → UTC epoch ms. */
export function nyToUtcMs(date, hhmm) {
  const s = hhmm.replace(':', '');
  const [y, m, d] = date.split('-').map(Number);
  const local = Date.UTC(y, m - 1, d, Number(s.slice(0, 2)), Number(s.slice(2, 4)));
  return local - nyOffsetMinutes(date) * 60_000;
}

/**
 * normalizeCalendar(rows) → [{ date, preOpen, open, close, postClose, earlyClose }] ascending, UTC ms.
 * Input is Alpaca's calendar shape: { date, open:'09:30', close:'16:00', session_open:'0400', session_close:'2000' }.
 */
export function normalizeCalendar(rows) {
  return rows.map(r => ({
    date: r.date,
    preOpen: nyToUtcMs(r.date, r.session_open ?? '0400'),
    open: nyToUtcMs(r.date, r.open),
    close: nyToUtcMs(r.date, r.close),
    postClose: nyToUtcMs(r.date, r.session_close ?? '2000'),
    earlyClose: r.close !== '16:00',
  })).sort((a, b) => a.open - b.open);
}

/** Binary search: index of the last day whose preOpen ≤ ms, or -1. */
function dayIndexAt(days, ms) {
  let lo = 0, hi = days.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (days[mid].preOpen <= ms) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

/**
 * sessionAt(ms, days) → { state, day, nextOpen, nextClose }
 * `day` is the trading day the instant belongs to (null when CLOSED);
 * nextOpen / nextClose are the next regular-session boundaries after `ms`.
 */
export function sessionAt(ms, days) {
  const i = dayIndexAt(days, ms);
  const d = i >= 0 ? days[i] : null;
  let state = 'CLOSED';
  if (d && ms < d.postClose) state = ms < d.open ? 'PRE' : ms < d.close ? 'RTH' : 'POST';
  const next = days.find(x => x.open > ms) ?? null;
  const nextClose = state === 'RTH' ? d.close : (next?.close ?? null);
  return { state, day: state === 'CLOSED' ? null : d, nextOpen: next?.open ?? null, nextClose };
}

/** The trading day (or null) whose regular session contains `ms`. */
export function rthDayAt(ms, days) {
  const i = dayIndexAt(days, ms);
  const d = i >= 0 ? days[i] : null;
  return d && ms >= d.open && ms < d.close ? d : null;
}
