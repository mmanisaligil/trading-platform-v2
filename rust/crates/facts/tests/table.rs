//! What the table promises beside its definitions: names, moments, the list of coins, and the real files.

mod common;

use std::{
    collections::{BTreeSet, HashMap},
    fs,
    path::Path,
};

use common::{HOUR, made_up};
use facts::{
    Table,
    columns::{self, Known},
    disk,
    full_years::{FULL_YEARS, Rows},
    inputs::{Hourly, Single},
    not_coins::{WERE_COINS, was_coin},
};
use lab_core::day::Day;
use store::{Data, map::open_interest_faults};

/// docs/research/map/TABLE.md lists every column, and names none in its list of questions that isn't there. KINDS.md sorts every one.
#[test]
fn the_pages_know_every_column() {
    let docs = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../docs/research/map");
    let [table, kinds] = ["TABLE.md", "KINDS.md"].map(|page| fs::read_to_string(docs.join(page)).unwrap());
    let facts = columns::all();
    for fact in &facts {
        let line = format!("| `{}` | {}.", fact.name, fact.meaning);
        assert!(
            table.contains(&line),
            "TABLE.md: run `cargo run -p facts --example table` for {}",
            fact.name
        );
        assert!(kinds.contains(&format!("`{}`", fact.name)), "KINDS.md: {}", fact.name);
    }
    let names: BTreeSet<&str> = facts.iter().map(|f| f.name.as_str()).collect();
    let questions = table
        .split_once("## Question")
        .unwrap()
        .1
        .split_once("\n## ")
        .unwrap()
        .0;
    let used: Vec<&str> = questions.split('`').skip(1).step_by(2).collect();
    assert!(used.len() > 60);
    for name in used {
        assert!(names.contains(name), "no column {name}");
    }
}

/// Names go into `map/register.json` and stay.
#[test]
fn names_are_small_letters_and_hyphens() {
    let facts = columns::all();
    let names: BTreeSet<&str> = facts.iter().map(|f| f.name.as_str()).collect();
    assert_eq!(names.len(), facts.len(), "a name twice");
    for fact in &facts {
        let fine = |c: char| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-';
        assert!(
            fact.name.chars().all(fine) && !fact.name.starts_with('-'),
            "{}",
            fact.name
        );
        assert!(fact.meaning.len() > 10 && !fact.source.is_empty(), "{}", fact.name);
    }
}

#[test]
fn no_value_is_known_later_than_its_row() {
    let table = Table::build(&made_up(14, 60));
    let mut counted = 0;
    for fact in table.facts() {
        for coin in 0..table.coins.len() {
            for hour in (0..table.hours.len()).step_by(7) {
                let Some(known) = table.known(&fact.name, coin, hour) else {
                    continue;
                };
                assert!(known <= table.hours[hour], "{}", fact.name);
                if fact.known == Known::Settlement {
                    assert!(
                        known < table.hours[hour] && table.hours[hour] - known <= 24 * HOUR,
                        "{}",
                        fact.name
                    );
                }
                counted += 1;
            }
        }
    }
    assert!(counted > 100_000, "{counted}");
}

/// The list is a copy, because the map's parts may not use the old crypto engine.
#[test]
fn the_same_list_of_things_that_arent_coins() {
    let file = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../lab/crypto/not-coins.js");
    let source = fs::read_to_string(file).unwrap();
    let list = source.split('`').nth(1).unwrap();
    assert!(list.split_whitespace().count() > 250);
    let coins: Vec<&str> = list.split_whitespace().filter(|name| was_coin(name)).collect();
    assert_eq!(
        coins,
        ["ANTUSDT", "MDTUSDT", "NUUSDT"],
        "names that stocks took over later"
    );
    for coin in ["BTCUSDT", "ETHUSDT", "LUNAUSDT", "1000SHIBUSDT"] {
        assert!(was_coin(coin));
    }
    let ours = include_str!("../src/not_coins.rs").split('"').nth(1).unwrap();
    assert_eq!(ours.split_whitespace().count(), list.split_whitespace().count());
}

