//! Binance's public archive for the map: open interest, depth, premium and prices by the minute, prices by the second.

use futures_util::{StreamExt, stream};
use lab_core::day::{DAY, Day};
use net::Source;
use serde_json::json;

use super::{Dropped, END, Grid, START, aside, moment, month_name, months, number, text};
use crate::{Fetch, Outside, all_done, binance::inside, zip::lines_in_zip};

const MINUTE: i64 = 60_000;
/// Contracts at once, and files of one contract at once.
const SIDE_BY_SIDE: (usize, usize) = (6, 8);
/// Days of single trades at once: up to 130 MB each.
const DAYS_AT_ONCE: usize = 4;

/// Tables with one file for each contract.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Table {
    /// Every 5 minutes: contracts, dollars, and four long/short ratios.
    OpenInterest,
    /// Every minute of 2023: the last snapshot of the depth within 1% to 5% of the price.
    Depth,
    /// The premium index by the minute.
    Premium,
    /// Futures prices by the minute.
    Minutes,
}

/// Open, high, low, close, dollars, trades, dollars bought at market, coins, coins bought at market.
type Candle = [f32; 9];
/// Second of the snapshot, coins within -5% to -1% and 1% to 5%, dollars within the same.
type Depth = [f32; 21];

/// What a file has for the grid: moment and row.
type Rows<const N: usize> = (Vec<(i64, [f32; N])>, Dropped);

