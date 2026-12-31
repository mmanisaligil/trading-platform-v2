//! The judge on made-up numbers whose answer is known. How often it is wrong: examples/simulate.rs.

use lab_core::day::{DAY, Day, HOUR};
use map_core::{
    Check, Compared, Cost, Learner, Point, Question, Register, Standing, Use, Way, answer, bar, gate,
    gate::clears,
    judge::{Effort, answer_with, coverage, mark},
    model::{FoldReport, Side},
    numbers::Rng,
};

fn question(id: &str) -> Question {
    let register = Register::parse(include_str!("made-up/register.json")).unwrap();
    Question {
        least: 20,
        least_days: 0,
        least_learned: 60,
        direction: None,
        ..register.question(id).unwrap().clone()
    }
}

fn start() -> i64 {
    Day::of(2021, 1, 1).start()
}

/// One point a day: scatter 1 plus an effect.
fn daily(seed: u64, days: i64, effect: impl Fn(i64) -> f64) -> Vec<Point> {
    let mut rng = Rng::new(seed);
    (0..days)
        .map(|d| Point {
            t: start() + d * DAY,
            end: start() + (d + 1) * DAY,
            key: 0,
            better: rng.normal() + effect(d),
        })
        .collect()
}

#[test]
fn an_effect_is_found_and_noise_is_not() {
    let q = question("A04");
    let found = answer(&daily(1, 1095, |_| 0.3), &q).unwrap();
    assert!(found.p < 0.0002, "{found:?}");
    assert!(
        (found.mean - 0.3).abs() < 0.1 && (found.error - 0.03).abs() < 0.012,
        "{found:?}"
    );
    assert_eq!(
        found.blocks.iter().map(|b| (b.days, b.count)).collect::<Vec<_>>(),
        [(14, 78), (30, 36), (90, 12)]
    );
    let nothing = answer(&daily(2, 1095, |_| 0.0), &q).unwrap();
    assert!(nothing.p > 0.05, "{nothing:?}");
    let worse = answer(&daily(1, 1095, |_| -0.3), &q).unwrap();
    assert!(worse.p > 0.99, "one-sided: a loss is no finding, {worse:?}");
    let both_ways = Question { side: 0, ..q };
    assert!(answer(&daily(1, 1095, |_| -0.3), &both_ways).unwrap().p < 0.0004);
}

/// Events share their equals, so their error is a quarter larger and the p goes with it.
#[test]
fn events_need_a_quarter_more() {
    let plain = question("A04");
    let events = Question {
        way: Way::Events,
        ..plain.clone()
    };
    let points = daily(1, 1095, |_| 0.2);
    let (a, b) = (answer(&points, &plain).unwrap(), answer(&points, &events).unwrap());
    assert!((b.error / a.error - 1.25).abs() < 1e-9 && b.mean == a.mean);
    assert!(b.p > 2.0 * a.p && a.p < 0.01, "{} and {}", a.p, b.p);
    let smallest = |q| coverage(&points, q, 0.01).smallest.unwrap();
    assert!((smallest(&events) / smallest(&plain) - 1.25).abs() < 1e-9);
}

/// The worst block length counts, and neither the order of the points nor the number of threads matters.
#[test]
fn the_worst_block_counts_and_the_order_does_not() {
    let q = question("A04");
    // Months that are good or bad as a whole: blocks of 14 days see more dates than there are.
    let mut rng = Rng::new(3);
    let months: Vec<f64> = (0..40).map(|_| rng.normal()).collect();
    let mut points = daily(4, 1095, |d| 0.1 + months[(d / 30) as usize]);
    let a = answer(&points, &q).unwrap();
    assert_eq!(a.p, a.blocks.iter().map(|b| b.p).fold(0.0, f64::max));
    assert!(a.blocks[1].error > 1.2 * a.blocks[0].error, "{a:?}");
    points.reverse();
    for threads in [1, 3] {
        let pool = rayon::ThreadPoolBuilder::new().num_threads(threads).build().unwrap();
        assert_eq!(pool.install(|| answer(&points, &q)).unwrap(), a);
    }
}

