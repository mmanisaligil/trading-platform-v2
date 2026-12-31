//! C13 and C14: does the flow of orders within the best five prices say where Bitcoin and Ether go in the next minute
//! (docs/research/map/QUESTIONS.md)? From the free first days of each month.
//!
//! - **Everything is laid into the minute in which it became known,** not into the one in which it happened: some days have messages that
//!   came two minutes late. A minute with a message more than [`LATE`] behind its time isn't known, and neither is one whose book
//!   stands still for longer than that. The leak check sees finished minutes only, so [`reduce`] has its own test.
//! - **Amounts are measured against the same day so far.** The stream has become coarser over the years, so "many orders" of 2020 and of 2023
//!   are different numbers.
//! - **A day is one date,** whatever its thousand minutes say. The register asks for 24 scored days (`least_days`).

use std::sync::{Arc, OnceLock};

use lab_core::day::{DAY, Day, HOUR};
use map_core::{Cost, Future, Row, Rows, Study, Work};
use rayon::prelude::*;
use store::map::{BookRow, Candle};

use crate::near::{
    BP, COINS, Eye, Field, MINUTE, Minutes, SECOND, at_market, data, finite, missing, opens, seconds, trade,
};

/// A message that arrives later than this after its tenth of a second is late, and a book older than this is old.
pub const LATE: i64 = 5 * SECOND;
/// The length of the tenths of a second in which the reader gives the book.
const TENTH: i64 = 100;
const IN_A_DAY: usize = 1440;
/// The first decision, in minutes of the day: its minute and the hour before it both lie after midnight.
const FIRST: usize = 61;
/// The last decision whose outcome fits into the day.
const LAST: usize = 1438;
/// Minutes in 30 days.
const MONTH: usize = 30 * IN_A_DAY;
/// Its stream comes from another kind of recording with 2 to 4 changes a second (docs/research/map/DATA.md).
const UNUSABLE: Day = Day::of(2020, 1, 1);

/// What became known in one minute of a coin. In coins, within the best five prices.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Cell {
    pub bids_added: f64,
    pub bids_taken: f64,
    pub asks_added: f64,
    pub asks_taken: f64,
    /// Sold and bought at market. Sales fill bids, purchases fill asks.
    pub sold: f64,
    pub bought: f64,
    /// Sizes of the best five at the end of the minute.
    pub bids: f64,
    pub asks: f64,
    /// Every message came in time, and the book is no older than [`LATE`].
    pub in_time: bool,
}

#[derive(Clone, Debug)]
pub struct CoinDay {
    /// One for each minute of the day.
    pub cells: Vec<Cell>,
    /// First trade of each second, for entries and exits.
    pub opens: Vec<f32>,
}

/// Puts a day of book and trades into minutes.
pub fn reduce(start: i64, book: &[BookRow], trades: &[Candle]) -> CoinDay {
    let nothing = Cell {
        bids_added: 0.0,
        bids_taken: 0.0,
        asks_added: 0.0,
        asks_taken: 0.0,
        sold: 0.0,
        bought: 0.0,
        bids: f64::NAN,
        asks: f64::NAN,
        in_time: true,
    };
    let mut cells = vec![nothing; IN_A_DAY];
    let mut newest: Vec<Option<&BookRow>> = vec![None; IN_A_DAY];
    for row in book {
        // Known at a full minute belongs to the minute that ends there.
        let Some(m) = usize::try_from((row.known - 1 - start).div_euclid(MINUTE))
            .ok()
            .filter(|&m| m < IN_A_DAY)
        else {
            continue;
        };
        let cell = &mut cells[m];
        cell.bids_added += f64::from(row.five.bids_added);
        cell.bids_taken += f64::from(row.five.bids_taken);
        cell.asks_added += f64::from(row.five.asks_added);
        cell.asks_taken += f64::from(row.five.asks_taken);
        cell.in_time &= row.known - (row.t + TENTH) <= LATE;
        if newest[m].is_none_or(|old| old.t < row.t) {
            newest[m] = Some(row);
        }
    }
    for (i, second) in trades.iter().enumerate().take(IN_A_DAY * 60) {
        let cell = &mut cells[i / 60];
        cell.bought += f64::from(second.coins_bought);
        cell.sold += f64::from(second.coins - second.coins_bought);
    }
    // The source ends early: nothing is known of the rest, which isn't the same as no trade.
    for cell in &mut cells[(trades.len() / 60).min(IN_A_DAY)..] {
        (cell.bought, cell.sold) = (f64::NAN, f64::NAN);
    }
    let mut last: Option<&BookRow> = None;
    for (m, cell) in cells.iter_mut().enumerate() {
        if let Some(row) = newest[m]
            && last.is_none_or(|old| old.t < row.t)
        {
            last = Some(row);
        }
        let now = start + (m as i64 + 1) * MINUTE;
        match last {
            Some(row) if now - row.t <= LATE => {
                let size = |side: &[(f32, f32); 5]| side.iter().map(|level| f64::from(level.1)).sum();
                (cell.bids, cell.asks) = (size(&row.bids), size(&row.asks));
            }
            _ => cell.in_time = false,
        }
    }
    CoinDay {
        cells,
        opens: opens(trades),
    }
}

