//! What do new facts add to a plain base? Two models learn the same years in the same way, one of them without the new
//! facts, and both are scored on the same later moments.
//!
//! The learners are `lab_core::learners`. Three things they leave open are settled here, the same for both models:
//! - **Missing values.** The trees send them left while learning and right while forecasting, the line can't take them at
//!   all. So a row with any missing fact is left out for both models, and counted.
//! - **Outliers.** Facts are cut to the range between the lowest and highest thousandth of the learning years, and for
//!   gains the learned outcomes too. The scored outcomes stay as they are.
//! - **Probabilities.** There is no logistic model. Both learners fit 0 and 1 by least squares, which is what the Brier
//!   score measures, and their answer is cut to 1% to 99%.

use lab_core::{
    day::DAY,
    learners::{Boost, BoostRules, Ridge, fit_boost, fit_ridge},
};
use serde::{Deserialize, Serialize};

use crate::{
    judge::Point,
    register::{Measure, Question, Way},
    years::Fold,
};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Learner {
    /// Ridge regression.
    Line,
    /// Small boosted trees.
    Trees,
}

/// Which two models are compared.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Model {
    /// Base and new facts against the base alone, both with this learner.
    Adds(Learner),
    /// Trees against the line, both with all facts.
    TreesBeatLine,
}

impl Question {
    /// None for questions without a model of ours.
    pub fn model(&self) -> Option<Model> {
        match self.way {
            Way::Adds => self.learner.map(Model::Adds),
            Way::TreesBeatLine => Some(Model::TreesBeatLine),
            Way::Events | Way::Own => None,
        }
    }
}

/// One coin at one moment. Base facts and new facts come apart, so that both models are learned the same way.
#[derive(Clone, Copy, Debug)]
pub struct Row<'a> {
    pub t: i64,
    pub end: i64,
    pub key: u32,
    pub base: &'a [f32],
    pub new: &'a [f32],
    /// Gain: the return in bp. Risk: the volatility that came. Chance: 1 if it happened, else 0.
    pub y: f32,
}

/// One of the two models in one fold.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Side {
    pub settings: String,
    /// Its own result: gain in bp for each moment and coin, or average loss.
    pub result: f64,
    /// Gain only: average size of its positions, before both are brought to the same money.
    pub money: Option<f64>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct FoldReport {
    pub fold: Fold,
    pub learned: usize,
    pub scored: usize,
    /// Learning rows left out because their outcome ends after the border.
    pub over_border: usize,
    pub plain: Side,
    pub with: Side,
}

/// Of all moments with a stated chance in this range: the average stated, and how often it happened.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Stated {
    pub from: f64,
    pub count: usize,
    pub stated: f64,
    pub happened: f64,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Compared {
    /// Too many to write down.
    #[serde(skip)]
    pub points: Vec<Point>,
    pub folds: Vec<FoldReport>,
    /// Folds without enough to learn from or nothing to score.
    pub skipped: Vec<Fold>,
    /// Rows left out because a fact or the outcome is missing.
    pub missing: usize,
    /// One new fact: did the learned model go with it (+1) or against it (-1)?
    pub direction: Option<i8>,
    /// Chance: stated against real frequencies, of the model with the new facts.
    pub stated: Vec<Stated>,
    /// Chance: average log loss without and with the new facts. Shown, not judged.
    pub log_loss: Option<(f64, f64)>,
}

/// A fold is left out when it has fewer learning rows or days than this.
const FEWEST_ROWS: usize = 200;
const FEWEST_DAYS: usize = 60;
const LINE: [f64; 5] = [0.001, 0.01, 0.1, 1.0, 10.0];
/// Number of trees and their depth.
const TREES: [(usize, u32); 4] = [(60, 2), (200, 2), (60, 3), (200, 3)];
const SEED: u32 = 11;

#[derive(Clone, Copy, Debug, PartialEq)]
enum Settings {
    Line(f64),
    Trees(usize, u32),
}

impl Settings {
    fn all(learner: Learner) -> Vec<Self> {
        match learner {
            Learner::Line => LINE.iter().map(|&s| Self::Line(s)).collect(),
            Learner::Trees => TREES.iter().map(|&(n, depth)| Self::Trees(n, depth)).collect(),
        }
    }

    fn text(self) -> String {
        match self {
            Self::Line(shrink) => format!("line, shrink {shrink}"),
            Self::Trees(n, depth) => format!("{n} trees of depth {depth}"),
        }
    }
}

enum Fitted {
    Line(Ridge),
    Trees(Boost),
}

