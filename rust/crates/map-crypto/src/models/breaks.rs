//! The probability of a break point, updated by Bayes' rule each day, for D16 (after Adams and MacKay, 2007).
//!
//! - **What it sees:** the logarithm of a coin's volatility of the last day. Between two breaks it swings around one level; a break
//!   draws a new level.
//! - **From the past only:** how much it swings, how far levels lie apart and how often breaks come are fitted at the beginning of
//!   each quarter on all days before it: the first two from the spread of the days and of their differences, the third by the
//!   largest likelihood of a few choices.
//! - **What it says:** the probability that a new level began within the last three days. The chance of a break on the very day says
//!   little, because one day alone can't tell a new level from a wild day. The beginning of a coin's story isn't a break.

use rayon::prelude::*;

use super::panel::{Seen, by_quarters};

/// Days between two breaks, on average.
const APART: [f64; 5] = [10.0, 20.0, 40.0, 80.0, 160.0];
const LATELY: u32 = 3;
/// Levels that are less likely than this are forgotten.
const FAINT: f64 = 1e-6;

#[derive(Clone, Copy, Debug)]
pub struct Model {
    level: f64,
    /// Variance of the levels, and around a level.
    levels: f64,
    around: f64,
    pub apart: f64,
}

/// One idea of when the present level began.
#[derive(Clone, Copy)]
struct Since {
    weight: f64,
    days: u32,
    sum: f64,
    /// It was there when the story began, so no break was seen.
    first: bool,
}

impl Model {
    fn density(&self, x: f64, days: u32, sum: f64) -> f64 {
        let sure = 1.0 / self.levels + f64::from(days) / self.around;
        let level = (self.level / self.levels + sum / self.around) / sure;
        let variance = self.around + 1.0 / sure;
        (-0.5 * (x - level).powi(2) / variance).exp() / (variance * std::f64::consts::TAU).sqrt() + 1e-200
    }

    /// For each day the probability of a break within the last three days, and the logarithm of the likelihood of the whole run.
    fn follow(&self, seen: &[Seen], run: &[usize]) -> (Vec<f64>, f64) {
        let mut ideas: Vec<Since> = Vec::new();
        let (mut said, mut likelihood) = (Vec::with_capacity(run.len()), 0.0);
        for &i in run {
            let x = seen[i].x;
            let new = self.density(x, 0, 0.0);
            let begun = !ideas.is_empty();
            for idea in &mut ideas {
                idea.weight *= (1.0 - 1.0 / self.apart) * self.density(x, idea.days, idea.sum);
                idea.days += 1;
                idea.sum += x;
            }
            ideas.push(Since {
                weight: if begun { new / self.apart } else { new },
                days: 1,
                sum: x,
                first: !begun,
            });
            let total: f64 = ideas.iter().map(|idea| idea.weight).sum();
            likelihood += total.ln();
            for idea in &mut ideas {
                idea.weight /= total;
            }
            ideas.retain(|idea| idea.weight > FAINT);
            let lately = ideas.iter().filter(|idea| !idea.first && idea.days <= LATELY);
            said.push(lately.map(|idea| idea.weight).sum());
        }
        (said, likelihood)
    }
}

pub fn learn(seen: &[Seen], runs: &[&[usize]]) -> Model {
    let days = || runs.iter().flat_map(|run| run.iter().map(|&i| seen[i].x));
    let n = days().count() as f64;
    let level = days().sum::<f64>() / n;
    let all = days().map(|x| (x - level).powi(2)).sum::<f64>() / n;
    let steps = || {
        runs.iter()
            .flat_map(|run| run.windows(2).map(|w| seen[w[1]].x - seen[w[0]].x))
    };
    let around = steps().map(|d| d * d).sum::<f64>() / 2.0 / (steps().count().max(1)) as f64;
    // The days of a level are alike, so their differences show how much it swings, and the rest are the levels.
    let around = around.clamp(0.05 * all, 0.95 * all).max(1e-9);
    let with = |apart: f64| Model {
        level,
        levels: (all - around).max(1e-9),
        around,
        apart,
    };
    let likelihood = |model: &Model| -> f64 {
        let each: Vec<f64> = runs.par_iter().map(|run| model.follow(seen, run).1).collect();
        each.iter().sum()
    };
    let models = APART.map(with);
    let fits = models.each_ref().map(likelihood);
    let best = (1..APART.len()).fold(0, |best, k| if fits[k] > fits[best] { k } else { best });
    models[best]
}

/// For each day the probability of a break within the last three days. NAN before the first fit.
pub fn lately(seen: &[Seen]) -> Vec<[f32; 1]> {
    by_quarters(
        seen,
        |runs, _| learn(seen, runs),
        |model, runs| {
            let one = |run: &&[usize]| -> Vec<(usize, [f32; 1])> {
                let said = model.follow(seen, run).0;
                run.iter().zip(said).map(|(&i, p)| (i, [p as f32])).collect()
            };
            runs.par_iter().flat_map_iter(one).collect()
        },
    )
}
