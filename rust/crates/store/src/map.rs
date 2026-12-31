//! The data of the map (docs/MAP-DESIGN.md), written by `lab fetch map` into `data/map/`. docs/research/map/DATA.md says what each
//! source has, and what is wrong with it.
//!
//! Every value comes with the moment from which it may be used (`known`). Everything known after the years of the map is dropped here,
//! and there is no option to go past them. Nothing is filled in: a row that the source doesn't have is not a number, and
//! `missing_days` lists the days without any.
//!
//! **Tables on a regular grid** (`.bin`): the letters `MAPGRID1`, then the first moment, the step and the numbers in a row as 64-bit
//! integers, then the rows as 32-bit numbers, all little-endian. A table begins and ends with a whole day.
//!
//! | File below `data/map/` | Step | Numbers in a row |
//! |---|---|---|
//! | `open-interest/<CONTRACT>.bin` | 5 min | contracts, dollars, long ÷ short: accounts of large traders, their positions, all accounts; market buying ÷ selling |
//! | `depth/<CONTRACT>.bin` | 1 min | second of the snapshot; coins within −5% to −1% and 1% to 5%; dollars within the same |
//! | `premium-1m/<CONTRACT>.bin` | 1 min | open, high, low, close |
//! | `futures-1m/<CONTRACT>.bin` | 1 min | open, high, low, close, dollars, trades, dollars bought at market, coins, coins bought at market |
//! | `spot-1s/<CONTRACT>/<month>.bin`, `futures-1s/…`, `first-days/trades-1s/<day>/<CONTRACT>.bin` | 1 s | the same |
//! | `coinbase-1m/<MARKET>/<month>.bin` | 1 min | open, high, low, close, coins |
//!
//! **The book of the free days,** `first-days/book/<day>/<CONTRACT>.bin`: the letters `MAPROWS1` and the same three numbers, then one row
//! for each tenth of a second with a change: its number in the day as a 32-bit integer, and 30 numbers: five ask prices, their sizes,
//! five bid prices, their sizes; coins added and taken away at the best bid, then at the best ask, then the same within the
//! best five; changes; delay in milliseconds.
//!
//! `first-days/liquidations/<day>.csv`, `macro/*.json` and `sip-1m/<TICKER>.bin` (rows of eight 64-bit numbers) are read below.

use std::{collections::BTreeMap, fs, io, path::PathBuf};

use lab_core::{
    day::{DAY, Day},
    sealed::Market,
};
use serde::Deserialize;

use crate::{file, json, names, table};

mod faults;

pub use faults::{Fault, Reason, open_interest_faults};

const SECOND: i64 = 1000;
const MINUTE: i64 = 60 * SECOND;
/// The first moment after the crypto years of the map, and after its stock years.
const CRYPTO_END: i64 = Day::of(2024, 1, 1).start();
const STOCKS_END: i64 = Day::of(2022, 1, 1).start();

/// From this day on Binance reported at most one forced sale a second for each contract, the last one. Before it, every one.
pub const LIQUIDATIONS_CAPPED_FROM: Day = Day::of(2021, 4, 27);

const fn end(market: Market) -> i64 {
    match market {
        Market::Crypto => CRYPTO_END,
        Market::Stocks => STOCKS_END,
    }
}

/// A row of a table. `N` numbers in the file.
pub trait Row: Sized {
    const N: usize;
    fn of(numbers: &[f32]) -> Self;
    /// Does the source have this row?
    fn is_there(&self) -> bool;
}

/// Open interest and long/short ratios. A field that is not a number was empty in the source.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Interest {
    /// Number of contracts, which for `1000…` contracts are a thousand coins each.
    pub contracts: f32,
    pub dollars: f32,
    /// Long ÷ short, by accounts of the 20% largest traders, by their positions, and by all accounts. The first two are empty
    /// for most of 2022, the last one is almost always there.
    pub top_accounts: f32,
    pub top_positions: f32,
    pub all_accounts: f32,
    /// Market buying ÷ market selling of the five minutes that end at the row's time.
    pub taker: f32,
}

/// Open orders within 1%, 2%, 3%, 4% and 5% of the price, in that order. Each includes the ones before it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Depth {
    /// Second of the minute at which the snapshot was taken.
    pub second: f32,
    pub coins_below: [f32; 5],
    pub coins_above: [f32; 5],
    pub dollars_below: [f32; 5],
    pub dollars_above: [f32; 5],
}

