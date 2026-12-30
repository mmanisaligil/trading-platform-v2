//! Ridge regression and gradient-boosted trees for hundreds of thousands of rows, after `lab/core/gbt.js`.
//!
//! Both predict a number. The data is a list of columns, one per input, plus the target. Settings are fixed by
//! each theory before it runs; nothing here searches for them. Threads only share out the columns, and every
//! sum runs in one thread from the first row to the last, so the answers don't depend on how many there are.

use jsnum::Seeded;
use rayon::prelude::*;

fn mean(a: &[f32]) -> f64 {
    a.iter().fold(0.0, |s, &v| s + f64::from(v)) / a.len() as f64
}

pub struct Ridge {
    base: f64,
    pub weights: Vec<f64>,
    means: Vec<f64>,
    spreads: Vec<f64>,
}

/// `shrink` is the share of n added to the diagonal. Inputs are standardised.
pub fn fit_ridge(cols: &[Vec<f32>], y: &[f32], shrink: f64) -> Ridge {
    let n = y.len() as f64;
    let k = cols.len();
    let means: Vec<f64> = cols.iter().map(|c| mean(c)).collect();
    let base = mean(y);
    /// Sum over the rows of (a - its mean) * (b - its mean).
    fn product(a: &[f32], mean_a: f64, b: &[f32], mean_b: f64) -> f64 {
        a.iter()
            .zip(b)
            .fold(0.0, |s, (&a, &b)| s + (f64::from(a) - mean_a) * (f64::from(b) - mean_b))
    }
    let spreads: Vec<f64> = (cols.par_iter().zip(&means))
        .map(|(c, &m)| jsnum::or((product(c, m, c, m) / n).sqrt(), 1.0))
        .collect();
    let pairs: Vec<(usize, usize)> = (0..k).flat_map(|p| (p..k).map(move |q| (p, q))).collect();
    let products: Vec<f64> = pairs
        .par_iter()
        .map(|&(p, q)| product(&cols[p], means[p], &cols[q], means[q]))
        .collect();
    let mut a = vec![vec![0.0; k]; k];
    for (&(p, q), s) in pairs.iter().zip(products) {
        a[p][q] = s / n / spreads[p] / spreads[q];
        a[q][p] = a[p][q];
    }
    let mut b: Vec<f64> = (0..k)
        .into_par_iter()
        .map(|p| product(&cols[p], means[p], y, base) / n / spreads[p])
        .collect();
    for (p, row) in a.iter_mut().enumerate() {
        row[p] += shrink;
    }
    // The matrix is positive definite: no pivoting needed.
    for i in 0..k {
        let (above, below) = a.split_at_mut(i + 1);
        let pivot = &above[i];
        for (r, row) in below.iter_mut().enumerate() {
            let f = row[i] / pivot[i];
            for c in i..k {
                row[c] -= f * pivot[c];
            }
            b[i + 1 + r] -= f * b[i];
        }
    }
    let mut weights = vec![0.0; k];
    for i in (0..k).rev() {
        let rest = (i + 1..k).fold(b[i], |s, c| s - a[i][c] * weights[c]);
        weights[i] = rest / a[i][i];
    }
    Ridge {
        base,
        weights,
        means,
        spreads,
    }
}

impl Ridge {
    /// `row` gives input j.
    pub fn predict(&self, row: impl Fn(usize) -> f32) -> f64 {
        (0..self.weights.len()).fold(self.base, |s, j| {
            s + self.weights[j] * (f64::from(row(j)) - self.means[j]) / self.spreads[j]
        })
    }
}

const BINS: usize = 64;

#[derive(Clone, Copy, Debug)]
pub struct BoostRules {
    pub trees: usize,
    pub rate: f64,
    pub depth: u32,
    pub min_leaf: usize,
    /// The random share of the rows that each tree sees.
    pub rows: f64,
    pub seed: u32,
}

impl Default for BoostRules {
    fn default() -> Self {
        Self {
            trees: 200,
            rate: 0.05,
            depth: 3,
            min_leaf: 1000,
            rows: 0.5,
            seed: 11,
        }
    }
}

enum Tree {
    Leaf(f64),
    Split {
        input: usize,
        bin: u8,
        at: f32,
        left: Box<Tree>,
        right: Box<Tree>,
    },
}

pub struct Boost {
    base: f64,
    trees: Vec<Tree>,
    /// The share of the improvement that each input brought.
    pub gain: Vec<f64>,
}

struct Grower<'a> {
    rules: &'a BoostRules,
    edges: &'a [Vec<f32>],
    bins: &'a [Vec<u8>],
    errors: &'a [f64],
    gain: &'a mut [f64],
}

#[derive(Clone, Copy)]
struct Cut {
    score: f64,
    input: usize,
    bin: usize,
}