/// A model with everything it took from its learning rows.
struct Learned {
    fitted: Fitted,
    /// The range that each fact is cut to.
    ranges: Vec<(f32, f32)>,
}

/// Which facts a model sees.
#[derive(Clone, Copy, PartialEq)]
enum Sees {
    Base,
    All,
}

fn fact(row: &Row, j: usize) -> f32 {
    if j < row.base.len() {
        row.base[j]
    } else {
        row.new[j - row.base.len()]
    }
}

/// The lowest and highest thousandth of the values.
fn range(values: &[f32]) -> (f32, f32) {
    let step = (values.len() / 200_000).max(1);
    let mut sample: Vec<f32> = values.iter().copied().step_by(step).collect();
    sample.sort_by(f32::total_cmp);
    let cut = sample.len() / 1000;
    (sample[cut], sample[sample.len() - 1 - cut])
}

impl Learned {
    fn new(rows: &[&Row], y: &[f32], sees: Sees, settings: Settings) -> Self {
        let width = rows[0].base.len() + if sees == Sees::All { rows[0].new.len() } else { 0 };
        let mut columns: Vec<Vec<f32>> = (0..width).map(|j| rows.iter().map(|r| fact(r, j)).collect()).collect();
        let ranges: Vec<(f32, f32)> = columns.iter().map(|c| range(c)).collect();
        for (column, (low, high)) in columns.iter_mut().zip(&ranges) {
            for v in column {
                *v = v.clamp(*low, *high);
            }
        }
        let fitted = match settings {
            Settings::Line(shrink) => Fitted::Line(fit_ridge(&columns, y, shrink)),
            Settings::Trees(trees, depth) => Fitted::Trees(fit_boost(
                &columns,
                y,
                &BoostRules {
                    trees,
                    depth,
                    min_leaf: (rows.len() / 100).max(20),
                    seed: SEED,
                    ..BoostRules::default()
                },
            )),
        };
        Self { fitted, ranges }
    }

    fn forecast(&self, row: &Row) -> f64 {
        let value = |j: usize| fact(row, j).clamp(self.ranges[j].0, self.ranges[j].1);
        match &self.fitted {
            Fitted::Line(line) => line.predict(value),
            Fitted::Trees(trees) => trees.predict(value),
        }
    }
}

/// Learning rows with their outcomes as the learner sees them.
struct Learning<'a> {
    rows: Vec<&'a Row<'a>>,
    y: Vec<f32>,
}

impl<'a> Learning<'a> {
    fn new(rows: Vec<&'a Row<'a>>, measure: Measure) -> Self {
        let mut y: Vec<f32> = rows.iter().map(|r| r.y).collect();
        match measure {
            Measure::Gain => {
                let (low, high) = range(&y);
                for v in &mut y {
                    *v = v.clamp(low, high);
                }
            }
            Measure::Risk => {
                // A volatility of 0 has no logarithm: it counts as a hundredth of the middle one.
                let mut sorted = y.clone();
                sorted.sort_by(f32::total_cmp);
                let floor = (sorted[sorted.len() / 2] * 0.01).max(f32::MIN_POSITIVE);
                for v in &mut y {
                    *v = jsnum::log(f64::from(v.max(floor))) as f32;
                }
            }
            Measure::Chance => {}
        }
        Self { rows, y }
    }

    /// How badly each setting forecasts the later half of the learning time, each quarter from what came before it.
    fn errors(&self, learner: Learner, sees: Sees, time: (i64, i64)) -> Vec<f64> {
        let quarter = (time.1 - time.0) / 4;
        let pick = |keep: &dyn Fn(&Row) -> bool| -> Vec<usize> {
            (0..self.rows.len()).filter(|&i| keep(self.rows[i])).collect()
        };
        let splits: Vec<(Vec<usize>, Vec<usize>)> = (2..4)
            .map(|q| {
                let (from, to) = (time.0 + q * quarter, time.0 + (q + 1) * quarter);
                (
                    pick(&|r| r.t < from && r.end <= from),
                    pick(&|r| r.t >= from && r.t < to),
                )
            })
            .filter(|(learn, check)| learn.len() >= FEWEST_ROWS / 4 && !check.is_empty())
            .collect();
        let error = |settings: Settings| -> f64 {
            splits
                .iter()
                .map(|(learn, check)| {
                    let rows: Vec<&Row> = learn.iter().map(|&i| self.rows[i]).collect();
                    let y: Vec<f32> = learn.iter().map(|&i| self.y[i]).collect();
                    let model = Learned::new(&rows, &y, sees, settings);
                    check.iter().fold(0.0, |s, &i| {
                        s + (f64::from(self.y[i]) - model.forecast(self.rows[i])).powi(2)
                    })
                })
                .sum()
        };
        Settings::all(learner).into_iter().map(error).collect()
    }

