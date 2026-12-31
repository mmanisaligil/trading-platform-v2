//! What came after each decision, from the hourly bars.

use facts::inputs::Inputs;
use lab_core::day::HOUR;
use outcomes::{Bars, Missing, Outcome, Plan, Side, outcome};
use rayon::prelude::*;

use super::{ask::Span, cells::Another, market};

/// `f` for every cell with the bars of its coin, as they are in this future.
pub fn each<T: Send + Clone>(
    another: &Another,
    inputs: &Inputs,
    empty: T,
    f: impl Fn(&Bars, usize) -> T + Sync,
) -> Vec<T> {
    let cells = another.cells;
    let mut of_coin: Vec<Vec<u32>> = vec![Vec::new(); cells.coins.len()];
    for (k, cell) in cells.cells.iter().enumerate() {
        of_coin[cell.coin as usize].push(k as u32);
    }
    let one = |(coin, mine): (usize, &Vec<u32>)| -> Vec<(u32, T)> {
        if mine.is_empty() {
            return Vec::new();
        }
        let bars = market::bars(
            cells.raw(inputs, coin),
            &cells.coins[coin].hours,
            inputs.to,
            another.future,
        );
        mine.iter().map(|&k| (k, f(&bars, k as usize))).collect()
    };
    let found: Vec<Vec<(u32, T)>> = of_coin.par_iter().enumerate().map(one).collect();
    let mut all = vec![empty; cells.cells.len()];
    for (k, x) in found.into_iter().flatten() {
        all[k as usize] = x;
    }
    all
}

/// The result in bp, and when it was certain. NAN when there was no price within the hour after the decision: an old price
/// never stands in for it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Held {
    pub ret: f32,
    pub end: i64,
}

/// A contract that has no price at the end of the span is left at its next one, and then its outcome lasts so long.
pub fn held(t: i64, span: Span, found: &Result<Outcome, Missing>) -> Held {
    let over = t + span.hours() as i64 * HOUR;
    match found {
        Ok(o) => {
            assert!(o.entered_at >= t, "entered before the decision");
            Held {
                ret: o.ret,
                end: over.max(o.entered_at + o.held_ms),
            }
        }
        Err(_) => Held {
            ret: f32::NAN,
            end: over,
        },
    }
}

/// Bought at the first price after the decision and held for the span.
pub fn moves(another: &Another, inputs: &Inputs, span: Span) -> Vec<Held> {
    let plan = Plan::hold(Side::Long, span.hours() as i64 * HOUR);
    let empty = Held { ret: f32::NAN, end: 0 };
    each(another, inputs, empty, |bars, k| {
        let t = another.cells.cells[k].t;
        held(t, span, &outcome(bars, t, &plan))
    })
}