/// Each tree splits on 64 quantile bins.
pub fn fit_boost(cols: &[Vec<f32>], y: &[f32], rules: &BoostRules) -> Boost {
    let n = y.len();
    let mut rand = Seeded::new(rules.seed);
    let base = mean(y);
    let step = (n / 50_000).max(1);
    let edges: Vec<Vec<f32>> = cols
        .par_iter()
        .map(|c| {
            let mut sample: Vec<f32> = c.iter().copied().step_by(step).collect();
            sample.sort_by(f32::total_cmp);
            let mut edges: Vec<f32> = (1..BINS).map(|b| sample[b * sample.len() / BINS]).collect();
            edges.dedup();
            edges
        })
        .collect();
    let bins: Vec<Vec<u8>> = (cols.par_iter().zip(&edges))
        .map(|(c, edges)| c.iter().map(|v| edges.partition_point(|e| v > e) as u8).collect())
        .collect();
    let mut errors: Vec<f64> = y.iter().map(|&v| f64::from(v) - base).collect();
    let mut gain = vec![0.0; cols.len()];
    let mut trees = Vec::with_capacity(rules.trees);
    let mut places: Vec<u32> = Vec::with_capacity(n);
    for _ in 0..rules.trees {
        places.clear();
        places.extend((0..n as u32).filter(|_| rand.draw() < rules.rows));
        let mut grower = Grower {
            rules,
            edges: &edges,
            bins: &bins,
            errors: &errors,
            gain: &mut gain,
        };
        let tree = grower.grow(&mut places, 0);
        errors
            .par_iter_mut()
            .enumerate()
            .with_min_len(10_000)
            .for_each(|(i, error)| {
                let mut at = &tree;
                *error -= loop {
                    match at {
                        Tree::Leaf(value) => break value,
                        Tree::Split {
                            input,
                            bin,
                            left,
                            right,
                            ..
                        } => {
                            at = if bins[*input][i] <= *bin { left } else { right };
                        }
                    }
                };
            });
        trees.push(tree);
    }
    let all = jsnum::or(jsnum::sum(&gain), 1.0);
    for g in &mut gain {
        *g /= all;
    }
    Boost { base, trees, gain }
}

impl Grower<'_> {
    fn grow(&mut self, places: &mut [u32], level: u32) -> Tree {
        let m = places.len();
        // Gathered once, so that the search for each input reads memory in order.
        let errors: Vec<f64> = places.iter().map(|&i| self.errors[i as usize]).collect();
        let total = jsnum::sum(&errors);
        let mut best: Option<Cut> = None;
        if level < self.rules.depth && m >= 2 * self.rules.min_leaf {
            let places = &*places;
            let cuts: Vec<Option<Cut>> = (0..self.bins.len())
                .into_par_iter()
                .map(|j| self.best_cut(j, places, &errors, total))
                .collect();
            for cut in cuts.into_iter().flatten() {
                if best.is_none_or(|b| cut.score > b.score) {
                    best = Some(cut);
                }
            }
        }
        let Some(cut) = best else {
            return Tree::Leaf(self.rules.rate * total / m.max(1) as f64);
        };
        self.gain[cut.input] += cut.score;
        // Which rows go left, by swapping as the JavaScript does: the order of the rows decides later sums.
        let bins = &self.bins[cut.input];
        let mut middle = 0;
        for p in 0..m {
            if usize::from(bins[places[p] as usize]) <= cut.bin {
                places.swap(p, middle);
                middle += 1;
            }
        }
        let (left, right) = places.split_at_mut(middle);
        Tree::Split {
            input: cut.input,
            bin: cut.bin as u8,
            at: self.edges[cut.input][cut.bin],
            left: Box::new(self.grow(left, level + 1)),
            right: Box::new(self.grow(right, level + 1)),
        }
    }

    fn best_cut(&self, input: usize, places: &[u32], errors: &[f64], total: f64) -> Option<Cut> {
        let bins = &self.bins[input];
        let mut sums = [0.0; BINS];
        let mut counts = [0usize; BINS];
        for (&i, error) in places.iter().zip(errors) {
            let b = usize::from(bins[i as usize]);
            sums[b] += error;
            counts[b] += 1;
        }
        let m = places.len();
        let (mut g, mut c) = (0.0, 0);
        let mut best: Option<Cut> = None;
        for bin in 0..self.edges[input].len() {
            g += sums[bin];
            c += counts[bin];
            if c < self.rules.min_leaf || m - c < self.rules.min_leaf {
                continue;
            }
            let rest = total - g;
            let score = g * g / c as f64 + rest * rest / (m - c) as f64 - total * total / m as f64;
            if best.is_none_or(|b| score > b.score) {
                best = Some(Cut { score, input, bin });
            }
        }
        best
    }
}

impl Boost {
    /// `row` gives input j.
    pub fn predict(&self, row: impl Fn(usize) -> f32) -> f64 {
        self.trees.iter().fold(self.base, |s, tree| {
            let mut at = tree;
            s + loop {
                match at {
                    Tree::Leaf(value) => break value,
                    Tree::Split {
                        input,
                        at: edge,
                        left,
                        right,
                        ..
                    } => {
                        at = if row(*input) <= *edge { left } else { right };
                    }
                }
            }
        })
    }
}
