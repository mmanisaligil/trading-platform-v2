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
    let register = Register::parse(include_str!("made-up/register.json")).unwrap();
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

/// A copy of a base fact, and a sum of two, change nothing at all.
#[test]
fn copies_add_nothing() {
    for (measure, outcome) in [
        (
            Measure::Gain,
            (|a, _, noise| 100.0 * (0.2 * a + noise)) as fn(f64, f64, f64) -> f64,
        ),
        (Measure::Risk, |a, _, noise| 100.0 * f64::exp(0.3 * a + 0.4 * noise)),
        (Measure::Chance, |a, _, noise| {
            f64::from(u8::from(0.4 * a + noise > 0.6))
        }),
    ] {
        let q = question(measure);
        let copies: Vec<Made> = made(11, 5, outcome)
            .into_iter()
            .map(|m| Made {
                new: [2.0 * m.base[0] + m.base[1]],
                ..m
            })
            .collect();
        let points = compare(&rows(&copies), &q.folds, LINE, &q);
        assert_eq!(points.len(), 5 * 1094);
        // Cutting outliers bends the sum of two a little.
        let largest = points.iter().fold(0.0, |w: f64, p| p.better.abs().max(w));
        let size = if measure == Measure::Gain { 100.0 } else { 1.0 };
        assert!(largest < 0.05 * size, "{measure:?}: {largest}");
    }
}

/// Two base facts that are nearly the same: their tiny difference is known already, whatever the new fact calls it.
#[test]
fn the_difference_of_two_base_facts_adds_nothing() {
    let q = question(Measure::Gain);
    let tiny = 2f32.powi(-13);
    let near: Vec<Made> = made(15, 5, |_, new, noise| 100.0 * (0.3 * new + noise))
        .into_iter()
        .map(|m| Made {
            base: [m.base[0] + tiny * m.new[0], m.base[0] - tiny * m.new[0]],
            ..m
        })
        .collect();
    let points = compare(&rows(&near), &q.folds, LINE, &q);
    let mean = points.iter().map(|p| p.better).sum::<f64>() / points.len() as f64;
    assert!(mean.abs() < 0.5, "{mean}");
}

/// Codex's example: a few rows with large values of opposite sign, just rare enough to be cut. Cutting each fact by itself
/// leaves 6% of the exact sum.
#[test]
fn an_exact_sum_with_outliers_adds_nothing() {
    let q = question(Measure::Chance);
    let sums: Vec<Made> = made(17, 11, |_, _, _| 0.0)
        .into_iter()
        .enumerate()
        .map(|(i, m)| {
            let base = match i % 1005 {
                500 => [100.0, -1.0],
                900 => [-100.0, 1.0],
                _ => m.base.map(f32::signum),
            };
            let new = base[0] + base[1];
            Made {
                base,
                new: [new],
                y: f32::from(u8::from(base[0] > 1.0)),
                ..m
            }
        })
        .collect();
    let points = compare(&rows(&sums), &q.folds, LINE, &q);
    let largest = points.iter().fold(0.0, |w: f64, p| p.better.abs().max(w));
    assert!(largest < 1e-6, "{largest}");
}

/// A real fact that shares rare, huge values with the base: next to those its own news looks like rounding, and it stays.
#[test]
fn a_fact_whose_outliers_dominate_is_kept() {
    let q = question(Measure::Gain);
    let shared: Vec<Made> = made(18, 5, |_, new, noise| 100.0 * (0.25 * new + noise))
        .into_iter()
        .enumerate()
        .map(|(i, m)| {
            if i % 2500 == 0 {
                Made {
                    base: [1e6, m.base[1]],
                    new: [1e6],
                    ..m
                }
            } else {
                m
            }
        })
        .collect();
    let all = compare_fully(&rows(&shared), &q.folds, LINE, &q);
    let a = answer_with(&all.points, &q, QUICK).unwrap();
    assert!(a.p < 0.001 && a.mean > 3.0, "{a:?}");
}

