//! The event studies on made-up markets whose truth is known. No market data is read here.

mod described;
mod made_up;
mod register;

use std::sync::Arc;

use facts::inputs::{Hourly, Inputs};
use lab_core::day::{DAY, Day, HOUR};
use made_up::{Given, Kind, Truth, session_market};
use map_core::{
    Answer, Future, Point, Study, Work, answer,
    numbers::Rng,
    study::{fits, leaks},
};
use map_crypto::{
    equals::Limit,
    events::{
        Asked, Compared, Events, Trick,
        market::{After, World},
    },
};

/// The market in which a question's events happen. `effect`: what the event does more than the others, in the direction of the bet.
fn market(id: &str, effect: f64, seed: u64) -> Truth {
    let asked = Asked::of(id);
    let bp = effect * asked.with;
    let (kind, marked, others) = match id {
        "C01" | "G01" | "G02" => (Kind::Hourly, bp, 0.0),
        // Its events are the ones without the mark.
        "C02" => (Kind::Hourly, 0.0, bp),
        // It counts every four hours for as long as the fall is part of the last day.
        "E01" => (Kind::Crash, 6.0 * bp, 6.0 * bp),
        "E02" => (Kind::Crash, bp, bp),
        "E03" | "E04" => (Kind::Crash, bp, 0.0),
        "E05" => (Kind::Together, bp, 0.0),
        "C15" => (Kind::Forced, bp, 0.0),
        "G04" => (Kind::Early, effect, 0.0),
        _ => panic!("another market"),
    };
    let (from, days) = match id {
        "C15" => (Day::of(2020, 1, 1), 1050),
        "E04" => (Day::of(2021, 12, 1), 700),
        "G01" => (Day::of(2022, 3, 1), 400),
        "G02" => (Day::of(2022, 11, 15), 300),
        "E01" | "E02" | "E03" => (Day::of(2020, 9, 1), 750),
        _ => (Day::of(2020, 9, 1), 420),
    };
    Truth {
        kind,
        from,
        days,
        seed,
        marked,
        others,
        span: if id == "E01" { 24 } else { (asked.span / HOUR) as usize },
    }
}

fn given(id: &str, effect: f64, seed: u64) -> Given {
    if id == "E06" {
        session_market(Day::of(2020, 9, 1), 420, effect, seed)
    } else {
        Given::new(market(id, effect, seed).inputs())
    }
}

fn study(id: &str, given: Given, trick: Trick) -> Events {
    let asked = Asked::of(id);
    Events::with(asked, Arc::new(given), asked.limit(), trick)
}

fn points(study: &Events) -> Vec<Point> {
    let work = study.work(None).expect("work");
    fits(study, &study.asked.question(), &work).expect("the work fits its question");
    match work {
        Work::Points(points) => points,
        Work::Rows(_) => unreachable!("events hand over points"),
    }
}

/// The judge's answer without his least number of dates, which these short markets can't reach.
fn judged(study: &Events) -> Answer {
    let mut question = study.asked.question();
    (question.least, question.least_days) = (20, 0);
    answer(&points(study), &question).unwrap_or_else(|e| panic!("{}: {e}", study.id()))
}

/// A question, the effect that is planted for it in bp, and the share of it that must be found. For E06 it is the share of the rest that
/// comes back, and what is found is in bp of a position.
const PLANTED: [(&str, f64, std::ops::Range<f64>); 12] = [
    ("C01", 120.0, 0.75..1.25),
    ("C02", 120.0, 0.7..1.2),
    // Other large forced sales, that nothing follows, are among its waves.
    ("C15", 120.0, 0.5..1.0),
    ("E01", 120.0, 0.75..1.25),
    ("E02", 250.0, 0.65..1.35),
    ("E03", 350.0, 0.5..1.3),
    // Stronger than E03: few dates in a short market, and the judge makes the error of event questions a quarter larger.
    ("E04", 500.0, 0.5..1.5),
    ("E05", 120.0, 0.8..1.4),
    ("E06", 0.5, 16.0..32.0),
    // Every tenth unmarked fall has its condition by chance, and some marked ones have it not.
    ("G01", 160.0, 0.4..1.1),
    // A third of the unmarked falls have its condition by chance.
    ("G02", 80.0, 0.3..0.9),
    ("G04", 400.0, 0.75..1.4),
];