/// The free days and the minutes around them, Bitcoin first.
pub struct World {
    pub days: Vec<(Day, [CoinDay; 2])>,
    pub minutes: [Minutes; 2],
    /// Where it comes from.
    pub words: String,
}

pub trait Source: Send + Sync {
    fn world(&self) -> Result<Arc<World>, String>;
}

/// Reads everything once, one day after the other: a day of both books takes about half a gigabyte, what is left of it less than one megabyte.
#[derive(Default)]
pub struct Disk(OnceLock<Result<Arc<World>, String>>);

impl Source for Disk {
    fn world(&self) -> Result<Arc<World>, String> {
        self.0.get_or_init(|| read().map(Arc::new)).clone()
    }
}

fn read() -> Result<World, String> {
    let map = data()?.open_map();
    let wanted: Vec<Day> = map.free_days().into_iter().filter(|&d| d != UNUSABLE).collect();
    let one = |day: Day, coin: &str| -> Result<Option<CoinDay>, String> {
        let (Some(book), Some(trades)) = (map.book(day, coin)?, map.free_day_trades(day, coin)?) else {
            return Ok(None);
        };
        if trades.time(0) != day.start() {
            return Err(format!("the trades of {coin} on {day} begin on another day"));
        }
        Ok(Some(reduce(day.start(), &book, trades.rows())))
    };
    let mut days = Vec::new();
    for &day in &wanted {
        let (bitcoin, ether) = rayon::join(|| one(day, COINS[0]), || one(day, COINS[1]));
        match (bitcoin?, ether?) {
            (Some(bitcoin), Some(ether)) => days.push((day, [bitcoin, ether])),
            _ => missing(&format!("the book or the trades of {day} aren't there"))?,
        }
    }
    let words = format!(
        "Best five prices and trades of Bitcoin's and Ether's contracts (Tardis, data/map/first-days): {} of {} free days, 2020-01-01 left out; \
         minutes (data/map/futures-1m)",
        days.len(),
        wanted.len()
    );
    Ok(World {
        days,
        minutes: [Minutes::read(&map, COINS[0])?, Minutes::read(&map, COINS[1])?],
        words,
    })
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Asked {
    /// C13
    Flow,
    /// C14
    Imbalance,
}

pub const BASE: [&str; 9] = [
    "move-1min",
    "move-1d",
    "move-7d",
    "volatility-1h",
    "bitcoin-move-1min",
    "ether-move-1min",
    "volume-1min",
    "hour-sine",
    "hour-cosine",
];
pub const FLOW: [&str; 3] = [
    "orders-added-imbalance",
    "orders-taken-back-imbalance",
    "trades-imbalance",
];
pub const IMBALANCE: [&str; 1] = ["book-imbalance"];

/// A mistake that the leak check has to find, for the tests.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Trick {
    None,
    /// The new facts of the minute that begins with the decision.
    NextMinute,
}

pub struct Books {
    pub asked: Asked,
    pub trick: Trick,
    source: Arc<dyn Source>,
}

impl Books {
    pub fn new(asked: Asked, source: Arc<dyn Source>) -> Self {
        Self {
            asked,
            trick: Trick::None,
            source,
        }
    }
}

/// Prices and trading of one coin at each minute of a free day, seen with what came in the 30 days before it.
struct Around {
    /// Price at the end of each minute, from [`MONTH`] minutes before midnight on.
    prices: Vec<f64>,
    /// Sum of the dollars and number of the known minutes before each one.
    sums: Vec<f64>,
    known: Vec<u32>,
}

