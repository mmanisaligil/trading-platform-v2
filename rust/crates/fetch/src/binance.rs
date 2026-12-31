//! Binance's public archive, after `lab/crypto/fetch-archive.js` and `fill-holes.js`: every contract that ever traded,
//! ended ones included.

use std::collections::HashSet;

use futures_util::{StreamExt, stream};
use lab_core::day::{Day, HOUR};
use net::Source;

use crate::{Fetch, Outside, all_done, js, zip::unzip};

/// The last month before the sealed date of the crypto market.
const LAST_MONTH: &str = "2026-08";
const BARS: &str = "vision/1h";
/// Contracts at once, and files of one contract at once.
const SIDE_BY_SIDE: (usize, usize) = (8, 6);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    /// Futures: time, open, high, low, close, dollar volume, trades, dollars bought at market.
    Klines,
    /// The same from the spot market, for coins that also have a futures contract.
    Spot,
    /// Time, open, high, low, close of the premium index.
    Premium,
    /// Time, rate, hours between two payments.
    Funding,
}

impl Kind {
    pub fn of(name: &str) -> Option<Self> {
        Some(match name {
            "klines" => Self::Klines,
            "spot" => Self::Spot,
            "premium" => Self::Premium,
            "funding" => Self::Funding,
            _ => return None,
        })
    }

    /// The archive's folder, and ours.
    fn folders(self, interval: &str) -> (&'static str, String) {
        match self {
            Self::Klines => ("data/futures/um/monthly/klines/", format!("vision/{interval}")),
            Self::Spot => ("data/spot/monthly/klines/", format!("vision/spot-{interval}")),
            Self::Premium => (
                "data/futures/um/monthly/premiumIndexKlines/",
                format!("vision/premium-{interval}"),
            ),
            Self::Funding => ("data/futures/um/monthly/fundingRate/", "vision/funding".into()),
        }
    }

    fn columns(self) -> &'static [usize] {
        match self {
            Self::Klines | Self::Spot => &[0, 1, 2, 3, 4, 7, 8, 10],
            Self::Premium => &[0, 1, 2, 3, 4],
            Self::Funding => &[0, 2, 1],
        }
    }
}