/// The gap between contract and index, as a share of the index. The premium index has no volume.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Premium {
    pub open: f32,
    pub high: f32,
    pub low: f32,
    pub close: f32,
}

/// Prices and volume of a minute or a second. When nothing traded, there is no price and the rest is zero. When the source has
/// no such row, nothing is a number.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Candle {
    pub open: f32,
    pub high: f32,
    pub low: f32,
    pub close: f32,
    pub dollars: f32,
    pub trades: f32,
    /// Dollars and coins bought at market.
    pub dollars_bought: f32,
    pub coins: f32,
    pub coins_bought: f32,
}

/// Coinbase has no bar for a minute without a trade, and none for a minute it lost: both look the same.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct CoinbaseBar {
    pub open: f32,
    pub high: f32,
    pub low: f32,
    pub close: f32,
    pub coins: f32,
}

impl Row for Interest {
    const N: usize = 6;
    fn of(n: &[f32]) -> Self {
        Self {
            contracts: n[0],
            dollars: n[1],
            top_accounts: n[2],
            top_positions: n[3],
            all_accounts: n[4],
            taker: n[5],
        }
    }
    fn is_there(&self) -> bool {
        !self.contracts.is_nan()
    }
}

impl Row for Depth {
    const N: usize = 21;
    fn of(n: &[f32]) -> Self {
        // The file goes from −5% to 5%.
        let below = |from: usize| std::array::from_fn(|i| n[from + 4 - i]);
        let above = |from: usize| std::array::from_fn(|i| n[from + 5 + i]);
        Self {
            second: n[0],
            coins_below: below(1),
            coins_above: above(1),
            dollars_below: below(11),
            dollars_above: above(11),
        }
    }
    fn is_there(&self) -> bool {
        !self.second.is_nan()
    }
}

impl Row for Premium {
    const N: usize = 4;
    fn of(n: &[f32]) -> Self {
        Self {
            open: n[0],
            high: n[1],
            low: n[2],
            close: n[3],
        }
    }
    fn is_there(&self) -> bool {
        !self.close.is_nan()
    }
}

impl Row for Candle {
    const N: usize = 9;
    fn of(n: &[f32]) -> Self {
        Self {
            open: n[0],
            high: n[1],
            low: n[2],
            close: n[3],
            dollars: n[4],
            trades: n[5],
            dollars_bought: n[6],
            coins: n[7],
            coins_bought: n[8],
        }
    }
    fn is_there(&self) -> bool {
        !self.trades.is_nan()
    }
}

impl Row for CoinbaseBar {
    const N: usize = 5;
    fn of(n: &[f32]) -> Self {
        Self {
            open: n[0],
            high: n[1],
            low: n[2],
            close: n[3],
            coins: n[4],
        }
    }
    fn is_there(&self) -> bool {
        !self.close.is_nan()
    }
}

/// Rows at regular moments, without a gap: a row that the source lacks says so itself (`is_there`).
#[derive(Clone, Debug)]
pub struct Series<R> {
    start: i64,
    step: i64,
    delay: i64,
    rows: Vec<R>,
}

impl<R: Row> Series<R> {
    pub fn rows(&self) -> &[R] {
        &self.rows
    }

    /// Milliseconds between two rows.
    pub fn step(&self) -> i64 {
        self.step
    }

    /// The moment a row belongs to: the open of a bar, the stamp of a snapshot.
    pub fn time(&self, row: usize) -> i64 {
        self.start + row as i64 * self.step
    }

    /// The moment from which a row may be used.
    pub fn known(&self, row: usize) -> i64 {
        self.time(row) + self.delay
    }

    /// The newest row that may be used at `now`, whether the source has it or not. None before the first row, and None once
    /// a newer one should be there but the table has ended: an old value never passes for a new one.
    pub fn newest(&self, now: i64) -> Option<usize> {
        let row = (now - self.delay - self.start).div_euclid(self.step);
        usize::try_from(row).ok().filter(|&r| r < self.rows.len())
    }

    /// Each day of the table, and how many of its rows the source has.
    pub fn days(&self) -> Vec<(Day, usize)> {
        let mut days = BTreeMap::new();
        for (i, row) in self.rows.iter().enumerate() {
            *days.entry(Day::at(self.time(i))).or_insert(0) += usize::from(row.is_there());
        }
        days.into_iter().collect()
    }

