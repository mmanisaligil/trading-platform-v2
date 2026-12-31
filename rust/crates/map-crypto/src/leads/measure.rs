//! What is measured on one market: moves in units, volatility, trading volume, and what a trade gave. Every number is read through
//! [`Eye`], with the moment at which it was known.

use std::collections::BTreeSet;

use lab_core::day::{DAY, HOUR};
use map_core::{Future, sees};
use rayon::prelude::*;

use super::market::{LOST, MINUTE, Market, Opens, Track};

/// Hours in 30 days.
const MONTH: i64 = 720;
pub const BP: f64 = 10_000.0;
/// Fewer moves than this say nothing about their scatter.
const FEWEST: f64 = 30.0;
/// Stands for a move that the data has but that can't be measured, because nothing traded at one of its ends. It is no hole in the data.
const QUIET: f32 = f32::INFINITY;

/// Reads the data as it is in one future.
#[derive(Clone, Copy)]
pub struct Eye<'a>(pub Option<&'a Future>);

#[derive(Clone, Copy)]
enum Field {
    Last,
    Dollars,
    Open,
}

impl Eye<'_> {
    fn sees(self, market: u64, field: Field, step: i64, known: i64, x: f32) -> Option<f64> {
        let which = market ^ ((field as u64) << 8) ^ step as u64;
        sees(self.0, known, which, f64::from(x))
    }

    fn price(self, market: u64, field: Field, step: i64, known: i64, x: f32) -> Option<f64> {
        if x > 0.0 {
            self.sees(market, field, step, known, x).filter(|x| *x > 0.0)
        } else {
            None
        }
    }

    /// The price at `t`: that of the cell that ends there.
    fn last(self, market: &Market, track: &Track, t: i64) -> Option<f64> {
        let x = track.last[track.ending(t)?];
        self.price(market.id, Field::Last, track.step, t, x)
    }

    fn dollars(self, market: &Market, track: &Track, t: i64) -> Option<f64> {
        let x = track.dollars[track.ending(t)?];
        let x = x
            .is_finite()
            .then(|| self.sees(market.id, Field::Dollars, track.step, t, x));
        x.flatten().map(|x| x.max(0.0))
    }
}

pub fn floor(t: i64, step: i64) -> i64 {
    t.div_euclid(step) * step
}

/// The first full hour that a decision at `from` may need for a span: the month before the measured span.
fn earliest(from: i64, span: i64) -> i64 {
    floor(from - span, HOUR) - (MONTH + 1) * HOUR
}

/// Sums by the hour, so that a sum over any hours is one subtraction. Entry i holds everything of the hours before `first` + i hours.
struct Hours {
    first: i64,
    /// Hours that have a value, and hours that should have one.
    known: Vec<u32>,
    expected: Vec<u32>,
    count: Vec<f64>,
    sum: Vec<f64>,
    squares: Vec<f64>,
}

impl Hours {
    /// `values`: at `first` + `grid`, `first` + 2 × `grid` and so on. Each belongs to the hour in which it ended.
    fn new(first: i64, grid: i64, values: &[f32], open: Option<&BTreeSet<i64>>) -> Self {
        let mut all = Self {
            first,
            known: vec![0],
            expected: vec![0],
            count: vec![0.0],
            sum: vec![0.0],
            squares: vec![0.0],
        };
        let mut before = (0, 0, 0.0, 0.0, 0.0);
        for (hour, values) in values.chunks((HOUR / grid) as usize).enumerate() {
            let (mut n, mut sum, mut squares) = (0.0, 0.0, 0.0);
            for x in values.iter().filter(|x| x.is_finite()).map(|&x| f64::from(x)) {
                n += 1.0;
                sum += x;
                squares += x * x;
            }
            before.0 += u32::from(values.iter().any(|x| !x.is_nan()));
            before.1 += u32::from(open.is_none_or(|open| open.contains(&(first + hour as i64 * HOUR))));
            before.2 += n;
            before.3 += sum;
            before.4 += squares;
            all.known.push(before.0);
            all.expected.push(before.1);
            all.count.push(before.2);
            all.sum.push(before.3);
            all.squares.push(before.4);
        }
        all
    }

    /// Number, sum and sum of squares of the values in the `hours` that ended at `end`. None when the data lacks more than a tenth
    /// of them.
    fn window(&self, end: i64, hours: i64) -> Option<(f64, f64, f64)> {
        let place = |t: i64| usize::try_from((t - self.first).div_euclid(HOUR)).ok();
        let (a, b) = (place(end - hours * HOUR)?, place(end)?);
        if b >= self.count.len() {
            return None;
        }
        let (known, expected) = (self.known[b] - self.known[a], self.expected[b] - self.expected[a]);
        (known > 0 && known * 10 >= expected * 9).then(|| {
            (
                self.count[b] - self.count[a],
                self.sum[b] - self.sum[a],
                self.squares[b] - self.squares[a],
            )
        })
    }
}

/// How far a price moved over the span, at every moment of a grid.
pub struct Moves {
    first: i64,
    grid: i64,
    span: i64,
    values: Vec<f32>,
    hours: Hours,
}

