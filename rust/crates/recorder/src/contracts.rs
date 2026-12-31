//! Which contracts are recorded.
//!
//! **The rule:** the 20 busiest perpetual coin contracts against USDT and the 15 busiest contracts on US stocks and funds,
//! by trading volume in USDT over the last 24 hours, chosen once a day just after midnight UTC. A contract that was
//! recorded the day before keeps its place while it is among the busiest 40 coins (30 stocks). Otherwise one lively day would tear
//! holes into the others. Only names of plain letters and digits count.
//!
//! They are spread over groups, each with a connection of its own ([`crate::format`]). A contract keeps its group.
//!
//! No price is looked at.

use std::{
    collections::{HashMap, HashSet},
    path::Path,
};

use serde::Deserialize;
use serde_json::{Value, json};

use crate::{
    disk::{days, read_lines},
    format::CONTRACTS,
};

/// How many are recorded, and how far down one may sink before it loses its place.
#[derive(Clone, Copy, Debug)]
pub struct Places {
    pub chosen: usize,
    pub kept_to: usize,
}

pub const COINS: Places = Places {
    chosen: 20,
    kept_to: 40,
};
pub const STOCKS: Places = Places {
    chosen: 15,
    kept_to: 30,
};

#[derive(Clone, Debug, PartialEq)]
pub struct Chosen {
    pub contract: String,
    /// The US ticker of a stock contract.
    pub ticker: Option<String>,
    /// USDT over 24 hours.
    pub volume: f64,
    /// From 1 on.
    pub group: u8,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Choice {
    pub coins: Vec<Chosen>,
    pub stocks: Vec<Chosen>,
}

impl Choice {
    pub fn names(&self) -> Vec<String> {
        let all = self.coins.iter().chain(&self.stocks);
        all.map(|c| c.contract.clone()).collect()
    }

    pub fn group(&self, group: u8) -> Vec<String> {
        let all = self.coins.iter().chain(&self.stocks);
        all.filter(|c| c.group == group).map(|c| c.contract.clone()).collect()
    }

    /// Who had a group keeps it. The others go where the fewest are, the busiest first.
    fn spread(&mut self, before: &Choice, groups: u8) {
        let had = before.coins.iter().chain(&before.stocks);
        let had: HashMap<&str, u8> = had.map(|c| (c.contract.as_str(), c.group)).collect();
        let mut sizes = vec![0; usize::from(groups)];
        let mut all: Vec<&mut Chosen> = self.coins.iter_mut().chain(&mut self.stocks).collect();
        for chosen in &mut all {
            let group = had.get(chosen.contract.as_str()).copied().unwrap_or(0);
            if (1..=groups).contains(&group) {
                chosen.group = group;
                sizes[usize::from(group) - 1] += 1;
            }
        }
        for chosen in all.into_iter().filter(|c| c.group == 0) {
            let group = (1..=groups)
                .min_by_key(|&g| sizes[usize::from(g) - 1])
                .expect("a group");
            chosen.group = group;
            sizes[usize::from(group) - 1] += 1;
        }
    }

    /// Contract and ticker of the stocks.
    pub fn tickers(&self) -> Vec<(String, String)> {
        let pair = |c: &Chosen| Some((c.contract.clone(), c.ticker.clone()?));
        self.stocks.iter().filter_map(pair).collect()
    }

    pub fn line(&self, at: i64) -> Value {
        let list = |chosen: &[Chosen]| {
            chosen
                .iter()
                .map(|c| match &c.ticker {
                    Some(ticker) => {
                        json!({"contract": c.contract, "ticker": ticker, "volume": c.volume, "group": c.group})
                    }
                    None => json!({"contract": c.contract, "volume": c.volume, "group": c.group}),
                })
                .collect::<Vec<_>>()
        };
        let rule = format!(
            "busiest by USDT volume of 24 hours: {} coins, {} US stocks and funds; one from the day before stays while among the busiest {} and {}",
            COINS.chosen, STOCKS.chosen, COINS.kept_to, STOCKS.kept_to
        );
        json!({"at": at, "rule": rule, "coins": list(&self.coins), "stocks": list(&self.stocks)})
    }