impl<O: Outside> Fetch<'_, O> {
    /// One table for these contracts. A contract without any file is named and is no error.
    pub async fn map_table(&self, table: Table, contracts: &[String]) -> Result<(), String> {
        let todo: Vec<&String> = contracts
            .iter()
            .filter(|c| self.folder.wants(&format!("{c}.json")))
            .collect();
        (self.say)(&format!(
            "{table:?}: {} contracts, {} to fetch",
            contracts.len(),
            todo.len()
        ));
        let one = async |contract: &String| {
            let daily = |kind: &str| format!("data/futures/um/daily/{kind}/{contract}");
            let monthly = |kind: &str| format!("data/futures/um/monthly/{kind}/{contract}/1m");
            match table {
                Table::OpenInterest => {
                    let grid = Grid::new(START, END, 5 * MINUTE);
                    self.whole_contract(contract, grid, &daily("metrics"), "metrics", None, open_interest)
                        .await
                }
                Table::Depth => {
                    let grid = Grid::new(Day::of(2023, 1, 1), END, MINUTE);
                    self.whole_contract(contract, grid, &daily("bookDepth"), "bookDepth", None, depth)
                        .await
                }
                Table::Premium => {
                    let grid = Grid::new(START, END, MINUTE);
                    let days = format!("{}/1m", daily("premiumIndexKlines"));
                    self.whole_contract(
                        contract,
                        grid,
                        &monthly("premiumIndexKlines"),
                        "1m",
                        Some(&days),
                        premium,
                    )
                    .await
                }
                Table::Minutes => {
                    let grid = Grid::new(START, END, MINUTE);
                    let days = format!("{}/1m", daily("klines"));
                    self.whole_contract(contract, grid, &monthly("klines"), "1m", Some(&days), candles)
                        .await
                }
            }
        };
        let mut results = stream::iter(todo)
            .map(async |c| one(c).await.map_err(|why| format!("{c}: {why}")))
            .buffer_unordered(SIDE_BY_SIDE.0);
        let mut failed = Vec::new();
        while let Some(result) = results.next().await {
            match result {
                Ok(line) => (self.say)(&line),
                Err(why) => {
                    (self.say)(&format!("FAILED {why}"));
                    failed.push(why);
                }
            }
        }
        failed.sort();
        all_done("contracts", &failed)
    }

    /// Reads every file of a contract into its grid. `days`: where to look for a day that the monthly files lack.
    async fn whole_contract<const N: usize>(
        &self,
        contract: &str,
        mut grid: Grid<N>,
        folder: &str,
        kind: &str,
        days: Option<&str>,
        read: fn(&[u8]) -> Result<Rows<N>, String>,
    ) -> Result<String, String> {
        let stem = format!("{folder}/{contract}-{kind}-");
        let from = Day::at(grid.start);
        let files = self.dated(&stem, from, days.is_some()).await?;
        let mut dropped = Dropped::default();
        let mut parts = stream::iter(&files)
            .map(async |file| {
                let zip = self.file(contract, Source::BinanceFile(file), &[]).await?;
                let zip = zip.ok_or("a listed file is missing")?;
                aside(move || read(&zip)).await.map_err(|why| format!("{file}: {why}"))
            })
            .buffered(SIDE_BY_SIDE.1);
        while let Some(part) = parts.next().await {
            fill(&mut grid, part?, &mut dropped);
        }
        drop(parts);
        // The monthly files miss a few days that the daily ones have.
        let mut filled = Vec::new();
        if let Some(folder) = days {
            for day in holes(&grid) {
                let file = format!("{folder}/{contract}-{kind}-{day}.zip");
                if let Some(zip) = self.file(contract, Source::BinanceFile(&file), &[]).await? {
                    fill(&mut grid, aside(move || read(&zip)).await?, &mut dropped);
                    filled.push(day.to_string());
                }
            }
        }
        let missing: Vec<String> = holes(&grid).iter().map(Day::to_string).collect();
        let there: Vec<Day> = grid.days().filter(|d| d.1).map(|d| d.0).collect();
        let about = json!({
            "source": format!("data.binance.vision/{folder}"),
            "firstDay": there.first().map(Day::to_string),
            "lastDay": there.last().map(Day::to_string),
            "days": there.len(),
            "rows": grid.filled(),
            "files": files.len(),
            "daysFromDailyFiles": filled,
            "missingDays": missing,
            "dropped": dropped.json(),
        });
        if let Some(bytes) = grid.bytes() {
            self.folder.write(&format!("{contract}.bin"), &bytes)?;
        }
        // The description last: a contract counts as fetched when it is there.
        self.write_json(&format!("{contract}.json"), &about)?;
        Ok(format!("{contract}: {} days, {} missing", there.len(), missing.len()))
    }

    /// Files whose name is `stem` and a day (or a month) in the years of the map.
    async fn dated(&self, stem: &str, from: Day, monthly: bool) -> Result<Vec<String>, String> {
        let name = |day: Day| if monthly { month_name(day) } else { day.to_string() };
        let (first, end) = (name(from), name(END));
        let mut marker = format!("{stem}{first}");
        let mut files = Vec::new();
        loop {
            let query = [("prefix", stem), ("max-keys", "1000"), ("marker", &marker)];
            let xml = self.file("the archive's list", Source::BinanceList, &query).await?;
            let xml = String::from_utf8(xml.ok_or("the archive has no list")?).map_err(|_| "a list that isn't text")?;
            let names = inside(&xml, "Key");
            for file in &names {
                let Some(date) = file.strip_prefix(stem).and_then(|f| f.strip_suffix(".zip")) else {
                    continue;
                };
                if date.len() == first.len() && *date >= *first && *date < *end {
                    files.push(file.clone());
                }
            }
            let past = |file: &String| file.strip_prefix(stem).is_some_and(|date| *date >= *end);
            match names.last() {
                Some(last) if xml.contains("<IsTruncated>true") && !past(last) && *last != marker => {
                    marker.clone_from(last);
                }
                _ => return Ok(files),
            }
        }
    }

    /// Prices by the second, one file a month from `first` on: spot from Binance's own bars, futures from every single trade.
    pub async fn map_seconds(&self, contracts: &[String], spot: bool, first: Day) -> Result<(), String> {
        let mut failed = Vec::new();
        for (from, to) in months(first.max(START), END) {
            for contract in contracts {
                let name = format!("{contract}/{}", month_name(from));
                if !self.folder.wants(&format!("{name}.json")) {
                    continue;
                }
                let month = if spot {
                    self.spot_month(contract, from, to).await
                } else {
                    self.futures_month(contract, from, to).await
                };
                match month {
                    Ok((grid, about)) => {
                        if let Some(bytes) = grid.bytes() {
                            self.folder.write(&format!("{name}.bin"), &bytes)?;
                        }
                        self.write_json(&format!("{name}.json"), &about)?;
                        (self.say)(&format!("{name}: {about}"));
                    }
                    Err(why) => {
                        (self.say)(&format!("FAILED {name}: {why}"));
                        failed.push(format!("{name}: {why}"));
                    }
                }
            }
        }
        all_done("months", &failed)
    }

    async fn spot_month(&self, contract: &str, from: Day, to: Day) -> Result<(Grid<9>, serde_json::Value), String> {
        let mut grid = Grid::new(from, to, 1000);
        let mut dropped = Dropped::default();
        let month = month_name(from);
        let file = format!("data/spot/monthly/klines/{contract}/1s/{contract}-1s-{month}.zip");
        if let Some(zip) = self.file(contract, Source::BinanceFile(&file), &[]).await? {
            fill(&mut grid, aside(move || candles(&zip)).await?, &mut dropped);
        }
        let missing: Vec<Day> = grid.days().filter(|d| !d.1).map(|d| d.0).collect();
        for day in missing {
            let file = format!("data/spot/daily/klines/{contract}/1s/{contract}-1s-{day}.zip");
            if let Some(zip) = self.file(contract, Source::BinanceFile(&file), &[]).await? {
                fill(&mut grid, aside(move || candles(&zip)).await?, &mut dropped);
            }
        }
        let about = seconds(&grid, &dropped);
        Ok((grid, about))
    }

    async fn futures_month(&self, contract: &str, from: Day, to: Day) -> Result<(Grid<9>, serde_json::Value), String> {
        let mut grid = Grid::new(from, to, 1000);
        let mut dropped = Dropped::default();
        let days = (0..to.since(from)).map(|i| from.plus(i));
        let mut parts = stream::iter(days)
            .map(async |day| self.trades(contract, day).await)
            .buffered(DAYS_AT_ONCE);
        while let Some(part) = parts.next().await {
            if let Some(rows) = part? {
                fill(&mut grid, rows, &mut dropped);
            }
        }
        drop(parts);
        let about = seconds(&grid, &dropped);
        Ok((grid, about))
    }

    /// Every trade of a day as seconds. None when the archive has no file for the day.
    async fn trades(&self, contract: &str, day: Day) -> Result<Option<Rows<9>>, String> {
        let file = format!("data/futures/um/daily/aggTrades/{contract}/{contract}-aggTrades-{day}.zip");
        let Some(zip) = self.file(contract, Source::BinanceFile(&file), &[]).await? else {
            return Ok(None);
        };
        let rows = aside(move || trades(&zip, day)).await;
        rows.map(Some).map_err(|why| format!("{day}: {why}"))
    }

    /// The trades of the free first days, by the second: `<day>/<contract>.bin`. They tell orders that were filled from
    /// orders that were taken back.
    pub async fn map_first_day_trades(&self, days: &[(Day, Vec<String>)]) -> Result<(), String> {
        let mut failed = Vec::new();
        for (day, contracts) in days {
            for contract in contracts {
                let name = format!("{day}/{contract}");
                if !self.folder.wants(&format!("{name}.json")) {
                    continue;
                }
                match self.trades(contract, *day).await {
                    Ok(rows) => {
                        let mut grid = Grid::new(*day, day.plus(1), 1000);
                        let mut dropped = Dropped::default();
                        if let Some(rows) = rows {
                            fill(&mut grid, rows, &mut dropped);
                        }
                        if let Some(bytes) = grid.bytes() {
                            self.folder.write(&format!("{name}.bin"), &bytes)?;
                        }
                        self.write_json(&format!("{name}.json"), &seconds(&grid, &dropped))?;
                    }
                    Err(why) => failed.push(format!("{name}: {why}")),
                }
            }
            (self.say)(&format!("{day}: {} contracts", contracts.len()));
        }
        all_done("days", &failed)
    }
}

