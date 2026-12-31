//! `lab fetch map`: the data of the map, into its folder. Which contracts were busy comes from the hourly bars on this PC.

use std::{collections::BTreeSet, path::Path};

use fetch::{Fetch, Folder, Internet, Table};
use lab_core::day::{DAY, Day};
use lab_crypto::not_coins::is_coin;
use store::Data;

use crate::{map_check, map_faults};

pub const HELP: &str = "\
lab fetch map <what> [CONTRACT,...] --into <the folder data/map>    2020 to 2023 only; run it again to go on
    open-interest | premium | depth | minutes    one file for each busy contract
    spot-seconds | futures-seconds               Bitcoin and Ether, one file a month
    liquidations | books | first-day-trades      the first day of each month
    coinbase | figures | funds                   Coinbase; inflation and positions; QQQ and UUP
    check                                        how many days each source has
    faults                                       open interest that can't be true, as a list";

const FROM: Day = Day::of(2020, 1, 1);
const END: Day = Day::of(2024, 1, 1);
/// Days that decide which contracts are busy.
const LOOK_BACK: i32 = 30;
/// A few more than the 50 and the 22 (Bitcoin, Ether and 20 more) of the studies, so that a small difference in counting
/// leaves no hole.
const BUSY: usize = 60;
const BUSIEST: usize = 25;
/// Depth is the largest table by far, so its margin is smaller.
const DEEP: usize = 52;
/// Beside Bitcoin and Ether, for the book of a free day.
const BOOKS: usize = 10;
/// About two thirds of the line. The recorder shares it, and its books come late when a download fills it.
const BYTES_A_SECOND: u32 = 4_000_000;
const TWO: [&str; 2] = ["BTCUSDT", "ETHUSDT"];

pub fn run(root: &Path, keys: &Path, words: &[&str], into: &Path) -> Result<(), String> {
    let (what, rest) = words.split_first().ok_or(HELP)?;
    if *what == "check" {
        return map_check::run(&Data::find(root)?);
    }
    if *what == "faults" {
        return map_faults::run(&Data::find(root)?, &mut std::io::stdout().lock());
    }
    let picked: Option<Vec<String>> = rest.first().map(|names| names.split(',').map(str::to_owned).collect());
    if rest.len() > 1 {
        return Err(HELP.into());
    }
    let folder = match *what {
        "open-interest" => "open-interest",
        "depth" => "depth",
        "figures" => "macro",
        "funds" => "sip-1m",
        "premium" => "premium-1m",
        "minutes" => "futures-1m",
        "spot-seconds" => "spot-1s",
        "futures-seconds" => "futures-1s",
        "liquidations" => "first-days/liquidations",
        "books" => "first-days/book",
        "first-day-trades" => "first-days/trades-1s",
        "coinbase" => "coinbase-1m",
        _ => return Err(format!("no download {what}\n{HELP}")),
    };
    // Each kind has its own folder and lock, so several can be fetched at once.
    let folder = Folder::open(&into.join(folder), false)?;
    let fetch = Fetch {
        outside: &Internet::new(keys).at_most(BYTES_A_SECOND),
        folder: &folder,
        say: &|line| println!("{line}"),
    };
    let volumes = || Volumes::read(&Data::find(root)?);
    let busy = |from: Day, most: usize| match &picked {
        Some(names) => Ok(names.clone()),
        None => volumes().map(|v| v.ever_among(from, most)),
    };
    let books = || -> Result<Vec<(Day, Vec<String>)>, String> {
        let volumes = volumes()?;
        let mut days = Vec::new();
        let mut day = FROM;
        while day < END {
            let mut names: Vec<String> = TWO.map(str::to_owned).to_vec();
            let others = volumes
                .busiest(day, true)
                .into_iter()
                .filter(|n| !TWO.contains(&&n[..]));
            names.extend(others.take(BOOKS));
            names.retain(|n| picked.as_ref().is_none_or(|picked| picked.contains(n)));
            days.push((day, names));
            day = day.plus(31).month();
        }
        Ok(days)
    };
    let names = |usual: &[&str]| {
        picked
            .clone()
            .unwrap_or_else(|| usual.iter().map(|&n| n.to_owned()).collect())
    };
    let work = async {
        match *what {
            "open-interest" => fetch.map_table(Table::OpenInterest, &busy(FROM, BUSY)?).await,
            "premium" => fetch.map_table(Table::Premium, &busy(FROM, BUSY)?).await,
            "depth" => fetch.map_table(Table::Depth, &busy(Day::of(2023, 1, 1), DEEP)?).await,
            "minutes" => fetch.map_table(Table::Minutes, &busy(FROM, BUSIEST)?).await,
            "spot-seconds" => fetch.map_seconds(&names(&TWO), true, FROM).await,
            "futures-seconds" => fetch.map_seconds(&names(&TWO), false, FROM).await,
            "liquidations" => fetch.map_liquidations().await,
            "books" => fetch.map_books(&books()?).await,
            "first-day-trades" => fetch.map_first_day_trades(&books()?).await,
            "coinbase" => fetch.map_coinbase(&names(&["BTC-USD", "ETH-USD"])).await,
            "figures" => fetch.map_figures().await,
            _ => fetch.map_funds(&names(&["QQQ", "UUP"])).await,
        }
    };
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .max_blocking_threads(2) // files are unpacked there
        .build();
    runtime.map_err(|e| e.to_string())?.block_on(work)
}

