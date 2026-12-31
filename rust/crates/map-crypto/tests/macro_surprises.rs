//! F01 to F03 on made-up releases whose answer is known.

mod common;

use std::sync::Arc;

use common::{found_leaks, judge, question};
use facts::inputs::{Gap, Hourly, Inputs, RawCoin, Settled};
use lab_core::day::{DAY, Day, HOUR};
use macro_data::new_york;
use map_core::{Description, Study, Work, numbers::Rng};
use map_crypto::{
    macro_surprises::{
        Duration, Fall, Funds, Others, Positioning, Release, Rest, Source, WAIT, World, below_earlier, events, lasted,
        positions, releases,
    },
    near::{COINS, Eye, FROM, MINUTE, Minutes, SHUT, leaks_at},
};
use store::map::Inflation;

const PART: &str = include_str!("../../../../docs/research/map/register/F.json");

struct Made(Arc<World>);

impl Source for Made {
    fn world(&self) -> Result<Arc<World>, String> {
        Ok(self.0.clone())
    }
}

#[derive(Clone, Copy, Default)]
struct Effects {
    /// bp against the surprise over the four hours after the first five minutes.
    after: f64,
    /// The same, only after small first five minutes.
    small: f64,
    /// How much wilder the rest of the day is, for each percentage point of surprise.
    wild: f64,
}

/// The 12th of each month at 8:30 in New York. Surprises have a scatter of 0.2 points, and every second release moves the price by
/// 10 bp a tenth of a point within five minutes, the others by 100 bp.
fn made(effects: Effects) -> Arc<World> {
    let mut rng = Rng::new(11);
    let mut all = Vec::new();
    let mut month = Day::of(2020, 1, 1);
    while month.start() < SHUT {
        let at = new_york(month.plus(11), "08:30");
        let forecast = 0.3 + 0.1 * rng.normal();
        let surprise = 0.2 * rng.normal();
        let day = Day::at(at);
        all.push(Release {
            at,
            percent: forecast + surprise,
            forecasts: vec![
                (new_york(day.plus(-5), "11:00"), forecast - 1.0),
                (new_york(day.plus(-1), "11:00"), forecast),
                // The one of the release's own day comes too late.
                (new_york(day, "11:00"), forecast + 1.0),
            ],
        });
        month = month.plus(31).month();
    }
    let minutes = ((SHUT - FROM) / MINUTE) as usize;
    let mut drift = vec![0f32; minutes];
    let mut wild = vec![1f32; minutes];
    for (i, r) in all.iter().enumerate() {
        let surprise = r.percent - r.forecasts[1].1;
        let first = ((r.at - FROM) / MINUTE) as usize;
        let small = i % 2 == 0;
        let shock = -surprise * if small { 100.0 } else { 1000.0 };
        drift[first..first + 5].fill((shock / 5.0) as f32);
        let later = effects.after + if small { effects.small } else { 0.0 };
        drift[first + 5..first + 245].fill((-surprise.signum() * later / 240.0) as f32);
        let midnight = (first / 1440 + 1) * 1440;
        wild[first + 5..midnight].fill((effects.wild * surprise.abs()).exp() as f32);
    }
    let coins = [0u64, 1].map(|coin| {
        let mut rng = Rng::new(coin);
        let mut price = 9f64;
        let (mut open, mut close) = (Vec::with_capacity(minutes), Vec::with_capacity(minutes));
        for m in 0..minutes {
            open.push(price.exp() as f32);
            price += (f64::from(drift[m]) + f64::from(wild[m]) * rng.normal()) / 10_000.0;
            close.push(price.exp() as f32);
        }
        Minutes {
            from: FROM,
            open,
            close,
            dollars: vec![1e6; minutes],
        }
    });
    let hourly = |k: usize| {
        let of = |h: usize| {
            let prices = &coins[k].close[h * 60..(h + 1) * 60];
            let (o, c) = (coins[k].open[h * 60], prices[59]);
            Hourly {
                hour: (FROM / HOUR) as i32 + h as i32,
                o,
                h: prices.iter().fold(o, |a, &b| a.max(b)),
                l: prices.iter().fold(o, |a, &b| a.min(b)),
                c,
                dollars: 6e7,
                trades: 100.0,
                bought: 3e7,
            }
        };
        let hours = (minutes / 60) as i64;
        let mut rng = Rng::new(k as u64 + 50);
        RawCoin {
            name: COINS[k].into(),
            futures: (0..minutes / 60).map(of).collect(),
            premium: (0..hours)
                .map(|h| Gap {
                    hour: (FROM / HOUR + h) as i32,
                    c: (1e-4 * rng.normal()) as f32,
                })
                .collect(),
            funding: (0..hours / 8)
                .map(|i| Settled {
                    t: FROM + i * 8 * HOUR,
                    rate: 1e-4 + (i % 7) as f32 * 1e-5,
                })
                .collect(),
            ..RawCoin::default()
        }
    };
    let inputs = Inputs {
        from: FROM,
        to: SHUT,
        coins: vec![hourly(0), hourly(1)],
    };
    let funds = (0..208)
        .map(|w| Funds {
            known: FROM + w * 7 * DAY,
            long: 100.0,
            short: 100.0 + (w * 37 % 100) as f64,
            open_interest: 1000.0,
        })
        .collect();
    Arc::new(World {
        releases: all,
        minutes: coins,
        inputs,
        funds,
        words: "made up".into(),
    })
}

