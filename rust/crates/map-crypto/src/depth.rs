//! C11 and C12: do the open orders within 1% of the price, and how they come back after a loss, say where a coin goes in the next hour
//! (docs/research/map/QUESTIONS.md)? 2023 only: learned from January to June, scored from July to December.
//!
//! The facts are the columns of the common table (docs/research/map/TABLE.md), built here from hourly bars and depth alone, which takes
//! seconds. **An empty level of a thin contract is missing and not zero** ([`by_the_hour`]); `facts::disk::deepen` counts it as zero.

use std::sync::{Arc, OnceLock};

use facts::{
    Table,
    inputs::{Deep, Hourly, Inputs, RawCoin},
    not_coins::was_coin,
};
use lab_core::day::{Day, HOUR};
use map_core::{Cost, Future, Row, Rows, Study, Work};
use outcomes::{Bars, Plan, Side, outcome};
use rayon::prelude::*;
use store::map::MapTable;

use crate::near::{Eye, Field, SHUT, at_market, bar, data, hourly, missing, other_hour};

/// The first decision, and where the table begins: the busy coins and the facts need up to 37 days before it.
const YEAR: i64 = Day::of(2023, 1, 1).start();
const BEFORE: i64 = Day::of(2022, 11, 1).start();
const IN_AN_HOUR: usize = 60;
const LATER: usize = 10;

/// Dollars of open orders within 1% below and above the price in the last snapshot of a minute. Not a number: no snapshot, or no order.
pub type Snapshot = (f32, f32);

/// What the table wants to know about each hour of `minutes`, which begin at the full hour `from`. An hour's row holds only snapshots that
/// were known when the hour was over.
///
/// The loss is the largest one from one minute to the next, both sides together, of those that lie at least ten minutes before the
/// end of the hour: what was back ten minutes later has to be known at the decision. Nine tenths of the hour's snapshots have to be there.
pub fn by_the_hour(from: i64, minutes: &[Snapshot]) -> Vec<Deep> {
    let one = |(i, rows): (usize, &[Snapshot])| {
        let (below, above) = *rows.last()?;
        let both: Vec<f32> = rows.iter().map(|r| r.0 + r.1).collect();
        let losses = (1..rows.len().saturating_sub(LATER)).map(|k| (both[k - 1] - both[k], k));
        let largest = losses.filter(|l| l.0 > 0.0).max_by(|a, b| a.0.total_cmp(&b.0));
        let known = both.iter().filter(|x| !x.is_nan()).count();
        let back = largest.filter(|_| known * 10 >= IN_AN_HOUR * 9);
        let deep = Deep {
            hour: (from / HOUR) as i32 + i as i32,
            below,
            above,
            back: back.map_or(f32::NAN, |(loss, k)| (both[k + LATER] - both[k]) / loss),
        };
        let something = !(below.is_nan() && above.is_nan() && deep.back.is_nan());
        (rows.len() == IN_AN_HOUR && something).then_some(deep)
    };
    minutes.chunks(IN_AN_HOUR).enumerate().filter_map(one).collect()
}

/// An empty level is no level.
pub fn level(dollars: f32) -> f32 {
    if dollars > 0.0 { dollars } else { f32::NAN }
}

pub trait Source: Send + Sync {
    /// Hourly bars and depth of every coin. The rest stays empty.
    fn inputs(&self) -> Result<Arc<Inputs>, String>;
    fn words(&self) -> Result<String, String>;
}

type Read = Result<(Arc<Inputs>, String), String>;

#[derive(Default)]
pub struct Disk(OnceLock<Read>);

impl Disk {
    fn get(&self) -> Read {
        self.0.get_or_init(read).clone()
    }
}

impl Source for Disk {
    fn inputs(&self) -> Result<Arc<Inputs>, String> {
        self.get().map(|x| x.0)
    }

    fn words(&self) -> Result<String, String> {
        self.get().map(|x| x.1)
    }
}