impl<O: Outside> Fetch<'_, O> {
    /// Every contract of a kind, or the ones in `only`.
    pub async fn archive(&self, kind: Kind, interval: &str, only: Option<&[String]>) -> Result<(), String> {
        let plain = |name: &str| !name.is_empty() && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_');
        if !plain(interval) {
            return Err(format!("not an interval: {interval}"));
        }
        if let Some(bad) = only.into_iter().flatten().find(|s| !plain(s)) {
            return Err(format!("not a contract: {bad}"));
        }
        let (theirs, ours) = kind.folders(interval);
        let mut contracts: Vec<String> = match only {
            Some(only) => only.to_vec(),
            None => {
                let folders = self.listing(theirs, "Prefix").await?;
                let names = folders.iter().filter_map(|f| f.strip_prefix(theirs)?.strip_suffix('/'));
                names.filter(|n| is_contract(n)).map(str::to_owned).collect()
            }
        };
        if kind == Kind::Spot {
            let futures = self.folder.names(BARS)?.ok_or("spot needs the futures bars first")?;
            let coins: HashSet<String> = futures.iter().flat_map(|name| coins(name)).collect();
            contracts.retain(|c| coins.contains(c));
        }
        let file = |contract: &str| format!("{ours}/{contract}.bin");
        let known = contracts.len();
        contracts.retain(|c| self.folder.wants(&file(c)));
        (self.say)(&format!("{ours}: {known} contracts, {} to fetch", contracts.len()));

        let sub = if kind == Kind::Funding {
            String::new()
        } else {
            format!("{interval}/")
        };
        let one = async |contract: &String| {
            let folder = format!("{theirs}{contract}/{sub}");
            let bytes = self.contract(kind, &folder, contract).await?;
            self.folder.write(&file(contract), &bytes)
        };
        let mut results = stream::iter(&contracts)
            .map(async |c| one(c).await.map_err(|why| format!("{c}: {why}")))
            .buffer_unordered(SIDE_BY_SIDE.0);
        let (mut done, mut failed) = (0, Vec::new());
        while let Some(result) = results.next().await {
            failed.extend(result.err());
            done += 1;
            if done % 100 == 0 {
                (self.say)(&format!("{done} of {}", contracts.len()));
            }
        }
        failed.sort();
        all_done("contracts", &failed)
    }

    /// Names in the archive below a folder: `Prefix` for folders, `Key` for files.
    async fn listing(&self, prefix: &str, tag: &str) -> Result<Vec<String>, String> {
        let mut names = Vec::new();
        let mut marker = String::new();
        loop {
            let query = [
                ("delimiter", "/"),
                ("prefix", prefix),
                ("max-keys", "1000"),
                ("marker", &marker),
            ];
            let xml = self.file("the archive's list", Source::BinanceList, &query).await?;
            let xml = String::from_utf8(xml.ok_or("the archive has no list")?).map_err(|_| "a list that isn't text")?;
            names.extend(inside(&xml, tag));
            if !xml.contains("<IsTruncated>true") {
                return Ok(names);
            }
            let next = inside(&xml, "NextMarker").into_iter().next();
            match next.or_else(|| names.last().cloned()) {
                Some(next) if next != marker => marker = next,
                _ => return Err("the archive's list doesn't end".into()),
            }
        }
    }

    /// The monthly files of one contract as one table: in order, and each moment once.
    async fn contract(&self, kind: Kind, folder: &str, contract: &str) -> Result<Vec<u8>, String> {
        let mut files = self.listing(folder, "Key").await?;
        files.retain(|f| month(f).is_some_and(|m| m <= LAST_MONTH));
        files.sort();
        let mut months = stream::iter(&files)
            .map(async |file| {
                let zip = self.file(contract, Source::BinanceFile(file), &[]).await?;
                let text = unzip(&zip.ok_or("a listed file is missing")?)?;
                table(&String::from_utf8_lossy(&text), kind.columns())
            })
            .buffered(SIDE_BY_SIDE.1);
        let mut rows = Vec::new();
        while let Some(month) = months.next().await {
            rows.extend(month?);
        }
        rows.sort_by(|a, b| a[0].total_cmp(&b[0]));
        rows.dedup_by(|later, first| later[0] == first[0]);
        Ok(rows.concat().iter().flat_map(|x| x.to_le_bytes()).collect())
    }

    /// The monthly files miss a few days: 48 coins in late February 2022, 49 in early April 2022. This asks Binance's
    /// public interface for the missing hours and adds what it has. A hole that stays was a real halt or a relisting.
    pub async fn holes(&self, is_coin: &dyn Fn(&str) -> bool) -> Result<(), String> {
        if !self.folder.refresh() {
            return Err("this changes files that exist: say --refresh".into());
        }
        let end = Day::of(2026, 9, 1).start();
        let (mut holes, mut filled, mut failed) = (0, 0, Vec::new());
        let contracts = self.folder.names(BARS)?.ok_or("there are no hourly bars yet")?;
        for contract in contracts.iter().filter(|c| is_coin(c)) {
            let file = format!("{BARS}/{contract}.bin");
            let have: Vec<[f64; 8]> = self.folder.rows(&file)?;
            let mut rows = Vec::new();
            for pair in have.windows(2) {
                let (from, to) = (pair[0][0] as i64 + HOUR, pair[1][0] as i64);
                if to - from < HOUR {
                    continue;
                }
                holes += 1;
                match self.hours(contract, from, to.min(end)).await {
                    Ok(found) => rows.extend(found),
                    Err(why) => failed.push(why),
                }
            }
            if rows.is_empty() {
                continue;
            }
            filled += rows.len();
            rows.extend(have);
            rows.sort_by(|a, b| a[0].total_cmp(&b[0]));
            self.folder.write_rows(&file, &rows)?;
        }
        (self.say)(&format!("{holes} holes, {filled} hours filled"));
        all_done("holes", &failed)
    }

    async fn hours(&self, contract: &str, from: i64, to: i64) -> Result<Vec<[f64; 8]>, String> {
        let mut rows = Vec::new();
        for start in (from..to).step_by(1000 * HOUR as usize) {
            let (first, last) = (start.to_string(), (to.min(start + 1000 * HOUR) - 1).to_string());
            let query = [
                ("symbol", contract),
                ("interval", "1h"),
                ("startTime", &first),
                ("endTime", &last),
                ("limit", "1000"),
            ];
            let bars = self.json(contract, Source::BinanceBars, &query).await?;
            for bar in bars.as_array().ok_or_else(|| format!("{contract}: no list of bars"))? {
                let row = [0, 1, 2, 3, 4, 7, 8, 10].map(|column| js::stored(bar.get(column)));
                if row[0] >= from as f64 && row[0] < to as f64 {
                    rows.push(row);
                }
            }
        }
        Ok(rows)
    }
}