/// The hourly rows of open interest are the last five-minute snapshots that could be used by then, found a second time the slow way.
#[test]
fn open_interest_is_the_newest_that_was_known() {
    let map = Data::find(Path::new(env!("CARGO_MANIFEST_DIR"))).unwrap().open_map();
    let series = map.open_interest("BTCUSDT").unwrap().unwrap();
    let held = disk::hold(&series);
    assert!(held.len() > 28_000 && held.windows(2).all(|w| w[0].hour < w[1].hour));
    let mut holes = 0;
    for h in &held {
        let over = (i64::from(h.hour) + 1) * HOUR;
        let begun = over - HOUR - 300_000;
        let row = ((begun - series.time(0)) / 300_000 + 12) as usize;
        assert!(series.known(row) == over && series.known(row + 1) > over);
        let whole = (row - 11..=row).all(|r| series.rows()[r].contracts > 0.0);
        if whole {
            assert_eq!(h.contracts, series.rows()[row].contracts);
        } else {
            assert!(h.contracts.is_nan(), "a hole within the hour");
            holes += 1;
        }
    }
    assert!(holes > 0 && holes < held.len() / 25, "{holes}");
}

/// Every stretch on the list of faulty open interest, however short: no change that begins, ends or passes there is known.
#[test]
fn no_change_of_open_interest_across_a_faulty_stretch() {
    let table = Table::load(Path::new(env!("CARGO_MANIFEST_DIR"))).unwrap();
    let faults = open_interest_faults().unwrap();
    assert!(faults.len() > 2000);
    let row = |t: i64| ((t - disk::FROM).div_euclid(HOUR)).clamp(0, table.hours.len() as i64) as usize;
    for (name, hours) in [
        ("open-interest-change-1h", 1),
        ("open-interest-change-4h", 4),
        ("open-interest-change-1d", 24),
        ("open-interest-change-3d", 72),
    ] {
        let list = table.fact(name).unwrap();
        let mut looked = 0;
        for fault in &faults {
            for coin in [fault.contract.clone(), format!("{}#2", fault.contract)] {
                let Some(coin) = table.coin(&coin) else { continue };
                for h in row(fault.first)..row(fault.last) + hours + 2 {
                    let Some(&now) = table.hours.get(h) else { continue };
                    // The snapshots at both ends are stamped five minutes before their moments.
                    let (from, to) = (now - 300_000 - hours as i64 * HOUR, now - 300_000);
                    if from <= fault.last && fault.first <= to {
                        assert!(list[table.at(coin, h)].is_nan(), "{name}, {fault}, row {now}");
                        looked += 1;
                    }
                }
            }
        }
        assert!(looked > 2000 * hours, "{looked}");
        let known = list.iter().filter(|x| !x.is_nan()).count();
        assert!(known > 1_500_000, "{name} is still there: {known}");
    }
}

/// Depth the slow way: the last minute before the hour, and what came back after the worst minute, all within the hour.
#[test]
fn depth_is_made_of_the_hour_that_is_over() {
    let map = Data::find(Path::new(env!("CARGO_MANIFEST_DIR"))).unwrap().open_map();
    let series = map.depth("BTCUSDT").unwrap().unwrap();
    let deep = disk::deepen(&series);
    assert!(deep.len() > 8000, "{}", deep.len());
    let (mut backs, mut same) = (0, 0);
    for d in deep.iter().filter(|d| !d.back.is_nan()) {
        let over = (i64::from(d.hour) + 1) * HOUR;
        let first = ((over - HOUR - series.time(0)) / 60_000) as usize;
        let hour = &series.rows()[first..first + 60];
        assert!(series.time(first) == over - HOUR && series.known(first + 59) == over);
        let both = |k: usize| hour[k].dollars_below[0] + hour[k].dollars_above[0];
        let (mut worst, mut back) = (0.0, f32::NAN);
        for k in 1..50 {
            let loss = both(k - 1) - both(k);
            if loss >= worst && loss > 0.0 {
                (worst, back) = (loss, (both(k + 10) - both(k)) / loss);
            }
        }
        backs += 1;
        same += usize::from(back == d.back);
        assert!(hour[59].dollars_below[0] == d.below || d.below.is_nan());
    }
    assert!(backs > 7000 && same == backs, "{same} of {backs}");
}

/// The written list of the columns with full years names columns only, each once, and is what the rule says about the real files. The
/// pages mark the same ones.
#[test]
fn the_list_of_full_years_follows_its_rule() {
    let table = Table::load(Path::new(env!("CARGO_MANIFEST_DIR"))).unwrap();
    let rows = Rows::of(&table);
    let docs = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../docs/research/map");
    let [page, kinds] = ["TABLE.md", "KINDS.md"].map(|page| fs::read_to_string(docs.join(page)).unwrap());
    let mut full = Vec::new();
    for fact in table.facts() {
        let listed = fact.full_years();
        // Every column would take a minute: all that aren't on the list, and every fourth of the others.
        if !listed || full.len() % 4 == 0 {
            let column = table.compute(&fact.name).unwrap();
            assert_eq!(rows.full(&column), listed, "{}: {:?}", fact.name, rows.known(&column));
        }
        if listed {
            full.push(fact.name.as_str());
        }
        let start = format!("| `{}` |", fact.name);
        let line = page.lines().find(|line| line.starts_with(&start)).unwrap();
        assert_eq!(line.contains("| yes, "), listed, "{line}");
        assert_eq!(kinds.contains(&format!("`{}`°", fact.name)), !listed, "{}", fact.name);
    }
    assert_eq!(full, FULL_YEARS);
}