#[test]
fn many_coins_at_one_moment_are_one_date() {
    let q = question("A04");
    let one = daily(5, 1095, |_| 0.05);
    let many: Vec<Point> = one
        .iter()
        .flat_map(|p| (0..30).map(|key| Point { key, ..*p }))
        .collect();
    let (one, many) = (answer(&one, &q).unwrap(), answer(&many, &q).unwrap());
    assert_eq!((many.points, many.moments, many.dates), (30 * 1095, 1095, 1095));
    assert!((one.p - many.p).abs() < 1e-3 && (one.error - many.error).abs() < 1e-12);
}

#[test]
fn overlapping_outcomes_are_one_date() {
    let q = question("A04");
    let points: Vec<Point> = (0..24 * 700)
        .map(|h| Point {
            t: start() + h * HOUR,
            end: start() + h * HOUR + 7 * DAY,
            key: 0,
            better: 1.0 + (h % 5) as f64,
        })
        .collect();
    let asked = Question {
        least: 101,
        ..q.clone()
    };
    let too_few = answer(&points, &asked).unwrap_err();
    assert_eq!((too_few.dates, too_few.days), (100, 700));
    assert!(answer(&points, &Question { least: 100, ..q }).is_ok());
}

#[test]
fn too_little_gives_no_answer() {
    let q = question("A04");
    let least = Question {
        least: 200,
        ..q.clone()
    };
    assert!(answer(&daily(1, 199, |_| 9.0), &least).is_err());
    let days = Question {
        least_days: 200,
        least_learned: 60,
        ..q.clone()
    };
    assert!(answer(&daily(1, 199, |_| 9.0), &days).is_err());
    assert!(answer(&daily(1, 100, |_| 9.0), &q).unwrap_err().why.contains("blocks"));
    // Many dates, but all in three stretches of a few days.
    let clumps: Vec<Point> = daily(1, 1000, |_| 9.0)
        .into_iter()
        .enumerate()
        .filter(|(d, _)| d % 400 < 10)
        .map(|(_, p)| p)
        .collect();
    assert!(answer(&clumps, &q).unwrap_err().why.contains("blocks"));
    assert!(answer(&[], &q).is_err());
}

#[test]
fn a_result_without_any_scatter_is_no_proof() {
    let points: Vec<Point> = daily(1, 1095, |_| 0.0)
        .into_iter()
        .map(|p| Point { better: 1.0, ..p })
        .collect();
    assert_eq!(answer(&points, &question("A04")).unwrap().p, 1.0);
}

#[test]
fn counting_shows_no_result() {
    let q = question("A04");
    let (good, bad) = (daily(1, 1095, |_| 9.0), daily(2, 1095, |_| -9.0));
    let counted = coverage(&good, &q, 0.0002);
    assert_eq!(counted, coverage(&bad, &q, 0.0002));
    assert_eq!(counted.by_year, [(2021, 365), (2022, 365), (2023, 365)]);
    let smallest = counted.smallest.unwrap();
    assert!((0.1..0.3).contains(&smallest), "{smallest}");
}

#[test]
fn the_bar_is_that_of_benjamini_and_yekutieli() {
    // The roadmap's own example: 60 questions, 10%.
    assert!((mark(1, 60, 0.10) - 0.000_356).abs() < 1e-6);
    assert!((mark(2, 60, 0.10) - 0.000_712).abs() < 1e-6);
    // The third one lifts the second over its mark.
    let harmonic = 1.0 + 0.5 + 1.0 / 3.0 + 0.25;
    let at = |rank: f64| rank * 0.1 / 4.0 / harmonic;
    assert_eq!(
        bar(&[at(3.0), 1.0, at(1.0) * 0.9, at(3.0) * 0.99], 0.1),
        [true, false, true, true]
    );
    assert_eq!(bar(&[at(1.0) * 1.01, 1.0, 1.0, 1.0], 0.1), [false; 4]);
    // A longer register is a higher bar.
    let mut ps = vec![0.0002];
    assert!(bar(&ps, 0.05)[0]);
    ps.extend([1.0; 99]);
    assert!(!bar(&ps, 0.05)[0]);
    assert!(bar(&[], 0.05).is_empty());
}

