//! What the studies `books`, `depth` and `macro_surprises` share: how a number is read in another future, the minutes of Bitcoin and
//! Ether, and what a trade gave.

use std::{collections::BTreeMap, env};

use costs::{Order, Venue};
use facts::inputs::Hourly;
use lab_core::day::{Day, HOUR};
use map_core::{Cost, Future, Study, Work, sees};
use outcomes::{Bar, Bars, Plan, Side, outcome};
use store::{Data, Map, map::Candle};

pub const SECOND: i64 = 1000;
pub const MINUTE: i64 = 60 * SECOND;
pub const BP: f64 = 10_000.0;
pub use facts::disk::{FROM, TO as SHUT};
/// Their places in every list of this file's users.
pub const COINS: [&str; 2] = ["BTCUSDT", "ETHUSDT"];

/// Bitcoin's minutes of these two hours lack nine tenths of their trades (docs/research/map/DATA.md, "Minutes"). They count as lost.
const THIN: (i64, i64) = {
    let day = Day::of(2023, 11, 10).start();
    (day + 15 * HOUR, day + 17 * HOUR)
};

/// Tells numbers of one coin and one moment apart, so that another future changes each of them in its own way.
#[derive(Clone, Copy)]
pub enum Field {
    Open,
    Close,
    Bar,
    Dollars,
    Trades,
    DollarsBought,
    BidsAdded,
    BidsTaken,
    AsksAdded,
    AsksTaken,
    Sold,
    Bought,
    Bids,
    Asks,
    Below,
    Above,
    Back,
    Premium,
    Funding,
    Forecast,
    Published,
    Long,
    Short,
    OpenInterest,
}

/// Reads numbers as they are in one future.
#[derive(Clone, Copy)]
pub struct Eye<'a>(pub Option<&'a Future>);

impl Eye<'_> {
    /// Not a number when it is missing, or when it doesn't exist in this future.
    pub fn number(self, coin: usize, field: Field, known: i64, x: f64) -> f64 {
        if x.is_nan() {
            return x;
        }
        sees(self.0, known, (coin as u64) << 8 | field as u64, x).unwrap_or(f64::NAN)
    }

    /// The same for what is always above zero.
    pub fn price(self, coin: usize, field: Field, known: i64, x: f64) -> f64 {
        let x = self.number(coin, field, known, x);
        if x > 0.0 { x } else { f64::NAN }
    }
}

pub fn data() -> Result<Data, String> {
    Data::find(&env::current_dir().map_err(|e| e.to_string())?)
}

/// Files that aren't there stop a study: an answer from half the data would count for good. `MAP_PARTIAL=1` lets it count what is there.
pub fn missing(what: &str) -> Result<(), String> {
    if env::var_os("MAP_PARTIAL").is_some() {
        return Ok(());
    }
    Err(format!(
        "{what}: no answer from half the data. To count what is there, set MAP_PARTIAL=1"
    ))
}

/// Minutes of one contract without a gap. Entry i begins at `from` + i minutes. A minute that is lost has no dollars, a minute
/// without a trade has 0 dollars and no price.
#[derive(Clone, Debug, Default)]
pub struct Minutes {
    pub from: i64,
    pub open: Vec<f32>,
    pub close: Vec<f32>,
    pub dollars: Vec<f32>,
}

impl Minutes {
    pub fn read(map: &Map, contract: &str) -> Result<Self, String> {
        let series = map
            .minutes(contract)?
            .ok_or_else(|| format!("{contract} has no minutes"))?;
        let bitcoin = contract == COINS[0];
        let mut all = Self {
            from: series.time(0),
            ..Self::default()
        };
        for (i, row) in series.rows().iter().enumerate() {
            let t = series.time(i);
            let lost = bitcoin && THIN.0 <= t && t < THIN.1;
            let keep = |x: f32| if lost { f32::NAN } else { x };
            all.open.push(keep(row.open));
            all.close.push(keep(row.close));
            all.dollars.push(keep(row.dollars));
        }
        Ok(all)
    }

    /// The minute that ends at `t`.
    pub fn ending(&self, t: i64) -> Option<usize> {
        let i = usize::try_from((t - self.from) / MINUTE - 1).ok()?;
        ((t - self.from) % MINUTE == 0 && i < self.close.len()).then_some(i)
    }

    /// The price at `t`, from the minute that ends there.
    pub fn price(&self, eye: Eye, coin: usize, t: i64) -> f64 {
        let close = self.ending(t).map_or(f32::NAN, |i| self.close[i]);
        eye.price(coin, Field::Close, t, close.into())
    }

    /// Bars for `outcomes`, from the minute that begins at `from` to the one that ends at `to`. Highs and lows are left out: no question here asks
    /// for a stop.
    pub fn bars(&self, eye: Eye, coin: usize, from: i64, to: i64) -> Bars {
        let of = |t: i64| {
            let i = usize::try_from((t - self.from) / MINUTE).ok()?;
            let known = t + MINUTE;
            let o = eye.price(coin, Field::Open, known, (*self.open.get(i)?).into());
            let c = eye.price(coin, Field::Close, known, (*self.close.get(i)?).into());
            bar(t, o, c)
        };
        let last = self.from + self.close.len() as i64 * MINUTE;
        Bars::new(
            MINUTE,
            to.min(last),
            (from..to).step_by(MINUTE as usize).filter_map(of).collect(),
        )
    }
}

/// None without a price.
pub fn bar(t: i64, o: f64, c: f64) -> Option<Bar> {
    (o > 0.0 && c > 0.0).then(|| Bar {
        t,
        o,
        h: o.max(c),
        l: o.min(c),
        c,
    })
}