/// Rows of coins younger than 130 days don't count, and a year is judged by itself.
#[test]
fn which_rows_count_for_full_years() {
    let table = Table::build(&made_up(12, 140));
    let rows = Rows::of(&table);
    let age = table.compute("age-days").unwrap();
    let young: Vec<f32> = age.iter().map(|&a| if a < 130.0 { f32::NAN } else { a }).collect();
    assert_eq!(rows.known(&young)[1], 1.0);
    assert_eq!(rows.known(&vec![f32::NAN; age.len()])[1], 0.0);
    assert!(
        rows.known(&young)[0].is_nan() && !rows.full(&young),
        "a year without rows"
    );
}

/// The real files: the years end where they have to, dead coins are there, and the busiest is who it was.
#[test]
fn the_real_table() {
    let inputs = disk::read(Path::new(env!("CARGO_MANIFEST_DIR"))).unwrap();
    let (first, last) = ((disk::FROM / HOUR) as i32, (disk::TO / HOUR) as i32);
    for coin in &inputs.coins {
        let mut hours = coin.futures.iter().chain(&coin.spot).map(|b| b.hour);
        assert!(hours.all(|h| (first..last).contains(&h)), "{}", coin.name);
        assert!(coin.premium.iter().all(|g| g.hour < last) && coin.funding.iter().all(|s| s.t < disk::TO));
        assert!(coin.futures.windows(2).all(|w| w[0].hour < w[1].hour), "{}", coin.name);
        assert!(coin.funding.windows(2).all(|w| w[0].t < w[1].t), "{}", coin.name);
        assert!(coin.depth.windows(2).all(|w| w[0].hour < w[1].hour) && coin.depth.iter().all(|d| d.hour < last));
        for list in [&coin.coinbase, &coin.forced] {
            assert!(list.windows(2).all(|w| w[0].hour < w[1].hour) && list.iter().all(|x| x.hour < last));
        }
        // Coinbase and Binance have the same price at the same hour: another hour would be further away.
        let spot: HashMap<i32, f32> = coin.spot.iter().map(|b| (b.hour, b.c)).collect();
        let apart = |by: i32| -> f64 {
            let one = |c: &Single| Some(f64::from((c.x / spot.get(&(c.hour + by))?).ln().abs()));
            let all: Vec<f64> = coin.coinbase.iter().filter_map(one).collect();
            all.iter().sum::<f64>() / all.len() as f64
        };
        if !coin.coinbase.is_empty() {
            assert!(apart(0) < 0.002 && apart(1) > 1.5 * apart(0) && apart(-1) > 1.5 * apart(0));
        }
    }
    for (name, _, first, last) in WERE_COINS {
        let coin = inputs.coins.iter().find(|c| c.name == *name).unwrap();
        let day = |b: Option<&Hourly>| Day::at(i64::from(b.unwrap().hour) * HOUR).to_string();
        let mut traded = coin.futures.iter().filter(|b| b.trades > 0.0);
        assert_eq!(
            (day(traded.next()), day(traded.next_back())),
            (first.to_string(), last.to_string()),
            "{name}"
        );
    }
    let table = Table::build(&inputs);
    assert_eq!(table.hours.len(), 1461 * 24);
    let at = |day: Day| table.hour(day.start()).unwrap();
    let place = |name: &str, day: Day| table.place(table.coin(name).unwrap(), at(day));
    assert_eq!(place("BTCUSDT", Day::of(2022, 6, 1)), Some(0));
    assert!(
        place("LUNAUSDT", Day::of(2022, 5, 1)).is_some(),
        "dead coins were busy once"
    );
    assert_eq!(place("LUNAUSDT", Day::of(2022, 6, 1)), None);
    let busy = |day: Day| (0..table.coins.len()).filter(|&c| table.busy(c, at(day))).count();
    for day in [Day::of(2021, 1, 1), Day::of(2022, 1, 1), Day::of(2023, 12, 31)] {
        assert_eq!(busy(day), 50, "{day}");
    }
    assert_eq!(table.first_twenty(at(Day::of(2021, 1, 1))).len(), 20);
}
