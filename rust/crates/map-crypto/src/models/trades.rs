//! Study I: is it better to learn the result of a trade than its direction?
//!
//! Both sets of trees see the same facts at the same moments. One learns whether the price is higher at the end of the span, the
//! other the result of a trade with a stop at one unit and a target at two. At every decision each buys the tenth of the coins for
//! which it forecasts the most, with equal money. Both trade with the same stop, target and end.
//!
//! **Only bought, never sold short:** then both always hold the same number of coins in the same direction, and the market is no part of
//! their difference.

use std::sync::{Arc, OnceLock};

use facts::inputs::Inputs;
use lab_core::day::HOUR;
use map_core::{Cost, Fold, Future, Point, Study, Work};
use outcomes::{Bars, Exits, Order, Outcome, Plan, Resting, Side, outcome, resting};

use super::{
    after::{self, each},
    ask::Ask,
    cells::{Another, Need},
    market::Shelf,
    prices,
    rows::{DOLLARS, Desk, Facts, data, folds, moments},
    trees::{Lesson, Matrix, Memory},
};

/// Below the last price, in units, for the described orders that wait.
const AWAY: f64 = 0.2;

/// What became of buying one coin at one moment.
#[derive(Clone, Copy, Debug)]
struct Trade {
    /// 1 when the price was higher at the end of the span. NAN when that isn't known.
    up: f32,
    /// With stop and target, bp. NAN when there was no such trade.
    result: f32,
    end: i64,
}

fn exits(bars: &Bars, t: i64, unit: f32) -> Option<Exits> {
    // Fixed at the decision, from the last price known then.
    let price = bars.known(t).filter(|_| unit > 0.0)?;
    Some(Exits::around(price, Side::Long, unit.into(), 2.0 * f64::from(unit)))
}

/// The coins that each of the two bought at one moment.
pub struct Picks {
    pub t: i64,
    /// First by direction, second by result. Places in the list of cells.
    pub by: [Vec<usize>; 2],
}

pub struct Trades {
    pub desk: Desk,
    memory: Memory,
    cost: OnceLock<Option<Cost>>,
}

impl Trades {
    pub fn new(ask: &'static Ask, shelf: Arc<Shelf>) -> Self {
        Self::late(ask, shelf, 0)
    }

    /// With facts that are read so many hours after the decision, for tests.
    pub fn late(ask: &'static Ask, shelf: Arc<Shelf>, hours: usize) -> Self {
        Self {
            desk: Desk::new(ask, shelf, hours),
            memory: Memory::default(),
            cost: OnceLock::new(),
        }
    }

    fn plan(&self) -> Plan {
        Plan::hold(Side::Long, self.desk.ask.span.hours() as i64 * HOUR)
    }

    fn trades(&self, another: &Another, inputs: &Inputs) -> Vec<Trade> {
        let unit = another.cells.need(&self.desk.unit());
        let plan = self.plan();
        let empty = Trade {
            up: f32::NAN,
            result: f32::NAN,
            end: 0,
        };
        each(another, inputs, empty, |bars, k| {
            let t = another.cells.cells[k].t;
            let hold = after::held(t, self.desk.ask.span, &outcome(bars, t, &plan));
            let unit = another.value(k, unit).unwrap_or(f32::NAN);
            let trade = exits(bars, t, unit).and_then(|exits| outcome(bars, t, &plan.with(exits)).ok());
            Trade {
                up: if hold.ret.is_nan() {
                    f32::NAN
                } else {
                    f32::from(hold.ret > 0.0)
                },
                result: trade.map_or(f32::NAN, |o: Outcome| o.ret),
                end: hold.end,
            }
        })
    }

