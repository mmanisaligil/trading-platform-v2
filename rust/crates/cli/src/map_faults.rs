//! `lab fetch map faults`: which numbers of the open interest can't be true, by one rule and from open interest alone. The list goes
//! into `crates/store/src/map/open-interest-faults.csv`, which the reader applies.
//!
//! A row is a **hole** when it is missing, zero or frozen.
//! - **Zero:** the archive says zero contracts or zero dollars.
//! - **Frozen:** the same number of contracts in at least three rows on end. The first of them is sound.
//! - **Partly summed, too high:** the number is less than 0.8 or more than 1.25 times the last sound one, which is at most a day old,
//!   and an outage was at most half an hour before: a hole of the contract itself, or one that began at the same stamp for at
//!   least three contracts. It ends with the first row that is back inside. When that takes more than a day, the new number is
//!   taken as true and nothing is marked.
//! - **Miscounted:** after an outage of at least three contracts, at least a tenth of all contracts jumped out of that range within one
//!   row. Then no contract's number is believed until the last one that jumped is back.

use std::{collections::BTreeMap, io::Write};

use store::{
    Data,
    map::{Fault, MapTable, Reason},
};

const STEP: i64 = 5 * 60_000;
const SAME: usize = 3;
const BELOW: f32 = 0.8;
const ABOVE: f32 = 1.25;
const AFTER: i64 = 6;
const DAY: i64 = 288;
const TOGETHER: usize = 3;
/// One contract in ten, among at least 20.
const MANY: usize = 10;
const ENOUGH: usize = 20;
/// Changes from one row to the next that are worth counting: by a factor of 1.65 and more.
const LARGE: f32 = 0.5;

/// Contracts and dollars, row by row. `first` counts five minutes since 1970.
struct Table {
    contract: String,
    first: i64,
    rows: Vec<(f32, f32)>,
}

pub fn run(data: &Data, out: &mut impl Write) -> Result<(), String> {
    let map = data.open_map();
    let mut tables = Vec::new();
    for contract in map.contracts(MapTable::OpenInterest)? {
        let Some(series) = map.open_interest_as_delivered(&contract)? else {
            continue;
        };
        tables.push(Table {
            contract,
            first: series.time(0) / STEP,
            rows: series.rows().iter().map(|r| (r.contracts, r.dollars)).collect(),
        });
    }
    let marks = mark(&tables);
    writeln!(out, "contract,first,last,reason").map_err(|e| e.to_string())?;
    let mut rows: BTreeMap<&str, (usize, usize)> = BTreeMap::new();
    for (table, marks) in tables.iter().zip(&marks) {
        for (reason, from, to) in stretches(marks) {
            let fault = Fault {
                contract: table.contract.clone(),
                first: (table.first + from as i64) * STEP,
                last: (table.first + to as i64) * STEP,
                reason,
            };
            writeln!(out, "{fault}").map_err(|e| e.to_string())?;
            let count = rows.entry(reason.name()).or_default();
            *count = (count.0 + 1, count.1 + to - from + 1);
        }
    }
    let all: usize = tables.iter().map(|t| t.rows.len()).sum();
    eprintln!(
        "{} contracts, {all} rows; stretches and rows left out: {rows:?}",
        tables.len()
    );
    let left: usize = tables.iter().zip(&marks).map(|(t, m)| large_changes(t, m).len()).sum();
    eprintln!("{left} changes by a factor of 1.65 or more within five minutes stay in:");
    for (table, marks) in tables.iter().zip(&marks) {
        for (row, times) in large_changes(table, marks) {
            let t = (table.first + row as i64) * STEP;
            let minute = t.rem_euclid(DAY * STEP) / 60_000;
            let day = lab_core::day::Day::at(t);
            eprintln!(
                "{} {day} {:02}:{:02} times {times:.3}",
                table.contract,
                minute / 60,
                minute % 60
            );
        }
    }
    Ok(())
}

