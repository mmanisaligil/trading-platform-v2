//! T18b: the turn of the month, after `lab/stocks/index.js`, which gives the reason.
//!
//! The S&P 500 from the close before the last session of a month to the close of the third session of the next one,
//! decided at eleven that morning. It must beat four average days of the five years before.
//!
//! **Kept with its fault.** The last session of a month comes from the finished price list, so the rule knows
//! about closures that nobody could plan for, such as 29 and 30 October 2012. T27 has the same fault. The JavaScript
//! check missed it; the one here finds it, so this theory can be replayed but not run again.

use lab_core::{
    clock::{Future, Series, World},
    judge::Judge,
    run::{Info, Outcome, Pick, Theory},
    sealed::{self, Market},
};
use macro_data::{Known, new_york};
use rayon::prelude::*;
use store::Stocks;

const YEARS: usize = 5 * 252;
/// A round trip.
const COST: f64 = 0.0003;
/// Sessions held.
const HOLD: usize = 4;
/// Eleven in the morning, before any early close, counted back from the time a close is known (16:20).
const BEFORE: i64 = 320 * 60_000;

/// Daily closes of the S&P 500 without dividends.
pub struct Closes {
    days: Series<Known>,
    /// Decision moments, and the place of the entry in the list. This is where the fault lies.
    entries: Vec<(i64, usize)>,
}

impl Closes {
    fn load(from: &Stocks) -> Result<Self, String> {
        let closes = from.figures().sp500()?;
        let row = |f: &store::Figure| Known {
            known: new_york(f.day, "16:20"),
            day: f.day,
            value: f.value,
        };
        Ok(Self::new(Series::new(Market::Stocks, closes.iter().map(row).collect())))
    }

    fn new(days: Series<Known>) -> Self {
        let rows = days.finished();
        let month = |i: usize| rows[i].day.month();
        let entries = (1..rows.len().saturating_sub(HOLD))
            .filter(|&i| month(i + 1) != month(i + 2)) // i + 1 is the last session of its month
            .map(|i| (rows[i].known - BEFORE, i))
            .collect();
        Self { days, entries }
    }
}

impl World for Closes {
    fn next(&self, cut: i64) -> Option<i64> {
        self.days.next(cut)
    }

    fn with_future(&self, future: &mut Future) -> Self {
        Self::new(self.days.with_future(future))
    }
}

/// What an average day of the five years before returned.
#[derive(Clone, Copy, Debug)]
pub struct Usual(f64);

pub struct TurnOfTheMonth;

impl Theory for TurnOfTheMonth {
    type Data = Stocks;
    type World = Closes;
    type More = Usual;

    fn info(&self) -> Info {
        Info {
            id: "T18b",
            round: 5,
            title: "S&P 500 around the turn of the month, must beat average days",
            market: Market::Stocks,
            periods: sealed::STOCKS_LONG,
            block: 12,
            two_sided: false,
            judge: Judge::UntilT27,
        }
    }

    fn load(&self, from: &Stocks) -> Result<Closes, String> {
        Closes::load(from)
    }

    fn moments(&self, closes: &Closes) -> Vec<i64> {
        closes.entries.iter().map(|e| e.0).collect()
    }

    fn decide(&self, closes: &Closes, moments: &[i64]) -> Vec<Vec<Pick<Usual>>> {
        let decide = |&now: &i64| {
            let Some(known) = closes.days.tail(now, YEARS + 1) else {
                return Vec::new();
            };
            let total = known.windows(2).fold(0.0, |s, d| s + d[1].value / d[0].value - 1.0);
            vec![Pick {
                key: "SPX".into(),
                side: 1.0,
                more: Usual(total / YEARS as f64),
            }]
        };
        moments.par_iter().map(decide).collect()
    }

    fn outcome(&self, closes: &Closes, t: i64, pick: &Pick<Usual>) -> Option<Outcome> {
        let rows = closes.days.finished();
        let (_, i) = closes.entries[closes.entries.binary_search_by_key(&t, |e| e.0).ok()?];
        Some(Outcome {
            ret: rows[i + HOLD].value / rows[i].value - 1.0,
            cost: COST,
            start: Some(rows[i].known),
            end: rows[i + HOLD].known,
            base: Some(4.0 * pick.more.0 + COST),
        })
    }
}
