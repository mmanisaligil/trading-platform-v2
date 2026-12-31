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
    Data,
    map::{Interest, Series},
};

use crate::{
    inputs::{Gap, Held, Hourly, Inputs, RawCoin, Settled, over},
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

/// Every coin contract that traded in the map's years. `from` is a folder at or below the one that holds `data`.
/// It reads the files each time, so new files are in the next table without a cache to renew.
pub fn read(from: &Path) -> Result<Inputs, String> {
    let root = root(from)?;
    let data = Data::at(&root)?;
    let (crypto, map) = (data.open_crypto(), data.open_map());
    let contracts: Vec<String> = crypto.contracts()?.into_iter().filter(|c| was_coin(c)).collect();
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
