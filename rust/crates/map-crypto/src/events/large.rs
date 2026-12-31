//! Large moves of the busy coins, and which of them have the condition that is asked about.

use std::collections::BTreeMap;

use lab_core::day::DAY;

use super::{
    Counts, Gain, LARGE, Large, When,
    asked::Forced,
    market::{Eye, Raw, World},
    waves,
};
use crate::equals::{Candidate, Kind};

/// Read behind the other facts.
const SHARES: [&str; 2] = ["share-bitcoin", "share-ether"];

/// Every moment at which a busy coin's rest was large, with the facts of the question.
pub fn rows(world: &World, large: &Large, gain: Gain, ahead: usize) -> Result<Vec<Raw>, String> {
    let table = &world.table;
    let mut columns = large.columns();
    let size = table.compute(columns[0]).expect("a fact of the table");
    let mut places = Vec::new();
    for coin in 0..table.coins.len() {
        for (hour, &t) in table.hours.iter().enumerate() {
            let now = large.when == When::Hours || t % DAY == 0;
            let read = (hour + ahead).min(table.hours.len() - 1);
            if now && f64::from(size[table.at(coin, read)]).abs() >= LARGE && table.busy(coin, hour) {
                places.push((coin, hour));
            }
        }
    }
    drop(size);
    if gain == Gain::Rest {
        columns.extend(SHARES);
    }
    let mut rows = world.rows(&places, &columns, ahead)?;
    if let Some(forced) = large.forced {
        let marks = waves::marks(world)?;
        let k = large.columns().len() - 1;
        for row in &mut rows {
            row.facts[k].x = marks
                .get(&(row.t, row.key))
                .map_or(f32::NAN, |&(own, together)| match forced {
                    Forced::Own => f32::from(u8::from(own)),
                    Forced::Coins => together as f32,
                });
        }
    }
    Ok(rows)
}

/// The large moves that count, each with its row. After one, its coin is out until the span is over, whatever comes of the rest.
pub fn candidates(large: &Large, rows: &[Raw], eye: Eye, span: i64, counts: &mut Counts) -> Vec<(Candidate, usize)> {
    let mut free: BTreeMap<u32, i64> = BTreeMap::new();
    let mut found = Vec::new();
    for (i, row) in rows.iter().enumerate() {
        let read = |k: usize| eye.read(row.key, k as u64, row.facts[k]);
        let Some(size) = read(0).filter(|x| x.abs() >= LARGE) else {
            continue;
        };
        counts.add(row.t, "large moves");
        if free.get(&row.key).is_some_and(|&t| row.t < t) {
            continue;
        }
        let over = row.after.map(|a| a.over());
        free.insert(row.key, row.after.map_or(row.t, |a| a.entered) + span);
        counts.add(row.t, "of them after the span of the one before");
        let rising = size > 0.0;
        if large.rising.is_some_and(|wanted| wanted != rising) {
            continue;
        }
        let facts: Option<Vec<f64>> = (0..large.facts.len()).map(|k| read(3 + k)).collect();
        let (kind, what) = match (large.condition, facts) {
            (None, _) => (Kind::Event, "events"),
            (Some(_), None) => (Kind::Unknown, "condition not known"),
            (Some(condition), Some(facts)) if condition(rising, &facts) => (Kind::Event, "events"),
            _ => (Kind::Plain, "without the condition"),
        };
        counts.add(row.t, what);
        let number = |x: Option<f64>| x.map_or(f32::NAN, |x| x as f32);
        let candidate = Candidate {
            t: row.t,
            key: row.key,
            pool: 0,
            rising,
            kind,
            at: [size.abs() as f32, number(read(1)), number(read(2))],
            over,
        };
        found.push((candidate, i));
    }
    found
}