fn source(world: &Arc<World>) -> Arc<dyn Source> {
    Arc::new(Made(world.clone()))
}

#[test]
fn a_fall_after_high_inflation_is_found() {
    let world = made(Effects {
        after: 60.0,
        ..Effects::default()
    });
    let q = question(PART, "F01");
    let study = Fall::all(source(&world));
    let judged = judge(&study, &q);
    assert_eq!((judged.answer.moments, judged.answer.dates), (48, 48));
    assert!(
        (judged.answer.mean - 60.0).abs() < 10.0 && judged.answer.p < 0.001,
        "{:?}",
        judged.answer
    );
    assert!((study.cost().unwrap().alone.unwrap() - judged.answer.mean).abs() < 1e-9);
    // A rise instead of a fall: the wrong way is no finding.
    let wrong = made(Effects {
        after: -60.0,
        ..Effects::default()
    });
    let judged = judge(&Fall::all(source(&wrong)), &q);
    assert!(
        judged.answer.mean < -50.0 && judged.answer.p > 0.99,
        "{:?}",
        judged.answer
    );
}

#[test]
fn nothing_is_found_where_nothing_is_and_no_leak() {
    // The first five minutes move by up to 200 bp, and are in no outcome.
    let world = made(Effects::default());
    for study in [Fall::all(source(&world)), Fall::small(Others::Compared, source(&world))] {
        let q = question(PART, study.id());
        let judged = judge(&study, &q);
        assert!(judged.answer.p > 0.01, "{}: {}", study.id(), judged.answer.p);
        assert_eq!(found_leaks(&study, &q), Vec::<String>::new());
    }
    let q = question(PART, "F03");
    let study = Rest::new(source(&world));
    assert!(judge(&study, &q).answer.p > 0.01);
    assert_eq!(found_leaks(&study, &q), Vec::<String>::new());
    let cuts: Vec<i64> = world.releases.iter().map(|r| r.at + WAIT).collect();
    let all: [Box<dyn Study>; 3] = [
        Box::new(study),
        Box::new(Fall::all(source(&world))),
        Box::new(Fall::small(Others::LeftOut, source(&world))),
    ];
    for study in all {
        assert_eq!(
            leaks_at(&*study, &cuts).unwrap(),
            Vec::<String>::new(),
            "{}",
            study.id()
        );
    }
}

#[test]
fn a_decision_before_the_figure_is_noticed() {
    let world = made(Effects::default());
    let mut fall = Fall::all(source(&world));
    fall.wait = -WAIT;
    let found = found_leaks(&fall, &question(PART, "F01"));
    assert!(found.iter().any(|l| l.contains("a decision")), "{found:?}");
    let mut rest = Rest::new(source(&world));
    rest.wait = -WAIT;
    // Most of the judge's ten cuts fall on ordinary days, so this one needs its own.
    let cuts: Vec<i64> = world.releases.iter().map(|r| r.at - WAIT).collect();
    assert!(leaks_at(&rest, &cuts).unwrap().len() >= 48);
}