    /// Days between the first and the last row of the table for which the source has nothing.
    pub fn missing_days(&self) -> Vec<Day> {
        self.days().into_iter().filter(|d| d.1 == 0).map(|d| d.0).collect()
    }
}

/// A tenth of a second in which the best five prices changed.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct BookRow {
    /// Where the tenth of a second begins, by Binance's clock.
    pub t: i64,
    /// Its end, or the moment its last change arrived in Tokyo when that is later.
    pub known: i64,
    /// Price and coins after the last change, the best first. Not a number where the book had fewer prices.
    pub asks: [(f32, f32); 5],
    pub bids: [(f32, f32); 5],
    /// Coins added and taken away, summed over every single change. Not a number after more than five seconds of silence.
    /// "Taken" holds filled orders and orders taken back: subtract the trades to tell them apart.
    pub best: Flow,
    /// The same at all prices that both the old and the new best five can show.
    pub five: Flow,
    pub changes: f32,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Flow {
    pub bids_added: f32,
    pub bids_taken: f32,
    pub asks_added: f32,
    pub asks_taken: f32,
}

impl BookRow {
    const N: usize = 30;

    fn of(start: i64, step: i64, slot: u32, n: &[f32]) -> Self {
        let levels = |from: usize| std::array::from_fn(|i| (n[from + i], n[from + 5 + i]));
        let flow = |from: usize| Flow {
            bids_added: n[from],
            bids_taken: n[from + 1],
            asks_added: n[from + 2],
            asks_taken: n[from + 3],
        };
        let t = start + i64::from(slot) * step;
        Self {
            t,
            known: t + step + n[29].max(0.0).ceil() as i64,
            asks: levels(0),
            bids: levels(10),
            best: flow(20),
            five: flow(24),
            changes: n[28],
        }
    }
}

/// A position that Binance closed by force.
#[derive(Clone, Debug, PartialEq)]
pub struct Liquidation {
    pub contract: String,
    /// Binance's clock, and the arrival in Tokyo.
    pub t: i64,
    pub known: i64,
    /// True: a long position was sold. False: a short one was bought back.
    pub sold: bool,
    pub price: f64,
    pub coins: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Hours {
    Before,
    Regular,
    After,
    /// At a time when no US exchange trades.
    Other,
}

/// A minute of a fund over all US exchanges. A minute without a trade has none. Adjusted for splits, not for dividends.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct FundBar {
    pub t: i64,
    pub known: i64,
    pub open: f64,
    pub high: f64,
    pub low: f64,
    pub close: f64,
    pub shares: f64,
    pub trades: f64,
    pub hours: Hours,
}

/// A figure about the inflation of a month, in percent from the month before.
#[derive(Clone, Debug, PartialEq)]
pub struct Inflation {
    /// The first day of the month it is about.
    pub month: Day,
    /// `cpi`, `core`, `pce`, `corePce`; first published figures also `cpiUnadjusted`.
    pub kind: String,
    /// The day on which it came out, in New York.
    pub day: Day,
    pub known: i64,
    pub percent: f64,
}

/// Futures positions of large traders on a day, as the CFTC counts them. None = not in the report.
#[derive(Clone, Debug, PartialEq)]
pub struct Positions {
    /// `133741` Bitcoin (CME), `133742` its small contract, `1330E1` Bitcoin at the CBOE; `13874+` and `13874A` S&P 500, all sizes and the
    /// main contract; `20974+` and `209742` Nasdaq 100.
    pub contract: String,
    pub day: Day,
    pub known: i64,
    pub open_interest: f64,
    /// Long and short. Funds are the CFTC's "leveraged funds", managers its "asset managers".
    pub dealers: Option<(f64, f64)>,
    pub managers: Option<(f64, f64)>,
    pub funds: Option<(f64, f64)>,
    pub others: Option<(f64, f64)>,
    pub small: Option<(f64, f64)>,
}

/// Tables with one file for each contract.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MapTable {
    OpenInterest,
    Depth,
    Premium,
    Minutes,
}

impl MapTable {
    fn folder(self) -> &'static str {
        match self {
            Self::OpenInterest => "open-interest",
            Self::Depth => "depth",
            Self::Premium => "premium-1m",
            Self::Minutes => "futures-1m",
        }
    }
}