impl Around {
    fn new(eye: Eye, coin: usize, minutes: &Minutes, start: i64) -> Self {
        let from = start - MONTH as i64 * MINUTE;
        let mut all = Self {
            prices: Vec::with_capacity(MONTH + IN_A_DAY),
            sums: vec![0.0],
            known: vec![0],
        };
        for i in 0..(MONTH + IN_A_DAY) as i64 {
            let t = from + (i + 1) * MINUTE;
            all.prices.push(minutes.price(eye, coin, t));
            let dollars = minutes.ending(t).map_or(f32::NAN, |i| minutes.dollars[i]);
            let dollars = eye.number(coin, Field::Dollars, t, dollars.into());
            // `max` takes 0 for a minute that isn't known.
            all.sums.push(all.sums[i as usize] + dollars.max(0.0));
            all.known.push(all.known[i as usize] + u32::from(!dollars.is_nan()));
        }
        all
    }

    /// Logarithmic move in bp over the last `minutes`, `m` minutes after midnight.
    fn moved(&self, m: usize, minutes: usize) -> f64 {
        let now = MONTH + m - 1;
        (self.prices[now] / self.prices[now - minutes]).ln() * BP
    }

    /// Root of the average squared one-minute move of the last hour, bp.
    fn volatility(&self, m: usize) -> f64 {
        let (mut sum, mut known) = (0.0, 0);
        for back in 0..60 {
            let x = self.moved(m - back, 1);
            if x.is_finite() {
                sum += x * x;
                known += 1;
            }
        }
        if known >= 54 {
            (sum / f64::from(known)).sqrt()
        } else {
            f64::NAN
        }
    }

    /// Logarithm of the last minute's dollars over the average minute of the 30 days before it.
    fn volume(&self, m: usize) -> f64 {
        let end = MONTH + m - 1;
        let known = self.known[end] - self.known[end - MONTH];
        let last = self.sums[end + 1] - self.sums[end];
        let usual = (self.sums[end] - self.sums[end - MONTH]) / f64::from(known);
        let enough = known as usize * 10 >= MONTH * 9 && self.known[end + 1] > self.known[end];
        if enough { (last / usual).ln() } else { f64::NAN }
    }
}

/// A day's cells as one future has them.
fn seen(eye: Eye, coin: usize, start: i64, cells: &[Cell]) -> Vec<Cell> {
    let one = |(i, c): (usize, &Cell)| {
        let known = start + (i as i64 + 1) * MINUTE;
        let number = |field, x| eye.number(coin, field, known, x);
        Cell {
            bids_added: number(Field::BidsAdded, c.bids_added),
            bids_taken: number(Field::BidsTaken, c.bids_taken),
            asks_added: number(Field::AsksAdded, c.asks_added),
            asks_taken: number(Field::AsksTaken, c.asks_taken),
            sold: number(Field::Sold, c.sold),
            bought: number(Field::Bought, c.bought),
            bids: number(Field::Bids, c.bids),
            asks: number(Field::Asks, c.asks),
            in_time: c.in_time,
        }
    };
    cells.iter().enumerate().map(one).collect()
}

/// For orders added, orders taken back and trades: what pushes the price up minus what pushes it down, and both together.
fn flows(c: &Cell) -> [(f64, f64); 3] {
    let back = (c.asks_taken - c.bought, c.bids_taken - c.sold);
    [(c.bids_added, c.asks_added), back, (c.bought, c.sold)].map(|(up, down)| (up - down, up + down))
}

/// C13's facts at the end of each minute of a day: the imbalance of the minute over the average amount of the day's minutes before it.
pub fn flow_facts(cells: &[Cell]) -> Vec<[f64; 3]> {
    let mut sums = [0.0; 3];
    let mut known = 0;
    let mut all = Vec::with_capacity(cells.len());
    for (i, cell) in cells.iter().enumerate() {
        let now = flows(cell);
        let enough = cell.in_time && known * 10 >= i * 9 && known > 0;
        all.push(std::array::from_fn(|k| {
            let usual = sums[k] / known as f64;
            if enough && usual > 0.0 {
                now[k].0 / usual
            } else {
                f64::NAN
            }
        }));
        // A late minute's amounts are true, they only belong to other minutes. So they count for the average.
        if now.iter().all(|f| f.1.is_finite()) {
            known += 1;
            for (sum, f) in sums.iter_mut().zip(now) {
                *sum += f.1;
            }
        }
    }
    all
}

