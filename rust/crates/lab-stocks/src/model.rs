//! What the stock models share, after `lab/stocks/model.js`: each stock's own movement, its peers, two learners
//! whose ranks are averaged, and a book with equal money long and short, spread over five groups of market
//! sensitivity.
//!
//! Stocks are named by their place in the panel. Every sum runs in the order of the rows, because another order
//! would change its last digits.

use jsnum::{log, ranks, sum};
use lab_core::{
    day::Day,
    learners::{Boost, BoostRules, Ridge, fit_boost, fit_ridge},
};

use crate::panel::StockView;

const PEERS: usize = 10;
const WINDOW: usize = 60;
const GROUPS: usize = 5;

/// One stock's log returns per session, oldest first.
pub struct Moves {
    pub stock: usize,
    pub r: Vec<f64>,
    /// Close to open.
    pub night: Vec<f64>,
    /// Open to close.
    pub day: Vec<f64>,
    /// What is left of `r` after the market's part.
    pub own: Vec<f64>,
    /// Slope on the average stock over 60 sessions.
    pub beta: f64,
}

/// The moves of those stocks that have n full sessions. Empty when fewer than 100 have.
pub fn describe(view: &StockView, stocks: &[usize], n: usize) -> Vec<Moves> {
    let m = n - 1;
    let moves = |&stock: &usize| {
        let s = view.stock(stock);
        let (c, o) = (view.tail(&s.c, n)?, view.tail(&s.o, n)?);
        let night: Vec<f64> = (0..m).map(|i| log(o[i + 1] / c[i])).collect();
        let day: Vec<f64> = (0..m).map(|i| log(c[i + 1] / o[i + 1])).collect();
        let r = night.iter().zip(&day).map(|(night, day)| night + day).collect();
        Some(Moves {
            stock,
            r,
            night,
            day,
            own: Vec::new(),
            beta: 0.0,
        })
    };
    let mut rows: Vec<Moves> = stocks.iter().filter_map(moves).collect();
    if rows.len() < 100 {
        return Vec::new();
    }
    let count = rows.len() as f64;
    let mut market = vec![0.0; m];
    for x in &rows {
        for (all, r) in market.iter_mut().zip(&x.r) {
            *all += r / count;
        }
    }
    let window = WINDOW as f64;
    let last = &market[m - WINDOW..];
    let mean = last.iter().fold(0.0, |s, x| s + x / window);
    let variance = last.iter().fold(0.0, |s, x| s + (x - mean) * (x - mean));
    for x in &mut rows {
        let r = &x.r[m - WINDOW..];
        let own_mean = r.iter().fold(0.0, |s, x| s + x / window);
        let shared = r
            .iter()
            .zip(last)
            .fold(0.0, |s, (r, all)| s + (r - own_mean) * (all - mean));
        x.beta = shared / variance;
        x.own = x.r.iter().zip(&market).map(|(r, all)| r - x.beta * all).collect();
    }
    rows
}

/// The ten stocks whose own movement went most together with each stock's over 60 sessions. Indexed by place in the
/// panel; empty for a stock that isn't in `rows`.
pub struct Peers(Vec<Vec<usize>>);

pub fn peers_of(rows: &[Moves], stocks: usize) -> Peers {
    let shapes: Vec<Vec<f32>> = rows
        .iter()
        .map(|x| {
            let e = jsnum::slice(&x.own, -(WINDOW as isize), isize::MAX);
            let mean = sum(e) / WINDOW as f64;
            let length = jsnum::or(e.iter().fold(0.0, |s, v| s + (v - mean) * (v - mean)).sqrt(), 1.0);
            e.iter().map(|v| ((v - mean) / length) as f32).collect()
        })
        .collect();
    let mut best: Vec<Vec<(usize, f64)>> = vec![Vec::with_capacity(PEERS + 1); rows.len()];
    let mut offer = |to: usize, other: usize, c: f64| {
        let list = &mut best[to];
        if list.len() < PEERS || c > list[list.len() - 1].1 {
            let place = list.iter().rposition(|x| x.1 >= c).map_or(0, |p| p + 1);
            list.insert(place, (other, c));
            list.truncate(PEERS);
        }
    };
    for i in 0..shapes.len() {
        for j in i + 1..shapes.len() {
            let c = shapes[i]
                .iter()
                .zip(&shapes[j])
                .fold(0.0, |s, (&a, &b)| s + f64::from(a) * f64::from(b));
            offer(i, j, c);
            offer(j, i, c);
        }
    }
    let mut peers = vec![Vec::new(); stocks];
    for (x, best) in rows.iter().zip(best) {
        peers[x.stock] = best.into_iter().map(|(other, _)| rows[other].stock).collect();
    }
    Peers(peers)
}