/// The data of the map: crypto from 2020 to 2023, and what explains it.
#[derive(Clone, Debug)]
pub struct Map {
    root: PathBuf,
}

impl Map {
    pub(crate) fn new(data: PathBuf) -> Self {
        Self { root: data.join("map") }
    }

    /// Contracts that have a table, in order.
    pub fn contracts(&self, table: MapTable) -> Result<Vec<String>, String> {
        names(&self.root.join(table.folder()))
    }

    /// Every five minutes. A row stamped 12:00 is a snapshot taken about half a minute after 12:00, so it may be used from 12:05 on.
    /// None when there is no file. Bitcoin from 2020-09-01, everything else from 2021-12-01. Around outages the archive has zeros,
    /// frozen numbers and partial sums: those rows (`open_interest_faults`) are missing here, only their ratios stay.
    pub fn open_interest(&self, contract: &str) -> Result<Option<Series<Interest>>, String> {
        let Some(mut series) = self.open_interest_as_delivered(contract)? else {
            return Ok(None);
        };
        let mut faults = open_interest_faults()?;
        faults.retain(|f| f.contract == contract);
        faults::leave_out(&mut series, &faults);
        // Zero is never a true number, also where the list has no line for it.
        for row in series
            .rows
            .iter_mut()
            .filter(|r| r.contracts == 0.0 || r.dollars == 0.0)
        {
            row.contracts = f32::NAN;
            row.dollars = f32::NAN;
        }
        Ok(Some(series))
    }

    /// The same with the faulty rows. Only for making the list of faults.
    pub fn open_interest_as_delivered(&self, contract: &str) -> Result<Option<Series<Interest>>, String> {
        self.grid("open-interest", contract, 5 * MINUTE, 5 * MINUTE)
    }

    /// The last snapshot of each minute, from 2023 on. It may be used from the end of the minute on.
    pub fn depth(&self, contract: &str) -> Result<Option<Series<Depth>>, String> {
        self.grid("depth", contract, MINUTE, MINUTE)
    }

    pub fn premium(&self, contract: &str) -> Result<Option<Series<Premium>>, String> {
        self.grid("premium-1m", contract, MINUTE, MINUTE)
    }

    /// Minute bars of a futures contract that was ever among the 20 busiest.
    pub fn minutes(&self, contract: &str) -> Result<Option<Series<Candle>>, String> {
        self.grid("futures-1m", contract, MINUTE, MINUTE)
    }

    /// A month of seconds of `BTCUSDT` or `ETHUSDT` from the spot market. `month`: any day in it.
    pub fn spot_seconds(&self, contract: &str, month: Day) -> Result<Option<Series<Candle>>, String> {
        self.month("spot-1s", contract, month, SECOND)
    }

    /// The same of the futures contract, made from every single trade.
    pub fn futures_seconds(&self, contract: &str, month: Day) -> Result<Option<Series<Candle>>, String> {
        self.month("futures-1s", contract, month, SECOND)
    }

    /// A month of minutes of `BTC-USD` or `ETH-USD`, from 2021 on.
    pub fn coinbase_minutes(&self, market: &str, month: Day) -> Result<Option<Series<CoinbaseBar>>, String> {
        self.month("coinbase-1m", market, month, MINUTE)
    }

    /// The first day of each month from 2020 to 2023, which Tardis gives away.
    pub fn free_days(&self) -> Vec<Day> {
        let mut days = vec![Day::of(2020, 1, 1)];
        while days.len() < 48 {
            days.push(days[days.len() - 1].plus(31).month());
        }
        days
    }

    /// Contracts whose book is there for a free day: Bitcoin, Ether and the ten that were busiest in the 30 days before.
    pub fn books(&self, day: Day) -> Result<Vec<String>, String> {
        names(&self.root.join(format!("first-days/book/{day}")))
    }

    /// The best five prices of a contract on a free day.
    pub fn book(&self, day: Day, contract: &str) -> Result<Option<Vec<BookRow>>, String> {
        let path = file(self.root.join(format!("first-days/book/{day}")), contract)?;
        let Some((head, body)) = open(path.clone(), b"MAPROWS1", BookRow::N)? else {
            return Ok(None);
        };
        let (rows, rest) = body.as_chunks::<{ 4 + 4 * BookRow::N }>();
        if !rest.is_empty() {
            return Err(format!("{} ends in the middle of a row", path.display()));
        }
        let row = |row: &[u8; 4 + 4 * BookRow::N]| {
            let (slot, numbers) = row.split_first_chunk::<4>().expect("longer than that");
            BookRow::of(head.start, head.step, u32::from_le_bytes(*slot), &floats(numbers))
        };
        Ok(Some(rows.iter().map(row).filter(|r| r.known <= CRYPTO_END).collect()))
    }