#[test]
fn a_planted_effect_is_found_with_its_size() {
    for (id, effect, found) in PLANTED {
        let a = judged(&study(id, given(id, effect, 1), Trick::default()));
        println!(
            "{id}: {:.1} ± {:.1} of {effect}, p {:.5}, {} dates",
            a.mean, a.error, a.p, a.dates
        );
        assert!(a.p < 0.002, "{id}: p {}", a.p);
        let share = a.mean / effect;
        assert!(found.contains(&share), "{id}: found {:.1} of {effect}", a.mean);
    }
}

/// Six markets for each question: what one market shows by chance is left out by the average.
#[test]
fn nothing_is_found_where_nothing_was_planted() {
    for (id, ..) in PLANTED {
        let look = look(10..16, |seed| study(id, given(id, 0.0, seed), Trick::default()));
        println!("{id}: {:.1} ± {:.1} on average", look.mean, look.error / 6_f64.sqrt());
        assert!(
            look.mean.abs() < 3.5 * look.error / 6_f64.sqrt(),
            "{id}: {:.1} on average",
            look.mean
        );
    }
}

struct Look {
    mean: f64,
    scatter: f64,
    error: f64,
    low: usize,
}

fn look(seeds: std::ops::Range<u64>, study: impl Fn(u64) -> Events) -> Look {
    let all: Vec<Answer> = seeds.map(|seed| judged(&study(seed))).collect();
    let n = all.len() as f64;
    let mean = all.iter().map(|a| a.mean).sum::<f64>() / n;
    Look {
        mean,
        scatter: (all.iter().map(|a| (a.mean - mean).powi(2)).sum::<f64>() / (n - 1.0)).sqrt(),
        error: all.iter().map(|a| a.error).sum::<f64>() / n,
        low: all.iter().filter(|a| a.p <= 0.05).count(),
    }
}

/// Not a check but a look: is anything handed out where nothing was planted, and is the judge's error the true one? Its table is in
/// docs/research/map/events-data.md. These markets last until the end of 2023, as the real one does. `ASK=C01,E03` asks only these, and
/// `AGE=90` lets a comparison serve for so many days.
#[test]
#[ignore = "takes minutes"]
fn many_markets_without_an_effect() {
    let word = |name: &str| std::env::var(name).unwrap_or_default();
    let (only, age) = (word("ASK"), word("AGE").parse::<i64>().map(|days| days * DAY));
    for (id, ..) in PLANTED {
        if !only.is_empty() && !only.contains(id) {
            continue;
        }
        let asked = Asked::of(id);
        let mut limit = asked.limit();
        limit.age = age.clone().unwrap_or(limit.age);
        let l = look(300..420, |seed| {
            let given = if id == "E06" {
                given(id, 0.0, seed)
            } else {
                let mut market = market(id, 0.0, seed);
                market.days = (Day::of(2024, 1, 1).start() - market.from.start()) / DAY;
                Given::new(market.inputs())
            };
            Events::with(asked, Arc::new(given), limit, Trick::default())
        });
        println!(
            "| {id} | {:.1} ± {:.1} | {:.1} | {:.1} | {} of 120 |",
            l.mean,
            l.scatter / 120_f64.sqrt(),
            l.scatter,
            l.error,
            l.low
        );
    }
}

#[test]
fn no_decision_knows_the_future_and_a_fact_from_the_next_hour_is_caught() {
    for (id, effect, _) in PLANTED {
        let found = |ahead: usize| {
            let study = study(id, given(id, effect, 3), Trick { ahead });
            let work = study.work(None).expect("work");
            leaks(&study, &study.asked.question(), &work).expect("the check runs")
        };
        assert_eq!(found(0), Vec::<String>::new(), "{id}");
        // The check sees E06's position only through its gain, and that only when it is over. The next test looks at the position.
        assert!(
            id == "E06" || !found(1).is_empty(),
            "{id}: a fact from the next hour isn't noticed"
        );
    }
}

#[test]
fn the_position_after_an_hour_of_nasdaq_knows_nothing_of_the_next() {
    let wrong = |ahead: usize| {
        let study = study("E06", given("E06", 0.5, 3), Trick { ahead });
        let now = study.positions(None).expect("positions");
        let differs = |i: usize| {
            let cut = now[i * now.len() / 10].0;
            let then = study
                .positions(Some(&Future::new(cut, false, i as u64)))
                .expect("positions");
            assert_ne!(now, then);
            let until = |all: &[(i64, u32, f64)]| -> Vec<_> { all.iter().filter(|p| p.0 <= cut).copied().collect() };
            until(&now) != until(&then)
        };
        (1..10).filter(|&i| differs(i)).count()
    };
    assert_eq!(wrong(0), 0);
    // A position that is cut at ±1 either way stays the same.
    assert!(wrong(1) > 5, "only {} of 9", wrong(1));
}