    /// What both choose at each scored moment. In another future the times after the cut are left out: nobody asks about them, and
    /// learning them anew would take minutes.
    fn picks(&self, another: &Another, trades: &[Trade]) -> Vec<Picks> {
        let ask = self.desk.ask;
        let facts = Facts::new(&self.desk, another);
        let width = ask.base.len();
        // The rows in which everything is known, in order of time.
        let (mut values, mut rows, mut buffer) = (Vec::new(), Vec::new(), Vec::new());
        let last = another.future.map_or(i64::MAX, |f| f.cut);
        let folds: Vec<Fold> = folds(ask.folds).into_iter().filter(|f| f.score.0 <= last).collect();
        let wanted = |t: i64| folds.iter().any(|f| t < f.score.1);
        for (t, mine) in moments(another).take_while(|(t, _)| wanted(*t)) {
            if mine.is_empty() || facts.at(&mine, &mut buffer).is_none() {
                continue;
            }
            for (&k, row) in mine.iter().zip(buffer.chunks_exact(width)) {
                if row.iter().all(|v| v.is_finite()) {
                    values.extend_from_slice(row);
                    rows.push((t, k));
                }
            }
        }
        let matrix = Matrix { width, values: &values };
        let mut all = Vec::new();
        for fold in &folds {
            let lesson = |(row, &(t, k)): (usize, &(i64, usize))| {
                let Trade { up, result, end } = trades[k];
                let inside = fold.learn.0 <= t && end <= fold.learn.1 && t < fold.learn.1;
                (inside && up.is_finite() && result.is_finite()).then_some(Lesson {
                    row,
                    t,
                    end,
                    y: [up, result],
                })
            };
            let lessons: Vec<Lesson> = rows.iter().enumerate().filter_map(lesson).collect();
            if lessons.len() < 200 {
                continue;
            }
            let pair = self.memory.learn(&matrix, &lessons, fold.learn);
            let from = rows.partition_point(|r| r.0 < fold.score.0);
            let to = rows.partition_point(|r| r.0 < fold.score.1);
            let mut at = from;
            for moment in rows[from..to].chunk_by(|a, b| a.0 == b.0) {
                let said: Vec<[f64; 2]> = (at..at + moment.len()).map(|i| pair.predict(matrix.row(i))).collect();
                at += moment.len();
                let tenth = ((moment.len() as f64 / 10.0).round() as usize).max(1);
                let by = [0, 1].map(|which| {
                    let mut order: Vec<usize> = (0..moment.len()).collect();
                    order.sort_by(|&a, &b| said[b][which].total_cmp(&said[a][which]).then(a.cmp(&b)));
                    order.into_iter().take(tenth).map(|i| moment[i].1).collect()
                });
                all.push(Picks { t: moment[0].0, by });
            }
        }
        all
    }
}

/// The average result. A trade that didn't come about left its money idle.
fn average(picks: &[usize], result: impl Fn(usize) -> f32) -> f64 {
    let one = |&k: &usize| Some(f64::from(result(k))).filter(|x| x.is_finite()).unwrap_or(0.0);
    picks.iter().map(one).sum::<f64>() / picks.len() as f64
}

/// A number that differs when other trades are chosen. The judge sees no facts of study I, and of its results only those that were
/// over before the cut, so a fact read less than a span too late would pass its leak check. As the point's key a changed choice is
/// another decision, and the check finds that.
fn name(by: &[Vec<usize>; 2]) -> u32 {
    let add = |hash: u32, k: u32| (hash ^ k).wrapping_mul(0x0100_0193);
    // The number of the first list's trades keeps a trade that moves from one list to the other apart.
    let all = by
        .iter()
        .flat_map(|picks| std::iter::once(picks.len()).chain(picks.iter().copied()));
    all.fold(0x811c_9dc5, |hash, k| add(hash, k as u32))
}

impl Study for Trades {
    fn id(&self) -> &str {
        self.desk.ask.id
    }

