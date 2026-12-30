//! T14: ranking stocks for a week, after `lab/stocks/weekly.js`, which gives the reason, the inputs and the costs.
//!
//! Every fifth session, ten minutes before the opening, 1,000 busy stocks are ranked by ridge regression and
//! boosted trees on 21 facts from closed sessions. The book holds 50 long and 50 short from that opening to the one
//! five sessions later. The models are refitted each quarter on all earlier dates, first after 104.

use std::collections::BTreeSet;

use jsnum::{log, ranks, slice, sum};
use lab_core::{
    judge::Judge,
    run::{Info, Outcome, Pick, Theory},
    sealed::{self, Market, Periods},
};
use rayon::prelude::*;
use store::Stocks;

use crate::{
    model::{
        Both, Candidate, Example, Moves, Peers, balanced, describe, example, fit_both, peers_of, quarter_of, spread,
    },
    panel::{Stock, StockPanel},
};

const SIDE: f64 = 0.0005;
const BORROW: f64 = 0.01 / 52.0;
/// How many of the busiest stocks may enter.
const TOP: usize = 1000;
const NEED: usize = 253;
const STEP: usize = 5;
const FIRST_FIT: usize = 104;
const BEFORE: i64 = 600_000;
/// The peers are renewed every this many sessions.
const PEER_SESSIONS: usize = 20;
const INPUTS: usize = 21;

pub struct Weekly;

/// Weights by place in the panel: what to hold now, and what was held before.
#[derive(Clone, Debug)]
pub struct Books {
    now: Vec<(usize, f64)>,
    before: Vec<(usize, f64)>,
}

struct Facts {
    stocks: Vec<usize>,
    beta: Vec<f64>,
    /// A column of ranks per input.
    x: Vec<Vec<f32>>,
}

/// The last n values.
fn last(a: &[f64], n: isize) -> &[f64] {
    slice(a, -n, isize::MAX)
}

fn largest(a: &[f64]) -> f64 {
    a.iter().fold(f64::NEG_INFINITY, |m, &x| jsnum::max(m, x))
}

fn decision(panel: &StockPanel, i: usize) -> i64 {
    panel.days[i].open - BEFORE
}

fn peers(panel: &StockPanel, block: usize) -> Option<Peers> {
    let view = panel.at(decision(panel, block * PEER_SESSIONS));
    let rows = describe(&view, &view.liquid(TOP), 64);
    (!rows.is_empty()).then(|| peers_of(&rows, panel.stocks.len()))
}

fn facts(panel: &StockPanel, i: usize, peers: &Peers) -> Option<Facts> {
    let view = panel.at(decision(panel, i));
    let rows = describe(&view, &view.liquid(TOP), NEED);
    if rows.is_empty() {
        return None;
    }
    let by_stock = |value: &dyn Fn(&Moves) -> f64| {
        let mut values = vec![f64::NAN; panel.stocks.len()];
        for x in &rows {
            values[x.stock] = value(x);
        }
        values
    };
    let r5 = by_stock(&|x| sum(last(&x.r, 5)));
    let r21 = by_stock(&|x| sum(last(&x.r, 21)));
    let night21 = by_stock(&|x| sum(last(&x.night, 21)));
    let raw: Vec<[f64; INPUTS]> = rows
        .iter()
        .map(|x| {
            let (s, r, own) = (x.stock, &x.r[..], &x.own[..]);
            let stock = view.stock(s);
            let closes = view.tail(&stock.c, NEED).expect("described above");
            let volume = view.tail(&stock.v, 60);
            let dollars = stock.dv[view.known - 1];
            let push = last(r, 21).iter().fold(0.0, |s, x| s + x.abs());
            [
                r[r.len() - 1] / spread(slice(r, -21, -1)), // yesterday's return / its 20-day spread
                sum(last(own, 5)),                          // own movement, 5 days
                sum(last(own, 21)),                         // own movement, 21 days
                r5[s] - peers.mean(s, &r5),                 // 5 days beyond peers
                sum(slice(r, -252, -21)),                   // months 2 to 12
                sum(slice(r, -126, -21)),                   // months 2 to 6
                closes[NEED - 1] / largest(closes),         // price / highest close of a year
                spread(last(r, 21)),                        // spread of 21 daily returns
                spread(r),                                  // spread of 252 daily returns
                spread(last(own, 60)),                      // spread of own movement, 60 days
                x.beta,                                     // market sensitivity
                largest(last(r, 21)),                       // best day of 21
                sum(last(&x.day, 21)),                      // day part, 21 days
                night21[s],                                 // night part, 21 days
                peers.mean(s, &r21),                        // peers, 21 days
                peers.mean(s, &r5),                         // peers, 5 days
                peers.mean(s, &night21),                    // peers' night part, 21 days
                volume.map_or(f64::NAN, |v| log(sum(&v[55..]) / 5.0 / (sum(v) / 60.0))), // volume of 5 days / 60 days
                dollars,                                    // dollar volume
                push / dollars,                             // movement of 21 days per dollar traded in 60
                sum(&r[..21]),                              // the same month a year ago
            ]
        })
        .collect();
    Some(Facts {
        stocks: rows.iter().map(|x| x.stock).collect(),
        beta: rows.iter().map(|x| x.beta).collect(),
        x: (0..INPUTS)
            .map(|j| ranks(&raw.iter().map(|q| q[j]).collect::<Vec<_>>()))
            .collect(),
    })
}