/// The market with another future: from `cut` on every number is another one, or there is none.
fn from_there_on(given: &Given, cut: i64, gone: bool) -> Given {
    let mut rng = Rng::new(cut as u64);
    let mut other = Given {
        inputs: given.inputs.clone(),
        funds: given.funds.clone(),
    };
    let later = |hour: i32| i64::from(hour) * HOUR >= cut;
    let mut by = move || (0.2 * rng.normal()).exp() as f32;
    for coin in &mut other.inputs.coins {
        if gone {
            coin.futures.retain(|b| !later(b.hour));
            coin.spot.retain(|b| !later(b.hour));
            coin.premium.retain(|b| !later(b.hour));
            coin.held.retain(|b| !later(b.hour));
            coin.depth.retain(|b| !later(b.hour));
            coin.forced.retain(|b| !later(b.hour));
            coin.funding.retain(|b| b.t < cut);
            continue;
        }
        for b in coin.futures.iter_mut().chain(&mut coin.spot).filter(|b| later(b.hour)) {
            let (price, dollars) = (by(), by());
            (b.o, b.h, b.l, b.c) = (b.o * price, b.h * price, b.l * price, b.c * price);
            (b.dollars, b.bought) = (b.dollars * dollars, b.bought * dollars * by().min(1.0));
        }
        coin.premium
            .iter_mut()
            .filter(|b| later(b.hour))
            .for_each(|b| b.c *= -by());
        coin.held
            .iter_mut()
            .filter(|b| later(b.hour))
            .for_each(|b| b.contracts *= by());
        coin.forced
            .iter_mut()
            .filter(|b| later(b.hour))
            .for_each(|b| b.x *= 50.0 * by());
        coin.funding
            .iter_mut()
            .filter(|b| b.t >= cut)
            .for_each(|b| b.rate *= -by());
        for b in coin.depth.iter_mut().filter(|b| later(b.hour)) {
            (b.below, b.above) = (b.below * by(), b.above * by());
        }
    }
    other
}

/// The leak check doesn't look at the comparisons, so they are looked at here: the raw data is changed or cut off, and everything is
/// built again from it, the table of facts too.
#[test]
fn events_and_their_equal_moves_stay_the_same_whatever_comes_later() {
    for (id, effect, _) in PLANTED {
        if !Asked::of(id).compares() {
            continue;
        }
        let given = given(id, effect, 4);
        let all = |given: Given, ahead: usize| study(id, given, Trick { ahead }).compared(None).expect("events");
        let copy = |g: &Given| Given {
            inputs: g.inputs.clone(),
            funds: g.funds.clone(),
        };
        let differ = |ahead: usize| {
            let now = all(copy(&given), ahead);
            assert!(now.len() > 20, "{id}: only {} events", now.len());
            let mut wrong = 0;
            for i in 1..5 {
                let cut = now[i * now.len() / 5].event.0;
                let then = all(from_there_on(&given, cut, i % 2 == 0), ahead);
                let until = |list: &[Compared]| -> Vec<Compared> {
                    list.iter().filter(|c| c.event.0 <= cut).cloned().collect()
                };
                wrong += usize::from(until(&now) != until(&then));
                assert!(
                    ahead > 0 || i % 2 == 0 || now != then,
                    "{id}: the future wasn't changed"
                );
            }
            wrong
        };
        assert_eq!(differ(0), 0, "{id}: the choice knows what comes later");
        assert!(differ(1) > 0, "{id}: the test is blind");
    }
}

/// Every event's five are earlier, over, and of the same direction by the rule that asks for one.
#[test]
fn equal_moves_are_over_before_the_event() {
    for (id, effect, _) in PLANTED {
        let asked = Asked::of(id);
        for c in study(id, given(id, effect, 5), Trick::default())
            .compared(None)
            .expect("events")
        {
            assert_eq!(c.equals.len(), 5);
            for (k, e) in c.equals.iter().enumerate() {
                assert!(e.0 + asked.span < c.event.0, "{id}: {e:?} wasn't over at {:?}", c.event);
                assert!(!c.equals[..k].contains(e), "{id}: {e:?} twice");
            }
        }
    }
}