    fn facts(&self) -> (Vec<String>, Vec<String>) {
        (self.desk.ask.base.clone(), Vec::new())
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        self.desk.with(future, |another, inputs| {
            let trades = self.trades(another, inputs);
            let result = |k: usize| trades[k].result;
            let (mut points, mut second) = (Vec::new(), 0.0);
            for Picks { t, by } in self.picks(another, &trades) {
                let [by_direction, by_result] = by.each_ref().map(|picks| average(picks, result));
                second += by_result;
                points.push(Point {
                    t,
                    end: by.iter().flatten().map(|&k| trades[k].end).max().expect("a pick"),
                    key: name(&by),
                    better: by_result - by_direction,
                });
            }
            if future.is_none() {
                let alone = (!points.is_empty()).then_some(second / points.len() as f64);
                self.cost.get_or_init(|| prices::usual(&self.desk, another, alone));
            }
            Ok(Work::Points(points))
        })
    }

    fn cost(&self) -> Option<Cost> {
        self.cost.get().cloned().flatten()
    }

    fn data(&self) -> String {
        data(self.desk.ask)
    }
}

/// What the described entry of study I shows about one of the two, each number once for every scored moment.
#[derive(Clone, Debug, Default)]
pub struct Told {
    pub gross: Vec<f64>,
    pub net: Vec<f64>,
    /// The same trades entered by an order that waits: share filled, and of the filled ones the average before and after costs.
    pub filled: Vec<f64>,
    pub waiting: Vec<(i64, f64)>,
    pub waiting_net: Vec<f64>,
    /// What the ones that weren't filled would have earned with a market order.
    pub missed: Vec<f64>,
    /// The share of bars that touched both stop and target, counted as stops.
    pub both: f64,
    pub moments: Vec<i64>,
}

impl Trades {
    /// How long an order waits: a quarter of the span.
    pub fn wait_ms(&self) -> i64 {
        self.plan().span_ms / 4
    }

    /// First the trades chosen by direction, second those chosen by result.
    pub fn told(&self) -> Result<[Told; 2], String> {
        self.desk.with(None, |another, inputs| {
            let trades = self.trades(another, inputs);
            let picks = self.picks(another, &trades);
            let cells = another.cells;
            let (unit, size) = (cells.need(&self.desk.unit()), cells.need(&Need::now(DOLLARS)));
            let mut wanted = vec![false; cells.cells.len()];
            picks
                .iter()
                .flat_map(|p| p.by.iter().flatten())
                .for_each(|&k| wanted[k] = true);
            let plan = self.plan();
            type Both = Option<(Option<Resting>, bool)>;
            let waited: Vec<Both> = each(another, inputs, None, |bars, k| {
                let unit = another.value(k, unit).filter(|_| wanted[k])?;
                let t = cells.cells[k].t;
                let plan = plan.with(exits(bars, t, unit)?);
                let order = Order::away(bars, t, &plan, AWAY * f64::from(unit), self.wait_ms())?;
                let both = outcome(bars, t, &plan).is_ok_and(|o| o.both);
                Some((resting(bars, t, &order, &plan).ok(), both))
            });
            Ok([0, 1].map(|which| {
                let mut told = Told::default();
                let (mut both, mut all) = (0.0, 0.0);
                for Picks { t, by } in &picks {
                    let mine = &by[which];
                    let cost = |k: usize, entry| {
                        let coin = &cells.coins[cells.cells[k].coin as usize].name;
                        let size = another.value(k, size).unwrap_or(f32::NAN);
                        prices::round_trip(coin, size, *t, entry).total() as f32
                    };
                    told.moments.push(*t);
                    told.gross.push(average(mine, |k| trades[k].result));
                    told.net
                        .push(average(mine, |k| trades[k].result - cost(k, costs::Order::Market)));
                    let mut filled = 0.0;
                    for &k in mine {
                        let Some((Some(order), two)) = waited[k] else { continue };
                        (both, all) = (both + f64::from(u8::from(two)), all + 1.0);
                        if let Some(after) = order.after {
                            filled += 1.0;
                            told.waiting.push((*t, after.ret.into()));
                            told.waiting_net
                                .push((after.ret - cost(k, costs::Order::Resting)).into());
                        } else if trades[k].result.is_finite() {
                            told.missed.push(trades[k].result.into());
                        }
                    }
                    told.filled.push(filled / mine.len() as f64);
                }
                told.both = both / f64::max(all, 1.0);
                told
            }))
        })
    }
}