    /// The trades of a contract on a free day, by the second. Same contracts as `books`.
    pub fn free_day_trades(&self, day: Day, contract: &str) -> Result<Option<Series<Candle>>, String> {
        self.grid(&format!("first-days/trades-1s/{day}"), contract, SECOND, SECOND)
    }

    /// Every forced sale that Binance reported on a free day, in order of arrival. See `LIQUIDATIONS_CAPPED_FROM`.
    pub fn liquidations(&self, day: Day) -> Result<Option<Vec<Liquidation>>, String> {
        let path = self.root.join(format!("first-days/liquidations/{day}.csv"));
        let Some(bytes) = read(&path)? else { return Ok(None) };
        let text = String::from_utf8(bytes).map_err(|_| format!("{} isn't text", path.display()))?;
        let bad = |line: &str| format!("{}: a line that can't be read: {line}", path.display());
        let mut all = Vec::new();
        for line in text.lines().skip(1) {
            let sale = || -> Option<Liquidation> {
                let [contract, time, arrived, side, price, coins] = line.split(',').collect::<Vec<_>>()[..] else {
                    return None;
                };
                let (time, arrived): (i64, i64) = (time.parse().ok()?, arrived.parse().ok()?);
                Some(Liquidation {
                    contract: contract.to_owned(),
                    t: time.div_euclid(1000),
                    known: arrived.max(time).div_euclid(1000) + 1,
                    sold: match side {
                        "sell" => true,
                        "buy" => false,
                        _ => return None,
                    },
                    price: price.parse().ok()?,
                    coins: coins.parse().ok()?,
                })
            };
            all.push(sale().ok_or_else(|| bad(line))?);
        }
        all.retain(|l| l.known <= CRYPTO_END);
        Ok(Some(all))
    }

    /// `QQQ` or `UUP` by the minute, 2020 to 2023, to explain what crypto did. Not for a stock study: those end with 2021.
    pub fn fund(&self, ticker: &str) -> Result<Option<Vec<FundBar>>, String> {
        let path = file(self.root.join("sip-1m"), ticker)?;
        let bar = |[t, open, high, low, close, shares, trades, hours]: [f64; 8]| FundBar {
            t: t as i64,
            known: t as i64 + MINUTE,
            open,
            high,
            low,
            close,
            shares,
            trades,
            hours: match hours as i64 {
                0 => Hours::Before,
                1 => Hours::Regular,
                2 => Hours::After,
                _ => Hours::Other,
            },
        };
        let rows = table(&path)?;
        Ok(rows.map(|rows| rows.into_iter().map(bar).filter(|b| b.known <= CRYPTO_END).collect()))
    }

    /// The Cleveland Fed's forecast of each day, from an hour after it is usually made. The last one before a release at 8:30
    /// is that of the working day before. `market` decides where the years end.
    pub fn inflation_forecasts(&self, market: Market) -> Result<Vec<Inflation>, String> {
        self.inflation("inflation-forecasts", Some("forecast"), market)
    }

    /// The figures that the Cleveland Fed shows beside its forecasts, known at the release.
    pub fn inflation_actuals(&self, market: Market) -> Result<Vec<Inflation>, String> {
        self.inflation("inflation-forecasts", Some("actual"), market)
    }

    /// Inflation as first published: the change from the month before, with the figures that stood on that day.
    pub fn first_inflation(&self, market: Market) -> Result<Vec<Inflation>, String> {
        self.inflation("inflation-first", None, market)
    }

    fn inflation(&self, name: &str, what: Option<&str>, market: Market) -> Result<Vec<Inflation>, String> {
        #[derive(Deserialize)]
        struct Line {
            month: String,
            kind: String,
            what: Option<String>,
            day: String,
            known: i64,
            percent: f64,
        }
        let lines: Vec<Line> = json(&self.root.join(format!("macro/{name}.json")))?;
        let mut all = Vec::new();
        for line in lines {
            if line.what.as_deref() == what && line.known <= end(market) {
                all.push(Inflation {
                    month: format!("{}-01", line.month).parse()?,
                    kind: line.kind,
                    day: line.day.parse()?,
                    known: line.known,
                    percent: line.percent,
                });
            }
        }
        all.sort_by_key(|i| i.known);
        Ok(all)
    }

