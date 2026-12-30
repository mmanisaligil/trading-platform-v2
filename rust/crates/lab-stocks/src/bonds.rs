//! T27: Treasury bonds at the end of the month, after `lab/stocks/bonds.js`, which gives the reason.
//!
//! The ten-year Treasury from the close three trading days before the last one of the month to the close of the
//! last, decided at eleven that morning. It must beat three average days of the five years before.
//!
//! [`AsLocked`] is the test as it was locked, **with its fault**: the last trading day of a month comes from the
//! finished list of yields, so the rule knows about closures that nobody could plan for. [`Planned`] is the
//! correction from `docs/research/2026-12-30-lab/t27-calendar.mjs`. It is a check of that result and no test of its
//! own: never lock it.

use std::collections::HashMap;

use lab_core::{
    clock::{Future, Row, Series, World},
    day::{DAY, Day},
    judge::Judge,
    run::{Info, Outcome, Pick, Theory},
    sealed::{self, Market},
};
use macro_data::{figures, new_york};
use rayon::prelude::*;
use store::Stocks;

const HOLD: usize = 3;
const YEARS: usize = 5 * 250;
/// A round trip, what a 7-to-10-year fund costs.
const COST: f64 = 0.0002;
const HALF_YEARS: i32 = 20;

/// Days on which the bond market was shut and nobody could know it when the bet was placed: hurricanes Gloria and
/// Sandy. Other closures of these months were ordinary holidays, or fell outside a hold.
const UNPLANNED: [Day; 2] = [Day::of(1985, 9, 27), Day::of(2012, 10, 30)];

/// Return of a bond bought at par at yield `from` (percent) with ten years to run, sold `days` later at yield `to`,
/// interest included. The powers may differ from Node's in the last digit: results are compared within 1e-12.
pub fn bond_return(from: f64, to: f64, days: f64) -> f64 {
    let (coupon, growth) = (from / 200.0, 1.0 + to / 200.0);
    let passed = days / (365.25 / 2.0);
    let price = (1..=HALF_YEARS).fold(0.0, |price, k| {
        let paid = coupon + if k == HALF_YEARS { 1.0 } else { 0.0 };
        price + paid * jsnum::nearly_pow(growth, -(f64::from(k) - passed))
    });
    price - 1.0
}

/// A day's ten-year yield and three-month bill rate, in percent.
#[derive(Clone, Copy, Debug)]
pub struct Yield {
    known: i64,
    day: Day,
    y: f64,
    bill: f64,
}

impl Row for Yield {
    fn known(&self) -> i64 {
        self.known
    }
    fn about(&self) -> i64 {
        self.day.start()
    }
    fn scaled(&self, factor: &mut dyn FnMut() -> f64) -> Self {
        Self {
            y: self.y * factor(),
            bill: self.bill * factor(),
            ..*self
        }
    }
    fn moved(&self, by: i64) -> Self {
        Self {
            known: self.known + by,
            day: Day::at(self.day.start() + by),
            ..*self
        }
    }
}

/// What a bond returned beyond bills from one day to a later one.
fn excess(a: &Yield, b: &Yield) -> f64 {
    let days = f64::from(b.day.since(a.day));
    bond_return(a.y, b.y, days) - (a.bill / 100.0) * (days / 360.0)
}

/// The dates of one month's bet as the calendar gives them in advance.
#[derive(Clone, Copy, Debug)]
struct MonthEnd {
    entry: Day,
}

impl Row for MonthEnd {
    /// The calendar is public long before; this says a week.
    fn known(&self) -> i64 {
        self.entry.start() - 7 * DAY
    }
    fn scaled(&self, _: &mut dyn FnMut() -> f64) -> Self {
        *self
    }
    fn moved(&self, by: i64) -> Self {
        Self {
            entry: Day::at(self.entry.start() + by),
        }
    }
}

pub struct Treasuries {
    days: Series<Yield>,
    plan: Series<MonthEnd>,
}

impl Treasuries {
    fn load(from: &Stocks) -> Result<Self, String> {
        let from = from.figures();
        let bills: HashMap<Day, f64> = figures(&from, "DTB3")?.iter().map(|b| (b.day, b.value)).collect();
        let mut bill = f64::NAN;
        let mut days = Vec::new();
        for y in figures(&from, "DGS10")? {
            bill = bills.get(&y.day).copied().unwrap_or(bill);
            if y.value > 0.0 && bill.is_finite() {
                days.push(Yield {
                    known: y.known,
                    day: y.day,
                    y: y.value,
                    bill,
                });
            }
        }
        let mut planned: Vec<Day> = days.iter().map(|d| d.day).chain(UNPLANNED).collect();
        planned.sort_unstable();
        planned.dedup();
        let plan = month_ends(&planned)
            .map(|end| MonthEnd {
                entry: planned[end - HOLD],
            })
            .collect();
        Ok(Self {
            days: Series::new(Market::Stocks, days),
            plan: Series::new(Market::Stocks, plan),
        })
    }

