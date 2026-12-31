//! US stocks from 2016 to 2021 as the questions about results ([`crate::results`]) and about weak members ([`crate::breadth`])
//! need them. Read once, then changed in memory: [`Market::after`] is the only place through which a price or a filing reaches a
//! study, so the leak check changes the raw numbers and nothing that was worked out from them.

use std::{
    borrow::Cow,
    collections::{BTreeSet, HashMap},
};

use lab_core::day::{DAY, Day, HOUR};
use macro_data::calendar;
use map_core::{Future, sees, years};
use rayon::prelude::*;
use store::{Bar, Data, Stocks};
use us_session::Session;

use crate::owners::{Owners, plain};

pub const MINUTE: i64 = 60_000;
const BAR: i64 = 5 * MINUTE;
/// The decision comes this long after the opening.
pub const HALF_HOUR: i64 = 30 * MINUTE;
/// The eleven funds that hold the sectors of the S&P 500. XLC began in June 2018.
pub const SECTORS: [&str; 11] = [
    "XLB", "XLC", "XLE", "XLF", "XLI", "XLK", "XLP", "XLRE", "XLU", "XLV", "XLY",
];

/// Everything by session. Not a number where nothing is known.
#[derive(Clone, Debug, Default)]
pub struct Market {
    pub sessions: Vec<Session>,
    pub stocks: Vec<Stock>,
    /// The busiest stocks of each session, busiest first, known the evening before. Empty before April 2016.
    pub lists: Vec<Vec<Listed>>,
    /// Closing prices of the sector funds, adjusted for splits and dividends.
    pub sectors: Vec<Vec<f64>>,
    pub index: Index,
    pub filings: Vec<Filing>,
}

/// Daily prices, adjusted for splits and dividends, except `traded`.
#[derive(Clone, Debug, Default)]
pub struct Stock {
    pub sym: String,
    pub high: Vec<f64>,
    pub low: Vec<f64>,
    pub close: Vec<f64>,
    /// The closing price adjusted for splits only, as the first half hour is.
    pub traded: Vec<f64>,
    pub dollars: Vec<f64>,
}

/// One stock in the morning of one session, adjusted for splits only.
#[derive(Clone, Copy, Debug)]
pub struct Listed {
    pub stock: u32,
    /// The company's number at the SEC, 0 when none is known.
    pub company: u32,
    /// Another company that used the ticker lately, 0 for none.
    pub also: u32,
    /// The first price of regular hours, if it came within five minutes.
    pub first: f64,
    /// The last price before ten o'clock (30 minutes after the opening), if there was one in the last five minutes.
    pub ten: f64,
    /// The first price after it, at most ten minutes later.
    pub entry: f64,
    /// When the five minutes began in which that price came.
    pub entered: i64,
}

