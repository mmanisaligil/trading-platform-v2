// What the recorder is doing, told from its own status file (data/recorded/status.json). The recorder writes it every
// five seconds. The three limits are the recorder's (rust/crates/recorder: status.rs, pace.rs); test/research.test.js
// compares them.

import { utc } from '../lib/format.js';

export const SILENT_MS = 60_000;             // longer without a word: it ended without a goodbye, or it hangs
export const LATE_MS = 5_000;                // a feed this far behind
export const KEEP_FREE = 50e9;               // it stops by itself below this much free disk
const LOW_FREE = KEEP_FREE + 30e9;           // about a month before that, at 1 GB a day

export const feedName = (feed) => {
  if (feed === 'liquidations') return 'Liquidations';
  if (feed === 'iex') return 'US stock prices (IEX)';
  const book = /^book(\d+)$/.exec(feed);
  return book ? `Order books, group ${book[1]}` : feed;
};

export function length(ms) {
  if (!Number.isFinite(ms)) return '—';
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)} s`;
  if (ms < 120_000) return `${Math.floor(ms / 1000)} s`;
  if (ms < 7_200_000) return `${Math.floor(ms / 60_000)} min`;
  if (ms < 172_800_000) return `${(ms / 3_600_000).toFixed(1)} h`;
  return `${Math.floor(ms / 86_400_000)} days`;
}

export const gigabytes = (b) => (Number.isFinite(b) ? `${(b / 1e9).toFixed(b < 10e9 ? 2 : 0)} GB` : '—');

/** state: 'watching', the reason of a planned rest as text, or { gap_since, why, last_trouble }. */
function feedView(f) {
  const gap = f.state !== null && typeof f.state === 'object' ? f.state : null;
  const last = f.last_gap && { from: f.last_gap.from, length: length(f.last_gap.to - f.last_gap.from), why: f.last_gap.why };
  const base = { feed: f.feed, name: feedName(f.feed), messages: f.messages, last: f.last_message, lastGap: last || null, thrifty: f.thrifty === true };
  if (gap) return { ...base, state: 'gap', word: 'Not recording', note: `since ${utc(gap.gap_since)} UTC: ${gap.last_trouble ?? gap.why}` };
  if (f.state !== 'watching') return { ...base, state: 'rest', word: 'Resting', note: String(f.state ?? 'no reason given') };
  if (f.late > LATE_MS) return { ...base, state: 'late', word: 'Late', note: `${length(f.late)} behind` };
  return { ...base, state: 'ok', word: 'Recording', note: '' };
}

/** { data, error } from the last question, as the screen shows it at `now`. */
export function recorderView({ data, error }, now) {
  if (!data && !error) return { kind: 'loading', head: 'READING THE RECORDER STATUS', detail: '', live: false, feeds: null };
  if (!Array.isArray(data?.feeds) || !Number.isFinite(data.now)) {
    return { kind: 'error', head: 'RECORDER STATUS UNKNOWN', detail: error ?? 'the status file has another form than expected', live: false, feeds: null };
  }
  const feeds = data.feeds.map(feedView);
  const seen = `${utc(data.now)} UTC`;
  const view = {
    feeds, seen: data.now, since: data.since, ran: length(data.now - data.since), bytes: data.bytes_today, free: data.free,
    contracts: data.contracts?.length ?? null, thinned: data.thinned === true, live: false, lowDisk: data.free < LOW_FREE,
    good: feeds.filter(f => f.state === 'ok' || f.state === 'rest').length,
  };
  if (data.stopped) return { ...view, kind: 'error', head: 'NOT RECORDING', detail: `Stopped ${seen}: ${data.stopped}` };
  if (now - data.now > SILENT_MS) return { ...view, kind: 'error', head: 'NOT RECORDING', detail: `No sign of life since ${seen}` };
  const live = { ...view, live: true };
  const gaps = feeds.filter(f => f.state === 'gap'), late = feeds.filter(f => f.state === 'late');
  const names = (list) => list.map(f => f.name).join('; ');
  if (gaps.length === feeds.length) return { ...live, kind: 'error', head: 'NOTHING IS RECORDED', detail: gaps[0]?.note ?? 'no feeds' };
  if (gaps.length) return { ...live, kind: 'stale', head: 'RECORDING WITH A GAP', detail: names(gaps) };
  if (late.length) return { ...live, kind: 'stale', head: 'RECORDING, BUT LATE', detail: names(late) };
  if (view.lowDisk) return { ...live, kind: 'stale', head: 'RECORDING, DISK NEARLY FULL', detail: `${gigabytes(data.free)} free, it stops below ${gigabytes(KEEP_FREE)}` };
  return { ...live, kind: 'ok', head: 'RECORDING', detail: '' };
}