    /// What this learner says at each scored moment: a position, a volatility squared, or a probability.
    fn says(&self, score: &[&Row], sees: Sees, settings: Settings, measure: Measure) -> Says {
        let model = Learned::new(&self.rows, &self.y, sees, settings);
        let over_learning = |f: &dyn Fn(&Row, f64) -> f64| {
            self.rows.iter().fold(0.0, |s, r| s + f(r, model.forecast(r))) / self.rows.len() as f64
        };
        let values = match measure {
            Measure::Gain => {
                let usual = over_learning(&|_, f| f.abs());
                let size = |f: f64| if usual > 0.0 { (f / usual).clamp(-1.0, 1.0) } else { 0.0 };
                score.iter().map(|r| size(model.forecast(r))).collect()
            }
            Measure::Risk => {
                // The average ratio over the learning rows is the factor with the smallest loss there.
                let square = |f: f64| jsnum::exp(2.0 * f);
                let factor = over_learning(&|r, f| f64::from(r.y).powi(2) / square(f));
                (score.iter())
                    .map(|r| (square(model.forecast(r)) * factor).max(f64::MIN_POSITIVE))
                    .collect()
            }
            Measure::Chance => score.iter().map(|r| model.forecast(r).clamp(0.01, 0.99)).collect(),
        };
        Says { values, settings }
    }
}

/// The settings with the smallest error, the first of equals.
fn best(learner: Learner, errors: &[f64]) -> Settings {
    let mut best = 0;
    for i in 1..errors.len() {
        if errors[i] < errors[best] {
            best = i;
        }
    }
    Settings::all(learner)[best]
}

struct Says {
    values: Vec<f64>,
    settings: Settings,
}

/// QLIKE, less the part that no forecast can change. Lower is better.
fn volatility_loss(y: f64, square: f64) -> f64 {
    y * y / square + jsnum::log(square)
}

fn log_loss(y: f64, p: f64) -> f64 {
    -jsnum::log(if y > 0.5 { p } else { 1.0 - p })
}

/// The improvement at each scored moment.
pub fn compare(rows: &[Row], folds: &[Fold], model: Model, question: &Question) -> Vec<Point> {
    compare_fully(rows, folds, model, question).points
}

/// The rows without a gap, in order of time. The order decides the random halves that the trees see, so it must not depend
/// on how a study builds its rows.
fn whole<'a>(rows: &'a [Row<'a>], measure: Measure) -> Vec<&'a Row<'a>> {
    let mut whole: Vec<&Row> = Vec::with_capacity(rows.len());
    for r in rows {
        assert!(r.end > r.t, "an outcome ends before its moment, at {}", r.t);
        assert!(
            r.base.len() == rows[0].base.len() && r.new.len() == rows[0].new.len(),
            "rows with different numbers of facts"
        );
        if r.y.is_finite() && r.base.iter().chain(r.new).all(|v| v.is_finite()) {
            let fits = match measure {
                Measure::Gain => true,
                Measure::Risk => r.y >= 0.0,
                Measure::Chance => r.y == 0.0 || r.y == 1.0,
            };
            assert!(fits, "an outcome of {} doesn't fit the measure", r.y);
            whole.push(r);
        }
    }
    whole.sort_by_key(|r| (r.t, r.key));
    whole
}

