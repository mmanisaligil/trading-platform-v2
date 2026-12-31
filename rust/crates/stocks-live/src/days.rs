//! Turns 5-minute bars into the days the candidates read, after `src/stocks/days.js`.

use std::collections::BTreeMap;

use jsnum::{max, min, round};
use serde::Deserialize;
use us_session::Session;

use crate::{
    read::{ALPACA, Cell, Raw, Unreadable, date_parse, json},
    strategies::{ATR_DAYS, SLOT_MS, Stats},
};

const MAX_SLOTS: usize = 78;
const LONG_GAP_MS: f64 = 30.0 * 86_400_000.0;

/// `[time, open, high, low, close, volume]`, the time in milliseconds since 1970.
pub type Bar = [f64; 6];

/// Bars per ticker, page by page as Alpaca sends them.
#[derive(Debug, Default)]
pub struct Bars(BTreeMap<String, Vec<Bar>>);

#[derive(Deserialize)]
struct Page {
    bars: Option<BTreeMap<String, Vec<Row>>>,
    next_page_token: Option<String>,
}

#[derive(Deserialize)]
struct Row {
    t: Option<Raw>,
    #[serde(default)]
    o: Cell,
    #[serde(default)]
    h: Cell,
    #[serde(default)]
    l: Cell,
    #[serde(default)]
    c: Cell,
    #[serde(default)]
    v: Cell,
}

impl Bars {
    /// Adds a page and returns the mark of the next one, if there is one.
    pub fn add(&mut self, page: &str) -> Result<Option<String>, Unreadable> {
        let page: Page = json(page, ALPACA)?;
        for (ticker, rows) in page.bars.unwrap_or_default() {
            let time = |t: &Option<Raw>| match t {
                Some(Raw::Text(text)) => date_parse(text),
                _ => f64::NAN,
            };
            let bars = rows.iter().map(|r| [time(&r.t), r.o.0, r.h.0, r.l.0, r.c.0, r.v.0]);
            self.0.entry(ticker).or_default().extend(bars);
        }
        Ok(page.next_page_token.filter(|token| !token.is_empty()))
    }

    pub fn of(&self, ticker: &str) -> &[Bar] {
        self.0.get(ticker).map_or(&[], Vec::as_slice)
    }
}

/// A session in slots of five minutes. A slot without trades is NaN, and its volume 0.
#[derive(Clone, Debug)]
pub struct Day {
    pub date: String,
    pub open: i64,
    /// Slots of the whole session. The lists are shorter while it runs.
    pub n: usize,
    pub o: Vec<f64>,
    pub h: Vec<f64>,
    pub l: Vec<f64>,
    pub c: Vec<f64>,
    pub v: Vec<f64>,
    pub prev_close: f64,
    pub prev_high: f64,
    pub prev_low: f64,
    pub atr: f64,
    /// The mean volume from the open to the end of each slot, over the sessions before.
    pub vol_mean: [f64; MAX_SLOTS],
    pub stats: Stats,
}

struct RawDay {
    day: Day,
    hi: f64,
    lo: f64,
    last: f64,
}

/// One entry per session, none where the 14 sessions before it aren't all there. `bars` ascend.
pub fn build_days(bars: &[Bar], sessions: &[Session]) -> Vec<Option<Day>> {
    let start = (1..bars.len())
        .rfind(|&i| bars[i][0] - bars[i - 1][0] > LONG_GAP_MS)
        .unwrap_or(0);

    let mut raw: Vec<Option<RawDay>> = Vec::with_capacity(sessions.len());
    let mut r = start;
    for session in sessions {
        let (open, close) = (session.open as f64, session.close as f64);
        while r < bars.len() && bars[r][0] < open {
            r += 1;
        }
        let n = round((close - open) / SLOT_MS) as usize;
        let mut lists = [(); 4].map(|()| vec![f64::NAN; n]);
        let mut v = vec![0.0; n];
        let (mut hi, mut lo, mut last) = (f64::NEG_INFINITY, f64::INFINITY, f64::NAN);
        while r < bars.len() && bars[r][0] < close {
            let [t, prices @ .., volume] = bars[r];
            let slot = round((t - open) / SLOT_MS) as usize;
            // A bar in the last seconds would round to a slot after the day. JavaScript drops such a write and
            // reads nothing back, which makes the day's range NaN.
            if slot < n {
                for (list, price) in lists.iter_mut().zip(prices) {
                    list[slot] = price;
                }
                v[slot] = volume;
            }
            last = prices[3];
            hi = max(hi, lists[1].get(slot).copied().unwrap_or(f64::NAN));
            lo = min(lo, lists[2].get(slot).copied().unwrap_or(f64::NAN));
            r += 1;
        }
        let [o, h, l, c] = lists;
        raw.push(last.is_finite().then(|| RawDay {
            day: Day {
                date: session.date.clone(),
                open: session.open,
                n,
                o,
                h,
                l,
                c,
                v,
                prev_close: f64::NAN,
                prev_high: f64::NAN,
                prev_low: f64::NAN,
                atr: f64::NAN,
                vol_mean: [0.0; MAX_SLOTS],
                stats: Stats::default(),
            },
            hi,
            lo,
            last,
        }));
    }

    (0..raw.len())
        .map(|i| {
            let mut day = raw[i].as_ref().filter(|_| i > ATR_DAYS)?.day.clone();
            let mut range = 0.0;
            let mut count = [0.0; MAX_SLOTS];
            for j in i - ATR_DAYS..i {
                let (p, q) = (raw[j].as_ref()?, raw[j - 1].as_ref()?);
                range += max(p.hi, q.last) - min(p.lo, q.last);
                let mut sum = 0.0;
                for s in 0..p.day.n.min(MAX_SLOTS) {
                    sum += p.day.v[s];
                    day.vol_mean[s] += sum;
                    count[s] += 1.0;
                }
            }
            for (mean, count) in day.vol_mean.iter_mut().zip(count) {
                *mean /= count;
            }
            let before = raw[i - 1].as_ref()?;
            day.prev_close = before.last;
            day.prev_high = before.hi;
            day.prev_low = before.lo;
            day.atr = range / ATR_DAYS as f64;
            day.stats = Stats::of(&day.h, &day.l, &day.c, &day.v);
            Some(day)
        })
        .collect()
}

impl Day {
    /// The day as it stood at `now`. The bar still forming is never read.
    pub fn until(mut self, now: i64) -> Day {
        let done = (now - self.open).div_euclid(SLOT_MS as i64).max(0) as usize;
        for list in [&mut self.o, &mut self.h, &mut self.l, &mut self.c, &mut self.v] {
            list.truncate(done.min(self.n));
        }
        self.stats = Stats::of(&self.h, &self.l, &self.c, &self.v);
        self
    }
}
