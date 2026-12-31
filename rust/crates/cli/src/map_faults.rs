//! `lab fetch map faults`: which numbers of the open interest can't be true, by one rule and from open interest alone. The list goes
//! into `crates/store/src/map/open-interest-faults.csv`, which the reader applies.
//!
//! A row is a **hole** when it is missing, zero or frozen.
//! - **Zero:** the archive says zero contracts or zero dollars.
//! - **Frozen:** the same number of contracts in at least three rows on end. The first of them is sound.
//! - **Partly summed:** the number is more than 20% below the last sound one, which is at most a day old, and an outage was at most half
//!   an hour before: a hole of the contract itself, or one that began at the same stamp for at least three contracts. It ends with
//!   the first row that is back within 20%. When that takes more than a day, the lower number is taken as true and nothing is
//!   marked.

use std::{collections::BTreeMap, io::Write};

use store::{
    Data,
    map::{Fault, MapTable, Reason},
};

const STEP: i64 = 5 * 60_000;
const SAME: usize = 3;
const BELOW: f32 = 0.8;
const AFTER: i64 = 6;
const DAY: i64 = 288;
const TOGETHER: usize = 3;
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
            let count = rows.entry(name(reason)).or_default();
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

fn name(reason: Reason) -> &'static str {
    match reason {
        Reason::Zero => "zero",
        Reason::Frozen => "frozen",
        Reason::PartlySummed => "partly summed",
    }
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
    for (table, marks) in tables.iter().zip(&mut marks) {
        for (from, to) in partly_summed(table, marks, &began) {
            for mark in marks[from..to].iter_mut().filter(|m| m.is_none()) {
                *mark = Some(Reason::PartlySummed);
            }
        }
    }
    marks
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
fn partly_summed(table: &Table, marks: &[Option<Reason>], outages: &BTreeMap<i64, usize>) -> Vec<(usize, usize)> {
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
            let enough = BELOW * table.rows[before].0;
            if outage && table.rows[i].0 < enough {
                let end = (i + DAY as usize + 1).min(table.rows.len());
                let back = (i..end).find(|&j| !hole(table, marks, j) && table.rows[j].0 >= enough);
                if let Some(back) = back {
                    found.push((i, back));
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