const QUICK: Effort = Effort {
    first: 5000,
    hits: 100,
    most: 50_000,
    stop: 1.0,
};

#[test]
fn a_fading_effect_is_shown_as_fading() {
    let q = question("A04");
    let years = [0.9, 0.5, 0.1];
    let a = answer_with(&daily(7, 1095, |d| years[(d / 365) as usize]), &q, QUICK).unwrap();
    assert!(a.p < 0.001);
    assert!(
        a.by_year[0].2 > a.by_year[1].2 && a.by_year[1].2 > a.by_year[2].2,
        "{:?}",
        a.by_year
    );
    assert!(a.last_year_kept.unwrap() < 0.5);
    let gate = gate(&a, &q, true, None, None);
    assert_eq!(gate.standing, Standing::NotReal);
    assert_eq!((gate.checks[3].1, gate.becomes), (Check::No, None));
}

#[test]
fn gate_two() {
    let q = question("A04");
    let a = answer_with(&daily(8, 1095, |_| 0.5), &q, QUICK).unwrap();
    let cost = |bp: f64| Cost {
        bp,
        source: "Made up".into(),
        alone: Some(0.5),
    };
    let real = gate(&a, &q, true, None, Some(&cost(0.1)));
    assert_eq!((real.standing, real.becomes), (Standing::Real, Some(Use::OwnTrade)));
    assert_eq!(real.checks.len(), 4);
    let dear = gate(&a, &q, true, None, Some(&cost(0.2)));
    assert_eq!(dear.becomes, Some(Use::Input));
    assert_eq!(
        gate(&a, &q, true, None, None).becomes,
        Some(Use::Input),
        "no cost known"
    );
    for alone in [None, Some(0.3)] {
        let cost = Cost { alone, ..cost(0.1) };
        let better_than_equals_only = gate(&a, &q, true, None, Some(&cost));
        assert_eq!(better_than_equals_only.becomes, Some(Use::Input));
    }
    assert_eq!(gate(&a, &q, false, None, None).standing, Standing::NotReal);
    // The asked direction is a reason of its own.
    let learned = |direction| Compared {
        direction,
        ..Compared::default()
    };
    let way = Question {
        direction: Some(1),
        ..q.clone()
    };
    assert_eq!(
        gate(&a, &way, true, Some(&learned(Some(1))), None).standing,
        Standing::Real
    );
    assert_eq!(
        gate(&a, &way, true, Some(&learned(Some(-1))), None).standing,
        Standing::NotReal
    );
    assert_eq!(gate(&a, &way, true, None, None).standing, Standing::NotReal);
    // Looking both ways, a loss is a finding too.
    let both_ways = Question { side: 0, ..q.clone() };
    let loss = answer_with(&daily(8, 1095, |_| -0.5), &both_ways, QUICK).unwrap();
    assert_eq!(gate(&loss, &both_ways, true, None, None).standing, Standing::Real);
    let risk = question("D13");
    assert_eq!(gate(&a, &risk, true, None, None).becomes, Some(Use::PositionSize));
}

