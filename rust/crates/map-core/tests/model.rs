//! The two models are learned alike, on nothing but the learning years.

use lab_core::day::{DAY, Day};
use map_core::{
    Learner, Measure, Model, Question, Register, Row, compare, compare_fully,
    judge::{Effort, answer_with},
    numbers::Rng,
};

const QUICK: Effort = Effort {
    first: 5000,
    hits: 100,
    most: 50_000,
    stop: 1.0,
};

fn question(measure: Measure) -> Question {
    let register = Register::parse(include_str!("register.json")).unwrap();
    Question {
        measure,
        least: 20,
        ..register.question("A04").unwrap().clone()
    }
}

struct Made {
    t: i64,
    key: u32,
    base: [f32; 2],
    new: [f32; 1],
    y: f32,
}

/// 2020 to 2023, `coins` a day. `outcome` gets base fact 0, the new fact and noise.
fn made(seed: u64, coins: u32, outcome: impl Fn(f64, f64, f64) -> f64) -> Vec<Made> {
    let mut rng = Rng::new(seed);
    let start = Day::of(2020, 1, 1).start();
    let mut all = Vec::new();
    for d in 0..1460 {
        for key in 0..coins {
            let (a, b, new, noise) = (rng.normal(), rng.normal(), rng.normal(), rng.normal());
            all.push(Made {
                t: start + d * DAY,
                key,
                base: [a as f32, b as f32],
                new: [new as f32],
                y: outcome(a, new, noise) as f32,
            });
        }
    }
    all
}

fn rows(made: &[Made]) -> Vec<Row<'_>> {
    made.iter()
        .map(|m| Row {
            t: m.t,
            end: m.t + DAY,
            key: m.key,
            base: &m.base,
            new: &m.new,
            y: m.y,
        })
        .collect()
}

const LINE: Model = Model::Adds(Learner::Line);

#[test]
fn gain_a_new_fact_that_works_is_found() {
    let q = question(Measure::Gain);
    let works = made(1, 5, |a, new, noise| 100.0 * (0.05 * a - 0.25 * new + noise));
    let all = compare_fully(&rows(&works), &q.folds, LINE, &q);
    let a = answer_with(&all.points, &q, QUICK).unwrap();
    assert!(a.p < 0.001 && a.mean > 3.0, "{a:?}");
    assert_eq!(all.direction, Some(-1), "the outcome goes against the fact");
    assert_eq!((all.folds.len(), all.skipped.len(), all.missing), (3, 0, 0));
    assert_eq!(all.folds.iter().map(|f| f.scored).sum::<usize>(), all.points.len());
    for f in &all.folds {
        assert!(f.with.result > f.plain.result);
        assert!(f.plain.money.unwrap() <= 1.0);
    }
    let noise = made(2, 5, |a, _, noise| 100.0 * (0.05 * a + noise));
    let a = answer_with(&compare(&rows(&noise), &q.folds, LINE, &q), &q, QUICK).unwrap();
    assert!(a.p > 0.01, "{a:?}");
}

/// The same forecast with more money behind it isn't better.
#[test]
fn both_models_use_the_same_money() {
    let q = question(Measure::Gain);
    let works = made(3, 5, |a, _, noise| 100.0 * (0.3 * a + 0.2 + noise));
    // The new fact says the same as the base.
    let twice: Vec<Made> = works.into_iter().map(|m| Made { new: [m.base[0]], ..m }).collect();
    let all = compare_fully(&rows(&twice), &q.folds, LINE, &q);
    for f in &all.folds {
        assert!(f.plain.result > 10.0);
        assert!((f.with.result - f.plain.result).abs() < 0.02 * f.plain.result, "{f:?}");
    }
}

#[test]
fn risk_a_better_volatility_forecast_is_found() {
    let q = question(Measure::Risk);
    let works = made(4, 5, |a, new, noise| {
        100.0 * f64::exp(0.3 * a + 0.2 * new + 0.4 * noise)
    });
    let a = answer_with(&compare(&rows(&works), &q.folds, LINE, &q), &q, QUICK).unwrap();
    assert!(a.p < 0.001 && a.mean > 0.0, "{a:?}");
    // A few hours without any trade have a volatility of 0. They must not break the logarithm.
    let mut still = made(4, 5, |a, _, noise| 100.0 * f64::exp(0.3 * a + 0.4 * noise));
    for m in still.iter_mut().step_by(97) {
        m.y = 0.0;
    }
    let a = answer_with(&compare(&rows(&still), &q.folds, LINE, &q), &q, QUICK).unwrap();
    assert!(a.mean.is_finite() && a.p > 0.01, "{a:?}");
}