/// The texts between `<tag>` and `</tag>`.
pub(crate) fn inside(xml: &str, tag: &str) -> Vec<String> {
    let (open, close) = (format!("<{tag}>"), format!("</{tag}>"));
    let texts = xml.split(&open).skip(1).filter_map(|rest| rest.split_once(&close));
    texts
        .map(|(text, _)| text)
        .filter(|text| !text.is_empty() && !text.contains('<'))
        .map(str::to_owned)
        .collect()
}

fn is_contract(name: &str) -> bool {
    let plain = |coin: &str| coin.bytes().all(|b| b.is_ascii_uppercase() || b.is_ascii_digit());
    name.strip_suffix("USDT")
        .is_some_and(|coin| !coin.is_empty() && plain(coin))
}

/// The spot names a futures contract may stand for: contracts named 1000X or 1000000X hold that many coins, and LUNA2
/// and DODOX are the contracts of LUNA and DODO.
fn coins(contract: &str) -> [String; 4] {
    let many = ["1000000", "1000"].iter().find_map(|many| {
        let coin = contract.strip_prefix(many)?;
        coin.starts_with(|c: char| c.is_ascii_uppercase()).then_some(coin)
    });
    [
        contract.to_owned(),
        many.unwrap_or(contract).to_owned(),
        contract.replacen("LUNA2", "LUNA", 1),
        contract.replacen("DODOX", "DODO", 1),
    ]
}

/// The month in the name of a monthly file, `…-2024-01.zip`.
fn month(file: &str) -> Option<&str> {
    let name = file.strip_suffix(".zip")?;
    let month = name.get(name.len().checked_sub(7)?..)?;
    let shape = |(i, b): (usize, u8)| if i == 4 { b == b'-' } else { b.is_ascii_digit() };
    month.bytes().enumerate().all(shape).then_some(month)
}

/// Some months have a line of names at the top, some don't.
fn table(text: &str, columns: &[usize]) -> Result<Vec<Vec<f64>>, String> {
    let mut rows = Vec::new();
    for line in text.split('\n').filter(|l| js::starts_with_digit(l)) {
        let fields: Vec<&str> = line.split(',').collect();
        let mut row: Vec<f64> = columns.iter().map(|&c| js::field(&fields, c)).collect();
        if row[0].is_nan() {
            return Err("a row without a time".into());
        }
        if row[0] > 1e14 {
            row[0] /= 1000.0; // spot files count microseconds from 2025 on
        }
        rows.push(row);
    }
    Ok(rows)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names() {
        assert_eq!(month("a/BTCUSDT-1h-2024-01.zip"), Some("2024-01"));
        assert_eq!(month("a/BTCUSDT-1h-2024-01.zip.CHECKSUM"), None);
        assert_eq!(month("a/BTCUSDT-1h-2024-1.zip"), None);
        assert_eq!(month("é024-01.zip"), None);
        assert!(is_contract("1INCHUSDT"));
        assert!(!is_contract("USDT") && !is_contract("BTCUSDT_230630") && !is_contract("btcUSDT"));
        assert_eq!(coins("1000PEPEUSDT")[1], "PEPEUSDT");
        assert_eq!(coins("1000000MOGUSDT")[1], "MOGUSDT");
        assert_eq!(coins("10000SATSUSDT")[1], "10000SATSUSDT");
        assert_eq!(coins("LUNA2USDT")[2], "LUNAUSDT");
        assert_eq!(coins("DODOXUSDT")[3], "DODOUSDT");
    }
}
