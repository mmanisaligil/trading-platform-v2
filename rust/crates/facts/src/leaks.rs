//! Compares two tables that share a past and have another future. It stands here and not beside its tests because the parts are
//! compiled with optimization and tests aren't, and it looks at every row of every fact.

use rayon::prelude::*;

use crate::Table;

/// One entry for each fact of the table and a last one for the list of busy coins.
#[derive(Clone, Debug, Default)]
pub struct Found {
    /// Rows up to the cut that differ: the first one of each coin and fact, in words.
    pub leaks: Vec<String>,
    /// Facts with a row after the cut that differs.
    pub moved: Vec<String>,
}

fn same(a: f32, b: f32) -> bool {
    a.to_bits() == b.to_bits() || (a.is_nan() && b.is_nan())
}

/// Compares every row of both tables, coin by coin and by name: a coin that only one of them has must not be known in the
/// other's past. The row of the cut itself belongs to the past.
pub fn compare(a: &Table, b: &Table, cut: i64) -> Found {
    assert_eq!(a.hours, b.hours, "two tables of the same hours");
    let n = a.hours.len();
    let past = a.hours.partition_point(|&t| t <= cut);
    let mut names: Vec<&String> = a.coins.iter().chain(&b.coins).collect();
    names.sort();
    names.dedup();
    let pairs: Vec<_> = names.iter().map(|name| (*name, a.coin(name), b.coin(name))).collect();
    let mut found = Found::default();
    let mut look = |fact: &str, x: &[f32], y: &[f32]| {
        let unknown = vec![f32::NAN; n];
        // For each coin the first row that differs, before the cut and after it.
        let differ: Vec<(Option<String>, bool)> = pairs
            .par_iter()
            .map(|&(name, i, j)| {
                let p = i.map_or(&unknown[..], |c| &x[c * n..(c + 1) * n]);
                let q = j.map_or(&unknown[..], |c| &y[c * n..(c + 1) * n]);
                let leak = (0..past).find(|&h| !same(p[h], q[h]));
                let leak = leak.map(|h| {
                    let ago = past - 1 - h;
                    format!("{fact}, {name}, {ago} hours before the cut: {} or {}", p[h], q[h])
                });
                (leak, (past..n).any(|h| !same(p[h], q[h])))
            })
            .collect();
        if differ.iter().any(|d| d.1) {
            found.moved.push(fact.to_owned());
        }
        found.leaks.extend(differ.into_iter().filter_map(|d| d.0));
    };
    for fact in a.facts() {
        let of = |t: &Table| t.compute(&fact.name).expect("both have the same facts");
        look(&fact.name, &of(a), &of(b));
    }
    let places = |t: &Table| -> Vec<f32> {
        let coins = 0..t.coins.len();
        let place = |c, h| t.place(c, h).map_or(f32::NAN, |p| p as f32);
        coins.flat_map(|c| (0..n).map(move |h| place(c, h))).collect()
    };
    look("the busy coins", &places(a), &places(b));
    found
}