fn read() -> Read {
    let data = data()?;
    let (crypto, map) = (data.open_crypto(), data.open_map());
    let deep = map.contracts(MapTable::Depth)?;
    let mut coins = Vec::new();
    // One after the other: the year of minutes of a contract takes 90 MB while it is read.
    for name in crypto.contracts()?.into_iter().filter(|c| was_coin(c)) {
        let futures = hourly(&crypto.hours(&name)?, BEFORE);
        if futures.is_empty() {
            continue;
        }
        let mut depth = Vec::new();
        if deep.contains(&name)
            && let Some(series) = map.depth(&name)?
        {
            let rows = series.rows().iter();
            let minutes: Vec<Snapshot> = rows
                .map(|r| (level(r.dollars_below[0]), level(r.dollars_above[0])))
                .collect();
            depth = by_the_hour(series.time(0), &minutes);
        }
        coins.push(RawCoin {
            name,
            futures,
            depth,
            ..RawCoin::default()
        });
    }
    let inputs = Inputs {
        from: BEFORE,
        to: SHUT,
        coins,
    };
    // Every coin that was busy in 2023 should have depth.
    let table = Table::build(&inputs);
    let first = table.hours.partition_point(|&t| t < YEAR);
    let (mut busy, mut without) = (0, Vec::new());
    for (k, name) in table.coins.iter().enumerate() {
        if (first..table.hours.len()).any(|h| table.busy(k, h)) {
            busy += 1;
            let raw = inputs
                .coins
                .iter()
                .find(|c| Some(&c.name[..]) == name.split('#').next());
            if raw.is_none_or(|c| c.depth.is_empty()) {
                without.push(name.clone());
            }
        }
    }
    if !without.is_empty() {
        missing(&format!(
            "{} of {busy} busy coins have no depth yet, among them {}",
            without.len(),
            without[..without.len().min(5)].join(", ")
        ))?;
    }
    let words = format!(
        "Depth by the minute of 2023 (Binance, data/map/depth) for {} of {busy} coins that were busy in 2023; hourly bars (data/vision/1h)",
        busy - without.len()
    );
    Ok((Arc::new(inputs), words))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Asked {
    /// C11
    Depth,
    /// C12
    Back,
}

pub const BASE: [&str; 9] = [
    "move-1h",
    "move-1d",
    "move-7d",
    "volatility-1d",
    "bitcoin-move-1h",
    "ether-move-1h",
    "volume-1h",
    "hour-sine",
    "hour-cosine",
];
pub const DEPTH: [&str; 4] = [
    "depth-below",
    "depth-above",
    "depth-below-change-1h",
    "depth-above-change-1h",
];
pub const BACK: [&str; 1] = ["depth-back-10m"];

/// A mistake that the leak check has to find, for the tests.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Trick {
    None,
    /// The new facts of an hour later.
    NextHour,
}

pub struct Orders {
    pub asked: Asked,
    pub trick: Trick,
    source: Arc<dyn Source>,
}

impl Orders {
    pub fn new(asked: Asked, source: Arc<dyn Source>) -> Self {
        Self {
            asked,
            trick: Trick::None,
            source,
        }
    }

    fn new_names(&self) -> &'static [&'static str] {
        match self.asked {
            Asked::Depth => &DEPTH,
            Asked::Back => &BACK,
        }
    }
}

/// The inputs as another future has them.
fn seen(eye: Eye, inputs: &Inputs) -> Inputs {
    let one = |(k, c): (usize, &RawCoin)| RawCoin {
        name: c.name.clone(),
        futures: c.futures.iter().filter_map(|b| other_hour(eye, k, b)).collect(),
        depth: (c.depth.iter())
            .map(|d| {
                let known = (i64::from(d.hour) + 1) * HOUR;
                let number = |field, x: f32| eye.number(k, field, known, x.into()) as f32;
                Deep {
                    hour: d.hour,
                    below: level(number(Field::Below, d.below)),
                    above: level(number(Field::Above, d.above)),
                    back: number(Field::Back, d.back),
                }
            })
            .collect(),
        ..RawCoin::default()
    };
    Inputs {
        from: inputs.from,
        to: inputs.to,
        coins: inputs.coins.par_iter().enumerate().map(one).collect(),
    }
}

/// One contract's bars for trading. The price at which an hour opens stands at the hour's beginning, long before its bar is over. A contract
/// that came back in new units (the rule of `facts::coin`) begins a new list, so that nobody buys the old one and sells the new one.
fn to_trade(eye: Eye, coin: usize, futures: &[Hourly]) -> Vec<Bars> {
    let mut lists: Vec<Vec<outcomes::Bar>> = Vec::new();
    for b in futures.iter().filter(|b| b.trades > 0.0) {
        let t = i64::from(b.hour) * HOUR;
        let o = eye.price(coin, Field::Open, t, b.o.into());
        // In a future without this hour's end the hour's opening price is still there.
        let c = eye.price(coin, Field::Close, t + HOUR, b.c.into());
        let Some(bar) = bar(t, o, if c.is_nan() { o } else { c }) else {
            continue;
        };
        let new_units = lists.last().and_then(|l| l.last()).is_none_or(|old| {
            let hours = (t - old.t) / HOUR;
            hours > 6 && (bar.o / old.c).ln().abs() > 0.5
        });
        if new_units {
            lists.push(Vec::new());
        }
        lists.last_mut().expect("just added").push(bar);
    }
    lists.into_iter().map(|l| Bars::new(HOUR, SHUT, l)).collect()
}