/// C14's fact: bids minus asks over both, in coins of the best five prices.
pub fn imbalance(cell: &Cell) -> f64 {
    if cell.in_time {
        (cell.bids - cell.asks) / (cell.bids + cell.asks)
    } else {
        f64::NAN
    }
}

struct Line {
    t: i64,
    end: i64,
    coin: usize,
    base: [f32; 9],
    new: Vec<f32>,
    y: f32,
}

impl Books {
    fn new_facts(&self, eye: Eye, coin: usize, start: i64, day: &CoinDay) -> Vec<Vec<f32>> {
        let cells = seen(eye, coin, start, &day.cells);
        match self.asked {
            Asked::Flow => flow_facts(&cells).iter().map(|f| f.map(finite).to_vec()).collect(),
            Asked::Imbalance => cells.iter().map(|c| vec![finite(imbalance(c))]).collect(),
        }
    }

    fn day(&self, eye: Eye, world: &World, day: Day, of: &[CoinDay; 2]) -> Vec<Line> {
        let start = day.start();
        let around = [0, 1].map(|coin| Around::new(eye, coin, &world.minutes[coin], start));
        let mut lines = Vec::with_capacity(2 * (LAST - FIRST + 1));
        for coin in 0..2 {
            let new = self.new_facts(eye, coin, start, &of[coin]);
            let bars = seconds(eye, coin, start, &of[coin].opens);
            let own = &around[coin];
            for m in FIRST..=LAST {
                let t = start + m as i64 * MINUTE;
                let hour = (m / 60) as f64 / 24.0 * std::f64::consts::TAU;
                let base = [
                    own.moved(m, 1),
                    own.moved(m, IN_A_DAY),
                    own.moved(m, 7 * IN_A_DAY),
                    own.volatility(m),
                    around[0].moved(m, 1),
                    around[1].moved(m, 1),
                    own.volume(m),
                    hour.sin(),
                    hour.cos(),
                ];
                let trade = trade(&bars, t, MINUTE, MINUTE);
                let row = match self.trick {
                    Trick::None => m - 1,
                    Trick::NextMinute => m,
                };
                lines.push(Line {
                    t,
                    end: trade.map_or(t + MINUTE + SECOND, |x| x.end),
                    coin,
                    base: base.map(finite),
                    new: new[row].clone(),
                    y: trade.map_or(f32::NAN, |x| x.gain as f32),
                });
            }
        }
        lines
    }
}

impl Study for Books {
    fn id(&self) -> &str {
        match self.asked {
            Asked::Flow => "C13",
            Asked::Imbalance => "C14",
        }
    }

    fn facts(&self) -> (Vec<String>, Vec<String>) {
        let new: &[&str] = match self.asked {
            Asked::Flow => &FLOW,
            Asked::Imbalance => &IMBALANCE,
        };
        let owned = |names: &[&str]| names.iter().map(|&n| n.to_owned()).collect();
        (owned(&BASE), owned(new))
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        let world = self.source.world()?;
        let eye = Eye(future);
        let days: Vec<Vec<Line>> = (world.days.par_iter())
            .map(|(day, of)| self.day(eye, &world, *day, of))
            .collect();
        let mut rows = Rows::new(BASE.len(), self.facts().1.len());
        for line in days.iter().flatten() {
            rows.push(Row {
                t: line.t,
                end: line.end,
                key: line.coin as u32,
                base: &line.base,
                new: &line.new,
                y: line.y,
            });
        }
        Ok(Work::Rows(rows))
    }

    fn cost(&self) -> Option<Cost> {
        Some(at_market(COINS[0], None, None))
    }

    fn data(&self) -> String {
        self.source.world().map_or_else(|why| why, |world| world.words.clone())
    }
}

/// Both on the market data. Nothing is read before a question is counted or asked.
pub fn studies() -> Vec<Box<dyn Study>> {
    let disk: Arc<dyn Source> = Arc::new(Disk::default());
    [Asked::Flow, Asked::Imbalance]
        .map(|asked| Box::new(Books::new(asked, disk.clone())) as Box<dyn Study>)
        .into()
}

const _: () = assert!(DAY == IN_A_DAY as i64 * MINUTE && HOUR == 60 * MINUTE);