/// The same with everything a page shows. Panics on rows that don't fit the measure: that is a fault of the study.
pub fn compare_fully(rows: &[Row], folds: &[Fold], model: Model, question: &Question) -> Compared {
    let measure = question.measure;
    let whole = whole(rows, measure);
    let mut all = Compared {
        missing: rows.len() - whole.len(),
        ..Compared::default()
    };
    let (plain, with) = match model {
        Model::Adds(learner) => ((learner, Sees::Base), (learner, Sees::All)),
        Model::TreesBeatLine => ((Learner::Line, Sees::All), (Learner::Trees, Sees::All)),
    };
    let mut goes_with = 0.0;
    let mut stated: Vec<(f64, f64)> = Vec::new();
    let mut losses = (0.0, 0.0);
    for fold in folds {
        let inside = |(from, to): (i64, i64), t: i64| from <= t && t < to;
        let before: Vec<&Row> = whole.iter().copied().filter(|r| inside(fold.learn, r.t)).collect();
        let learn: Vec<&Row> = before.iter().copied().filter(|r| r.end <= fold.learn.1).collect();
        let score: Vec<&Row> = whole.iter().copied().filter(|r| inside(fold.score, r.t)).collect();
        let mut days: Vec<i64> = learn.iter().map(|r| r.t.div_euclid(DAY)).collect();
        days.dedup();
        if learn.len() < FEWEST_ROWS || days.len() < FEWEST_DAYS || score.is_empty() {
            all.skipped.push(*fold);
            continue;
        }
        let over_border = before.len() - learn.len();
        let learning = Learning::new(learn, measure);
        let mut errors = [plain, with].map(|(learner, sees)| learning.errors(learner, sees, fold.learn));
        if plain.0 == with.0 {
            // One learner: both models get the settings that serve them best together. Each with its own, useless facts
            // could win by leading to a more careful setting while the base is losing.
            let together: Vec<f64> = errors[0].iter().zip(&errors[1]).map(|(a, b)| a + b).collect();
            errors = [together.clone(), together];
        }
        let mut a = learning.says(&score, plain.1, best(plain.0, &errors[0]), measure);
        let mut b = learning.says(&score, with.1, best(with.0, &errors[1]), measure);
        let n = score.len() as f64;
        let mut money = (None, None);
        if measure == Measure::Gain {
            // The same money for both: the larger positions of the fold are made smaller. This uses the sizes of the
            // forecasts in the scored years, never what came after them.
            let average = |v: &[f64]| v.iter().fold(0.0, |s, x| s + x.abs()) / n;
            let own = (average(&a.values), average(&b.values));
            let same = own.0.min(own.1);
            for (says, own) in [(&mut a, own.0), (&mut b, own.1)] {
                for size in &mut says.values {
                    *size *= if own > 0.0 { same / own } else { 0.0 };
                }
            }
            money = (Some(own.0), Some(own.1));
        }
        let result = |y: f64, says: f64| match measure {
            Measure::Gain => says * y,
            Measure::Risk => volatility_loss(y, says),
            Measure::Chance => (says - y).powi(2),
        };
        let (mut sum_a, mut sum_b) = (0.0, 0.0);
        for (i, r) in score.iter().enumerate() {
            let y = f64::from(r.y);
            let (of_a, of_b) = (result(y, a.values[i]), result(y, b.values[i]));
            sum_a += of_a;
            sum_b += of_b;
            all.points.push(Point {
                t: r.t,
                end: r.end,
                key: r.key,
                better: if measure == Measure::Gain {
                    of_b - of_a
                } else {
                    of_a - of_b
                },
            });
            if measure == Measure::Chance {
                stated.push((b.values[i], y));
                losses.0 += log_loss(y, a.values[i]);
                losses.1 += log_loss(y, b.values[i]);
            }
        }
        if let (Model::Adds(_), [_]) = (model, score[0].new) {
            let middle = score.iter().map(|r| f64::from(r.new[0])).sum::<f64>() / n;
            let moved: Vec<f64> = a.values.iter().zip(&b.values).map(|(a, b)| b - a).collect();
            let shift = moved.iter().sum::<f64>() / n;
            goes_with += (score.iter().zip(&moved))
                .map(|(r, moved)| (f64::from(r.new[0]) - middle) * (moved - shift))
                .sum::<f64>();
        }
        let side = |says: &Says, sum: f64, money| Side {
            settings: says.settings.text(),
            result: sum / n,
            money,
        };
        all.folds.push(FoldReport {
            fold: *fold,
            learned: learning.rows.len(),
            scored: score.len(),
            over_border,
            plain: side(&a, sum_a, money.0),
            with: side(&b, sum_b, money.1),
        });
    }
    if goes_with != 0.0 {
        all.direction = Some(if goes_with > 0.0 { 1 } else { -1 });
    }
    if !stated.is_empty() {
        let n = stated.len() as f64;
        all.log_loss = Some((losses.0 / n, losses.1 / n));
        all.stated = table(&stated);
    }
    all
}

/// Ten ranges of stated chances. Empty ones are left out.
fn table(stated: &[(f64, f64)]) -> Vec<Stated> {
    let mut sums = [(0usize, 0.0, 0.0); 10];
    for (p, y) in stated {
        let s = &mut sums[((p * 10.0) as usize).min(9)];
        s.0 += 1;
        s.1 += p;
        s.2 += y;
    }
    (sums.iter().enumerate())
        .filter(|(_, s)| s.0 > 0)
        .map(|(i, &(count, p, y))| Stated {
            from: i as f64 / 10.0,
            count,
            stated: p / count as f64,
            happened: y / count as f64,
        })
        .collect()
}
