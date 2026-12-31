use map_core::{Compared, Future, Model, Question, Register, Study, Work, answer, compare_fully, study::leaks};

use super::*;
use crate::{made_up_market::Plan, market::HALF_HOUR};

fn question(id: &str) -> Question {
    let text = include_str!("../../../../docs/research/map/register/D11-D12.json");
    Register::parse(text).unwrap().question(id).unwrap().clone()
}

fn plan(falls: f64, seed: u64) -> Plan {
    Plan {
        stocks: 270,
        falls,
        seed,
        ..Plan::default()
    }
}

fn asked(id: &str, span: usize, plan: Plan) -> (Compared, map_core::Answer) {
    let question = question(id);
    let rows = rows(&plan.market(), span);
    let model: Model = question.model().unwrap();
    let compared = compare_fully(&rows.view(), &question.folds, model, &question);
    let answer = answer(&compared.points, &question).unwrap();
    (compared, answer)
}

#[test]
fn a_fall_that_follows_a_turn_is_found_for_a_day_and_a_week() {
    let (day, found) = asked("D11", 1, plan(2.5, 1));
    assert!(found.mean > 0.0 && found.p < 1e-3, "{found:?}");
    let (without, with) = day.log_loss.unwrap();
    assert!(with < without);
    let week = Plan {
        lasts: 5,
        ..plan(6.0, 1)
    };
    let (_, found) = asked("D12", 5, week);
    assert!(found.mean > 0.0 && found.p < 0.01, "{found:?}");
}

#[test]
fn without_a_link_nothing_is_found() {
    for seed in [2, 3] {
        for (id, span) in [("D11", 1), ("D12", 5)] {
            let (_, found) = asked(id, span, plan(0.0, seed));
            assert!(found.p > 0.01, "{id} {found:?}");
        }
    }
}

struct Shifted {
    market: Market,
    span: usize,
    ahead: usize,
}

impl Study for Shifted {
    fn id(&self) -> &str {
        "D11"
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        Ok(Work::Rows(shifted(&self.market.after(future), self.span, self.ahead)))
    }

    fn data(&self) -> String {
        "made up".into()
    }
}

#[test]
fn the_leak_check_is_silent_and_notices_facts_of_the_next_session() {
    for (id, span) in [("D11", 1), ("D12", 5)] {
        for (ahead, leaking) in [(0, false), (1, true)] {
            let study = Shifted {
                market: plan(2.5, 1).market(),
                span,
                ahead,
            };
            let work = study.work(None).unwrap();
            let found = leaks(&study, &question(id), &work).unwrap();
            assert_eq!(!found.is_empty(), leaking, "{id} {ahead}: {found:?}");
        }
    }
}

/// Every definition once more, the slow way, on one day.
#[test]
fn the_facts_are_what_the_words_say() {
    let market = plan(2.5, 4).market();
    let rows = rows(&market, 1);
    let view = rows.view();
    let i = 700;
    let row = view.iter().find(|r| r.t == market.sessions[i].close).unwrap();
    let close = &market.index.close;
    let index_place = |i: usize| (1..=90).filter(|b| close[i - b] < close[i]).count() as f64 / 90.0;
    let share = |i: usize| {
        // Stocks 0 and 1 are one company, so stock 1 doesn't count.
        let up = (0..270).filter(|&n| n != 1 && market.stocks[n].close[i] > market.stocks[n].close[i - 1]);
        up.count() as f64 / 269.0
    };
    let stocks_place = |i: usize| (1..=90).filter(|b| share(i - b) < share(i)).count() as f64 / 90.0;
    let near = |a: f32, b: f64| assert!((f64::from(a) - b).abs() < 1e-5, "{a} {b}");
    near(row.base[0], index_place(i));
    near(row.base[1], stocks_place(i));
    let index_change = index_place(i) - index_place(i - 3);
    let stocks_change = stocks_place(i) - stocks_place(i - 3);
    near(row.new[0], index_change);
    near(row.new[1], stocks_change);
    near(row.new[4], stocks_change * (index_place(i) - 0.5));
    let bars = &market.index.bars[i];
    let night = (market.index.open[i] / close[i - 1]).ln();
    let sum: f64 = night * night + bars.iter().map(|b| (b.2 / b.1).ln().powi(2)).sum::<f64>();
    assert!((f64::from(row.base[2]) - 1e4 * (sum / 79.0).sqrt()).abs() < 0.01);
}

#[test]
fn the_outcome_starts_with_the_first_price_after_the_close() {
    let mut market = plan(0.0, 5).market();
    let i = 700;
    let of = |market: &Market| {
        let rows = rows(market, 1);
        let row = *rows.view().iter().find(|r| r.t == market.sessions[i].close).unwrap();
        (row.end, row.y)
    };
    let unit = unit(&market, i, 1);
    let (start, close) = (market.index.traded[i], market.index.close[i]);
    // The next close is three units below today's: a fall.
    market.index.close[i + 1] = close * (-3.0 * unit).exp();
    assert_eq!(of(&market), (market.sessions[i + 1].close, 1.0));
    // Nearly all of it came before the first price that could be had.
    market.index.after[i].1 = start * (-2.5 * unit).exp();
    assert_eq!(of(&market).1, 0.0);
    // Without a price after the close there is no outcome, and the close doesn't take its place.
    market.index.after[i].1 = f64::NAN;
    assert!(of(&market).1.is_nan());
    assert!(
        market
            .index
            .after
            .iter()
            .zip(&market.sessions)
            .all(|(a, s)| a.0 >= s.close && a.0 < s.close + HALF_HOUR)
    );
}

#[test]
fn a_dividend_is_no_fall() {
    let mut market = plan(0.0, 5).market();
    let before = next(&market, 700, 1);
    // SPY pays 2%: the price as traded falls, and all earlier adjusted prices are lowered instead.
    for x in &mut market.index.close[..=700] {
        *x *= 0.98;
    }
    let paid = next(&market, 700, 1);
    assert!((paid - before - (1.0f64 / 0.98).ln()).abs() < 1e-12, "{paid} {before}");
}

#[test]
fn strong_and_weak_days_are_listed_with_what_came_after() {
    let mut market = plan(0.0, 6).market();
    let i = 800;
    market.index.close[i] = market.index.close[i - 1] * 1.05;
    for s in &mut market.stocks[..200] {
        s.close[i] = s.close[i - 1] * 0.99;
    }
    let days = strong_and_weak(&market);
    assert!(
        days.iter()
            .any(|d| d.0 == i && (d.1 - 1.05f64.ln()).abs() < 1e-12 && d.2 < 0.5)
    );
    let text = table(&market);
    let line = text.lines().find(|l| l.contains(&market.sessions[i].date)).unwrap();
    assert_eq!(line.split('|').count(), 9, "{line}");
    assert!(days.iter().all(|d| market.year(d.0) >= 2018));
}

#[test]
fn a_missing_stock_is_not_a_falling_one() {
    let mut market = plan(0.0, 7).market();
    let i = 800;
    for (n, s) in market.stocks.iter_mut().enumerate() {
        s.close[i] = if n < 10 { f64::NAN } else { s.close[i - 1] * 1.01 };
    }
    assert_eq!(rising(&market)[i], 1.0);
    for s in &mut market.stocks[..30] {
        s.close[i] = f64::NAN;
    }
    assert!(rising(&market)[i].is_nan(), "fewer than half of the 500");
}