/// Base fact 1 is always up, and the new fact says when it is worth betting: that works through size alone.
#[test]
fn a_condition_works_through_size() {
    let q = question(Measure::Gain);
    let mut when = made(19, 5, |_, new, noise| {
        100.0 * (if new > 0.0 { 0.4 } else { 0.05 } + noise)
    });
    for m in &mut when {
        m.new[0] = f32::from(u8::from(m.new[0] > 0.0));
    }
    let all = compare_fully(&rows(&when), &q.folds, LINE, &q);
    let mean = all.points.iter().map(|p| p.better).sum::<f64>() / all.points.len() as f64;
    let left = all.not_through_size.unwrap();
    assert!(mean > 3.0 && left.abs() < 0.2 * mean, "{mean}, of this {left}");
    // Where the new fact turns the direction round, more is left.
    let turns = made(1, 5, |a, new, noise| 100.0 * (0.05 * a - 0.25 * new + noise));
    let all = compare_fully(&rows(&turns), &q.folds, LINE, &q);
    assert!(all.not_through_size.unwrap() > 3.0, "{:?}", all.not_through_size);
}

/// The new fact is louder in the scored years than in the learning years. Both models still get the same money.
#[test]
fn louder_facts_get_no_more_money() {
    let q = question(Measure::Gain);
    let mut made = made(16, 5, |a, new, noise| 100.0 * (0.1 * a + 0.1 * new + noise));
    for m in &mut made {
        if m.t >= Day::of(2021, 1, 1).start() {
            m.new[0] *= 3.0;
        }
        m.y += 1000.0;
    }
    let all = compare_fully(&rows(&made), &q.folds, LINE, &q);
    for f in &all.folds {
        let (without, with) = (f.plain.money.unwrap(), f.with.money.unwrap());
        assert!((with / without - 1.0).abs() < 0.0003, "{f:?}");
    }
}

/// What comes later in a scored year doesn't change the positions before it.
#[test]
fn positions_use_no_later_forecasts() {
    let q = question(Measure::Gain);
    let now = made(12, 3, |a, new, noise| 100.0 * (0.1 * a + 0.1 * new + noise));
    let cut = Day::of(2021, 7, 1).start();
    let other: Vec<Made> = made(12, 3, |a, new, noise| 100.0 * (0.1 * a + 0.1 * new + noise))
        .into_iter()
        .map(|m| {
            if m.t >= cut {
                Made {
                    new: [0.0],
                    base: [0.0; 2],
                    ..m
                }
            } else {
                m
            }
        })
        .collect();
    let until = |made: &[Made]| -> Vec<_> {
        let mut points = compare(&rows(made), &q.folds[..1], LINE, &q);
        points.retain(|p| p.t < cut);
        points
    };
    assert_eq!(until(&now), until(&other));
}

/// Moments with many coins don't count more when both models are brought to the same money.
#[test]
fn the_same_money_is_counted_by_moments() {
    let q = question(Measure::Gain);
    let mut made = made(13, 9, |a, new, noise| 100.0 * (0.1 * a + 0.1 * new + noise));
    // Every second day has one coin only, and there the new fact is quiet.
    made.retain(|m| m.key == 0 || (m.t / DAY) % 2 == 0);
    for m in &mut made {
        if (m.t / DAY) % 2 != 0 {
            m.new[0] *= 0.1;
        }
        m.y += 1000.0; // everything rises by a lot: whoever holds more wins
    }
    let all = compare_fully(&rows(&made), &q.folds, LINE, &q);
    for f in &all.folds {
        assert!((f.with.result - f.plain.result).abs() < 0.02 * f.plain.result, "{f:?}");
    }
}

#[test]
fn trees_are_held_against_the_line() {
    let q = question(Measure::Gain);
    let straight = made(14, 5, |a, new, noise| 100.0 * (0.1 * a + 0.1 * new + noise));
    let all = compare_fully(&rows(&straight), &q.folds, Model::Adds(Learner::Trees), &q);
    assert!(all.over_line.unwrap() < 0.0, "{:?}", all.over_line);
    let together = made(6, 5, |a, new, noise| 100.0 * (0.3 * a * new + noise));
    let all = compare_fully(&rows(&together), &q.folds, Model::Adds(Learner::Trees), &q);
    assert!(all.over_line.unwrap() > 0.0, "{:?}", all.over_line);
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
    assert_eq!((all.missing, all.no_outcome), (3 * 44, 44), "of 4380 rows");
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