    /// Positions by the day they were counted, known from their publication on: usually three days later, and up to six weeks
    /// later in early 2019 and early 2023.
    pub fn positions(&self, market: Market) -> Result<Vec<Positions>, String> {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Line {
            contract: String,
            day: String,
            known: i64,
            open_interest: Option<f64>,
            dealer_long: Option<f64>,
            dealer_short: Option<f64>,
            manager_long: Option<f64>,
            manager_short: Option<f64>,
            fund_long: Option<f64>,
            fund_short: Option<f64>,
            other_long: Option<f64>,
            other_short: Option<f64>,
            small_long: Option<f64>,
            small_short: Option<f64>,
        }
        let lines: Vec<Line> = json(&self.root.join("macro/positions.json"))?;
        let mut all = Vec::new();
        for line in lines.into_iter().filter(|l| l.known <= end(market)) {
            all.push(Positions {
                contract: line.contract,
                day: line.day.parse()?,
                known: line.known,
                open_interest: line.open_interest.unwrap_or(f64::NAN),
                dealers: line.dealer_long.zip(line.dealer_short),
                managers: line.manager_long.zip(line.manager_short),
                funds: line.fund_long.zip(line.fund_short),
                others: line.other_long.zip(line.other_short),
                small: line.small_long.zip(line.small_short),
            });
        }
        all.sort_by_key(|p| p.known);
        Ok(all)
    }

    fn month<R: Row>(&self, folder: &str, name: &str, month: Day, step: i64) -> Result<Option<Series<R>>, String> {
        // `file` refuses a name that leads elsewhere.
        file(self.root.join(folder), name)?;
        let (year, number, _) = month.parts();
        self.grid(&format!("{folder}/{name}"), &format!("{year}-{number:02}"), step, step)
    }

    fn grid<R: Row>(&self, folder: &str, name: &str, step: i64, delay: i64) -> Result<Option<Series<R>>, String> {
        let path = file(self.root.join(folder), name)?;
        let Some((head, body)) = open(path.clone(), b"MAPGRID1", R::N)? else {
            return Ok(None);
        };
        if head.step != step || head.start % DAY != 0 {
            return Err(format!("{} has another grid than expected", path.display()));
        }
        if body.len() % (4 * R::N) != 0 {
            return Err(format!("{} ends in the middle of a row", path.display()));
        }
        let most = (CRYPTO_END - delay - head.start).div_euclid(step) + 1;
        let rows = body.chunks_exact(4 * R::N).take(usize::try_from(most).unwrap_or(0));
        Ok(Some(Series {
            start: head.start,
            step,
            delay,
            rows: rows.map(|row| R::of(&floats(row))).collect(),
        }))
    }
}

struct Head {
    start: i64,
    step: i64,
}

/// What stands at the top of a table, and the rest. None when there is no such file.
fn open(path: PathBuf, kind: &[u8; 8], columns: usize) -> Result<Option<(Head, Vec<u8>)>, String> {
    let Some(mut bytes) = read(&path)? else { return Ok(None) };
    let number = |at: usize| Some(i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?));
    let head = || Some((number(8)?, number(16)?, number(24)?));
    let bad = || format!("{} is not a table of {columns} numbers", path.display());
    let (start, step, found) = head().filter(|_| bytes.starts_with(kind)).ok_or_else(bad)?;
    if found != columns as i64 || step <= 0 {
        return Err(bad());
    }
    let body = bytes.split_off(32);
    Ok(Some((Head { start, step }, body)))
}

fn floats(bytes: &[u8]) -> [f32; 32] {
    let mut numbers = [f32::NAN; 32];
    for (number, bytes) in numbers.iter_mut().zip(bytes.as_chunks::<4>().0) {
        *number = f32::from_le_bytes(*bytes);
    }
    numbers
}

fn read(path: &PathBuf) -> Result<Option<Vec<u8>>, String> {
    match fs::read(path) {
        Ok(bytes) => Ok(Some(bytes)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("{}: {e}", path.display())),
    }
}
