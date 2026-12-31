//! Which facts say the same? Sorted by how they go together with **each other,** never with a later price.
//!
//! Measured by rank correlation on busy coins, so that neither units nor single wild values matter. Facts whose correlation is
//! strong in either direction are one kind of information: average linkage, on 1 − |correlation|.

use rayon::prelude::*;

use crate::Table;

pub struct Kinds {
    pub names: Vec<String>,
    /// names × names. NAN when two facts are hardly ever known together.
    pub together: Vec<f32>,
    /// Places in `names`, largest group first.
    pub groups: Vec<Vec<usize>>,
    pub rows: usize,
}

/// Fewer rows in common than this say nothing.
const FEWEST: usize = 1000;

/// Every fact in the rows of the busy coins at every so many hours.
pub struct Sample {
    names: Vec<String>,
    /// The hour of each row, in order.
    hours: Vec<usize>,
    values: Vec<Vec<f32>>,
}

impl Sample {
    pub fn of(table: &Table, step: usize) -> Self {
        let busy = |h: usize| (0..table.coins.len()).filter(move |&c| table.busy(c, h));
        let rows: Vec<(usize, usize)> = (0..table.hours.len())
            .step_by(step)
            .flat_map(|h| busy(h).map(move |c| (h, table.at(c, h))))
            .collect();
        let one = |name: &String| -> Vec<f32> {
            let all = table.compute(name).expect("its own fact");
            rows.iter().map(|&(_, i)| all[i]).collect()
        };
        let names: Vec<String> = table.facts().iter().map(|f| f.name.clone()).collect();
        Self {
            values: names.iter().map(one).collect(),
            hours: rows.iter().map(|r| r.0).collect(),
            names,
        }
    }
}

/// Facts from `least` average correlation on are one kind, over the rows of these hours.
pub fn kinds(sample: &Sample, hours: std::ops::Range<usize>, least: f32) -> Kinds {
    let place = |h: usize| sample.hours.partition_point(|&x| x < h);
    let rows = place(hours.start)..place(hours.end);
    let names = &sample.names;
    let ranked: Vec<Vec<f32>> = sample.values.par_iter().map(|v| ranks(&v[rows.clone()])).collect();
    let n = names.len();
    let together: Vec<f32> = (0..n * n)
        .into_par_iter()
        .map(|i| match (i / n, i % n) {
            (a, b) if a == b => 1.0,
            (a, b) => correlation(&ranked[a.min(b)], &ranked[a.max(b)]),
        })
        .collect();
    Kinds {
        groups: groups(&together, n, least),
        names: names.to_vec(),
        together,
        rows: rows.len(),
    }
}

/// Places between 0 and 1; equal values share the middle of theirs. NAN stays.
pub fn ranks(values: &[f32]) -> Vec<f32> {
    let mut order: Vec<usize> = (0..values.len()).filter(|&i| !values[i].is_nan()).collect();
    order.sort_unstable_by(|&a, &b| values[a].total_cmp(&values[b]));
    let mut ranks = vec![f32::NAN; values.len()];
    let mut i = 0;
    while i < order.len() {
        let same = order[i..].partition_point(|&k| values[k] <= values[order[i]]).max(1);
        let place = (i as f64 + (same - 1) as f64 / 2.0) / order.len() as f64;
        order[i..i + same].iter().for_each(|&k| ranks[k] = place as f32);
        i += same;
    }
    ranks
}

/// Over the rows in which both are known.
pub fn correlation(a: &[f32], b: &[f32]) -> f32 {
    let mut s = [0.0_f64; 6];
    for (&x, &y) in a.iter().zip(b) {
        let (x, y) = (f64::from(x), f64::from(y));
        if (x + y).is_nan() {
            continue;
        }
        let add = [1.0, x, y, x * x, y * y, x * y];
        (0..6).for_each(|j| s[j] += add[j]);
    }
    let n = s[0];
    let (xx, yy, xy) = (
        s[3] / n - (s[1] / n).powi(2),
        s[4] / n - (s[2] / n).powi(2),
        s[5] / n - s[1] * s[2] / n / n,
    );
    if n < FEWEST as f64 || xx < 1e-12 || yy < 1e-12 {
        return f32::NAN;
    }
    (xy / (xx * yy).sqrt()) as f32
}

/// Joins the two groups with the strongest average correlation until none reaches `least`.
fn groups(together: &[f32], n: usize, least: f32) -> Vec<Vec<usize>> {
    let strength = |a: &[usize], b: &[usize]| {
        let pairs = a.iter().flat_map(|&x| b.iter().map(move |&y| together[x * n + y]));
        let sum: f32 = pairs.map(|r| if r.is_nan() { 0.0 } else { r.abs() }).sum();
        sum / (a.len() * b.len()) as f32
    };
    let mut groups: Vec<Vec<usize>> = (0..n).map(|i| vec![i]).collect();
    loop {
        let mut best = (least, None);
        for a in 0..groups.len() {
            for b in a + 1..groups.len() {
                let found = strength(&groups[a], &groups[b]);
                if found >= best.0 && (best.1.is_none() || found > best.0) {
                    best = (found, Some((a, b)));
                }
            }
        }
        let Some((a, b)) = best.1 else { break };
        let joined = groups.remove(b);
        groups[a].extend(joined);
        groups[a].sort_unstable();
    }
    groups.sort_by_key(|g| (std::cmp::Reverse(g.len()), g[0]));
    groups
}