/// Dollars traded each day, from thirty days before the map on.
struct Volumes {
    first: Day,
    contracts: Vec<(String, Vec<f64>)>,
}

impl Volumes {
    fn read(data: &Data) -> Result<Self, String> {
        let crypto = data.open_crypto();
        let first = FROM.plus(-LOOK_BACK);
        let mut contracts = Vec::new();
        for name in crypto.contracts()? {
            contracts.push((name.clone(), crypto.hours(&name)?));
        }
        Ok(Self::of(first, contracts))
    }

    fn of(first: Day, bars: Vec<(String, Vec<[f64; 8]>)>) -> Self {
        let days = END.since(first) as usize;
        let daily = |bars: Vec<[f64; 8]>| {
            let mut sums = vec![0.0; days];
            for bar in bars {
                let day = (bar[0] as i64 - first.start()).div_euclid(DAY);
                if let Some(sum) = usize::try_from(day).ok().and_then(|d| sums.get_mut(d)) {
                    *sum += bar[5];
                }
            }
            sums
        };
        let contracts = bars.into_iter().map(|(name, bars)| (name, daily(bars))).collect();
        Self { first, contracts }
    }

    /// Everything that traded in the thirty days before this midnight, the busiest first.
    fn busiest(&self, midnight: Day, only_coins: bool) -> Vec<String> {
        let to = midnight.since(self.first) as usize;
        let from = to - LOOK_BACK as usize;
        let sum = |days: &[f64]| days[from..to].iter().sum::<f64>();
        let mut all: Vec<(f64, &String)> = self
            .contracts
            .iter()
            .filter(|(name, _)| !only_coins || is_coin(name))
            .map(|(name, days)| (sum(days), name))
            .filter(|(dollars, _)| *dollars > 0.0)
            .collect();
        all.sort_by(|a, b| b.0.total_cmp(&a.0).then(a.1.cmp(b.1)));
        all.into_iter().map(|(_, name)| name.clone()).collect()
    }

    /// Contracts that were ever among so many busiest, counted with and without things that aren't coins: the list of those
    /// is today's, and a name may have been a coin then.
    fn ever_among(&self, from: Day, most: usize) -> Vec<String> {
        let mut found = BTreeSet::new();
        for i in 0..END.since(from) {
            for only_coins in [false, true] {
                found.extend(self.busiest(from.plus(i), only_coins).into_iter().take(most));
            }
        }
        found.into_iter().collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A contract is busy by what it traded before a midnight, and a dead one stays on the list.
    #[test]
    fn busy_contracts() {
        let bars = |from: Day, days: i32, dollars: f64| -> Vec<[f64; 8]> {
            let bar = |i: i32| [from.plus(i).start() as f64, 1.0, 1.0, 1.0, 1.0, dollars, 1.0, 1.0];
            (0..days).map(bar).collect()
        };
        let first = FROM.plus(-LOOK_BACK);
        let volumes = Volumes::of(
            first,
            vec![
                ("AUSDT".into(), bars(first, 1500, 5.0)),
                ("DEADUSDT".into(), bars(first, 40, 9.0)),
                ("LATEUSDT".into(), bars(Day::of(2023, 12, 31), 90, 1e9)),
                ("BTCDOMUSDT".into(), bars(first, 1500, 7.0)),
            ],
        );
        assert_eq!(volumes.busiest(FROM, false), ["DEADUSDT", "BTCDOMUSDT", "AUSDT"]);
        assert_eq!(volumes.busiest(FROM, true), ["DEADUSDT", "AUSDT"]);
        assert_eq!(volumes.busiest(FROM.plus(39), true)[..1], ["AUSDT"]);
        // What traded on the last day of the map only would count from the next midnight on.
        assert_eq!(volumes.ever_among(FROM, 1), ["AUSDT", "BTCDOMUSDT", "DEADUSDT"]);
        assert_eq!(volumes.ever_among(Day::of(2023, 1, 1), 1), ["AUSDT", "BTCDOMUSDT"]);
    }
}