fn mark(tables: &[Table]) -> Vec<Vec<Option<Reason>>> {
    let mut marks: Vec<_> = tables.iter().map(|t| zero_or_frozen(&t.rows)).collect();
    // Stamps at which a hole began, and for how many contracts.
    let mut began: BTreeMap<i64, usize> = BTreeMap::new();
    for (table, marks) in tables.iter().zip(&marks) {
        for i in 1..table.rows.len() {
            if hole(table, marks, i) && !hole(table, marks, i - 1) {
                *began.entry(table.first + i as i64).or_default() += 1;
            }
        }
    }
    began.retain(|_, contracts| *contracts >= TOGETHER);
    // Where stretches of miscounted numbers begin, and where the longest of them ends.
    let mut ends: BTreeMap<i64, i64> = BTreeMap::new();
    for (table, marks) in tables.iter().zip(&mut marks) {
        for (reason, from, to) in miscounted(table, marks, &began) {
            for mark in marks[from..to].iter_mut().filter(|m| m.is_none()) {
                *mark = Some(reason);
            }
            let end = ends.entry(table.first + from as i64).or_insert(0);
            *end = (*end).max(table.first + to as i64);
        }
    }
    for (&stamp, &end) in &ends {
        if began.range(stamp - AFTER..=stamp).next().is_none() || !many_jumped(tables, stamp) {
            continue;
        }
        for (table, marks) in tables.iter().zip(&mut marks) {
            let row = |stamp: i64| (stamp - table.first).clamp(0, table.rows.len() as i64) as usize;
            for i in row(stamp)..row(end) {
                if !hole(table, marks, i) {
                    marks[i] = Some(Reason::Miscounted);
                }
            }
        }
    }
    marks
}

fn many_jumped(tables: &[Table], stamp: i64) -> bool {
    let changes = tables.iter().filter_map(|t| {
        let i = usize::try_from(stamp - t.first)
            .ok()
            .filter(|i| (1..t.rows.len()).contains(i))?;
        let (before, now) = (t.rows[i - 1].0, t.rows[i].0);
        (before > 0.0 && now > 0.0).then_some(now / before)
    });
    let (all, jumped) = changes.fold((0, 0), |(all, jumped), times| {
        (all + 1, jumped + usize::from(!(BELOW..=ABOVE).contains(&times)))
    });
    all >= ENOUGH && MANY * jumped >= all
}

fn zero_or_frozen(rows: &[(f32, f32)]) -> Vec<Option<Reason>> {
    let mut marks = vec![None; rows.len()];
    let mut from = 0;
    for i in 0..rows.len() {
        if rows[i].0 == 0.0 || rows[i].1 == 0.0 {
            marks[i] = Some(Reason::Zero);
        }
        if rows[i].0 != rows[from].0 {
            from = i;
        }
        if i + 1 - from >= SAME && marks[i].is_none() {
            marks[from + 1..=i].fill(Some(Reason::Frozen));
        }
    }
    marks
}

fn hole(table: &Table, marks: &[Option<Reason>], i: usize) -> bool {
    marks[i].is_some() || table.rows[i].0.is_nan()
}

/// From and to (not included). Holes in between keep their own reason.
fn miscounted(table: &Table, marks: &[Option<Reason>], outages: &BTreeMap<i64, usize>) -> Vec<(Reason, usize, usize)> {
    let mut found = Vec::new();
    let (mut sound, mut last_hole): (Option<usize>, Option<usize>) = (None, None);
    let mut i = 0;
    while i < table.rows.len() {
        if hole(table, marks, i) {
            last_hole = Some(i);
            i += 1;
            continue;
        }
        let now = table.first + i as i64;
        let outage =
            last_hole.is_some_and(|h| (i - h) as i64 <= AFTER) || outages.range(now - AFTER..=now).next().is_some();
        if let Some(before) = sound.filter(|&s| (i - s) as i64 <= DAY) {
            let times = |j: usize| table.rows[j].0 / table.rows[before].0;
            let reason = match times(i) {
                t if t < BELOW => Some(Reason::PartlySummed),
                t if t > ABOVE => Some(Reason::TooHigh),
                _ => None,
            };
            if let Some(reason) = reason.filter(|_| outage) {
                let inside = |j: usize| match reason {
                    Reason::TooHigh => times(j) <= ABOVE,
                    _ => times(j) >= BELOW,
                };
                let end = (i + DAY as usize + 1).min(table.rows.len());
                let back = (i..end).find(|&j| !hole(table, marks, j) && inside(j));
                if let Some(back) = back {
                    found.push((reason, i, back));
                    i = back;
                }
            }
        }
        sound = Some(i);
        i += 1;
    }
    found
}

fn stretches(marks: &[Option<Reason>]) -> Vec<(Reason, usize, usize)> {
    let mut all: Vec<(Reason, usize, usize)> = Vec::new();
    for (i, mark) in marks.iter().enumerate() {
        let Some(reason) = *mark else { continue };
        match all.last_mut() {
            Some((r, _, to)) if *r == reason && *to + 1 == i => *to = i,
            _ => all.push((reason, i, i)),
        }
    }
    all
}

