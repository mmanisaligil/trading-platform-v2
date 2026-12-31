//! Reads the inputs from the market data folder and cuts everything off at the end of the map's years.
//!
//! **This belongs into `store`,** the only part that should open market data. `store` has no reader for spot prices and the
//! premium by the hour yet, and it has another owner while stage 1 is built (docs/MAP-DESIGN.md). Contracts, their hours
//! and their funding come from `store` already.

use std::{
    collections::HashMap,
    env, fs, io,
    path::{Path, PathBuf},
};

use lab_core::day::{Day, HOUR};
use rayon::prelude::*;
use store::{
    Data, Map,
    map::{Depth, Interest, Series},
};

use crate::{
    inputs::{Deep, Gap, Held, Hourly, Inputs, RawCoin, Settled, Single, over},
    not_coins::was_coin,
};

/// The years of the map for crypto (docs/MAP-DESIGN.md, rule 2), end not included.
pub const FROM: i64 = Day::of(2020, 1, 1).start();
pub const TO: i64 = Day::of(2024, 1, 1).start();

const PROOF: &str = "equity/calendar.json";

/// As `store::Data::find` looks for it.
fn root(from: &Path) -> Result<PathBuf, String> {
    if let Some(dir) = env::var_os("VIVIENNE_DATA_DIR") {
        return Ok(dir.into());
    }
    let near = from.ancestors().map(|dir| dir.join("data"));
    near.into_iter()
        .find(|data| data.join(PROOF).is_file())
        .ok_or_else(|| format!("no market data at or above {}: set VIVIENNE_DATA_DIR", from.display()))
}

/// Rows of N numbers whose hour was over before the map's years end. Empty when there is no such file.
fn rows<const N: usize>(path: &Path) -> Result<Vec<[f64; N]>, String> {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(format!("{}: {e}", path.display())),
    };
    let (numbers, rest) = bytes.as_chunks::<8>();
    let (rows, half) = numbers.as_chunks::<N>();
    if !rest.is_empty() || !half.is_empty() {
        return Err(format!("{} ends in the middle of a row", path.display()));
    }
    let rows = rows.iter().map(|row| row.map(f64::from_le_bytes));
    Ok(rows.take_while(|r| r[0] as i64 + HOUR <= TO).collect())
}

/// Where the coin of a contract trades on the spot market, after `lab/crypto/carry.js`: under its own name or without the
/// thousand in front. Only shares and dollars are taken from there, so the units don't matter.
fn spot_names(contract: &str) -> Vec<&str> {
    let own = match contract {
        "LUNA2USDT" => "LUNAUSDT",
        "DODOXUSDT" => "DODOUSDT",
        other => other,
    };
    let one = ["1000000", "1000"].iter().find_map(|many| contract.strip_prefix(many));
    let one = one.filter(|name| name.starts_with(|c: char| c.is_ascii_uppercase()));
    [Some(own), one].into_iter().flatten().collect()
}

fn hourly(rows: &[[f64; 8]]) -> Vec<Hourly> {
    let number = |x: f64| x as f32;
    let bar = |&[t, o, h, l, c, dollars, trades, bought]: &[f64; 8]| Hourly {
        hour: (t as i64 / HOUR) as i32,
        o: number(o),
        h: number(h),
        l: number(l),
        c: number(c),
        dollars: number(dollars),
        trades: number(trades),
        bought: number(bought),
    };
    rows.iter().map(bar).filter(|b| over(b.hour) <= TO).collect()
}

/// For the end of every hour of the table the newest snapshot that could be used then; nothing older takes its place. The number of
/// contracts is missing as soon as one of the hour's twelve snapshots is, so that a change over any span shows a hole between its
/// ends. The reader marks what its list of faulty coins and days (docs/research/map/DATA.md) names as missing.
pub fn hold(series: &Series<Interest>) -> Vec<Held> {
    let hours = (FROM / HOUR) as i32..(TO / HOUR) as i32;
    let in_an_hour = (HOUR / series.step()) as usize;
    let one = |hour: i32| {
        let newest = series.newest(over(hour))?;
        let row = series.rows()[newest];
        let number = |x: f32| if x > 0.0 { x } else { f32::NAN };
        let snapshots = &series.rows()[(newest + 1).checked_sub(in_an_hour)?..=newest];
        let whole = snapshots.iter().all(|s| s.contracts > 0.0);
        Some(Held {
            hour,
            contracts: if whole { row.contracts } else { f32::NAN },
            ratio: number(row.all_accounts),
        })
    };
    let known = |h: &Held| !(h.contracts.is_nan() && h.ratio.is_nan());
    hours.filter_map(one).filter(known).collect()
}

