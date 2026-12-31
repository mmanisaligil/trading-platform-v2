//! Two boosted trees that learn the same moments with the same settings, each for its own target.
//!
//! **The recipe is that of `map_core::model`,** which keeps it to itself: the same settings, seed, smallest leaf, limits for outliers
//! and splits inside the learning time. Whoever changes it there has to change it here.

use std::{
    collections::HashMap,
    hash::{DefaultHasher, Hash, Hasher},
    sync::{Arc, Mutex, PoisonError},
};

use lab_core::learners::{Boost, BoostRules, fit_boost};

/// Number of trees and their depth.
const SETTINGS: [(usize, u32); 4] = [(60, 2), (200, 2), (60, 3), (200, 3)];
const SEED: u32 = 11;

/// A row to learn from: its moment, when its outcome was certain, and the two targets.
#[derive(Clone, Copy, Debug)]
pub struct Lesson {
    /// Its place in the matrix of facts.
    pub row: usize,
    pub t: i64,
    pub end: i64,
    pub y: [f32; 2],
}

/// The facts of all rows, `width` for each.
pub struct Matrix<'a> {
    pub width: usize,
    pub values: &'a [f32],
}

impl Matrix<'_> {
    pub fn row(&self, i: usize) -> &[f32] {
        &self.values[i * self.width..][..self.width]
    }
}

struct Fit {
    ranges: Vec<(f32, f32)>,
    trees: Boost,
}

impl Fit {
    fn predict(&self, row: &[f32]) -> f64 {
        self.trees.predict(|j| row[j].clamp(self.ranges[j].0, self.ranges[j].1))
    }
}

/// What both learned from one learning time.
pub struct Pair([Fit; 2]);

impl Pair {
    pub fn predict(&self, row: &[f32]) -> [f64; 2] {
        self.0.each_ref().map(|fit| fit.predict(row))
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

struct Prepared {
    ranges: Vec<(f32, f32)>,
    columns: Vec<Vec<f32>>,
}

fn prepared(facts: &Matrix, lessons: &[Lesson]) -> Prepared {
    let one = |j: usize| {
        let mut column: Vec<f32> = lessons.iter().map(|l| facts.row(l.row)[j]).collect();
        let (low, high) = range(&column);
        column.iter_mut().for_each(|v| *v = v.clamp(low, high));
        ((low, high), column)
    };
    let (ranges, columns) = (0..facts.width).map(one).unzip();
    Prepared { ranges, columns }
}

/// The target of one of the two, cut to its outermost thousandths. 0 and 1 stay what they are.
fn target(lessons: &[Lesson], which: usize) -> (Vec<f32>, (f32, f32)) {
    let mut y: Vec<f32> = lessons.iter().map(|l| l.y[which]).collect();
    let (low, high) = range(&y);
    y.iter_mut().for_each(|v| *v = v.clamp(low, high));
    (y, (low, high))
}

fn fit(prepared: &Prepared, y: &[f32], (trees, depth): (usize, u32)) -> Boost {
    let rules = BoostRules {
        trees,
        depth,
        min_leaf: (y.len() / 100).max(20),
        seed: SEED,
        ..BoostRules::default()
    };
    fit_boost(&prepared.columns, y, &rules)
}

/// The settings with the smallest error of both together, over the later half of the learning time, each quarter from what came
/// before it. The errors are counted in scatters of the target, because one is a chance and the other a gain.
fn settings(facts: &Matrix, lessons: &[Lesson], time: (i64, i64)) -> (usize, u32) {
    let mut errors = [0.0; SETTINGS.len()];
    let quarter = (time.1 - time.0) / 4;
    for q in 2..4 {
        let (from, to) = (time.0 + q * quarter, time.0 + (q + 1) * quarter);
        let learn: Vec<Lesson> = lessons.iter().copied().filter(|l| l.end <= from).collect();
        let check: Vec<Lesson> = lessons.iter().copied().filter(|l| from <= l.t && l.t < to).collect();
        if learn.len() < 50 || check.is_empty() {
            continue;
        }
        let prepared = prepared(facts, &learn);
        for which in 0..2 {
            let (y, (low, high)) = target(&learn, which);
            let mean = y.iter().map(|&v| f64::from(v)).sum::<f64>() / y.len() as f64;
            let scatter: f64 = y.iter().map(|&v| (f64::from(v) - mean).powi(2)).sum::<f64>() / y.len() as f64;
            for (error, settings) in errors.iter_mut().zip(SETTINGS) {
                let fit = Fit {
                    ranges: prepared.ranges.clone(),
                    trees: fit(&prepared, &y, settings),
                };
                let miss = |l: &Lesson| {
                    (f64::from(l.y[which].clamp(low, high)) - fit.predict(facts.row(l.row))).powi(2)
                };
                *error += check.iter().map(miss).sum::<f64>() / scatter.max(1e-12);
            }
        }
    }
    let best = (1..errors.len()).fold(0, |best, i| if errors[i] < errors[best] { i } else { best });
    SETTINGS[best]
}

/// Keeps what was learned from the same numbers. In the ten futures of the leak check a learning time that was over before the cut
/// has to be the same to the last bit; if it isn't, its key is another one and it is learned anew.
#[derive(Default)]
pub struct Memory(Mutex<HashMap<[u64; 2], Arc<Pair>>>);

impl Memory {
    fn key(facts: &Matrix, lessons: &[Lesson], time: (i64, i64)) -> [u64; 2] {
        [1_u8, 2].map(|salt| {
            let mut hash = DefaultHasher::new();
            (salt, time, facts.width).hash(&mut hash);
            for l in lessons {
                (l.t, l.end, l.y.map(f32::to_bits)).hash(&mut hash);
                facts.row(l.row).iter().for_each(|v| hash.write_u32(v.to_bits()));
            }
            hash.finish()
        })
    }

    /// `lessons` are in order of time and lie wholly in the learning time.
    pub fn learn(&self, facts: &Matrix, lessons: &[Lesson], time: (i64, i64)) -> Arc<Pair> {
        let key = Self::key(facts, lessons, time);
        let known = || self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some(pair) = known().get(&key) {
            return pair.clone();
        }
        let settings = settings(facts, lessons, time);
        let prepared = prepared(facts, lessons);
        let pair = Arc::new(Pair([0, 1].map(|which| Fit {
            ranges: prepared.ranges.clone(),
            trees: fit(&prepared, &target(lessons, which).0, settings),
        })));
        known().insert(key, pair.clone());
        pair
    }
}