#[test]
fn one_comparison_serves_no_more_moments_than_the_limit_says() {
    let given = |seed| given("C01", 0.0, seed);
    let with = |limit: Limit| {
        Events::with(Asked::of("C01"), Arc::new(given(6)), limit, Trick::default())
            .counts()
            .expect("counts")
            .tally
    };
    let (free, held) = (
        with(Limit::NONE),
        with(Limit {
            moments: 3,
            ..Limit::NONE
        }),
    );
    assert!(free.most > 3 && held.most == 3, "{} and {}", free.most, held.most);
    assert!(held.kept < free.kept && held.too_few_by_limit > 0, "{held:?}");
}

fn world(change: impl Fn(&mut Inputs)) -> (World, Vec<Hourly>) {
    let mut inputs = market("C01", 0.0, 7).inputs();
    change(&mut inputs);
    let rows = inputs.coins[4].futures.clone();
    (World::new(inputs), rows)
}

/// What came after each of a coin's hours, with the raw bar of the decision's hour.
fn after(world: &World, hour: usize, span: i64) -> Option<After> {
    let coin = world.table.coin("C04USDT").expect("made up");
    let rows = world.rows(&[(coin, hour)], &["rest-1h-units"], 0).expect("rows");
    world.finish(rows, span).expect("rows")[0].after
}

#[test]
fn the_entry_is_the_first_price_after_the_decision_and_the_gain_is_that_of_the_prices() {
    let (world, bars) = world(|_| ());
    for hour in [2000, 5000, 7001] {
        let t = world.table.hours[hour];
        let i = bars.iter().position(|b| i64::from(b.hour) * HOUR == t).expect("a bar");
        let after = after(&world, hour, 4 * HOUR).expect("an outcome");
        assert_eq!(after.entered, t);
        assert_eq!(after.over(), t + 4 * HOUR);
        let gain = 1e4 * f64::from(bars[i + 4].o / bars[i].o - 1.0);
        assert!(
            (f64::from(after.coin.x) - gain).abs() < 0.1,
            "{} instead of {gain}",
            after.coin.x
        );
        assert!(!after.stopped);
    }
}

#[test]
fn an_hour_without_a_trade_gives_no_entry_and_a_stopped_contract_is_known_a_day_later() {
    let hour = 5000;
    let (whole, _) = world(|_| ());
    let t = whole.table.hours[hour];
    let (quiet, _) = world(|inputs| {
        // An hour without a trade repeats the old price. That is no price to buy at.
        for b in inputs.coins[4]
            .futures
            .iter_mut()
            .filter(|b| i64::from(b.hour) * HOUR == t)
        {
            (b.trades, b.dollars, b.bought) = (0.0, 0.0, 0.0);
        }
    });
    assert_eq!(after(&quiet, hour, 4 * HOUR), None);
    let (stopped, bars) = world(|inputs| {
        inputs.coins[4]
            .futures
            .retain(|b| i64::from(b.hour) * HOUR < t + 2 * HOUR)
    });
    let after = after(&stopped, hour, 4 * HOUR).expect("it left at its last price");
    assert!(after.stopped);
    assert_eq!(after.over(), t + 4 * HOUR + DAY);
    let gain = 1e4 * f64::from(bars[bars.len() - 1].c / bars[bars.len() - 2].o - 1.0);
    assert!(
        (f64::from(after.coin.x) - gain).abs() < 0.1,
        "{} instead of {gain}",
        after.coin.x
    );
}

#[test]
fn an_old_price_of_a_fund_is_no_price() {
    let whole = given("E06", 0.5, 8);
    let times = |given: Given| -> Vec<i64> {
        points(&study("E06", given, Trick::default()))
            .iter()
            .map(|p| p.t)
            .collect()
    };
    let all = times(Given {
        inputs: whole.inputs.clone(),
        funds: whole.funds.clone(),
    });
    // The dollar trades for the last time ten minutes before a full hour, and again five minutes after it.
    let t = *all[all.len() / 2..]
        .iter()
        .find(|&&t| t % DAY == 17 * HOUR)
        .expect("an hour");
    let mut quiet = whole;
    quiet.funds[1].retain(|b| b.t < t - 10 * 60_000 || b.t > t + 5 * 60_000);
    let gone: Vec<i64> = {
        let left = times(quiet);
        all.into_iter().filter(|t| !left.contains(t)).collect()
    };
    assert_eq!(gone, [t - HOUR, t, t + HOUR]);
}