    /// Places of the first and the last day of a hold that begins on `entry`.
    fn hold(&self, entry: Day) -> Option<(usize, usize)> {
        let days = self.days.finished();
        let from = days.binary_search_by_key(&entry, |d| d.day).ok()?;
        let month = entry.month();
        Some((from, days.partition_point(|d| d.day.month() <= month) - 1))
    }
}

/// Places of the last day of every month that has enough days before it. The data ends with a full month, because
/// the sealed date is the first of one.
fn month_ends(days: &[Day]) -> impl Iterator<Item = usize> {
    (HOLD..days.len()).filter(|&i| days.get(i + 1).is_none_or(|next| next.month() != days[i].month()))
}

impl World for Treasuries {
    fn next(&self, cut: i64) -> Option<i64> {
        self.days.next(cut).into_iter().chain(self.plan.next(cut)).min()
    }

    fn with_future(&self, future: &mut Future) -> Self {
        Self {
            days: self.days.with_future(future),
            plan: self.plan.with_future(future),
        }
    }
}

/// What an average day of the five years before returned beyond bills.
#[derive(Clone, Copy, Debug)]
pub struct Usual(f64);

fn decision(entry: Day) -> i64 {
    new_york(entry, "11:00")
}

fn decide(world: &Treasuries, moments: &[i64]) -> Vec<Vec<Pick<Usual>>> {
    let decide = |&now: &i64| {
        let Some(known) = world.days.tail(now, YEARS + 1) else {
            return Vec::new();
        };
        let total = known.windows(2).fold(0.0, |s, d| s + excess(&d[0], &d[1]));
        vec![Pick {
            key: "BOND".into(),
            side: 1.0,
            more: Usual(total / YEARS as f64),
        }]
    };
    moments.par_iter().map(decide).collect()
}

fn outcome(world: &Treasuries, t: i64, pick: &Pick<Usual>) -> Option<Outcome> {
    let (from, to) = world.hold(Day::at(t))?;
    let rows = &world.days.finished()[from..=to];
    let close = |d: &Yield| new_york(d.day, "15:30");
    Some(Outcome {
        ret: rows.windows(2).fold(0.0, |s, d| s + excess(&d[0], &d[1])),
        cost: COST,
        start: Some(close(&rows[0])),
        end: close(&rows[rows.len() - 1]),
        base: Some(HOLD as f64 * pick.more.0 + COST), // the cost lowers what is left over
    })
}

pub struct AsLocked;

impl Theory for AsLocked {
    type Data = Stocks;
    type World = Treasuries;
    type More = Usual;

    fn info(&self) -> Info {
        Info {
            id: "T27",
            round: 9,
            title: "Ten-year Treasuries over the last three trading days of the month, must beat average days",
            market: Market::Stocks,
            periods: sealed::STOCKS_LONG,
            block: 12,
            two_sided: false,
            judge: Judge::UntilT27,
        }
    }

    fn load(&self, from: &Stocks) -> Result<Treasuries, String> {
        Treasuries::load(from)
    }

    /// The fault: which day is the third-last of its month comes from the finished list.
    fn moments(&self, world: &Treasuries) -> Vec<i64> {
        let days: Vec<Day> = world.days.finished().iter().map(|d| d.day).collect();
        month_ends(&days).map(|end| decision(days[end - HOLD])).collect()
    }

    fn decide(&self, world: &Treasuries, moments: &[i64]) -> Vec<Vec<Pick<Usual>>> {
        decide(world, moments)
    }

    fn outcome(&self, world: &Treasuries, t: i64, pick: &Pick<Usual>) -> Option<Outcome> {
        outcome(world, t, pick)
    }
}

pub struct Planned;

impl Theory for Planned {
    type Data = Stocks;
    type World = Treasuries;
    type More = Usual;

    fn info(&self) -> Info {
        Info {
            id: "T27-planned",
            title: "Check of T27 with the calendar that was known in advance",
            ..AsLocked.info()
        }
    }

    fn load(&self, from: &Stocks) -> Result<Treasuries, String> {
        Treasuries::load(from)
    }

    fn moments(&self, world: &Treasuries) -> Vec<i64> {
        world.plan.finished().iter().map(|m| decision(m.entry)).collect()
    }

    fn decide(&self, world: &Treasuries, moments: &[i64]) -> Vec<Vec<Pick<Usual>>> {
        decide(world, moments)
    }

    fn outcome(&self, world: &Treasuries, t: i64, pick: &Pick<Usual>) -> Option<Outcome> {
        outcome(world, t, pick)
    }
}
