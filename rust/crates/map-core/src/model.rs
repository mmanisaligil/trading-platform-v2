//! What do new facts add to a plain base? Two models learn the same years in the same way, one of them without the new
//! facts, and both are scored on the same later moments.
//!
//! The learners are `lab_core::learners`. Four things they leave open are settled here, the same for both models:
//! - **Missing values.** The trees send them left while learning and right while forecasting, the line can't take them at
//!   all. So a row with any missing fact is left out for both models, and counted.
//! - **Outliers.** Facts are cut to the range between the lowest and highest thousandth of the learning years, and for
//!   gains the learned outcomes too. The scored outcomes stay as they are.
//! - **Copies.** The line sees of each new fact only what the base facts don't explain.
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
    /// Its own result: gain in bp for a moment, coins averaged, or average loss.
    pub result: f64,
    /// Gain only: average size of its positions, after both were brought to the same money.
    pub money: Option<f64>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct FoldReport {
    pub fold: Fold,
    pub learned: usize,
    /// Rows and moments scored.
    pub scored: usize,
    pub moments: usize,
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
    /// Of these, rows whose facts are known and whose outcome isn't. A coin that vanished may be among them.
    pub no_outcome: usize,
    /// Trees with the new facts: how much better they are than the straight line with the same facts.
    pub over_line: Option<f64>,
    /// Gain: the improvement in bp when both models hold the smaller of their two positions of each coin at every moment.
    /// The rest came through size. Told, not judged: a fact that says when to bet works through size alone.
    pub not_through_size: Option<f64>,
    /// One new fact: does the learned forecast rise (+1) or fall (-1) when the fact alone is raised? Not taken from the difference of
    /// both models: when the new fact is much like a base fact, that follows the noise in the one without it.
    pub direction: Option<i8>,
    /// Chance: stated against real frequencies, of the model with the new facts.
    pub stated: Vec<Stated>,
    /// Chance: average log loss without and with the new facts. Shown, not judged.
    pub log_loss: Option<(f64, f64)>,
}

/// A fold is left out when it has fewer learning rows than this, or fewer learning days than the question's `least_learned`.
const FEWEST_ROWS: usize = 200;
const LINE: [f64; 5] = [0.001, 0.01, 0.1, 1.0, 10.0];
/// Number of trees and their depth.
const TREES: [(usize, u32); 4] = [(60, 2), (200, 2), (60, 3), (200, 3)];
const SEED: u32 = 11;
/// A new fact of which the base facts leave less than this share of its scatter is a copy (99.75% explained). Cutting
/// outliers alone leaves a rest of 1% to 2% of a sum of two.
const COPY: f64 = 0.05;
/// The same test before outliers are cut, because cutting each fact by itself can leave more than 5% of an exact sum. What
/// the base leaves of the uncut fact is held against the scatter of the CUT fact, so against its ordinary movement and not
/// against its outliers. A real fact that shares its outliers with the base still moves by itself on ordinary days, by far
/// more than this. Only rounding is as small as a thousandth.
const ROUNDING: f64 = 0.001;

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

/// How a model sees the facts of a row: cut to the range of its learning rows, and for the line each new fact only as far
/// as the base facts don't explain it. So a copy of a base fact is nothing, and the line gives the base facts the same
/// weights with and without the new ones. Otherwise a copy would already change how careful the line is with the base.
struct Glasses {
    ranges: Vec<(f32, f32)>,
    /// What the base says about each new fact. None where nothing is left of it. Empty for trees.
    explained: Vec<Option<Ridge>>,
    base: usize,
}

impl Glasses {
    fn look(&self, row: &Row, j: usize) -> f32 {
        let cut = |j: usize| fact(row, j).clamp(self.ranges[j].0, self.ranges[j].1);
        if j < self.base || self.explained.is_empty() {
            return cut(j);
        }
        match &self.explained[j - self.base] {
            Some(by_base) => (f64::from(cut(j)) - by_base.predict(cut)) as f32,
            None => 0.0,
        }
    }
}

/// Learning rows, prepared once for all settings of a learner.
struct Prepared<'a> {
    glasses: Glasses,
    columns: Vec<Vec<f32>>,
    y: &'a [f32],
}

