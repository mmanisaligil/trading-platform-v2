//! D11 and D12: the S&P 500 is strong while fewer of the 500 busiest stocks rise. Does the change say more about the chance of a
//! fall than today's state does?
//!
//! - **Day** means a session, in every window. A week is five sessions.
//! - **Decision:** at the close of every session. The outcome begins with SPY's first price after it, minutes later, and ends with
//!   the close one or five sessions later.
//! - **Busy stocks:** the first 500 companies of the list of the busiest by dollar volume over the 60 sessions before, known the
//!   evening before the day whose rises are counted. Stocks that died later are in it, and a company counts once.
//! - **Two measurements:** SPY's price (adjusted for dividends), and the share of these stocks that closed higher than the day
//!   before. Each is taken as its **place:** the share of the 90 sessions before in which it was lower.
//! - **Change:** the place minus the one three sessions earlier. **Product:** each change times each place, the place counted
//!   from its middle.
//! - **A fall of more than one unit:** SPY's logarithmic move is below minus one standard deviation of the moves of the same length
//!   that ended in the last 30 sessions.

use std::{collections::BTreeSet, fmt::Write};

use map_core::{Row, Rows};
use rayon::prelude::*;

use crate::market::{Market, moved, scatter};

const STOCKS: usize = 500;
const PLACE: usize = 90;
const CHANGE: usize = 3;
const UNIT: usize = 30;
const WEEK: usize = 5;
/// About 30 days.
const MONTH: usize = 21;

pub const BASE: [&str; 5] = [
    "index-price-place-90d",
    "stocks-rising-1d-place-90d",
    "index-volatility-1d",
    "index-volatility-1w",
    "index-volatility-1m",
];
pub const NEW: [&str; 6] = [
    "index-price-change-3d",
    "stocks-rising-1d-change-3d",
    "index-price-change-3d-x-index-price-place-90d",
    "index-price-change-3d-x-stocks-rising-1d-place-90d",
    "stocks-rising-1d-change-3d-x-index-price-place-90d",
    "stocks-rising-1d-change-3d-x-stocks-rising-1d-place-90d",
];

/// The share of the 500 busiest that closed higher than the session before. A stock without both prices doesn't count.
fn rising(market: &Market) -> Vec<f64> {
    (0..market.sessions.len())
        .into_par_iter()
        .map(|i| {
            let mut seen = BTreeSet::new();
            let busy = market.lists[i]
                .iter()
                .filter(|l| l.company == 0 || seen.insert(l.company))
                .take(STOCKS);
            let (mut up, mut all) = (0, 0);
            for l in busy {
                let close = &market.stocks[l.stock as usize].close;
                let by = if i > 0 { moved(close[i - 1], close[i]) } else { f64::NAN };
                all += usize::from(by.is_finite());
                up += usize::from(by > 0.0);
            }
            // Half of them missing is a fault in the data and no measurement.
            if all * 2 > STOCKS {
                up as f64 / all as f64
            } else {
                f64::NAN
            }
        })
        .collect()
}

/// The share of the 90 values before in which it was lower.
fn places(values: &[f64]) -> Vec<f64> {
    (0..values.len())
        .map(|i| {
            let before = &values[i.saturating_sub(PLACE)..i];
            if before.len() < PLACE || values[i].is_nan() || before.iter().any(|x| x.is_nan()) {
                return f64::NAN;
            }
            before.iter().filter(|&&x| x < values[i]).count() as f64 / PLACE as f64
        })
        .collect()
}

/// The average squared move of five minutes in each session, the one over the night included.
fn squares(market: &Market) -> Vec<f64> {
    (0..market.sessions.len())
        .map(|i| {
            let bars = &market.index.bars[i];
            let (Some(first), Some(last)) = (bars.first(), i.checked_sub(1)) else {
                return f64::NAN;
            };
            let night = moved(market.index.close[last], market.index.open[i]);
            let mut sum = night * night;
            let mut price = first.1;
            for (.., close) in bars {
                let by = moved(price, *close);
                sum += by * by;
                price = *close;
            }
            sum / (bars.len() + 1) as f64
        })
        .collect()
}

/// Root of the average over the last `n` sessions, in bp.
fn volatility(squares: &[f64], i: usize, n: usize) -> f64 {
    match (i + 1).checked_sub(n) {
        Some(from) => 1e4 * (squares[from..=i].iter().sum::<f64>() / n as f64).sqrt(),
        None => f64::NAN,
    }
}

/// SPY's move from the first price after the close of session `i` to the close `span` sessions later. Dividends are given back,
/// because the index doesn't fall when SPY pays them.
fn next(market: &Market, i: usize, span: usize) -> f64 {
    let index = &market.index;
    moved(index.close[i], index.close[i + span]) - moved(index.traded[i], index.after[i].1)
}

/// The standard deviation of the moves over `span` sessions that ended in the last 30.
fn unit(market: &Market, i: usize, span: usize) -> f64 {
    let close = &market.index.close;
    let Some(from) = (i + 1).checked_sub(UNIT) else {
        return f64::NAN;
    };
    let moves = (from..=i).map(|k| k.checked_sub(span).map_or(f64::NAN, |b| moved(close[b], close[k])));
    scatter(moves, UNIT).map_or(f64::NAN, |s| s.1)
}

