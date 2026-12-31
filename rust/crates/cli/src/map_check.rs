//! `lab fetch map check`: how many days each source of the map really has. It counts rows and looks at no price.

use std::collections::{BTreeMap, BTreeSet};

use lab_core::day::{DAY, Day};
use store::{
    Data,
    map::{Candle, MapTable, Row, Series},
};

/// A day with fewer rows than this share isn't complete.
const COMPLETE: f64 = 0.98;
const YEARS: [i32; 4] = [2020, 2021, 2022, 2023];

/// Days of one year: traded, complete, only in part, and without a row.
#[derive(Default)]
struct Count {
    contracts: BTreeSet<String>,
    traded: usize,
    complete: usize,
    part: usize,
    none: usize,
}

pub fn run(data: &Data) -> Result<(), String> {
    let (map, crypto) = (data.open_map(), data.open_crypto());
    println!("| Source | Year | Contracts | Days traded | Complete | In part | Missing |");
    println!("|---|---:|---:|---:|---:|---:|---:|");
    for (title, table) in [
        ("Open interest", MapTable::OpenInterest),
        ("Premium by the minute", MapTable::Premium),
        ("Futures by the minute", MapTable::Minutes),
        ("Depth by the minute", MapTable::Depth),
    ] {
        let mut years: BTreeMap<i32, Count> = BTreeMap::new();
        for contract in map.contracts(table).unwrap_or_default() {
            let bars = crypto.hours(&contract)?;
            let traded: BTreeSet<Day> = bars
                .iter()
                .filter(|b| b[6] > 0.0)
                .map(|b| Day::at(b[0] as i64))
                .collect();
            let days = match table {
                MapTable::OpenInterest => share(map.open_interest(&contract)?),
                MapTable::Premium => share(map.premium(&contract)?),
                MapTable::Minutes => share(map.minutes(&contract)?),
                MapTable::Depth => share(map.depth(&contract)?),
            };
            for day in traded.into_iter().filter(|d| YEARS.contains(&d.year())) {
                if table == MapTable::Depth && day.year() < 2023 {
                    continue;
                }
                let count = years.entry(day.year()).or_default();
                count.contracts.insert(contract.clone());
                count.add(days.get(&day).copied().unwrap_or(0.0));
            }
        }
        print(title, &years);
    }
    for (title, spot) in [("Spot by the second", true), ("Futures by the second", false)] {
        let mut years: BTreeMap<i32, Count> = BTreeMap::new();
        for contract in ["BTCUSDT", "ETHUSDT"] {
            let month = |month: Day| {
                let one: Option<Series<Candle>> = if spot {
                    map.spot_seconds(contract, month)?
                } else {
                    map.futures_seconds(contract, month)?
                };
                Ok(share(one))
            };
            by_month(contract, Day::of(2020, 1, 1), month, &mut years)?;
        }
        print(title, &years);
    }
    let mut years: BTreeMap<i32, Count> = BTreeMap::new();
    for market in ["BTC-USD", "ETH-USD"] {
        let month = |month: Day| Ok(share(map.coinbase_minutes(market, month)?));
        by_month(market, Day::of(2021, 1, 1), month, &mut years)?;
    }
    print("Coinbase by the minute", &years);
    let (mut books, mut sales): (BTreeMap<i32, Count>, BTreeMap<i32, Count>) = Default::default();
    for day in map.free_days() {
        for contract in map.books(day).unwrap_or_default() {
            let count = books.entry(day.year()).or_default();
            let there = map.book(day, &contract)?.is_some_and(|rows| !rows.is_empty())
                && map.free_day_trades(day, &contract)?.is_some();
            count.add(f64::from(u8::from(there)));
            count.contracts.insert(contract);
        }
        let all = map.liquidations(day)?;
        let count = sales.entry(day.year()).or_default();
        count.add(if all.as_ref().is_some_and(|all| !all.is_empty()) {
            1.0
        } else {
            0.0
        });
        count.contracts.extend(all.into_iter().flatten().map(|l| l.contract));
    }
    print("Best five prices with trades, free days", &books);
    print("Forced sales, free days", &sales);
    Ok(())
}

impl Count {
    fn add(&mut self, share: f64) {
        self.traded += 1;
        match share {
            s if s >= COMPLETE => self.complete += 1,
            s if s > 0.0 => self.part += 1,
            _ => self.none += 1,
        }
    }
}

/// The share of each day's rows that the source has.
fn share<R: Row>(series: Option<Series<R>>) -> BTreeMap<Day, f64> {
    let Some(series) = series else { return BTreeMap::new() };
    let whole = (DAY / series.step()) as f64;
    series
        .days()
        .into_iter()
        .map(|(day, rows)| (day, rows as f64 / whole))
        .collect()
}

fn by_month(
    name: &str,
    from: Day,
    read: impl Fn(Day) -> Result<BTreeMap<Day, f64>, String>,
    years: &mut BTreeMap<i32, Count>,
) -> Result<(), String> {
    let mut month = from;
    while month.year() <= 2023 {
        let days = read(month)?;
        let next = month.plus(31).month();
        for i in 0..next.since(month) {
            let day = month.plus(i);
            let count = years.entry(day.year()).or_default();
            count.contracts.insert(name.to_owned());
            count.add(days.get(&day).copied().unwrap_or(0.0));
        }
        month = next;
    }
    Ok(())
}

fn print(title: &str, years: &BTreeMap<i32, Count>) {
    for (year, c) in years {
        let contracts = c.contracts.len();
        println!(
            "| {title} | {year} | {contracts} | {} | {} | {} | {} |",
            c.traded, c.complete, c.part, c.none
        );
    }
}