impl<'a> Prepared<'a> {
    fn new(rows: &[&Row], y: &'a [f32], learner: Learner, sees: Sees) -> Self {
        let base = rows[0].base.len();
        let width = base + if sees == Sees::All { rows[0].new.len() } else { 0 };
        let mut columns: Vec<Vec<f32>> = (0..width).map(|j| rows.iter().map(|r| fact(r, j)).collect()).collect();
        let line = learner == Learner::Line && base > 0;
        let uncut: Vec<f64> = if line {
            let (of_base, of_new) = columns.split_at(base);
            of_new.iter().map(|c| scatter(&unexplained(of_base, c).1)).collect()
        } else {
            Vec::new()
        };
        let ranges: Vec<(f32, f32)> = columns.iter().map(|c| range(c)).collect();
        for (column, (low, high)) in columns.iter_mut().zip(&ranges) {
            for v in column {
                *v = v.clamp(*low, *high);
            }
        }
        let mut explained = Vec::new();
        if line {
            let (of_base, of_new) = columns.split_at_mut(base);
            for (column, uncut) in of_new.iter_mut().zip(uncut) {
                let before = scatter(column);
                let (by_base, rest) = unexplained(of_base, column);
                *column = rest;
                let left = scatter(column) > COPY * before && uncut > ROUNDING * before;
                if !left {
                    column.fill(0.0);
                }
                explained.push(left.then_some(by_base));
            }
        }
        Self {
            glasses: Glasses {
                ranges,
                explained,
                base,
            },
            columns,
            y,
        }
    }

    fn fit(&self, settings: Settings) -> Fitted {
        match settings {
            Settings::Line(shrink) => Fitted::Line(fit_ridge(&self.columns, self.y, shrink)),
            Settings::Trees(trees, depth) => Fitted::Trees(fit_boost(
                &self.columns,
                self.y,
                &BoostRules {
                    trees,
                    depth,
                    min_leaf: (self.y.len() / 100).max(20),
                    seed: SEED,
                    ..BoostRules::default()
                },
            )),
        }
    }
}

/// What the base facts say about a new one, and what they leave of it.
fn unexplained(base: &[Vec<f32>], new: &[f32]) -> (Ridge, Vec<f32>) {
    let by_base = fit_ridge(base, new, 1e-10);
    let rest = |(i, v): (usize, &f32)| (f64::from(*v) - by_base.predict(|j| base[j][i])) as f32;
    let rest = new.iter().enumerate().map(rest).collect();
    (by_base, rest)
}

fn scatter(values: &[f32]) -> f64 {
    let n = values.len() as f64;
    let mean = values.iter().fold(0.0, |s, &v| s + f64::from(v)) / n;
    (values.iter().fold(0.0, |s, &v| s + (f64::from(v) - mean).powi(2)) / n).sqrt()
}

fn forecast(fitted: &Fitted, glasses: &Glasses, row: &Row) -> f64 {
    match fitted {
        Fitted::Line(line) => line.predict(|j| glasses.look(row, j)),
        Fitted::Trees(trees) => trees.predict(|j| glasses.look(row, j)),
    }
}

/// Turns outcomes into what a learner is given. The limits come from the learning rows alone.
#[derive(Clone, Copy)]
enum Outcomes {
    /// Gains, cut to this range.
    Cut(f32, f32),
    /// The logarithm of a volatility. Smaller ones count as this much, because 0 has no logarithm.
    Log(f32),
    AsTheyAre,
}

impl Outcomes {
    fn new(rows: &[&Row], measure: Measure) -> Self {
        let mut y: Vec<f32> = rows.iter().map(|r| r.y).collect();
        match measure {
            Measure::Gain => {
                let (low, high) = range(&y);
                Self::Cut(low, high)
            }
            Measure::Risk => {
                y.sort_by(f32::total_cmp);
                Self::Log((y[y.len() / 2] * 0.01).max(f32::MIN_POSITIVE))
            }
            Measure::Chance => Self::AsTheyAre,
        }
    }

    fn of(self, row: &Row) -> f32 {
        match self {
            Self::Cut(low, high) => row.y.clamp(low, high),
            Self::Log(floor) => jsnum::log(f64::from(row.y.max(floor))) as f32,
            Self::AsTheyAre => row.y,
        }
    }
}