    fn of_line(line: &Value) -> Option<Choice> {
        let list = |name: &str| {
            let read = |c: &Value| {
                Some(Chosen {
                    contract: c["contract"].as_str()?.to_owned(),
                    ticker: c["ticker"].as_str().map(str::to_owned),
                    volume: c["volume"].as_f64()?,
                    group: u8::try_from(c["group"].as_u64()?).ok()?,
                })
            };
            line[name].as_array()?.iter().map(read).collect::<Option<Vec<_>>>()
        };
        Some(Choice {
            coins: list("coins")?,
            stocks: list("stocks")?,
        })
    }
}

/// The last choice on the disk, and when it was made.
pub fn last_choice(root: &Path) -> Option<(i64, Choice)> {
    days(root).iter().rev().find_map(|day| {
        let (lines, _) = read_lines(&root.join(day).join(CONTRACTS)).ok()?;
        lines
            .iter()
            .rev()
            .find_map(|line| Some((line["at"].as_i64()?, Choice::of_line(line)?)))
    })
}

#[derive(Deserialize)]
struct Info {
    symbols: Vec<Contract>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Contract {
    symbol: String,
    #[serde(default)]
    contract_type: String,
    #[serde(default)]
    underlying_type: String,
    #[serde(default)]
    quote_asset: String,
    #[serde(default)]
    base_asset: String,
    #[serde(default)]
    status: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Day {
    symbol: String,
    quote_volume: String,
}

/// Binance's list of contracts and its 24-hour figures, as it wrote them.
pub fn choose(info: &str, tickers: &str, before: &Choice, groups: u8) -> Result<Choice, String> {
    let info: Info = serde_json::from_str(info).map_err(|_| "Binance's list of contracts can't be read")?;
    let days: Vec<Day> = serde_json::from_str(tickers).map_err(|_| "Binance's trading volumes can't be read")?;
    let volumes: HashMap<&str, f64> = days
        .iter()
        .filter_map(|d| {
            Some((
                d.symbol.as_str(),
                d.quote_volume.parse().ok().filter(|v: &f64| v.is_finite())?,
            ))
        })
        .collect();
    let pick = |places: Places, before: &[Chosen], kind: &str, under: &str| {
        let plain = |name: &str| {
            (2..=20).contains(&name.len()) && name.bytes().all(|b| b.is_ascii_uppercase() || b.is_ascii_digit())
        };
        let mut ranked: Vec<Chosen> = info
            .symbols
            .iter()
            .filter(|c| c.contract_type == kind && c.underlying_type == under)
            .filter(|c| c.quote_asset == "USDT" && c.status == "TRADING" && plain(&c.symbol))
            .filter_map(|c| {
                Some(Chosen {
                    contract: c.symbol.clone(),
                    ticker: (kind == STOCK).then(|| ticker_of(&c.base_asset)),
                    volume: *volumes.get(c.symbol.as_str())?,
                    group: 0,
                })
            })
            .collect();
        ranked.sort_by(|a, b| b.volume.total_cmp(&a.volume).then_with(|| a.contract.cmp(&b.contract)));
        let had: HashSet<&str> = before.iter().map(|c| c.contract.as_str()).collect();
        let (mut kept, others): (Vec<_>, Vec<_>) = ranked
            .into_iter()
            .enumerate()
            .partition(|(rank, c)| *rank < places.kept_to && had.contains(c.contract.as_str()));
        kept.truncate(places.chosen);
        let free = places.chosen - kept.len();
        kept.extend(others.into_iter().take(free));
        kept.sort_by_key(|(rank, _)| *rank);
        kept.into_iter().map(|(_, c)| c).collect::<Vec<_>>()
    };
    const STOCK: &str = "TRADIFI_PERPETUAL";
    let mut choice = Choice {
        coins: pick(COINS, &before.coins, "PERPETUAL", "COIN"),
        stocks: pick(STOCKS, &before.stocks, STOCK, "EQUITY"),
    };
    if choice.coins.is_empty() {
        return Err("Binance's list has no coin that trades".to_owned());
    }
    choice.spread(before, groups);
    Ok(choice)
}

/// As `usTickerFor` in `src/stocks/instruments.js`.
fn ticker_of(base: &str) -> String {
    if base == "BRKB" { "BRK.B" } else { base }.to_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn market(contracts: &[(&str, &str, &str, &str, f64)]) -> (String, String) {
        let info = contracts
            .iter()
            .map(|(name, kind, under, status, _)| {
                json!({"symbol": name, "contractType": kind, "underlyingType": under, "status": status,
                    "quoteAsset": "USDT", "baseAsset": name.trim_end_matches("USDT"), "filters": []})
            })
            .collect::<Vec<_>>();
        let days = contracts
            .iter()
            .map(|(name, .., volume)| json!({"symbol": name, "quoteVolume": volume.to_string(), "count": 1}))
            .collect::<Vec<_>>();
        (json!({"symbols": info}).to_string(), json!(days).to_string())
    }

    #[test]
    fn takes_the_busiest_that_trade() {
        let (info, days) = market(&[
            ("LOWUSDT", "PERPETUAL", "COIN", "TRADING", 1.0),
            ("TOPUSDT", "PERPETUAL", "COIN", "TRADING", 9.0),
            ("ENDUSDT", "PERPETUAL", "COIN", "SETTLING", 99.0),
            ("DOMUSDT", "PERPETUAL", "INDEX", "TRADING", 99.0),
            ("QTRUSDT_270326", "CURRENT_QUARTER", "COIN", "TRADING", 99.0),
            ("币USDT", "PERPETUAL", "COIN", "TRADING", 99.0),
            ("BRKBUSDT", "TRADIFI_PERPETUAL", "EQUITY", "TRADING", 5.0),
            ("XAUUSDT", "TRADIFI_PERPETUAL", "COMMODITY", "TRADING", 99.0),
        ]);
        let choice = choose(&info, &days, &Choice::default(), 7).unwrap();
        assert_eq!(choice.names(), ["TOPUSDT", "LOWUSDT", "BRKBUSDT"]);
        assert_eq!(choice.tickers(), [("BRKBUSDT".to_owned(), "BRK.B".to_owned())]);
        assert_eq!(Choice::of_line(&choice.line(5)), Some(choice));
        for (info, days) in [("", "[]"), ("{}", "[]"), (&info, "{}"), (&info, "[]")] {
            assert!(choose(info, days, &Choice::default(), 7).is_err());
        }
    }

    #[test]
    fn a_contract_keeps_its_place_until_it_sinks_too_far() {
        let names = (0..60).map(|n| format!("C{n}USDT")).collect::<Vec<_>>();
        let list = |volume: &dyn Fn(usize) -> f64| {
            let rows = names.iter().enumerate();
            let rows = rows.map(|(n, name)| (name.as_str(), "PERPETUAL", "COIN", "TRADING", volume(n)));
            market(&rows.collect::<Vec<_>>())
        };
        let (info, days) = list(&|n| 100.0 - n as f64);
        let first = choose(&info, &days, &Choice::default(), 7).unwrap();
        assert_eq!(first.names(), names[..20]);
        // Number 0 falls to rank 39 and stays, number 1 to rank 41 and goes. The best newcomer takes the place.
        let (info, days) = list(&|n| match n {
            0 => 60.5,
            1 => 58.5,
            _ => 100.0 - n as f64,
        });
        let second = choose(&info, &days, &first, 7).unwrap();
        assert_eq!(second.coins.len(), 20);
        assert!(second.names().contains(&names[0]) && !second.names().contains(&names[1]));
        assert!(second.names().contains(&names[20]));
        // The groups are of equal size, and only the newcomer got a new one: the free place.
        let sizes = (1..=7).map(|g| second.group(g).len()).collect::<Vec<_>>();
        assert_eq!(
            (sizes.iter().sum::<usize>(), sizes.iter().max(), sizes.iter().min()),
            (20, Some(&3), Some(&2))
        );
        let group = |choice: &Choice, name: &String| choice.coins.iter().find(|c| c.contract == *name).unwrap().group;
        for name in second.names().iter().filter(|name| **name != names[20]) {
            assert_eq!(group(&first, name), group(&second, name));
        }
        assert_eq!(group(&second, &names[20]), group(&first, &names[1]));
    }
}