/// The facts at the close of each session, base first.
fn facts(market: &Market) -> Vec<([f32; BASE.len()], [f32; NEW.len()])> {
    let index = places(&market.index.close);
    let stocks = places(&rising(market));
    let squares = squares(market);
    (0..market.sessions.len())
        .map(|i| {
            let change = |of: &[f64]| i.checked_sub(CHANGE).map_or(f64::NAN, |b| of[i] - of[b]);
            let (by_index, by_stocks) = (change(&index), change(&stocks));
            let base = [
                index[i],
                stocks[i],
                volatility(&squares, i, 1),
                volatility(&squares, i, WEEK),
                volatility(&squares, i, MONTH),
            ];
            let new = [
                by_index,
                by_stocks,
                by_index * (index[i] - 0.5),
                by_index * (stocks[i] - 0.5),
                by_stocks * (index[i] - 0.5),
                by_stocks * (stocks[i] - 0.5),
            ];
            (base.map(|x| x as f32), new.map(|x| x as f32))
        })
        .collect()
}

/// One row for each session with a list of the busiest and an outcome that ends inside the years of the map.
pub fn rows(market: &Market, span: usize) -> Rows {
    shifted(market, span, 0)
}

/// `ahead` is 0. A test sets it to 1 and gets the facts of the next session.
fn shifted(market: &Market, span: usize, ahead: usize) -> Rows {
    let facts = facts(market);
    let mut rows = Rows::new(BASE.len(), NEW.len());
    for i in 0..market.sessions.len().saturating_sub(span) {
        // Without its own close this session isn't over, in a future in which nothing more comes.
        if market.lists[i].is_empty() || market.index.close[i].is_nan() {
            continue;
        }
        let (base, new) = &facts[i + ahead];
        let (by, unit) = (next(market, i, span), unit(market, i, span));
        rows.push(Row {
            t: market.sessions[i].close,
            end: market.sessions[i + span].close,
            key: 0,
            base,
            new,
            y: if by.is_finite() && unit.is_finite() {
                f32::from(u8::from(by < -unit))
            } else {
                f32::NAN
            },
        });
    }
    rows
}

/// Sessions from 2018 on with a strong index and weak members: SPY's move of the day in the top third of the 30 before, and fewer
/// than half of the 500 busiest stocks rising.
fn strong_and_weak(market: &Market) -> Vec<(usize, f64, f64)> {
    let rising = rising(market);
    let close = &market.index.close;
    let day = |i: usize| moved(close[i - 1], close[i]);
    (UNIT + 1..market.sessions.len())
        .filter(|&i| market.year(i) >= 2018)
        .filter(|&i| {
            let lower = (i - UNIT..i).filter(|&k| day(k) < day(i)).count();
            lower * 3 >= UNIT * 2 && rising[i] < 0.5
        })
        .map(|i| (i, day(i), rising[i]))
        .collect()
}

/// The described entry: the days with a strong index and weak members, and what came after them. **It holds results,** so it may
/// only run on real prices once the register is frozen.
pub fn table(market: &Market) -> String {
    let mut text = String::from(
        "Strong index: SPY's move of the day is in the top third of the 30 sessions before. Weak members: fewer than half of the 500 \
         busiest stocks rose. What came after is counted from the first price after the close.\n\n\
         | Day | SPY, bp | Stocks rising | Next session, bp | in units | Next five sessions, bp | in units |\n\
         |---|---:|---:|---:|---:|---:|---:|\n",
    );
    for (i, by, share) in strong_and_weak(market) {
        let after = |span: usize| {
            if i + span >= market.sessions.len() {
                return "after the years of the map | ".to_owned();
            }
            let by = next(market, i, span);
            format!("{:.0} | {:.1}", 1e4 * by, by / unit(market, i, span))
        };
        let _ = writeln!(
            text,
            "| {} | {:.0} | {:.0}% | {} | {} |",
            market.sessions[i].date,
            1e4 * by,
            100.0 * share,
            after(1),
            after(WEEK)
        );
    }
    text
}

/// What there is, without a look at anything that came after a day.
pub fn count(market: &Market) -> String {
    let mut text = String::from(
        "| Year | Sessions | with a list | with all facts | Stocks counted, fewest |\n|---|---:|---:|---:|---:|\n",
    );
    let facts = facts(market);
    let years: BTreeSet<i32> = (0..market.sessions.len()).map(|i| market.year(i)).collect();
    for year in years {
        let of: Vec<usize> = (1..market.sessions.len()).filter(|&i| market.year(i) == year).collect();
        let listed: Vec<usize> = of.iter().copied().filter(|&i| !market.lists[i].is_empty()).collect();
        let whole = (listed.iter())
            .filter(|&&i| facts[i].0.iter().chain(&facts[i].1).all(|x| x.is_finite()))
            .count();
        let fewest = (listed.iter())
            .map(|&i| {
                let mut seen = BTreeSet::new();
                (market.lists[i].iter())
                    .filter(|l| l.company == 0 || seen.insert(l.company))
                    .take(STOCKS)
                    .filter(|l| {
                        let close = &market.stocks[l.stock as usize].close;
                        moved(close[i - 1], close[i]).is_finite()
                    })
                    .count()
            })
            .min()
            .unwrap_or(0);
        let _ = writeln!(
            text,
            "| {year} | {} | {} | {whole} | {fewest} |",
            of.len(),
            listed.len()
        );
    }
    let days = strong_and_weak(market);
    let dates: Vec<&str> = days.iter().map(|d| &market.sessions[d.0].date[..]).collect();
    let _ = writeln!(
        text,
        "\nStrong index and weak members, 2018 to 2021: {} days: {}",
        days.len(),
        dates.join(", ")
    );
    text
}

#[cfg(test)]
#[path = "breadth_tests.rs"]
mod tests;