/// Opening to opening over five sessions from i. A stock that is halted then leaves at its next opening within 20
/// sessions. One that never trades again leaves at its last price; if it had lost half its value in 60 sessions it
/// went bankrupt rather than being bought, and a long position loses everything. None when it never opened. No
/// session after `until` is read.
///
/// As in the JavaScript, a late exit doesn't move the end of the bet, so it could reach into the next period. It never
/// does: none of the 13,897 positions of the first period left late.
pub fn held(stock: &Stock, i: usize, long: bool, until: usize) -> Option<f64> {
    let (o, c) = (&stock.o, &stock.c);
    let from = o[i];
    if from.is_nan() || from <= 0.0 {
        return None;
    }
    let end = (i + STEP + 20).min(o.len() - 1).min(until);
    if let Some(k) = (i + STEP..=end).find(|&k| o[k] > 0.0) {
        return Some(o[k] / from - 1.0);
    }
    let k = (i..i + STEP).rev().find(|&k| c[k] > 0.0)?;
    let bankrupt = long && c[k] < 0.5 * c[k.saturating_sub(60)];
    Some(if bankrupt { -1.0 } else { c[k] / from - 1.0 })
}

/// The model of a quarter: learns from every date whose hold had ended before the quarter began. From a stock that
/// was halted then it learns only what was known.
fn model(panel: &StockPanel, facts: &[Option<Facts>], start: i64) -> Option<Both> {
    let days = &panel.days;
    let until = days.partition_point(|d| d.open < start).checked_sub(1)?;
    let past: Vec<Example> = facts
        .iter()
        .enumerate()
        .map(|(step, f)| (step * STEP, f))
        .take_while(|(i, _)| i + STEP < days.len() && days[i + STEP].open < start)
        .filter_map(|(i, f)| f.as_ref().map(|f| (i, f)))
        .map(|(i, f)| {
            let returns: Vec<Option<f64>> = f
                .stocks
                .iter()
                .map(|&s| held(&panel.stocks[s], i, false, until))
                .collect();
            example(&f.x, &returns, 0.2)
        })
        .collect();
    (past.len() >= FIRST_FIT).then(|| fit_both(&past))
}

impl Theory for Weekly {
    type Data = Stocks;
    type World = StockPanel;
    type More = Books;

    fn info(&self) -> Info {
        Info {
            id: "T14",
            round: 3,
            title: "Stocks ranked for five sessions by a model on 21 inputs, 50 long and 50 short",
            market: Market::Stocks,
            // It failed the first period, so nobody has seen its second one, and that look can be spent only once.
            // Nothing here can open it, not even to compare the two languages. The gate leaves it out for that reason.
            periods: Periods {
                confirm: None,
                ..sealed::STOCKS
            },
            block: 13,
            two_sided: false,
            judge: Judge::UntilT27,
        }
    }

    fn load(&self, from: &Stocks) -> Result<StockPanel, String> {
        StockPanel::load(from, TOP)
    }

    fn moments(&self, panel: &StockPanel) -> Vec<i64> {
        (0..panel.days.len().saturating_sub(STEP))
            .step_by(STEP)
            .map(|i| decision(panel, i))
            .collect()
    }