fn seconds(grid: &Grid<9>, dropped: &Dropped) -> serde_json::Value {
    let missing: Vec<String> = grid.days().filter(|d| !d.1).map(|d| d.0.to_string()).collect();
    let traded = grid.rows.iter().filter(|row| row[5] > 0.0).count();
    json!({
        "rows": grid.filled(),
        "secondsWithTrades": traded,
        "missingDays": missing,
        "dropped": dropped.json(),
    })
}

/// Days without a row between the first and the last one that has any.
fn holes<const N: usize>(grid: &Grid<N>) -> Vec<Day> {
    let days: Vec<(Day, bool)> = grid.days().collect();
    let first = days.iter().position(|d| d.1).unwrap_or(0);
    let last = days.iter().rposition(|d| d.1).unwrap_or(0);
    days[first..=last].iter().filter(|d| !d.1).map(|d| d.0).collect()
}

fn fill<const N: usize>(grid: &mut Grid<N>, (rows, so_far): Rows<N>, dropped: &mut Dropped) {
    dropped.add(&so_far);
    for (t, row) in rows {
        match grid.at(t) {
            None => dropped.off += 1,
            Some(slot) if slot.iter().all(|x| x.is_nan()) => *slot = row,
            Some(slot) if slot.map(f32::to_bits) == row.map(f32::to_bits) => dropped.twice += 1,
            Some(_) => dropped.contradicting += 1,
        }
    }
}