/// Trees have to beat the line, a missing last year leaves things open, and losing less isn't earning.
#[test]
fn what_the_second_model_asked_for() {
    let q = question("A04");
    let a = answer_with(&daily(8, 1095, |_| 0.5), &q, QUICK).unwrap();
    let trees = Question {
        learner: Some(Learner::Trees),
        ..q.clone()
    };
    let with = |over_line| Compared {
        over_line: Some(over_line),
        ..Compared::default()
    };
    assert_eq!(gate(&a, &trees, true, Some(&with(0.1)), None).standing, Standing::Real);
    assert_eq!(
        gate(&a, &trees, true, Some(&with(-0.1)), None).standing,
        Standing::NotReal
    );

    let mut short = daily(8, 1095, |_| 0.5);
    short.retain(|p| p.t < Day::of(2023, 1, 1).start());
    let without_2023 = answer_with(&short, &q, QUICK).unwrap();
    assert_eq!(without_2023.last_year_kept.map(|k| k > 0.5), Some(true));
    let open = gate(&without_2023, &q, true, None, None);
    assert_eq!(open.checks[3].1, Check::NotPossible);
    assert_eq!(open.standing, Standing::Promising);

    let side = |result| Side {
        settings: String::new(),
        result,
        money: None,
    };
    let losing = Compared {
        folds: vec![FoldReport {
            fold: q.folds[0],
            learned: 1,
            scored: 1,
            moments: 1,
            over_border: 0,
            plain: side(-1.0),
            with: side(-0.5),
        }],
        ..Compared::default()
    };
    let cost = Cost {
        bp: 0.01,
        source: "Made up".into(),
        alone: None,
    };
    let found = gate(&a, &q, true, Some(&losing), Some(&cost));
    assert_eq!((found.standing, found.becomes), (Standing::Real, Some(Use::Input)));
}

/// Strong effects that fail another check don't lower the bar for the rest.
#[test]
fn the_other_checks_come_before_the_bar() {
    let mut family = vec![(1e-9, Standing::NotReal); 26];
    family.extend([(0.005, Standing::Real); 1]);
    family.extend([(0.5, Standing::Real); 25]);
    assert!(
        bar(&family.iter().map(|f| f.0).collect::<Vec<_>>(), 0.05)[26],
        "the plain bar lets it through"
    );
    assert!(!clears(&family, 0.05)[26]);
    // Each list is held against its own kind only.
    let m = |rank| mark(rank, 3, 0.05);
    let mixed = [
        (m(1), Standing::Promising),
        (m(2), Standing::Promising),
        (m(3), Standing::Real),
    ];
    assert_eq!(clears(&mixed, 0.05), [true, true, false]);
    let mixed = [
        (m(1), Standing::Real),
        (m(2), Standing::Promising),
        (m(3), Standing::Promising),
    ];
    assert_eq!(clears(&mixed, 0.05), [true, false, false]);
    let mixed = [
        (m(1), Standing::Promising),
        (m(2), Standing::Promising),
        (m(3), Standing::Promising),
    ];
    assert_eq!(clears(&mixed, 0.05), [true, true, true]);
}

/// One scored year can't show fading, and 549 days have no eight blocks of 90.
#[test]
fn short_times_are_promising_at_most() {
    let q = question("A04");
    let one_year = answer_with(&daily(9, 184, |_| 0.9), &q, QUICK).unwrap();
    assert!(one_year.without_year.is_empty() && one_year.last_year_kept.is_none());
    let gate_one = gate(&one_year, &q, true, None, None);
    assert_eq!(gate_one.standing, Standing::Promising);
    assert_eq!(gate_one.checks[2].1, Check::NotPossible);
    assert_eq!(gate(&one_year, &q, false, None, None).standing, Standing::NotReal);
    let late = answer_with(&daily(9, 549, |_| 0.9), &q, QUICK).unwrap();
    assert_eq!(late.blocks.len(), 2);
    assert_eq!(gate(&late, &q, true, None, None).standing, Standing::Promising);
}

/// A small version of the simulations: noise that moves together from day to day rarely looks like a finding.
#[test]
fn noise_passes_as_rarely_as_promised() {
    let q = question("A04");
    let turns = 600;
    let below = (0..turns)
        .filter(|&turn| {
            let mut rng = Rng::new(1000 + turn);
            let mut level = rng.normal();
            let points: Vec<Point> = (0..1095)
                .map(|d| {
                    level = 0.8 * level + 0.6 * rng.student(4) / 2f64.sqrt();
                    let t = start() + d * DAY;
                    Point {
                        t,
                        end: t + DAY,
                        key: 0,
                        better: level,
                    }
                })
                .collect();
            let quick = Effort {
                first: 1000,
                hits: 50,
                most: 1000,
                stop: 0.06,
            };
            answer_with(&points, &q, quick).unwrap().p <= 0.05
        })
        .count();
    assert!(below <= 45, "{below} of {turns}, at most 5% are promised");
}