    fn decide(&self, panel: &StockPanel, moments: &[i64]) -> Vec<Vec<Pick<Books>>> {
        let session = |t: &i64| {
            let i = panel.days.partition_point(|d| d.open - BEFORE < *t);
            assert!(
                i < panel.days.len() && decision(panel, i) == *t && i % STEP == 0,
                "not a decision moment"
            );
            i
        };
        let sessions: Vec<usize> = moments.iter().map(session).collect();
        let Some(&end) = sessions.iter().max() else {
            return Vec::new();
        };

        let blocks: Vec<Option<Peers>> = (0..=end / PEER_SESSIONS)
            .into_par_iter()
            .map(|b| peers(panel, b))
            .collect();
        let facts: Vec<Option<Facts>> = (0..=end / STEP)
            .into_par_iter()
            .map(|step| step * STEP)
            .map(|i| {
                if i >= NEED {
                    facts(panel, i, blocks[i / PEER_SESSIONS].as_ref()?)
                } else {
                    None
                }
            })
            .collect();

        let wanted: BTreeSet<usize> = sessions
            .iter()
            .flat_map(|&i| [Some(i), i.checked_sub(STEP)])
            .flatten()
            .collect();
        let books: Vec<usize> = wanted.into_iter().filter(|i| facts[i / STEP].is_some()).collect();
        let quarter = |i: usize| quarter_of(panel.days[i].open);
        let quarters: Vec<i64> = books
            .iter()
            .map(|&i| quarter(i))
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect();
        let models: Vec<Option<Both>> = quarters.par_iter().map(|&start| model(panel, &facts, start)).collect();
        let book = |&i: &usize| {
            let f = facts[i / STEP].as_ref()?;
            let model = models[quarters.binary_search(&quarter(i)).ok()?].as_ref()?;
            let score = model.score(&f.x, f.stocks.len());
            let rows = (0..f.stocks.len()).map(|q| Candidate {
                stock: f.stocks[q],
                sym: &panel.stocks[f.stocks[q]].sym,
                beta: f.beta[q],
                score: score[q],
            });
            balanced(rows.collect(), 10)
        };
        let filled: Vec<Option<Vec<(usize, f64)>>> = books.par_iter().map(book).collect();
        let at = |i: usize| books.binary_search(&i).ok().and_then(|p| filled[p].clone());
        sessions
            .iter()
            .map(|&i| {
                let (now, before) = (at(i), i.checked_sub(STEP).and_then(at));
                if now.is_none() && before.is_none() {
                    return Vec::new();
                }
                let more = Books {
                    now: now.unwrap_or_default(),
                    before: before.unwrap_or_default(),
                };
                vec![Pick {
                    key: "BOOK".into(),
                    side: 1.0,
                    more,
                }]
            })
            .collect()
    }

    fn outcome(&self, panel: &StockPanel, t: i64, pick: &Pick<Books>) -> Option<Outcome> {
        let i = panel.days.partition_point(|d| d.open - BEFORE < t);
        /// Stock, weight and return of every position that could be opened, and the return of them all.
        fn run(panel: &StockPanel, weights: &[(usize, f64)], from: usize) -> (Vec<(usize, f64, f64)>, f64) {
            let rows: Vec<(usize, f64, f64)> = weights
                .iter()
                .filter_map(|&(s, w)| Some((s, w, held(&panel.stocks[s], from, w > 0.0, usize::MAX)?)))
                .collect();
            let ret = rows.iter().fold(0.0, |sum, x| sum + x.1 * x.2);
            (rows, ret)
        }
        let weight = |rows: &[(usize, f64)], s: usize| rows.iter().find(|x| x.0 == s).map(|x| x.1);
        let (next, ret) = run(panel, &pick.more.now, i);
        let (last, last_ret) = i
            .checked_sub(STEP)
            .map_or_else(Default::default, |k| run(panel, &pick.more.before, k));
        let old: Vec<(usize, f64)> = last
            .iter()
            .map(|x| (x.0, x.1 * (1.0 + x.2) / (1.0 + last_ret)))
            .collect();
        let target: Vec<(usize, f64)> = next.iter().map(|x| (x.0, x.1)).collect();
        let fresh = target.iter().filter(|x| weight(&old, x.0).is_none());
        let traded = old
            .iter()
            .fold(0.0, |s, x| s + (weight(&target, x.0).unwrap_or(0.0) - x.1).abs());
        let traded = fresh.fold(traded, |s, x| s + x.1.abs());
        let short = target.iter().filter(|x| x.1 < 0.0).fold(0.0, |s, x| s - x.1);
        Some(Outcome {
            ret,
            cost: SIDE * traded + BORROW * short,
            start: Some(panel.days[i].open),
            end: panel.days[i + STEP].open,
            base: None,
        })
    }
}