/// SPY, for the S&P 500.
#[derive(Clone, Debug, Default)]
pub struct Index {
    /// Adjusted for splits and dividends.
    pub open: Vec<f64>,
    pub close: Vec<f64>,
    /// The closing price as it was traded.
    pub traded: Vec<f64>,
    /// Bars of regular hours as (start, open, close), as traded.
    pub bars: Vec<Vec<(i64, f64, f64)>>,
    /// The first price from the close on, as (start of its five minutes, price).
    pub after: Vec<(i64, f64)>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Filing {
    pub company: u32,
    /// When the SEC accepted it.
    pub accepted: i64,
}

impl Market {
    pub fn load(data: &Data) -> Result<Market, String> {
        let (from, to) = years(map_core::Market::Stocks);
        let files = data.open_stocks();
        let sessions: Vec<Session> = (calendar(&files)?.into_iter())
            .filter(|s| from <= s.open && s.close < to)
            .collect();
        let dates: Vec<Day> = sessions.iter().map(|s| s.date.parse()).collect::<Result<_, _>>()?;
        let place: HashMap<Day, usize> = dates.iter().enumerate().map(|(i, &d)| (d, i)).collect();
        let owners = Owners::new(data.tickers_on_forms()?, dates[0].year());

        let mornings: Vec<_> = (dates.par_iter())
            .map(|&day| data.morning(day))
            .collect::<Result<_, String>>()?;
        let mut names: Vec<String> = mornings.iter().flatten().flat_map(|m| m.syms.clone()).collect();
        names.sort();
        names.dedup();
        let number: HashMap<&str, u32> = (names.iter().zip(0..)).map(|(name, i)| (name.as_str(), i)).collect();
        let moves = Moves::load(&files, &owners, &names, &place)?;
        let same = |a: &str, b: &str, day: Day| moves.same(a, b, place[&day]);
        let lists = (mornings.par_iter().enumerate())
            .map(|(i, morning)| {
                let Some(morning) = morning else { return Vec::new() };
                (morning.syms.iter().zip(&morning.bars))
                    .map(|(sym, bars)| {
                        let owner = owners.of(sym, dates[i], &same);
                        listed(
                            number[sym.as_str()],
                            (owner.company, owner.also),
                            bars,
                            sessions[i].open,
                        )
                    })
                    .collect()
            })
            .collect();

        let by_session = |rows: Vec<(i64, f64)>| by_session(rows, &place);
        let bars = |sym: &str| -> Result<Vec<Bar>, String> {
            files.daily(sym)?.ok_or_else(|| format!("{sym} has no daily bars"))
        };
        let of = |bars: &[Bar], f: fn(&Bar) -> f64| by_session(bars.iter().map(|b| (b.t, f(b))).collect());
        // Dollars are the closing price, adjusted for splits only, times the volume.
        let traded = |sym: &str, bars: &[Bar]| -> Result<(Vec<f64>, Vec<f64>), String> {
            let dollars = by_session(
                files
                    .dollars(sym)?
                    .ok_or_else(|| format!("{sym} has no dollar volume"))?,
            );
            let volume = of(bars, |b| b.v);
            let price = |(d, v): (&f64, &f64)| if *v > 0.0 { d / v } else { f64::NAN };
            Ok((dollars.iter().zip(&volume).map(price).collect(), dollars))
        };
        let stocks = (names.par_iter())
            .map(|sym| {
                let bars = bars(sym)?;
                let (traded, dollars) = traded(sym, &bars)?;
                Ok(Stock {
                    sym: sym.clone(),
                    high: of(&bars, |b| b.h),
                    low: of(&bars, |b| b.l),
                    close: of(&bars, |b| b.c),
                    traded,
                    dollars,
                })
            })
            .collect::<Result<_, String>>()?;
        let sectors = (SECTORS.iter())
            .map(|sym| Ok(of(&bars(sym)?, |b| b.c)))
            .collect::<Result<_, String>>()?;
        let spy = bars("SPY")?;
        let all_hours = data.all_hours("SPY")?.ok_or("SPY has no bars of all hours")?;
        let index = Index {
            open: of(&spy, |b| b.o),
            close: of(&spy, |b| b.c),
            traded: traded("SPY", &spy)?.0,
            bars: (sessions.iter())
                .map(|s| {
                    (between(&all_hours, s.open, s.close).iter())
                        .map(|b| (b.t, b.o, b.c))
                        .collect()
                })
                .collect(),
            after: (sessions.iter())
                .map(|s| {
                    let next = between(&all_hours, s.close, s.close + HALF_HOUR).first();
                    next.map_or((s.close, f64::NAN), |b| (b.t, b.o))
                })
                .collect(),
        };
        let filings = (data.results()?.into_iter())
            .flat_map(|(company, times)| times.into_iter().map(move |accepted| Filing { company, accepted }))
            .filter(|f| f.accepted < to)
            .collect();
        Ok(Market {
            sessions,
            stocks,
            lists,
            sectors,
            index,
            filings,
        })
    }