/// What a trade gave.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Trade {
    pub entered: i64,
    /// When the price it ended with was known for sure: with the end of its bar.
    pub end: i64,
    /// Bought, in bp before costs.
    pub gain: f64,
}

/// Bought at the first price from `t` on, which has to come within `patience`, and sold at the first one a full span later.
pub fn trade(bars: &Bars, t: i64, span_ms: i64, patience_ms: i64) -> Option<Trade> {
    let plan = Plan {
        patience_ms,
        ..Plan::hold(Side::Long, span_ms)
    };
    let o = outcome(bars, t, &plan).ok()?;
    Some(Trade {
        entered: o.entered_at,
        end: o.entered_at + o.held_ms + bars.width(),
        gain: o.ret.into(),
    })
}

/// Rows of `store`'s hourly bars, up to the end of the map's years.
pub fn hourly(rows: &[[f64; 8]], from: i64) -> Vec<Hourly> {
    (rows.iter())
        .filter(|r| r[0] as i64 >= from && r[0] as i64 + HOUR <= SHUT)
        .map(|&[t, o, h, l, c, dollars, trades, bought]| Hourly {
            hour: (t as i64 / HOUR) as i32,
            o: o as f32,
            h: h as f32,
            l: l as f32,
            c: c as f32,
            dollars: dollars as f32,
            trades: trades as f32,
            bought: bought as f32,
        })
        .collect()
}

/// An hour as another future has it. The four prices move together, so that they stay possible. None when it doesn't exist.
pub fn other_hour(eye: Eye, coin: usize, bar: &Hourly) -> Option<Hourly> {
    let known = (i64::from(bar.hour) + 1) * HOUR;
    let factor = eye.price(coin, Field::Bar, known, 1.0) as f32;
    let amount = |field, x: f32| eye.number(coin, field, known, x.into()).max(0.0) as f32;
    (!factor.is_nan()).then(|| Hourly {
        hour: bar.hour,
        o: bar.o * factor,
        h: bar.h * factor,
        l: bar.l * factor,
        c: bar.c * factor,
        dollars: amount(Field::Dollars, bar.dollars),
        trades: if bar.trades > 0.0 {
            amount(Field::Trades, bar.trades).max(1.0)
        } else {
            0.0
        },
        bought: amount(Field::DollarsBought, bar.bought),
    })
}

/// In and out at market, for a contract of which only the group is known: `dollars` it trades a day, none for the dearest group.
pub fn at_market(contract: &str, dollars: Option<f64>, alone: Option<f64>) -> Cost {
    let cost = costs::Account::OURS.round_trip(
        Venue::BinanceFutures,
        contract,
        dollars,
        SHUT,
        Order::Market,
        Order::Market,
    );
    Cost {
        bp: cost.total(),
        source: cost.sources().join("; "),
        alone,
    }
}

/// Seconds of one day as bars of their first trades alone, up to the end of the day.
pub fn seconds(eye: Eye, coin: usize, start: i64, opens: &[f32]) -> Bars {
    let of = |(i, &open): (usize, &f32)| {
        let t = start + i as i64 * SECOND;
        let open = eye.price(coin, Field::Open, t + SECOND, open.into());
        bar(t, open, open)
    };
    let until = start + opens.len() as i64 * SECOND;
    Bars::new(SECOND, until, opens.iter().enumerate().filter_map(of).collect())
}

/// The first trade of each second.
pub fn opens(rows: &[Candle]) -> Vec<f32> {
    rows.iter()
        .map(|r| if r.trades > 0.0 { r.open } else { f32::NAN })
        .collect()
}

pub fn finite(x: f64) -> f32 {
    if x.is_finite() { x as f32 } else { f32::NAN }
}

/// Decisions up to each of these cuts that are others when everything after it is changed or missing. The judge's own check takes ten cuts at
/// random; where few of the moments matter (F03's releases among ordinary days) it hardly meets them, so a study asks here for its own.
pub fn leaks_at(study: &dyn Study, cuts: &[i64]) -> Result<Vec<String>, String> {
    type Decisions = BTreeMap<(i64, u32), (i64, Vec<u32>)>;
    let decisions = |work: Work| -> Decisions {
        match work {
            Work::Rows(rows) => (rows.view().iter())
                .map(|r| {
                    (
                        (r.t, r.key),
                        (r.end, r.base.iter().chain(r.new).map(|x| x.to_bits()).collect()),
                    )
                })
                .collect(),
            Work::Trades(trades) => (trades.iter())
                .map(|map_core::Trade { point: p, decided }| {
                    let halves = |v: &f64| [(v.to_bits() >> 32) as u32, v.to_bits() as u32];
                    ((p.t, p.key), (p.end, decided.iter().flat_map(halves).collect()))
                })
                .collect(),
        }
    };
    let now = decisions(study.work(None)?);
    let mut found = Vec::new();
    for (i, &cut) in cuts.iter().enumerate() {
        for gone in [false, true] {
            let then = decisions(study.work(Some(&Future::new(cut, gone, i as u64)))?);
            let words = if gone { "missing" } else { "changed" };
            for (at, (end, facts)) in now.range(..=(cut, u32::MAX)) {
                let same = match then.get(at) {
                    Some((_, others)) => others == facts,
                    // Without a future there may be no outcome yet.
                    None => gone && *end > cut,
                };
                if !same {
                    found.push(format!(
                        "the decision at {} when everything after {cut} is {words}",
                        at.0
                    ));
                }
            }
            let new = then.range(..=(cut, u32::MAX)).filter(|(at, _)| !now.contains_key(at));
            found.extend(
                new.map(|(at, _)| format!("a new decision at {} when everything after {cut} is {words}", at.0)),
            );
        }
    }
    Ok(found)
}