/// The weight of each row when every moment counts the same, however many coins it has. Rows are in order of time.
fn moment_weights(rows: &[&Row]) -> Vec<f64> {
    let mut weights = vec![0.0; rows.len()];
    let (mut from, mut moments) = (0, 0.0);
    while from < rows.len() {
        let coins = rows[from..].iter().take_while(|r| r.t == rows[from].t).count();
        weights[from..from + coins].fill(1.0 / coins as f64);
        from += coins;
        moments += 1.0;
    }
    for w in &mut weights {
        *w /= moments;
    }
    weights
}

/// How badly each setting forecasts the later half of the learning time, each quarter from what came before it.
fn errors(rows: &[&Row], learner: Learner, sees: Sees, time: (i64, i64), measure: Measure) -> Vec<f64> {
    let all = Settings::all(learner);
    let mut sums = vec![0.0; all.len()];
    let quarter = (time.1 - time.0) / 4;
    for q in 2..4 {
        let (from, to) = (time.0 + q * quarter, time.0 + (q + 1) * quarter);
        let learn: Vec<&Row> = rows.iter().copied().filter(|r| r.end <= from).collect();
        let check: Vec<&Row> = rows.iter().copied().filter(|r| from <= r.t && r.t < to).collect();
        if learn.len() < FEWEST_ROWS / 4 || check.is_empty() {
            continue;
        }
        let outcomes = Outcomes::new(&learn, measure);
        let y: Vec<f32> = learn.iter().map(|r| outcomes.of(r)).collect();
        let prepared = Prepared::new(&learn, &y, learner, sees);
        for (sum, settings) in sums.iter_mut().zip(&all) {
            let fitted = prepared.fit(*settings);
            for r in &check {
                *sum += (f64::from(outcomes.of(r)) - forecast(&fitted, &prepared.glasses, r)).powi(2);
            }
        }
    }
    sums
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

/// What a model says at each scored moment: a position, a volatility squared, or a probability.
struct Says {
    values: Vec<f64>,
    settings: Settings,
    /// Gain: the average size of its positions in the learning years.
    money: f64,
    /// One new fact: how much higher the forecast is with the fact at the top of its range than at the bottom, while the base facts
    /// stay as they are. 0 for a model that doesn't see it.
    raised: f64,
}

fn says(learn: &[&Row], score: &[&Row], sees: Sees, settings: Settings, measure: Measure) -> Says {
    let learner = match settings {
        Settings::Line(_) => Learner::Line,
        Settings::Trees(..) => Learner::Trees,
    };
    let outcomes = Outcomes::new(learn, measure);
    let y: Vec<f32> = learn.iter().map(|r| outcomes.of(r)).collect();
    let prepared = Prepared::new(learn, &y, learner, sees);
    let fitted = prepared.fit(settings);
    let forecast = |r: &Row| forecast(&fitted, &prepared.glasses, r);
    let weights = moment_weights(learn);
    let over_learning =
        |f: &dyn Fn(&Row, f64) -> f64| (learn.iter().zip(&weights)).fold(0.0, |s, (r, w)| s + w * f(r, forecast(r)));
    let raised = match (sees, score.first().map_or(0, |r| r.new.len())) {
        (Sees::All, 1) => {
            let (low, high) = prepared.glasses.ranges[score[0].base.len()];
            let some = score.iter().step_by((score.len() / 1000).max(1));
            some.map(|r| forecast(&Row { new: &[high], ..**r }) - forecast(&Row { new: &[low], ..**r }))
                .sum()
        }
        _ => 0.0,
    };
    let mut money = 0.0;
    let values = match measure {
        Measure::Gain => {
            let usual = over_learning(&|_, f| f.abs());
            let size = |f: f64| if usual > 0.0 { (f / usual).clamp(-1.0, 1.0) } else { 0.0 };
            money = over_learning(&|_, f| size(f).abs());
            score.iter().map(|r| size(forecast(r))).collect()
        }
        Measure::Risk => {
            // The average ratio over the learning rows is the factor with the smallest loss there.
            let square = |f: f64| jsnum::exp(2.0 * f);
            let factor = over_learning(&|r, f| f64::from(r.y).powi(2) / square(f));
            (score.iter())
                .map(|r| (square(forecast(r)) * factor).max(f64::MIN_POSITIVE))
                .collect()
        }
        Measure::Chance => score.iter().map(|r| forecast(r).clamp(0.01, 0.99)).collect(),
    };
    Says {
        values,
        settings,
        money,
        raised,
    }
}

/// How many moments the first learning years count for when the usual size of a position is estimated, and how many it
/// takes to make up for a difference in money.
const START: f64 = 60.0;

/// Keeps both models at the same money, without a look at later forecasts. The model with the larger positions gets them
/// made smaller. What one has used more than the other so far is given back bit by bit.
///
/// All of it is carried over the folds. Only the first fold starts from the size in the learning years. Starting from
/// there again in every fold would hand money to one model at every border, and the market's drift with it.
#[derive(Default)]
struct SameMoney {
    /// Sum of each model's own sizes, and the moments behind it.
    own: [f64; 2],
    seen: f64,
    /// How much more the second model has used than the first.
    ahead: f64,
}

impl SameMoney {
    /// Changes the positions of one fold and returns the average size used by each model.
    fn apply(&mut self, score: &[&Row], a: &mut Says, b: &mut Says) -> (f64, f64) {
        if self.seen == 0.0 {
            self.own = [a.money * START, b.money * START];
            self.seen = START;
        }
        let mut used = [0.0; 2];
        let (mut moments, mut from) = (0.0, 0);
        while from < score.len() {
            let coins = score[from..].iter().take_while(|r| r.t == score[from].t).count();
            let usual = self.own.map(|sum| sum / self.seen);
            let same = usual[0].min(usual[1]);
            // Both factors come from earlier moments only, before either is applied.
            let back = self.ahead / START;
            let factors = [(same + back) / usual[0], (same - back) / usual[1]].map(|f| f.clamp(0.0, 1.0));
            for (i, values) in [&mut a.values, &mut b.values].into_iter().enumerate() {
                let factor = if usual[i] > 0.0 { factors[i] } else { 0.0 };
                let sizes = &mut values[from..from + coins];
                let size = sizes.iter().fold(0.0, |s, v| s + v.abs()) / coins as f64;
                sizes.iter_mut().for_each(|v| *v *= factor);
                self.own[i] += size;
                used[i] += size * factor;
                self.ahead += size * factor * [-1.0, 1.0][i];
            }
            self.seen += 1.0;
            from += coins;
            moments += 1.0;
        }
        (used[0] / moments, used[1] / moments)
    }
}

/// What is left of the improvement when both hold the smaller of their two positions: only the direction can differ.
fn without_size(a: f64, b: f64, y: f64) -> f64 {
    let size = a.abs().min(b.abs());
    let direction = |v: f64| if v == 0.0 { 0.0 } else { v.signum() };
    size * (direction(b) - direction(a)) * y
}

/// QLIKE, less the part that no forecast can change. Lower is better.
fn volatility_loss(y: f64, square: f64) -> f64 {
    y * y / square + jsnum::log(square)
}

fn log_loss(y: f64, p: f64) -> f64 {
    -jsnum::log(if y > 0.5 { p } else { 1.0 - p })
}

/// Gain, or loss, of each row.
fn results(score: &[&Row], says: &Says, measure: Measure) -> Vec<f64> {
    (score.iter().zip(&says.values))
        .map(|(r, &says)| {
            let y = f64::from(r.y);
            match measure {
                Measure::Gain => says * y,
                Measure::Risk => volatility_loss(y, says),
                Measure::Chance => (says - y).powi(2),
            }
        })
        .collect()
}

/// The improvement at each scored moment.
pub fn compare(rows: &[Row], folds: &[Fold], model: Model, question: &Question) -> Vec<Point> {
    compare_fully(rows, folds, model, question).points
}

fn facts_known(r: &Row) -> bool {
    r.base.iter().chain(r.new).all(|v| v.is_finite())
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
        if r.y.is_finite() && facts_known(r) {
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

/// The rows of one fold that count.
struct Split<'a> {
    learn: Vec<&'a Row<'a>>,
    score: Vec<&'a Row<'a>>,
    over_border: usize,
}

/// None when there is too little to learn from or nothing to score.
fn split<'a>(whole: &[&'a Row<'a>], fold: &Fold, least_learned: usize) -> Option<Split<'a>> {
    let inside = |(from, to): (i64, i64), t: i64| from <= t && t < to;
    let before: Vec<&Row> = whole.iter().copied().filter(|r| inside(fold.learn, r.t)).collect();
    let learn: Vec<&Row> = before.iter().copied().filter(|r| r.end <= fold.learn.1).collect();
    let score: Vec<&Row> = whole.iter().copied().filter(|r| inside(fold.score, r.t)).collect();
    let mut days: Vec<i64> = learn.iter().map(|r| r.t.div_euclid(DAY)).collect();
    days.dedup();
    let enough = learn.len() >= FEWEST_ROWS && days.len() >= least_learned && !score.is_empty();
    enough.then(|| Split {
        over_border: before.len() - learn.len(),
        learn,
        score,
    })
}

/// The moments that [`compare`] will score, all with an improvement of 0. For counting before any result.
pub fn scored(rows: &[Row], folds: &[Fold], question: &Question) -> Vec<Point> {
    let whole = whole(rows, question.measure);
    (folds.iter())
        .filter_map(|fold| split(&whole, fold, question.least_learned))
        .flat_map(|s| s.score)
        .map(|r| Point {
            t: r.t,
            end: r.end,
            key: r.key,
            better: 0.0,
        })
        .collect()
}

/// The same as [`compare`], with everything a page shows. Panics on rows that don't fit the measure: that is a fault of the
/// study.
pub fn compare_fully(rows: &[Row], folds: &[Fold], model: Model, question: &Question) -> Compared {
    let measure = question.measure;
    let whole = whole(rows, measure);
    let mut all = Compared {
        missing: rows.len() - whole.len(),
        no_outcome: rows.iter().filter(|r| facts_known(r) && !r.y.is_finite()).count(),
        ..Compared::default()
    };
    let (plain, with) = match model {
        Model::Adds(learner) => ((learner, Sees::Base), (learner, Sees::All)),
        Model::TreesBeatLine => ((Learner::Line, Sees::All), (Learner::Trees, Sees::All)),
    };
    let (mut same_money, mut line_money) = (SameMoney::default(), SameMoney::default());
    let mut goes_with = 0.0;
    let mut stated: Vec<(f64, f64)> = Vec::new();
    let mut losses = (0.0, 0.0);
    let mut over_line: Vec<(f64, f64)> = Vec::new();
    let mut by_direction = (0.0, 0.0);
    for fold in folds {
        let Some(Split {
            learn,
            score,
            over_border,
        }) = split(&whole, fold, question.least_learned)
        else {
            all.skipped.push(*fold);
            continue;
        };
        let errors = |(learner, sees)| errors(&learn, learner, sees, fold.learn, measure);
        let mut both = [errors(plain), errors(with)];
        if plain.0 == with.0 {
            // One learner: both models get the settings that serve them best together. Each with its own, useless facts
            // could win by leading to a more careful setting while the base is losing.
            let together: Vec<f64> = both[0].iter().zip(&both[1]).map(|(a, b)| a + b).collect();
            both = [together.clone(), together];
        }
        let mut a = says(&learn, &score, plain.1, best(plain.0, &both[0]), measure);
        let mut b = says(&learn, &score, with.1, best(with.0, &both[1]), measure);
        let weights = moment_weights(&score);
        let moments = score.chunk_by(|a, b| a.t == b.t).count();
        let average = |v: &[f64]| v.iter().zip(&weights).fold(0.0, |s, (x, w)| s + x * w);
        if model == Model::Adds(Learner::Trees) {
            // Trees only count when they also beat the straight line with the same facts.
            let line = best(Learner::Line, &errors((Learner::Line, Sees::All)));
            let mut line = says(&learn, &score, Sees::All, line, measure);
            let mut trees = Says {
                values: b.values.clone(),
                ..b
            };
            if measure == Measure::Gain {
                line_money.apply(&score, &mut line, &mut trees);
            }
            let (line, trees) = (results(&score, &line, measure), results(&score, &trees, measure));
            let better = average(&trees) - average(&line);
            let better = if measure == Measure::Gain { better } else { -better };
            over_line.push((better, moments as f64));
        }
        let money = (measure == Measure::Gain).then(|| same_money.apply(&score, &mut a, &mut b));
        let (of_a, of_b) = (results(&score, &a, measure), results(&score, &b, measure));
        if measure == Measure::Gain {
            let left = |i: usize| without_size(a.values[i], b.values[i], f64::from(score[i].y));
            by_direction.0 += average(&(0..score.len()).map(left).collect::<Vec<_>>()) * moments as f64;
            by_direction.1 += moments as f64;
        }
        for (i, r) in score.iter().enumerate() {
            let more = of_b[i] - of_a[i];
            all.points.push(Point {
                t: r.t,
                end: r.end,
                key: r.key,
                better: if measure == Measure::Gain { more } else { -more },
            });
            if measure == Measure::Chance {
                let y = f64::from(r.y);
                stated.push((b.values[i], y));
                losses.0 += log_loss(y, a.values[i]);
                losses.1 += log_loss(y, b.values[i]);
            }
        }
        if matches!(model, Model::Adds(_)) {
            goes_with += b.raised;
        }
        let side = |says: &Says, results: &[f64], money| Side {
            settings: says.settings.text(),
            result: average(results),
            money,
        };
        all.folds.push(FoldReport {
            fold: *fold,
            learned: learn.len(),
            scored: score.len(),
            moments,
            over_border,
            plain: side(&a, &of_a, money.map(|m| m.0)),
            with: side(&b, &of_b, money.map(|m| m.1)),
        });
    }
    if !over_line.is_empty() {
        let moments: f64 = over_line.iter().map(|x| x.1).sum();
        all.over_line = Some(over_line.iter().map(|x| x.0 * x.1).sum::<f64>() / moments);
    }
    all.not_through_size = (by_direction.1 > 0.0).then_some(by_direction.0 / by_direction.1);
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

#[cfg(test)]
mod tests {
    use super::*;

    fn says(values: Vec<f64>, money: f64) -> Says {
        Says {
            values,
            settings: Settings::Line(1.0),
            money,
            raised: 0.0,
        }
    }

    fn row(d: i64) -> Row<'static> {
        Row {
            t: d * DAY,
            end: (d + 1) * DAY,
            key: 0,
            base: &[],
            new: &[],
            y: 0.0,
        }
    }

    /// The second model doubles its positions once the learning is over. Codex found 0.61 against 0.5 here.
    #[test]
    fn growing_positions_get_no_more_money() {
        let rows: Vec<Row> = (0..365).map(row).collect();
        let score: Vec<&Row> = rows.iter().collect();
        let mut same = SameMoney::default();
        for learned in [0.5, 0.75, 0.83] {
            let (a, b) = same.apply(
                &score,
                &mut says(vec![0.5; 365], 0.5),
                &mut says(vec![1.0; 365], learned),
            );
            assert!((b / a - 1.0).abs() < 0.02, "{a} and {b}");
        }
    }

    /// What the second model gains a day over the first when both say +1 at every moment. `folds`: days, both learned
    /// sizes, and the market's move a day.
    fn handed_out(folds: &[(i64, [f64; 2], f64)]) -> f64 {
        let mut same = SameMoney::default();
        let (mut sum, mut days) = (0.0, 0);
        for &(long, learned, drift) in folds {
            let rows: Vec<Row> = (days..days + long).map(row).collect();
            let score: Vec<&Row> = rows.iter().collect();
            let [mut a, mut b] = learned.map(|money| says(vec![1.0; rows.len()], money));
            same.apply(&score, &mut a, &mut b);
            sum += (0..rows.len())
                .map(|i| (b.values[i] - a.values[i]) * drift)
                .sum::<f64>();
            days += long;
        }
        sum / days as f64
    }

    /// The same positions give the same gain, whatever size each model had in its learning years: less than 0.05 bp a day is
    /// handed out by the way to equal money, in a market that gives 20 bp a day in the first year.
    #[test]
    fn learned_sizes_hand_out_no_gain() {
        for (one, other) in [(0.8, 0.6), (0.6, 0.8), (0.9, 0.5), (0.5, 0.9)] {
            let years = [
                (365, [one, other], 20.0),
                (365, [other, one], 0.0),
                (365, [one, other], 0.0),
            ];
            let gain = handed_out(&years);
            assert!(gain.abs() < 0.05, "{one} and {other}: {gain}");
        }
        // Codex's market moves only in every second fold of 30 days. It gave 0.79 bp a day when each fold began anew.
        let folds: Vec<_> = (0..36)
            .map(|i| match i % 2 {
                0 => (30, [0.8, 0.6], 10.0),
                _ => (30, [0.6, 0.8], 0.0),
            })
            .collect();
        let gain = handed_out(&folds);
        assert!(gain.abs() < 0.05, "{gain}");
    }
}