/// The lines of a table that begin with a digit, without the names at the top.
fn each_row(zip: &[u8], mut row: impl FnMut(&str) -> Result<(), String>) -> Result<(), String> {
    lines_in_zip(zip, |line| {
        if line.first().is_some_and(u8::is_ascii_digit) {
            row(text(line)?)
        } else {
            Ok(())
        }
    })
}

/// `create_time, symbol, contracts, dollars, accounts of large traders, their positions, all accounts, market buying ÷ selling`.
/// A time that lags its five minutes by up to a minute belongs to them.
fn open_interest(zip: &[u8]) -> Result<Rows<6>, String> {
    let (mut rows, mut dropped) = (Vec::new(), Dropped::default());
    each_row(zip, |line| {
        let mut fields = line.split(',');
        let t = moment(fields.next().unwrap_or_default())?;
        let late = t.rem_euclid(5 * MINUTE);
        if late > MINUTE {
            dropped.off += 1;
            return Ok(());
        }
        fields.next();
        rows.push((t - late, std::array::from_fn(|_| number(fields.next()) as f32)));
        Ok(())
    })?;
    Ok((rows, dropped))
}

/// `timestamp, percentage, depth, notional`: ten lines for each snapshot, about two snapshots a minute. The last complete one
/// of a minute stays, or the last one if none is complete.
fn depth(zip: &[u8]) -> Result<Rows<21>, String> {
    let mut rows: Vec<(i64, Depth)> = Vec::new();
    let mut snapshot: Option<(i64, Depth)> = None;
    let complete = |row: &Depth| row.iter().all(|x| !x.is_nan());
    let mut close = |snapshot: Option<(i64, Depth)>| {
        let Some((t, row)) = snapshot else { return };
        let minute = t - t.rem_euclid(MINUTE);
        match rows.last_mut() {
            Some(last) if last.0 == minute => {
                if complete(&row) || !complete(&last.1) {
                    last.1 = row;
                }
            }
            _ => rows.push((minute, row)),
        }
    };
    each_row(zip, |line| {
        let mut fields = line.split(',');
        let t = moment(fields.next().unwrap_or_default())?;
        let percent = number(fields.next());
        if snapshot.is_none_or(|s| s.0 != t) {
            close(snapshot.take());
        }
        let row = &mut snapshot
            .get_or_insert_with(|| {
                let mut row = [f32::NAN; 21];
                row[0] = (t.rem_euclid(MINUTE) / 1000) as f32;
                (t, row)
            })
            .1;
        // Later files also have 0.2%.
        if percent.fract() == 0.0 && (1.0..=5.0).contains(&percent.abs()) {
            let place = if percent < 0.0 { percent + 5.0 } else { percent + 4.0 } as usize;
            row[1 + place] = number(fields.next()) as f32;
            row[11 + place] = number(fields.next()) as f32;
        }
        Ok(())
    })?;
    close(snapshot);
    Ok((rows, Dropped::default()))
}

/// `open_time, open, high, low, close`: the premium index has no volume.
fn premium(zip: &[u8]) -> Result<Rows<4>, String> {
    let mut rows = Vec::new();
    each_row(zip, |line| {
        let mut fields = line.split(',');
        let t = time(fields.next())?;
        rows.push((t, std::array::from_fn(|_| number(fields.next()) as f32)));
        Ok(())
    })?;
    Ok((rows, Dropped::default()))
}