    /// The market as it is in this future: every number that became known after the cut is another one or isn't there. Without a
    /// future it is the real one.
    pub fn after(&self, future: Option<&Future>) -> Cow<'_, Market> {
        let Some(future) = future else {
            return Cow::Borrowed(self);
        };
        let value = |known: i64, which: u64, x: f64| {
            if x.is_nan() {
                x
            } else {
                sees(Some(future), known, which, x).unwrap_or(f64::NAN)
            }
        };
        let mut all = self.clone();
        let sessions = &self.sessions;
        let daily = |x: &mut Vec<f64>, which: u64| {
            for (x, s) in x.iter_mut().zip(sessions) {
                *x = value(s.close, which, *x);
            }
        };
        all.stocks.par_iter_mut().enumerate().for_each(|(i, s)| {
            let columns = [&mut s.high, &mut s.low, &mut s.close, &mut s.traded, &mut s.dollars];
            for (x, k) in columns.into_iter().zip(0..) {
                daily(x, 16 * (i as u64 + 1) + k);
            }
        });
        for (x, k) in all.sectors.iter_mut().zip(1 << 32..) {
            daily(x, k);
        }
        let index = &mut all.index;
        for (x, k) in [&mut index.open, &mut index.close, &mut index.traded]
            .into_iter()
            .zip(1 << 33..)
        {
            daily(x, k);
        }
        for (t, open, close) in index.bars.iter_mut().flatten() {
            *open = value(*t + BAR, 1, *open);
            *close = value(*t + BAR, 2, *close);
        }
        for (t, price) in &mut index.after {
            *price = value(*t + BAR, 3, *price);
        }
        for (i, list) in all.lists.iter_mut().enumerate() {
            // The list of a session follows from the volume up to the close before it.
            if i > 0 && sessions[i - 1].close > future.cut {
                if future.gone {
                    list.clear();
                } else {
                    list.reverse();
                    list.truncate(list.len() / 3 * 2);
                }
            }
            for l in list {
                let which = 16 * (u64::from(l.stock) + 1);
                l.first = value(sessions[i].open + BAR, which + 5, l.first);
                l.ten = value(sessions[i].open + HALF_HOUR, which + 6, l.ten);
                l.entry = value(l.entered + BAR, which + 7, l.entry);
            }
        }
        // A filing is its moment. In another future it comes three days later or not at all.
        all.filings.retain_mut(|f| match value(f.accepted, 4, 1.0) {
            1.0 => true,
            x if x.is_nan() => false,
            _ => {
                f.accepted += 3 * DAY;
                true
            }
        });
        Cow::Owned(all)
    }

    /// The first session that opens after this moment. The number of sessions when there is none.
    pub fn next_opening(&self, t: i64) -> usize {
        self.sessions.partition_point(|s| s.open <= t)
    }

    pub fn year(&self, session: usize) -> i32 {
        Day::at(self.sessions[session].open).year()
    }
}

/// Daily numbers in their sessions. A daily bar carries midnight in New York.
fn by_session(rows: Vec<(i64, f64)>, place: &HashMap<Day, usize>) -> Vec<f64> {
    let mut all = vec![f64::NAN; place.len()];
    for (t, x) in rows {
        if let Some(&i) = place.get(&Day::at(t + 12 * HOUR)) {
            all[i] = x;
        }
    }
    all
}

/// The closing prices of the listed stocks and of every ticker their companies used, by the plain ticker.
struct Moves(HashMap<String, Vec<f64>>);

impl Moves {
    fn load(files: &Stocks, owners: &Owners, names: &[String], place: &HashMap<Day, usize>) -> Result<Self, String> {
        let mut wanted: BTreeSet<&str> = BTreeSet::new();
        for name in names {
            let relatives = owners.relatives(name);
            if !relatives.is_empty() {
                wanted.insert(name);
                wanted.extend(relatives);
            }
        }
        let wanted: Vec<&str> = wanted.into_iter().collect();
        let all = (wanted.par_iter())
            .map(|name| {
                let bars = files.daily(name)?.unwrap_or_default();
                Ok((
                    plain(name),
                    by_session(bars.iter().map(|b| (b.t, b.c)).collect(), place),
                ))
            })
            .collect::<Result<_, String>>()?;
        Ok(Self(all))
    }