/// Depth at the end of every hour, and how it came back after the hour's largest loss from one minute to the next. For that nine
/// tenths of the hour's snapshots have to be there.
pub fn deepen(series: &Series<Depth>) -> Vec<Deep> {
    const LATER: usize = 10;
    let hours = (FROM / HOUR) as i32..(TO / HOUR) as i32;
    let in_an_hour = (HOUR / series.step()) as usize;
    let one = |hour: i32| {
        let newest = series.newest(over(hour))?;
        let last = series.rows()[newest];
        let rows = &series.rows()[(newest + 1).checked_sub(in_an_hour)?..=newest];
        // A level without any order is a hole of the source (docs/research/map/DATA.md), not an empty book.
        let there = |x: f32| if x > 0.0 { x } else { f32::NAN };
        let both: Vec<f32> = (rows.iter())
            .map(|r| there(r.dollars_below[0]) + there(r.dollars_above[0]))
            .collect();
        let losses = (1..in_an_hour - LATER).map(|k| (both[k - 1] - both[k], k));
        let largest = losses.filter(|l| l.0 > 0.0).max_by(|a, b| a.0.total_cmp(&b.0));
        let known = both.iter().filter(|x| !x.is_nan()).count();
        let back = largest.filter(|_| known * 10 >= in_an_hour * 9);
        Some(Deep {
            hour,
            below: there(last.dollars_below[0]),
            above: there(last.dollars_above[0]),
            back: back.map_or(f32::NAN, |(loss, k)| (both[k + LATER] - both[k]) / loss),
        })
    };
    let known = |d: &Deep| !(d.below.is_nan() && d.above.is_nan() && d.back.is_nan());
    hours.filter_map(one).filter(known).collect()
}

/// Coinbase's close of the last minute before each full hour. A minute without a bar leaves the hour out.
fn coinbase(map: &Map, contract: &str) -> Result<Vec<Single>, String> {
    let market = match contract {
        "BTCUSDT" => "BTC-USD",
        "ETHUSDT" => "ETH-USD",
        _ => return Ok(Vec::new()),
    };
    let mut all = Vec::new();
    for month in map.free_days() {
        let Some(series) = map.coinbase_minutes(market, month)? else {
            continue;
        };
        let rows = series.rows().iter().enumerate();
        let full = rows.filter(|(i, r)| series.known(*i) % HOUR == 0 && !r.close.is_nan());
        all.extend(full.map(|(i, r)| Single {
            hour: (series.known(i) / HOUR) as i32 - 1,
            x: r.close,
        }));
    }
    Ok(all)
}

/// Dollars of longs closed by force, by contract and by the hour in which the report arrived.
type Sold = HashMap<(String, i32), f64>;

/// The free days that are there, and what was sold on them.
fn forced(map: &Map) -> Result<(Vec<Day>, Sold), String> {
    let mut days = Vec::new();
    let mut dollars = HashMap::new();
    for day in map.free_days() {
        let Some(sales) = map.liquidations(day)? else { continue };
        days.push(day);
        for sale in sales.into_iter().filter(|s| s.sold) {
            // Known at a full hour means that the hour before it is the one that knew it first.
            let hour = ((sale.known - 1).div_euclid(HOUR)) as i32;
            *dollars.entry((sale.contract, hour)).or_insert(0.0) += sale.price * sale.coins;
        }
    }
    Ok((days, dollars))
}

/// Every coin contract that traded in the map's years. `from` is a folder at or below the one that holds `data`.
/// It reads the files each time, so new files are in the next table without a cache to renew.
pub fn read(from: &Path) -> Result<Inputs, String> {
    let root = root(from)?;
    let data = Data::at(&root)?;
    let (crypto, map) = (data.open_crypto(), data.open_map());
    let contracts: Vec<String> = crypto.contracts()?.into_iter().filter(|c| was_coin(c)).collect();
    let (free_days, sold) = forced(&map)?;
    let forced = |name: &String| -> Vec<Single> {
        let hours = free_days.iter().flat_map(|d| {
            let first = (d.start() / HOUR) as i32;
            first..first + 24
        });
        let one = |hour: i32| Single {
            hour,
            x: sold.get(&(name.clone(), hour)).map_or(0.0, |&x| x as f32),
        };
        hours.map(one).collect()
    };
    let one = |name: &String| -> Result<Option<RawCoin>, String> {
        // A look at the first row spares reading the coins that came later.
        let mut futures = crypto.hours(name)?;
        futures.retain(|r| r[0] as i64 + HOUR <= TO);
        if futures.is_empty() {
            return Ok(None);
        }
        let mut spot = Vec::new();
        for market in spot_names(name) {
            spot = rows::<8>(&root.join(format!("vision/spot-1h/{market}.bin")))?;
            if !spot.is_empty() {
                break;
            }
        }
        spot.retain(|r| r[0] as i64 >= FROM);
        let premium = rows::<5>(&root.join(format!("vision/premium-1h/{name}.bin")))?;
        let gap = |r: &[f64; 5]| Gap {
            hour: (r[0] as i64 / HOUR) as i32,
            c: r[4] as f32,
        };
        let funding = crypto.funding(name)?;
        let settled = |r: &[f64; 3]| Settled {
            t: r[0] as i64,
            rate: r[1] as f32,
        };
        Ok(Some(RawCoin {
            name: name.clone(),
            futures: hourly(&futures),
            spot: hourly(&spot),
            premium: premium.iter().map(gap).collect(),
            funding: funding.iter().map(settled).filter(|s| s.t < TO).collect(),
            held: map.open_interest(name)?.map_or_else(Vec::new, |s| hold(&s)),
            depth: map.depth(name)?.map_or_else(Vec::new, |s| deepen(&s)),
            coinbase: coinbase(&map, name)?,
            forced: forced(name),
        }))
    };
    let coins = contracts.par_iter().map(one).collect::<Result<Vec<_>, _>>()?;
    let coins: Vec<RawCoin> = coins.into_iter().flatten().collect();
    let mut seen = HashMap::new();
    for coin in &coins {
        assert!(seen.insert(&coin.name, ()).is_none(), "{} twice", coin.name);
    }
    Ok(Inputs {
        from: FROM,
        to: TO,
        coins,
    })
}