/// `open_time, open, high, low, close, coins, close_time, dollars, trades, coins bought, dollars bought`.
/// A bar without a trade repeats the last price. Here it gets no price, so that an old one can't be taken for a new one.
fn candles(zip: &[u8]) -> Result<Rows<9>, String> {
    let mut rows = Vec::new();
    each_row(zip, |line| {
        let fields: Vec<&str> = line.split(',').collect();
        let t = time(fields.first().copied())?;
        let mut row: Candle = [1, 2, 3, 4, 7, 8, 10, 5, 9].map(|c| number(fields.get(c).copied()) as f32);
        if row[5] == 0.0 {
            row[..4].fill(f32::NAN);
        }
        rows.push((t, row));
        Ok(())
    })?;
    Ok((rows, Dropped::default()))
}

fn time(field: Option<&str>) -> Result<i64, String> {
    let t: i64 = field.and_then(|f| f.parse().ok()).ok_or("a row without a time")?;
    Ok(if t > 100_000_000_000_000 { t / 1000 } else { t })
}

/// `id, price, coins, first trade, last trade, time, was the buyer the one who waited`. A second without a trade has zeros and no
/// price, because the day's file is there.
fn trades(zip: &[u8], day: Day) -> Result<Rows<9>, String> {
    let mut all = vec![[f64::NAN, f64::NAN, f64::NAN, f64::NAN, 0.0, 0.0, 0.0, 0.0, 0.0]; (DAY / 1000) as usize];
    let mut dropped = Dropped::default();
    let mut last_id = -1;
    each_row(zip, |line| {
        let mut fields = line.split(',');
        let mut whole = || -> Option<i64> { fields.next()?.parse().ok() };
        let id = whole().ok_or("a trade without a number")?;
        let (price, coins) = (number(fields.next()), number(fields.next()));
        let mut whole = || -> Option<i64> { fields.next()?.parse().ok() };
        let (Some(first), Some(last), Some(t)) = (whole(), whole(), whole()) else {
            return Err("a trade without a time".into());
        };
        let sold = match fields.next().map(str::trim) {
            Some("true" | "True") => true,
            Some("false" | "False") => false,
            _ => return Err("a trade without a side".into()),
        };
        if id <= last_id {
            if id == last_id {
                dropped.twice += 1;
                return Ok(());
            }
            return Err("the trades are not in order".into());
        }
        last_id = id;
        if !(price > 0.0 && coins >= 0.0) {
            return Err("a trade without a price".into());
        }
        let after = t - day.start();
        if !(0..DAY).contains(&after) {
            dropped.off += 1;
            return Ok(());
        }
        let row = &mut all[(after / 1000) as usize];
        if row[5] == 0.0 {
            row[..3].fill(price);
        }
        row[1] = row[1].max(price);
        row[2] = row[2].min(price);
        row[3] = price;
        let dollars = price * coins;
        row[4] += dollars;
        row[5] += (last - first + 1) as f64;
        row[7] += coins;
        if !sold {
            row[6] += dollars;
            row[8] += coins;
        }
        Ok(())
    })?;
    if last_id < 0 {
        return Err("a day without a trade".into());
    }
    let rows = (0..)
        .zip(all)
        .map(|(i, row)| (day.start() + i * 1000, row.map(|x| x as f32)));
    Ok((rows.collect(), dropped))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::zip::stored;

    const T: i64 = Day::of(2022, 11, 20).start();

    #[test]
    fn open_interest_keeps_empty_fields_apart_from_zero() {
        let table = "create_time,symbol,a,b,c,d,e,f\n\
            2022-11-20 00:00:00,A,10.5,20,,1.5,2,0\n\
            2022-11-20 00:05:07,A,11,21,1,1,1,1\n\
            2022-11-20 00:05:00,A,12,21,1,1,1,1\n\
            2022-11-20 00:12:00,A,12,21,1,1,1,1\n";
        let (rows, dropped) = open_interest(&stored(table.as_bytes())).unwrap();
        assert_eq!(dropped.off, 1);
        let mut grid = Grid::new(Day::at(T), Day::at(T).plus(1), 5 * MINUTE);
        let mut dropped = Dropped::default();
        fill(&mut grid, (rows.clone(), Dropped::default()), &mut dropped);
        assert_eq!((dropped.twice, dropped.contradicting), (0, 1));
        let first = *grid.at(T).unwrap();
        assert_eq!((first[0], first[1], first[3], first[5]), (10.5, 20.0, 1.5, 0.0));
        assert!(first[2].is_nan());
        assert_eq!(grid.at(T + 5 * MINUTE).unwrap()[0], 11.0);
        fill(&mut grid, (rows, Dropped::default()), &mut dropped);
        assert_eq!((dropped.twice, dropped.contradicting), (2, 2));
        assert_eq!(grid.filled(), 2);
    }

    #[test]
    fn of_each_minute_the_last_whole_snapshot_stays() {
        let snapshot = |clock: &str, levels: &[i32], size: i32| {
            let line = |l: &i32| format!("2022-11-20 {clock},{l},{}.5,{}\n", size + l, 100 * (size + l));
            levels.iter().map(line).collect::<String>()
        };
        let all = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5];
        let table = [
            "timestamp,percentage,depth,notional\n".to_owned(),
            snapshot("00:00:10", &all, 100),
            snapshot("00:00:40", &all, 200),
            snapshot("00:01:05", &all, 300),
            snapshot("00:01:35", &all[1..], 400),
            snapshot("00:02:01", &all[..9], 500),
        ];
        let (rows, _) = depth(&stored(table.concat().as_bytes())).unwrap();
        assert_eq!(
            rows.iter().map(|r| r.0).collect::<Vec<_>>(),
            [T, T + MINUTE, T + 2 * MINUTE]
        );
        assert_eq!(rows[0].1[..3], [40.0, 195.5, 196.5]);
        assert_eq!((rows[0].1[10], rows[0].1[11], rows[0].1[20]), (205.5, 19500.0, 20500.0));
        assert_eq!(rows[1].1[0], 5.0);
        assert!(rows[2].1[10].is_nan() && rows[2].1[1] == 495.5);
    }

    #[test]
    fn a_bar_without_a_trade_has_no_price() {
        let table = format!(
            "open_time,open\n{T},1,3,0.5,2,10,0,20,4,6,12,0\n{},2,2,2,2,0,0,0,0,0,0,0\n",
            T + 1000
        );
        let (rows, _) = candles(&stored(table.as_bytes())).unwrap();
        assert_eq!(rows[0], (T, [1.0, 3.0, 0.5, 2.0, 20.0, 4.0, 12.0, 10.0, 6.0]));
        assert!(rows[1].1[..4].iter().all(|x| x.is_nan()));
        assert_eq!(rows[1].1[4..], [0.0; 5]);
    }

    #[test]
    fn trades_become_seconds() {
        let day = Day::at(T);
        let table = |lines: &[&str]| stored(lines.join("\n").as_bytes());
        let at = |ms: i64| (T + ms).to_string();
        let lines = [
            format!("1,100,2,10,12,{},false", at(5)),
            format!("2,99,1,13,13,{},true", at(900)),
            format!("2,99,1,13,13,{},true", at(900)),
            format!("3,101,1,14,14,{},True", at(1999)),
            format!("4,101,1,15,15,{},true", at(DAY)),
        ];
        let lines: Vec<&str> = lines.iter().map(|l| &l[..]).collect();
        let (rows, dropped) = trades(&table(&lines), day).unwrap();
        assert_eq!((dropped.twice, dropped.off), (1, 1));
        assert_eq!(rows.len(), 86_400);
        assert_eq!(rows[0], (T, [100.0, 100.0, 99.0, 99.0, 299.0, 4.0, 200.0, 3.0, 2.0]));
        assert_eq!(rows[1].1, [101.0, 101.0, 101.0, 101.0, 101.0, 1.0, 0.0, 1.0, 0.0]);
        assert!(rows[2].1[0].is_nan() && rows[2].1[5] == 0.0);
        assert!(
            trades(&table(&[lines[3], lines[0]]), day)
                .unwrap_err()
                .contains("order")
        );
        assert!(trades(&table(&["id,price"]), day).is_err());
        assert!(trades(&table(&["1,,2,10,12,5,false"]), day).is_err());
    }
}
