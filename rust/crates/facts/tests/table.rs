//! What the table promises beside its definitions: names, moments, the list of coins, and the real files.

mod common;

use std::{collections::BTreeSet, fs, path::Path};

use common::{HOUR, made_up};
use facts::{
    Table,
    columns::{self, Known},
    disk,
    inputs::Hourly,
    not_coins::{WERE_COINS, was_coin},
};
use lab_core::day::Day;
use store::Data;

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
    assert!((1..300).contains(&holes), "{holes}");
}

/// Facts that don't cover the years stay out of the questions about all facts with full years (C16, C17, I and Z).
#[test]
fn full_years() {
    let part: Vec<String> = columns::all()
        .into_iter()
        .filter(|f| !f.full_years())
        .map(|f| f.name)
        .collect();
    assert_eq!(part.len(), 10, "{part:?}");
    assert!(
        part.iter()
            .all(|n| n.starts_with("open-interest") || n.starts_with("long-short"))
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