impl Peers {
    /// Average of a value over a stock's peers; not a number when fewer than five have one. `values` is indexed by
    /// place in the panel.
    pub fn mean(&self, stock: usize, values: &[f64]) -> f64 {
        let (mut total, mut n) = (0.0, 0);
        for &peer in &self.0[stock] {
            if values[peer].is_finite() {
                total += values[peer];
                n += 1;
            }
        }
        if n >= 5 { total / f64::from(n) } else { f64::NAN }
    }
}

/// One date to learn from: a column of ranks per input, and what each stock did.
pub struct Example {
    pub x: Vec<Vec<f32>>,
    pub y: Vec<f32>,
}

/// What the learners predict: each stock's return beyond that date's average, cut at ±limit. Rows without a return
/// are dropped.
pub fn example(x: &[Vec<f32>], returns: &[Option<f64>], limit: f64) -> Example {
    let keep: Vec<(usize, f64)> = returns
        .iter()
        .enumerate()
        .filter_map(|(i, r)| r.filter(|r| r.is_finite()).map(|r| (i, r)))
        .collect();
    let average = keep.iter().fold(0.0, |s, x| s + x.1) / keep.len() as f64;
    Example {
        x: x.iter()
            .map(|column| keep.iter().map(|&(i, _)| column[i]).collect())
            .collect(),
        y: keep
            .iter()
            .map(|x| (x.1 - average).clamp(-limit, limit) as f32)
            .collect(),
    }
}

/// A ridge regression and boosted trees.
pub struct Both {
    pub ridge: Ridge,
    pub boost: Boost,
}

pub fn fit_both(examples: &[Example]) -> Both {
    let y: Vec<f32> = examples.iter().flat_map(|e| &e.y).copied().collect();
    let inputs = examples.first().map_or(0, |e| e.x.len());
    let cols: Vec<Vec<f32>> = (0..inputs)
        .map(|j| examples.iter().flat_map(|e| &e.x[j]).copied().collect())
        .collect();
    let rules = BoostRules {
        trees: 100,
        rate: 0.05,
        depth: 3,
        min_leaf: 500,
        rows: 1.0,
        ..BoostRules::default()
    };
    Both {
        ridge: fit_ridge(&cols, &y, 0.01),
        boost: fit_boost(&cols, &y, &rules),
    }
}

impl Both {
    /// Average rank of both learners for `count` stocks.
    pub fn score(&self, x: &[Vec<f32>], count: usize) -> Vec<f32> {
        let a: Vec<f64> = (0..count).map(|i| self.ridge.predict(|j| x[j][i])).collect();
        let b: Vec<f64> = (0..count).map(|i| self.boost.predict(|j| x[j][i])).collect();
        ranks(&a)
            .iter()
            .zip(ranks(&b))
            .map(|(&a, b)| (f64::from(a) + f64::from(b)) as f32)
            .collect()
    }
}

/// A stock that may enter the book.
pub struct Candidate<'a> {
    pub stock: usize,
    pub sym: &'a str,
    pub beta: f64,
    pub score: f32,
}

/// Weights by stock: in each of five beta groups the `each` best are bought and the `each` worst sold; sizes add up
/// to 1. None when there are too few stocks.
pub fn balanced(mut rows: Vec<Candidate>, each: usize) -> Option<Vec<(usize, f64)>> {
    if rows.len() < GROUPS * each * 4 {
        return None;
    }
    rows.sort_by(|a, b| jsnum::ascending(&a.beta, &b.beta).then_with(|| a.sym.cmp(b.sym)));
    let size = 0.5 / each as f64 / GROUPS as f64;
    let mut weights = Vec::with_capacity(2 * each * GROUPS);
    let count = rows.len();
    for g in 0..GROUPS {
        let part = &mut rows[g * count / GROUPS..(g + 1) * count / GROUPS];
        part.sort_by(|a, b| jsnum::ascending(&b.score.into(), &a.score.into()).then_with(|| a.sym.cmp(b.sym)));
        weights.extend(part[..each].iter().map(|x| (x.stock, size)));
        weights.extend(part[part.len() - each..].iter().map(|x| (x.stock, -size)));
    }
    Some(weights)
}

/// The first day of a moment's quarter, in milliseconds since 1970.
pub fn quarter_of(t: i64) -> i64 {
    let (year, month, _) = Day::at(t).parts();
    Day::of(year, (month - 1) / 3 * 3 + 1, 1).start()
}

/// Standard deviation of a sample.
pub fn spread(a: &[f64]) -> f64 {
    let mean = sum(a) / a.len() as f64;
    (a.iter().fold(0.0, |s, v| s + (v - mean) * (v - mean)) / (a.len() - 1) as f64).sqrt()
}