    /// The same moves on nearly all of the 60 sessions before session `i`.
    fn same(&self, a: &str, b: &str, i: usize) -> Option<bool> {
        let (a, b) = (self.0.get(&plain(a))?, self.0.get(&plain(b))?);
        let (mut all, mut near) = (0, 0);
        for k in i.saturating_sub(60).max(1)..i {
            let apart = moved(a[k - 1], a[k]) - moved(b[k - 1], b[k]);
            all += usize::from(apart.is_finite());
            near += usize::from(apart.abs() < 0.004);
        }
        // Two quiet stocks of one kind are near each other on many days, but not on 95 of 100.
        (all >= 30).then_some(near * 100 >= all * 95)
    }
}

/// Bars that start from `from` on and before `to`.
fn between(bars: &[Bar], from: i64, to: i64) -> &[Bar] {
    let at = |t: i64| bars.partition_point(|b| b.t < t);
    &bars[at(from)..at(to)]
}

/// Bars 6 to 11 of a morning are the first half hour, 12 and 13 the ten minutes after it.
fn listed(stock: u32, (company, also): (u32, u32), bars: &[Option<[f64; 3]>], open: i64) -> Listed {
    let price = |bar: usize, field: usize| bars[bar].map_or(f64::NAN, |b| b[field]);
    let entry = (12..14).find(|&k| bars[k].is_some()).unwrap_or(12);
    Listed {
        stock,
        company,
        also,
        first: price(6, 0),
        ten: price(11, 1),
        entry: price(entry, 0),
        entered: open + (entry as i64 - 6) * BAR,
    }
}

/// The logarithmic move from one price to another, not a number when either is missing.
pub fn moved(from: f64, to: f64) -> f64 {
    if from > 0.0 && to > 0.0 {
        (to / from).ln()
    } else {
        f64::NAN
    }
}

/// Average and standard deviation of the numbers that are known, if there are at least `least` of them.
pub fn scatter(values: impl IntoIterator<Item = f64>, least: usize) -> Option<(f64, f64)> {
    let (mut n, mut sum, mut squares) = (0usize, 0.0, 0.0);
    let known: Vec<f64> = values.into_iter().filter(|x| x.is_finite()).collect();
    for x in &known {
        n += 1;
        sum += x;
    }
    if n < least.max(2) {
        return None;
    }
    let mean = sum / n as f64;
    for x in &known {
        squares += (x - mean) * (x - mean);
    }
    let sd = (squares / (n - 1) as f64).sqrt();
    (sd > 0.0).then_some((mean, sd))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_entry_is_the_first_price_after_the_half_hour() {
        let mut bars = vec![Some([10.0, 11.0, 5.0]); 14];
        bars[6] = Some([1.0, 2.0, 5.0]);
        bars[11] = Some([3.0, 4.0, 5.0]);
        bars[12] = Some([5.0, 6.0, 5.0]);
        let l = listed(0, (1, 0), &bars, 0);
        assert_eq!((l.first, l.ten, l.entry, l.entered), (1.0, 4.0, 5.0, HALF_HOUR));
        bars[12] = None;
        let l = listed(0, (1, 0), &bars, 0);
        assert_eq!((l.entry, l.entered), (10.0, HALF_HOUR + BAR));
        bars[11] = None;
        bars[13] = None;
        let l = listed(0, (1, 0), &bars, 0);
        assert!(l.ten.is_nan(), "a price of 09:50 doesn't count as one of 10:00");
        assert!(l.entry.is_nan());
    }

    #[test]
    fn a_scatter_needs_enough_numbers() {
        assert_eq!(scatter([1.0, f64::NAN, 3.0], 3), None);
        assert_eq!(scatter([1.0, f64::NAN, 3.0], 2), Some((2.0, 2f64.sqrt())));
        assert_eq!(scatter([1.0, 1.0], 2), None);
    }
}