/// What a question looks at: moves over `span`, ending at every full `grid`, for decisions from `from` until `to`.
#[derive(Clone, Copy, Debug)]
pub struct Frame {
    pub from: i64,
    pub to: i64,
    pub span: i64,
    pub grid: i64,
}

impl Frame {
    /// Ten seconds, or a minute.
    pub fn track(self, market: &Market) -> &Track {
        let track = if self.span < MINUTE {
            &market.tens
        } else {
            &market.minutes
        };
        track.as_ref().expect("the question asked for this part")
    }

    fn first(self) -> i64 {
        earliest(self.from, self.span)
    }

    fn moments(self) -> impl IndexedParallelIterator<Item = i64> {
        let first = self.first();
        let n = ((self.to - first) / self.grid) as usize;
        (0..n).into_par_iter().map(move |i| first + (i as i64 + 1) * self.grid)
    }
}

impl Moves {
    /// Logarithmic moves, [`QUIET`] or not known. A move needs a trade in the last second (ten seconds) or minute (all other spans) both of the span
    /// and of the time before it.
    pub fn of(eye: Eye, market: &Market, frame: Frame) -> Vec<f32> {
        let track = frame.track(market);
        let raw = |t: i64| track.ending(t).map_or(LOST, |i| track.last[i]);
        let one = |t: i64| {
            let before = t - frame.span;
            let ends = [raw(before), raw(t)];
            if ends.contains(&LOST) || market.breaks.iter().any(|&b| before <= b && b < t) {
                return None;
            }
            if ends.iter().any(|x| x.is_nan()) {
                return Some(f64::from(QUIET));
            }
            Some((eye.last(market, track, t)? / eye.last(market, track, before)?).ln())
        };
        frame.moments().map(|t| one(t).map_or(f32::NAN, |x| x as f32)).collect()
    }

    /// `open`: the hours in which there should be a move, when the market isn't always open.
    pub fn new(frame: Frame, values: Vec<f32>, open: Option<&BTreeSet<i64>>) -> Self {
        Self {
            first: frame.first(),
            grid: frame.grid,
            span: frame.span,
            hours: Hours::new(frame.first(), frame.grid, &values, open),
            values,
        }
    }

    /// The move that ended at `t`, divided by the standard deviation of all moves over the same span that ended in the 720 full hours
    /// before the span began.
    pub fn in_units(&self, t: i64) -> Option<f64> {
        let place = usize::try_from((t - self.first) / self.grid - 1).ok()?;
        let x = f64::from(*self.values.get(place)?);
        let (n, sum, squares) = self.hours.window(floor(t - self.span, HOUR), MONTH)?;
        let (mean, square) = (sum / n, squares / n);
        let variance = square - mean * mean;
        let usable = x.is_finite() && n >= FEWEST && variance > 1e-9 * square;
        usable.then(|| x / (variance * n / (n - 1.0)).sqrt())
    }
}

/// Trading volume of the last span against the usual one.
pub struct Volume {
    first: i64,
    step: i64,
    span: i64,
    cells: Vec<f32>,
    hours: Hours,
}

impl Volume {
    pub fn of(eye: Eye, market: &Market, frame: Frame) -> Self {
        let track = frame.track(market);
        let cells: Vec<f32> = Frame {
            grid: track.step,
            ..frame
        }
        .moments()
        .map(|t| eye.dollars(market, track, t).map_or(f32::NAN, |x| x as f32))
        .collect();
        Self {
            first: frame.first(),
            step: track.step,
            span: frame.span,
            hours: Hours::new(frame.first(), track.step, &cells, None),
            cells,
        }
    }

    /// ln(dollars of the last span ÷ average dollars of as long a time in the 720 full hours before it).
    pub fn against_usual(&self, t: i64) -> Option<f64> {
        let (n, sum, _) = self.hours.window(floor(t - self.span, HOUR), MONTH)?;
        let (count, dollars) = if self.span < HOUR {
            let place = |t: i64| usize::try_from((t - self.first) / self.step).ok();
            let cells = self.cells.get(place(t - self.span)?..place(t)?)?;
            let known = cells.iter().filter(|x| x.is_finite());
            known.fold((0.0, 0.0), |(n, sum), &x| (n + 1.0, sum + f64::from(x)))
        } else {
            let (n, sum, _) = self.hours.window(t, self.span / HOUR)?;
            (n, sum)
        };
        let ratio = (dollars / count) / (sum / n);
        (count * 10.0 >= (self.span / self.step * 9) as f64 && ratio > 0.0 && ratio.is_finite()).then(|| ratio.ln())
    }
}

/// Root of the average squared move, in bp: of one-minute moves over the last hour for spans below an hour, of hourly moves over the
/// last day for the others. In a minute without a trade the price didn't move.
pub struct Volatility {
    first: i64,
    step: i64,
    squares: Vec<f64>,
    known: Vec<u32>,
}