/// Between two rows on end that both stay in.
fn large_changes(table: &Table, marks: &[Option<Reason>]) -> Vec<(usize, f32)> {
    (1..table.rows.len())
        .filter(|&i| !hole(table, marks, i) && !hole(table, marks, i - 1))
        .map(|i| (i, table.rows[i].0 / table.rows[i - 1].0))
        .filter(|(_, times)| times.ln().abs() >= LARGE)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn table(contract: &str, contracts: &[f32]) -> Table {
        Table {
            contract: contract.into(),
            first: 1000,
            rows: contracts.iter().map(|&c| (c, 2.0 * c)).collect(),
        }
    }

    /// One letter for each row.
    fn letters(tables: &[Table]) -> Vec<String> {
        let letter = |m: &Option<Reason>| match m {
            None => '.',
            Some(Reason::Zero) => 'z',
            Some(Reason::Frozen) => 'f',
            Some(Reason::PartlySummed) => 'p',
            Some(Reason::TooHigh) => 'h',
            Some(Reason::Miscounted) => 'm',
        };
        mark(tables)
            .iter()
            .map(|marks| marks.iter().map(letter).collect())
            .collect()
    }

    #[test]
    fn zeros_and_frozen_numbers() {
        // Twice the same number happens; three times doesn't.
        let a = table("A", &[100.0, 100.0, 101.0, 0.0, 102.0, 102.0, 102.0, 102.0, 103.0]);
        assert_eq!(letters(&[a]), ["...z.fff."]);
    }

    #[test]
    fn a_partial_sum_lasts_until_the_number_is_back() {
        let a = table("A", &[100.0, 0.0, 6.0, 40.0, 0.0, 79.0, 81.0, 60.0]);
        // The last fall is within half an hour of a hole too, but nothing comes back after it.
        assert_eq!(letters(&[a]), [".zppzp.."]);
        // The same fall without an outage is taken as true.
        let b = table("B", &[100.0, 6.0, 40.0, 79.0, 81.0]);
        assert_eq!(letters(&[b]), ["....."]);
    }

    #[test]
    fn a_number_too_high_lasts_until_it_is_back() {
        let a = table("A", &[100.0, 0.0, 200.0, 150.0, 120.0, 130.0]);
        assert_eq!(letters(&[a]), [".zhh.."]);
        // A new contract grows and never comes back.
        let b = table("B", &[1.0, 0.0, 3.0, 9.0, 20.0]);
        assert_eq!(letters(&[b]), [".z..."]);
    }

    #[test]
    fn an_outage_of_three_contracts_counts_for_all() {
        let hole = [100.0, 0.0, 101.0, 102.0];
        let other = [100.0, 50.0, 60.0, 99.0];
        let two = [table("A", &hole), table("B", &hole), table("D", &other)];
        assert_eq!(letters(&two)[2], "....");
        let three = [
            table("A", &hole),
            table("B", &hole),
            table("C", &hole),
            table("D", &other),
        ];
        assert_eq!(letters(&three)[3], ".pp.");
    }

    #[test]
    fn when_many_jump_after_an_outage_no_contract_is_believed() {
        let mut all: Vec<Table> = ["A", "B", "C"]
            .map(|c| table(c, &[100.0, 0.0, 100.0, 100.5, 101.0]))
            .into();
        all.extend((0..25).map(|_| table("D", &[100.0, 101.0, 108.0, 107.0, 106.0])));
        let jump = [100.0, 101.0, 50.0, 60.0, 99.0];
        all.push(table("E", &jump));
        let few = letters(&all);
        assert_eq!(
            (few[0].as_str(), few[3].as_str(), few[28].as_str()),
            (".z...", ".....", "..pp.")
        );
        all.extend(["F", "G"].map(|c| table(c, &jump)));
        let many = letters(&all);
        assert_eq!(
            (many[0].as_str(), many[3].as_str(), many[28].as_str()),
            (".zmm.", "..mm.", "..pp.")
        );
    }

    #[test]
    fn a_number_that_never_comes_back_is_true() {
        let mut rows = vec![100.0, f32::NAN];
        rows.extend((0..400).map(|i| 50.0 + i as f32 / 100.0));
        rows.push(100.0);
        assert!(letters(&[table("A", &rows)])[0].chars().all(|c| c == '.'));
        // Nor is one compared with a number that is older than a day.
        let mut rows = vec![100.0];
        rows.extend([f32::NAN; 300]);
        rows.extend([50.0, 90.0]);
        assert!(letters(&[table("A", &rows)])[0].chars().all(|c| c == '.'));
    }

    #[test]
    fn stretches_and_the_changes_that_stay() {
        let a = table("A", &[100.0, 0.0, 0.0, 10.0, 100.0, 200.0]);
        let marks = &mark(&[table("A", &[100.0, 0.0, 0.0, 10.0, 100.0, 200.0])])[0];
        assert_eq!(stretches(marks), [(Reason::Zero, 1, 2), (Reason::PartlySummed, 3, 3)]);
        assert_eq!(large_changes(&a, marks), [(5, 2.0)]);
    }
}