#[test]
fn small_first_minutes_are_told_from_earlier_releases_only() {
    let world = made(Effects {
        small: 60.0,
        ..Effects::default()
    });
    let only = Fall::small(Others::LeftOut, source(&world));
    let chosen = only.chosen(Eye(None), &world);
    let all = events(Eye(None), &world);
    let small: Vec<i64> = (all.iter().enumerate())
        .filter(|(i, e)| {
            let mut earlier: Vec<f64> = all[..*i].iter().map(|e| (e.reaction / e.surprise).abs()).collect();
            earlier.sort_by(f64::total_cmp);
            let n = earlier.len();
            n >= 8 && (e.reaction / e.surprise).abs() < (earlier[(n - 1) / 2] + earlier[n / 2]) / 2.0
        })
        .map(|(_, e)| e.at)
        .collect();
    assert_eq!(chosen.iter().map(|c| c.0.at).collect::<Vec<_>>(), small);
    assert!(small[0] >= all[8].at && small.len() < 30, "{}", small.len());

    // Too few of them for an answer, but their gain is the planted one.
    let q = question(PART, "F02");
    let few = map_core::Question {
        least: 10,
        least_days: 10,
        least_learned: 60,
        ..q.clone()
    };
    let judged = judge(&only, &few);
    assert!((judged.answer.mean - 60.0).abs() < 15.0, "{}", judged.answer.mean);

    // Compared with the others all 40 count, and half of the difference is seen.
    let compared = Fall::small(Others::Compared, source(&world));
    let judged = judge(&compared, &q);
    assert_eq!(judged.answer.moments, 40);
    assert!(
        (judged.answer.mean - 30.0).abs() < 12.0 && judged.answer.p < 0.01,
        "{:?}",
        judged.answer
    );
    assert!((compared.cost().unwrap().alone.unwrap() - 60.0).abs() < 15.0);
}

#[test]
fn a_wilder_rest_of_the_day_is_found() {
    let world = made(Effects {
        wild: 3.0,
        ..Effects::default()
    });
    let study = Rest::new(source(&world));
    let judged = judge(&study, &question(PART, "F03"));
    assert_eq!(
        (judged.answer.moments, judged.answer.days),
        (36, 36),
        "releases alone are scored"
    );
    // A surprise of one scatter makes the day 1.8 times as wild, and 36 releases show even that only so far.
    assert!(
        judged.answer.mean > 0.0 && judged.answer.p < 0.05,
        "{:?}",
        judged.answer
    );
    assert_eq!(judged.compared.unwrap().direction, Some(1));

    // The volatility of an hour: 60 minutes of 1 bp, times the planted factor. Winter and summer days have different lengths.
    let Work::Rows(rows) = study.work(None).unwrap() else {
        panic!()
    };
    for r in rows.view().iter().filter(|r| r.base[3] == 1.0) {
        let expected = 60f64.sqrt() * (3.0 * f64::from(r.new[0])).exp();
        assert!((f64::from(r.y) / expected - 1.0).abs() < 0.15, "{} and {expected}", r.y);
        assert_eq!(r.end % DAY, 0);
    }
    let ordinary: Vec<i64> = (rows.view().iter()).filter(|r| r.base[3] == 0.0).map(|r| r.t).collect();
    assert!(
        ordinary
            .iter()
            .all(|&t| t < Day::of(2021, 1, 1).start() && !Day::at(t).is_weekend())
    );
    let clock = |t: i64| t % DAY / MINUTE;
    let clocks: Vec<i64> = [Day::of(2020, 2, 3), Day::of(2020, 7, 1)]
        .iter()
        .map(|d| clock(*ordinary.iter().find(|&&t| Day::at(t) == *d).unwrap()))
        .collect();
    assert_eq!(clocks, [13 * 60 + 35, 12 * 60 + 35], "8:35 in New York");
}

#[test]
fn entry_is_five_minutes_after_the_release_and_the_last_forecast_counts() {
    let world = made(Effects::default());
    let change = |at: i64, factor: f32| {
        let mut other = World {
            releases: world.releases.clone(),
            minutes: world.minutes.clone(),
            inputs: world.inputs.clone(),
            funds: Vec::new(),
            words: String::new(),
        };
        let i = ((world.releases[20].at + at - FROM) / MINUTE) as usize;
        other.minutes[0].open[i] *= factor;
        let Work::Points(points) = Fall::all(source(&Arc::new(other))).work(None).unwrap() else {
            panic!()
        };
        let t = world.releases[20].at + WAIT;
        let p = points.iter().find(|p| p.t == t && p.key / 2 == 0).unwrap();
        (p.end - t, p.better)
    };
    let usual = change(0, 1.0);
    assert_eq!(usual.0, 4 * HOUR + MINUTE);
    assert_eq!(change(4 * MINUTE, 2.0), usual, "the fifth minute isn't in the outcome");
    assert_ne!(
        change(5 * MINUTE, 2.0),
        usual,
        "the first price after the decision is the entry"
    );
    for (e, r) in events(Eye(None), &world).iter().zip(&world.releases) {
        assert!((e.surprise - (r.percent - r.forecasts[1].1)).abs() < 1e-12);
        assert!(e.direction() * e.surprise < 0.0);
    }
}

