//! C15: hours in which many longs were closed by force, on the free first days of each month.
//!
//! - **A wave** is an hour whose forced sales, against the coin's usual trading, lie in the top 5% of all hours of busy coins on the free
//!   days so far, in which the coin itself fell. An hour without a single forced sale is never one.
//! - **Equal falls** are the hours of the same part in which a busy coin fell and there was no wave. They needn't be large moves, because
//!   the waves needn't be either. Size is the coin's own move, not its rest: a position is closed by the price.
//! - **Two parts,** before and after 2021-04-27. Ranks and equal falls never cross the border.
//! - **The last hour of a free day is left out.** It is decided on at midnight, when the day is over: one free day stays one day.

use std::collections::{BTreeSet, HashMap};

use lab_core::day::DAY;

use super::{
    CAPPED_FROM, Counts,
    market::{Eye, Raw, World},
};
use crate::equals::{Candidate, Kind};

const COLUMNS: [&str; 4] = [
    "move-1h-units",
    "volatility-before-1h-units",
    "bitcoin-move-1h-units",
    "forced-sales-1h",
];
const TOP: f64 = 0.95;

/// The hours of the busy coins on the free days.
pub fn rows(world: &World, ahead: usize) -> Result<Vec<Raw>, String> {
    let table = &world.table;
    let forced = table.compute(COLUMNS[3]).expect("a fact of the table");
    let mut places = Vec::new();
    for coin in 0..table.coins.len() {
        for (hour, &t) in table.hours.iter().enumerate() {
            if !forced[table.at(coin, hour)].is_nan() && t % DAY != 0 && table.busy(coin, hour) {
                places.push((coin, hour));
            }
        }
    }
    drop(forced);
    world.rows(&places, &COLUMNS, ahead)
}

/// By moment and coin: did it have a wave, and how many coins had one then?
pub type Marks = HashMap<(i64, u32), (bool, usize)>;

/// For the hours of the busy coins on free days.
pub fn marks(world: &World) -> Result<Marks, String> {
    let mut rows = rows(world, 0)?;
    rows.sort_by_key(|r| (r.t, r.key));
    let found = candidates(&rows, Eye(None), &mut Counts::default());
    let waves: BTreeSet<(i64, u32)> = (found.iter())
        .filter(|(c, _)| c.kind == Kind::Event)
        .map(|(c, _)| (c.t, c.key))
        .collect();
    let one = |r: &Raw| {
        let at = (r.t, r.key);
        let together = waves.range((r.t, 0)..=(r.t, u32::MAX)).count();
        (at, (waves.contains(&at), together))
    };
    Ok(rows.iter().map(one).collect())
}

/// The share of numbers below `x`, those equal to it counting half. `sorted` is in order.
fn place(sorted: &[f64], x: f64) -> f64 {
    let below = sorted.partition_point(|&y| y < x);
    let up_to = sorted.partition_point(|&y| y <= x);
    (below + up_to) as f64 / 2.0 / sorted.len() as f64
}

pub fn candidates(rows: &[Raw], eye: Eye, counts: &mut Counts) -> Vec<(Candidate, usize)> {
    // The hours before the present one, in the order of their size, one list for each part.
    let mut before: [Vec<f64>; 2] = Default::default();
    let mut found = Vec::new();
    let mut from = 0;
    for hour in rows.chunk_by(|a, b| a.t == b.t) {
        let pool = usize::from(hour[0].t >= CAPPED_FROM);
        let mut now = Vec::with_capacity(hour.len());
        for (i, row) in hour.iter().enumerate() {
            let read = |k: usize| eye.read(row.key, k as u64, row.facts[k]);
            let Some(forced) = read(3) else { continue };
            now.push(forced);
            counts.add(row.t, "hours of busy coins on free days");
            let Some(size) = read(0).filter(|x| *x < 0.0) else {
                continue;
            };
            let wave = forced > 0.0 && !before[pool].is_empty() && place(&before[pool], forced) >= TOP;
            counts.add(row.t, if wave { "events" } else { "without the condition" });
            let number = |x: Option<f64>| x.map_or(f32::NAN, |x| x as f32);
            let candidate = Candidate {
                t: row.t,
                key: row.key,
                pool: pool as u8,
                rising: false,
                kind: if wave { Kind::Event } else { Kind::Plain },
                at: [size.abs() as f32, number(read(1)), number(read(2))],
                over: row.after.map(|a| a.over()),
            };
            found.push((candidate, from + i));
        }
        from += hour.len();
        before[pool].extend(now);
        before[pool].sort_by(f64::total_cmp);
    }
    found
}