/// End and gain of an hour's holding from `t` on, bought.
fn gain(units: &[Bars], t: i64) -> (i64, f32) {
    let held = units
        .iter()
        .rev()
        .find(|b| b.rows().first().is_some_and(|first| first.t <= t));
    let plan = Plan::hold(Side::Long, HOUR);
    match held.map(|bars| outcome(bars, t, &plan)) {
        // A contract that stopped trading is worth its last price at the planned end.
        Some(Ok(o)) => ((o.entered_at + o.held_ms).max(t + HOUR), o.ret),
        _ => (t + HOUR, f32::NAN),
    }
}

impl Study for Orders {
    fn id(&self) -> &str {
        match self.asked {
            Asked::Depth => "C11",
            Asked::Back => "C12",
        }
    }

    fn facts(&self) -> (Vec<String>, Vec<String>) {
        let owned = |names: &[&str]| names.iter().map(|&n| n.to_owned()).collect();
        (owned(&BASE), owned(self.new_names()))
    }

    fn work(&self, future: Option<&Future>) -> Result<Work, String> {
        let inputs = self.source.inputs()?;
        let eye = Eye(future);
        let table = match future {
            Some(_) => Table::build(&seen(eye, &inputs)),
            None => Table::build(&inputs),
        };
        let column = |name: &&str| table.compute(name).ok_or_else(|| format!("no fact {name}"));
        let base: Vec<Vec<f32>> = BASE.iter().map(column).collect::<Result<_, _>>()?;
        let new: Vec<Vec<f32>> = self.new_names().iter().map(column).collect::<Result<_, _>>()?;
        let late = usize::from(self.trick == Trick::NextHour);
        let first = table.hours.partition_point(|&t| t < YEAR);
        let mut rows = Rows::new(base.len(), new.len());
        for (k, name) in table.coins.iter().enumerate() {
            let (contract, unit) = name.split_once('#').unwrap_or((name, "1"));
            let raw = (inputs.coins.iter().position(|c| c.name == contract)).ok_or("a coin from nowhere")?;
            // The same coin has the same number in every future.
            let key = raw as u32 * 16 + unit.parse::<u32>().map_err(|e| e.to_string())?;
            let hours: Vec<usize> = (first..table.hours.len()).filter(|&h| table.busy(k, h)).collect();
            if hours.is_empty() {
                continue;
            }
            let units = to_trade(eye, raw, &inputs.coins[raw].futures);
            for h in hours {
                let t = table.hours[h];
                let (end, y) = gain(&units, t);
                let of = |columns: &[Vec<f32>], h: usize| -> Vec<f32> {
                    let at = |c: &Vec<f32>| {
                        if h < table.hours.len() {
                            c[table.at(k, h)]
                        } else {
                            f32::NAN
                        }
                    };
                    let finite = |x: f32| if x.is_finite() { x } else { f32::NAN };
                    columns.iter().map(at).map(finite).collect()
                };
                rows.push(Row {
                    t,
                    end,
                    key,
                    base: &of(&base, h),
                    new: &of(&new, h + late),
                    y,
                });
            }
        }
        Ok(Work::Rows(rows))
    }

    /// The dearest group, because many of the 50 trade little.
    fn cost(&self) -> Option<Cost> {
        Some(at_market("one of the 50", None, None))
    }

    fn data(&self) -> String {
        self.source.words().unwrap_or_else(|why| why)
    }
}

/// Both on the market data. Nothing is read before a question is counted or asked.
pub fn studies() -> Vec<Box<dyn Study>> {
    let disk: Arc<dyn Source> = Arc::new(Disk::default());
    [Asked::Depth, Asked::Back]
        .map(|asked| Box::new(Orders::new(asked, disk.clone())) as Box<dyn Study>)
        .into()
}