#[test]
fn figures_meet_the_forecasts_of_their_own_month() {
    let line = |month: Day, kind: &str, known: i64, percent: f64| Inflation {
        month,
        kind: kind.into(),
        day: Day::at(known),
        known,
        percent,
    };
    let (may, june) = (Day::of(2021, 5, 1), Day::of(2021, 6, 1));
    let at = new_york(Day::of(2021, 6, 10), "08:30");
    let published = [line(may, "cpi", at, 0.6), line(may, "core", at, 0.7)];
    let forecasts = [
        line(june, "cpi", at - HOUR, 9.0),
        line(may, "cpi", at - 2 * DAY, 0.5),
        line(may, "core", at - DAY, 8.0),
        line(may, "cpi", at - 3 * DAY, 0.1),
    ];
    let all = releases(&published, &forecasts);
    assert_eq!(all.len(), 1);
    assert_eq!((all[0].at, all[0].percent), (at, 0.6));
    assert_eq!(all[0].forecasts, [(at - 3 * DAY, 0.1), (at - 2 * DAY, 0.5)]);
}

#[test]
fn earlier_ones_only() {
    let mut values: Vec<f64> = (1..=8).map(f64::from).collect();
    values.extend([4.4, f64::NAN, 4.45, 4.41]);
    let found = below_earlier(&values);
    assert!(found[..8].iter().all(Option::is_none));
    // Middles: 4.5, then 4.4 of nine, then the average of 4.4 and 4.45.
    assert_eq!(found[8..], [Some(true), None, Some(false), Some(true)]);
}

/// The described entries on made-up markets. They are never run on real data before the register is frozen.
#[test]
fn the_descriptions_say_what_was_planted() {
    let world = made(Effects {
        after: 60.0,
        ..Effects::default()
    });
    let all = events(Eye(None), &world);
    let [crowded, funds] = positions(&world, &all).unwrap();
    assert!(crowded.iter().filter(|x| x.is_finite()).count() >= 45);
    // The newest report that was out, never the next one.
    for (e, f) in all.iter().zip(&funds) {
        let week = (e.at - FROM) / (7 * DAY);
        assert!((f + (week * 37 % 100) as f64 / 1000.0).abs() < 1e-12);
    }
    let text = Positioning::new(source(&world)).text().unwrap();
    let cells = |line: &str| -> Vec<String> { line.split('|').map(|c| c.trim().to_owned()).collect() };
    let lines: Vec<Vec<String>> = text
        .lines()
        .filter(|l| l.contains(" | above | ") || l.contains(" | below | "))
        .map(cells)
        .collect();
    assert_eq!(lines.len(), 8, "{text}");
    let number = |s: &str| s.split(' ').next().unwrap().parse::<f64>().unwrap();
    // 40 releases of the funds after the first eight; crowded longs aren't known in the first weeks.
    assert_eq!(lines[4..].iter().map(|l| number(&l[3])).sum::<f64>(), 40.0);
    for l in &lines {
        let side = if l[2] == "above" { -60.0 } else { 60.0 };
        assert!((number(&l[5]) - side).abs() < 25.0, "{l:?}");
    }

    // A reaction that is taken back after 30 minutes.
    let mut other = made(Effects::default());
    let r = other.releases[9].clone();
    let i = ((r.at - FROM) / MINUTE) as usize;
    let changed = Arc::get_mut(&mut other).unwrap();
    for m in &mut changed.minutes {
        let before = m.close[i - 1];
        m.close[i..i + 30].fill(before * 1.01);
        m.close[i + 30..i + 1500].fill(before * 0.99);
    }
    let e = events(Eye(None), &other)[9];
    assert_eq!(lasted(&other, &e), Some(31));
    let text = Duration::new(source(&other)).text().unwrap();
    assert!(
        text.contains("| 2020 | 12 |") && text.contains(" of 4 | ") && text.contains(" of 12 | "),
        "{text}"
    );
}
