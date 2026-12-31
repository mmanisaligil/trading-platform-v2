//! Coins day by day, for the two models that learn on their own (D15, D16): both are fitted anew at the beginning of each quarter
//! of a year, from all days before it and from nothing else.

use std::collections::HashMap;

use lab_core::day::{DAY, Day};

/// Fewer days of coins than this teach nothing.
const FEWEST: usize = 500;

/// One coin at one midnight.
#[derive(Clone, Copy, Debug)]
pub struct Seen {
    pub coin: u32,
    pub t: i64,
    /// What is measured, and what the chances depend on. NAN when not known.
    pub x: f64,
    pub z: f64,
}

/// Days in a row of one coin, as places in the list of [`Seen`].
pub type Run = Vec<usize>;

/// `seen` is in order of time. A missing day or value ends a run.
pub fn runs(seen: &[Seen]) -> Vec<Run> {
    let mut open: HashMap<u32, usize> = HashMap::new();
    let mut runs: Vec<Run> = Vec::new();
    for (i, s) in seen.iter().enumerate() {
        if !(s.x.is_finite() && s.z.is_finite()) {
            continue;
        }
        match open.get(&s.coin) {
            Some(&r) if runs[r].last().is_some_and(|&last| seen[last].t + DAY == s.t) => runs[r].push(i),
            _ => {
                open.insert(s.coin, runs.len());
                runs.push(vec![i]);
            }
        }
    }
    runs
}

/// The quarters of a year from the first to the last moment.
fn quarters(seen: &[Seen]) -> Vec<(i64, i64)> {
    let (Some(first), Some(last)) = (seen.first(), seen.last()) else {
        return Vec::new();
    };
    let (mut year, month, _) = Day::at(first.t).parts();
    let mut quarter = (month - 1) / 3;
    let mut all = Vec::new();
    loop {
        let from = Day::of(year, quarter * 3 + 1, 1).start();
        (year, quarter) = if quarter == 3 {
            (year + 1, 0)
        } else {
            (year, quarter + 1)
        };
        if from > last.t {
            return all;
        }
        all.push((from, Day::of(year, quarter * 3 + 1, 1).start()));
    }
}

/// For each quarter with enough days before it: learns from those days alone, then says something about the days of the quarter.
/// `learn` gets the runs as far as they were known, and what it learned the time before. `say` gets the runs up to the end of
/// the quarter, and what it returns for days before the quarter is ignored.
pub fn by_quarters<M, const N: usize>(
    seen: &[Seen],
    mut learn: impl FnMut(&[&[usize]], Option<&M>) -> M,
    say: impl Fn(&M, &[&[usize]]) -> Vec<(usize, [f32; N])>,
) -> Vec<[f32; N]> {
    let runs = runs(seen);
    let mut said = vec![[f32::NAN; N]; seen.len()];
    let mut model: Option<M> = None;
    for (from, to) in quarters(seen) {
        let until = |end: i64| -> Vec<&[usize]> {
            let cut = |run: &'_ Run| run.partition_point(|&i| seen[i].t < end);
            runs.iter()
                .map(|run| &run[..cut(run)])
                .filter(|run| !run.is_empty())
                .collect()
        };
        let known = until(from);
        if known.iter().map(|run| run.len()).sum::<usize>() < FEWEST {
            continue;
        }
        let learned = learn(&known, model.as_ref());
        for (i, value) in say(&learned, &until(to)) {
            if seen[i].t >= from {
                said[i] = value;
            }
        }
        model = Some(learned);
    }
    said
}