#[test]
fn chance_stated_and_real_frequencies_agree() {
    let q = question(Measure::Chance);
    let works = made(5, 10, |a, new, noise| {
        f64::from(u8::from(0.4 * a + 0.4 * new + noise > 0.6))
    });
    let all = compare_fully(&rows(&works), &q.folds, LINE, &q);
    let a = answer_with(&all.points, &q, QUICK).unwrap();
    assert!(a.p < 0.001, "{a:?}");
    let (without, with) = all.log_loss.unwrap();
    assert!(with < without);
    assert_eq!(all.stated.iter().map(|s| s.count).sum::<usize>(), all.points.len());
    for s in all.stated.iter().filter(|s| s.count > 1000) {
        assert!((s.stated - s.happened).abs() < 0.06, "{s:?}");
    }
}

#[test]
fn trees_see_what_a_line_cannot() {
    let q = question(Measure::Gain);
    let together = made(6, 5, |a, new, noise| 100.0 * (0.3 * a * new + noise));
    let trees = compare(&rows(&together), &q.folds, Model::TreesBeatLine, &q);
    let a = answer_with(&trees, &q, QUICK).unwrap();
    assert!(a.p < 0.001, "{a:?}");
}

/// Whatever happens after a border, the models scored right after it stay the same.
#[test]
fn nothing_is_learned_after_the_border() {
    let q = question(Measure::Gain);
    let now = made(7, 3, |a, new, noise| 100.0 * (0.1 * a + 0.1 * new + noise));
    let border = q.folds[0].score.1;
    // Everything after 2021 becomes nonsense, and so do outcomes that begin before 2021 and end after it began.
    let first = q.folds[0].learn.1;
    let other: Vec<Made> = made(7, 3, |a, new, noise| 100.0 * (0.1 * a + 0.1 * new + noise))
        .into_iter()
        .map(|m| Made {
            y: if m.t >= border { 1e4 } else { m.y },
            ..m
        })
        .collect();
    let long = |made: &[Made], wild: f32| -> Vec<(f64, i64)> {
        let mut rows = rows(made);
        for r in &mut rows {
            r.end = r.t + 7 * DAY;
            if r.t < first && r.end > first {
                r.y = wild;
            }
        }
        let all = compare_fully(&rows, &q.folds[..1], LINE, &q);
        assert_eq!(all.folds[0].over_border, 6 * 3);
        all.points.iter().map(|p| (p.better, p.t)).collect()
    };
    for learner in [Learner::Line, Learner::Trees] {
        let points = |made: &[Made]| compare(&rows(made), &q.folds[..1], Model::Adds(learner), &q);
        assert_eq!(points(&now), points(&other));
    }
    assert_eq!(long(&now, 0.0), long(&now, 1e5));
}

/// The same answer on every run, with any number of threads and in any order of the rows.
#[test]
fn threads_and_order_change_nothing() {
    let q = question(Measure::Gain);
    let made = made(8, 3, |a, new, noise| 100.0 * (0.1 * a + 0.1 * new + noise));
    let mut rows = rows(&made);
    let run = |rows: &[Row], threads: usize, learner| {
        let pool = rayon::ThreadPoolBuilder::new().num_threads(threads).build().unwrap();
        pool.install(|| compare(rows, &q.folds, Model::Adds(learner), &q))
    };
    for learner in [Learner::Line, Learner::Trees] {
        let once = run(&rows, 1, learner);
        assert_eq!(run(&rows, 3, learner), once);
        rows.reverse();
        assert_eq!(run(&rows, 2, learner), once);
        rows.reverse();
    }
}

#[test]
fn rows_with_gaps_are_left_out_for_both_and_counted() {
    let q = question(Measure::Gain);
    let mut made = made(9, 3, |a, new, noise| 100.0 * (0.1 * a + 0.1 * new + noise));
    for (i, m) in made.iter_mut().enumerate() {
        match i % 100 {
            0 => m.new[0] = f32::NAN,
            1 => m.base[1] = f32::NAN,
            2 => m.y = f32::NAN,
            _ => {}
        }
    }
    let all = compare_fully(&rows(&made), &q.folds, LINE, &q);
    assert_eq!(all.missing, 3 * 44, "of 4380 rows");
    assert!(all.points.iter().all(|p| p.better.is_finite()));
}

/// Data that starts in the last days of the learning time isn't enough to learn from.
#[test]
fn a_fold_without_learning_time_is_left_out() {
    let q = question(Measure::Gain);
    let made = made(10, 5, |_, _, noise| 100.0 * noise);
    let from = Day::of(2020, 12, 1).start();
    let late: Vec<Row> = rows(&made).into_iter().filter(|r| r.t >= from).collect();
    let all = compare_fully(&late, &q.folds, LINE, &q);
    assert_eq!((all.skipped.len(), all.folds.len()), (1, 2));
    assert_eq!(all.skipped[0], q.folds[0]);
}