impl Volatility {
    /// How many moves, and how many have to be known.
    fn width(&self) -> (usize, u32) {
        if self.step < HOUR { (60, 54) } else { (24, 22) }
    }

    pub fn of(eye: Eye, market: &Market, frame: Frame) -> Self {
        let track = market.minutes.as_ref().expect("always there");
        let step = if frame.span < HOUR { MINUTE } else { HOUR };
        let (first, last) = (floor(frame.from, HOUR) - 3 * DAY, floor(frame.to, step));
        let mut all = Self {
            first,
            step,
            squares: vec![0.0],
            known: vec![0],
        };
        let (mut sum, mut known) = (0.0, 0);
        // The last trade, and the price one step ago.
        let (mut price, mut before): (Option<(i64, f64)>, Option<f64>) = (None, None);
        let mut lost = 0;
        for t in (first + MINUTE..=last).step_by(MINUTE as usize) {
            let x = track.ending(t).map_or(LOST, |i| track.last[i]);
            if let Some(now) = eye.price(market.id, Field::Last, track.step, t, x) {
                if market.breaks.iter().any(|&b| t - MINUTE <= b && b < t) {
                    before = None;
                }
                price = Some((t, now));
            } else if x == LOST {
                lost += 1;
            }
            if t % step == 0 {
                // A price older than a day is no price any more.
                let now = price.filter(|(at, _)| t - at < DAY).map(|p| p.1);
                if let (Some(now), Some(then), true) = (now, before, lost * 10 * MINUTE <= step) {
                    sum += (now / then).ln().powi(2);
                    known += 1;
                }
                all.squares.push(sum);
                all.known.push(known);
                (before, lost) = (now, 0);
            }
        }
        all
    }

    pub fn bp(&self, t: i64) -> Option<f64> {
        let end = usize::try_from((t - self.first).div_euclid(self.step)).ok()?;
        let (width, least) = self.width();
        let start = end.checked_sub(width)?;
        let known = self.known.get(end)? - self.known[start];
        let square = (self.squares[end] - self.squares[start]) / f64::from(known);
        (known >= least).then(|| square.sqrt() * BP)
    }
}

/// What a trade gave.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Trade {
    /// When it was entered: the beginning of the second or minute.
    pub entered: i64,
    /// When its result was known.
    pub end: i64,
    /// In bp of the entry price, for somebody who bought.
    pub gain: f64,
}

/// Bought at the first trade from `t` on, which has to come within `patience`, and sold at the first one a full span later. Nobody can
/// sell while nothing trades, so the way out may take up to a day. After a day without a trade the contract counts as dead and is worth
/// its last price.
pub fn trade(eye: Eye, market: &Market, t: i64, span: i64, patience: i64) -> Option<Trade> {
    let opens = market.opens.as_ref().expect("the question asked for this part");
    let (entered, bought) = first_trade(eye, market, opens, t, t + patience)?.ok()?;
    let planned = entered + span;
    let new_units = (market.breaks.iter())
        .find(|&&b| entered < b && b < planned + DAY)
        .copied();
    let latest = new_units.unwrap_or(planned + DAY);
    let (at, sold) = match first_trade(eye, market, opens, planned, latest.max(planned))? {
        Ok(found) => found,
        Err(Nothing) => {
            // The last trade before. The entry is one at least.
            let mut at = planned.min(latest) - opens.step;
            while opens.at(at).is_nan() {
                at -= opens.step;
            }
            let last = match &market.minutes {
                Some(minutes) if opens.step == MINUTE => eye.last(market, minutes, at + MINUTE)?,
                _ => eye.price(market.id, Field::Open, opens.step, at + opens.step, opens.at(at))?,
            };
            (planned + DAY - opens.step, last)
        }
    };
    Some(Trade {
        entered,
        end: at + opens.step,
        gain: (sold / bought - 1.0) * BP,
    })
}

/// Nothing traded all the time.
struct Nothing;

/// The first trade in this time. None when the data doesn't say.
fn first_trade(eye: Eye, market: &Market, opens: &Opens, from: i64, to: i64) -> Option<Result<(i64, f64), Nothing>> {
    let mut at = from;
    while at < to {
        let x = opens.at(at);
        if x == LOST {
            return None;
        }
        if x > 0.0 {
            let price = eye.price(market.id, Field::Open, opens.step, at + opens.step, x)?;
            return Some(Ok((at, price)));
        }
        at += opens.step;
    }
    Some(Err(Nothing))
}

/// The mistake that this study must not make, for its tests: an outcome that begins and ends with the last known price, however old.
pub fn from_old_price(eye: Eye, market: &Market, t: i64, span: i64) -> Option<Trade> {
    let opens = market.opens.as_ref().expect("the question asked for this part");
    let known = |t: i64| {
        let mut at = t - opens.step;
        while at > t - DAY && opens.at(at).is_nan() {
            at -= opens.step;
        }
        eye.price(market.id, Field::Open, opens.step, at + opens.step, opens.at(at))
    };
    Some(Trade {
        entered: t,
        end: t + span,
        gain: (known(t + span)? / known(t)? - 1.0) * BP,
    })
}
