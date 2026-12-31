//! G04: the first settlement of a contract that came sooner than its usual interval.
//!
//! - **It is seen only at that settlement,** not from the announcement. A settlement stamped at 04:00 is known in the row of 05:00.
//! - **Sooner** means fewer hours since the settlement before it than the middle distance of the 30 days before. **The first:** the settlement
//!   before it didn't come sooner. The usual interval follows only after two weeks, so the ones after it come sooner too.
//! - **The side that now pays more often** is told by the sign of the rate at that settlement. The bet goes against it.
//! - All coins, not only the busy ones. There is nothing to compare with, so the event's own result counts.

use std::collections::BTreeMap;

use super::{
    Counts,
    market::{Eye, NOT, Raw, World},
};
use crate::equals::{Candidate, Kind};

/// Every settlement of the coins that ever had one sooner than usual. Behind its own facts stand those of the settlement before.
pub fn rows(world: &World, ahead: usize) -> Result<Vec<Raw>, String> {
    let table = &world.table;
    let get = |name: &str| table.compute(name).expect("a fact of the table");
    let (age, hours, usual) = (get("funding-age"), get("funding-hours"), get("funding-hours-usual"));
    let mut places = Vec::new();
    for coin in 0..table.coins.len() {
        let row = table.at(coin, 0)..table.at(coin, 0) + table.hours.len();
        let (age, hours, usual) = (&age[row.clone()], &hours[row.clone()], &usual[row]);
        if !hours.iter().zip(usual).any(|(h, u)| h < u) {
            continue;
        }
        // A new settlement is younger than the one an hour ago would be by now.
        let new = |h: &usize| !age[*h].is_nan() && (*h == 0 || age[h - 1].is_nan() || age[*h] < age[h - 1] + 0.5);
        places.extend((0..table.hours.len()).filter(new).map(|hour| (coin, hour)));
    }
    drop((age, hours, usual));
    let mut rows = world.rows(&places, &["funding-hours", "funding-hours-usual", "funding"], ahead)?;
    for i in 0..rows.len() {
        let before = i.checked_sub(1).map(|j| rows[j]).filter(|b| b.key == rows[i].key);
        (rows[i].facts[3], rows[i].facts[4]) = before.map_or((NOT, NOT), |b| (b.facts[0], b.facts[1]));
    }
    Ok(rows)
}

pub fn candidates(rows: &[Raw], eye: Eye, span: i64, counts: &mut Counts) -> Vec<(Candidate, usize)> {
    let mut free: BTreeMap<u32, i64> = BTreeMap::new();
    let mut found = Vec::new();
    for (i, row) in rows.iter().enumerate() {
        let read = |k: usize| eye.read(row.key, k as u64, row.facts[k]);
        let sooner = |hours: usize| Some(read(hours)? < read(hours + 1)?);
        if sooner(0) != Some(true) {
            continue;
        }
        counts.add(row.t, "settlements that came sooner than usual");
        // The one before isn't known: a contract that is new, or a hole in the data.
        if sooner(3) != Some(false) || free.get(&row.key).is_some_and(|&t| row.t < t) {
            continue;
        }
        let Some(rate) = read(2).filter(|&rate| rate != 0.0) else {
            counts.add(row.t, "left out: nobody pays, or the rate isn't known");
            continue;
        };
        let over = row.after.map(|a| a.over());
        free.insert(row.key, row.after.map_or(row.t, |a| a.entered) + span);
        counts.add(row.t, "events");
        let candidate = Candidate {
            t: row.t,
            key: row.key,
            pool: 0,
            // Longs pay: the bet is a fall, and the study bets against `rising`.
            rising: rate > 0.0,
            kind: Kind::Event,
            at: [f32::NAN; 3],
            over,
        };
        found.push((candidate, i));
    }
    found
}
