//! Where the prices come from, and what they are in another future.

use std::{
    ops::Range,
    path::Path,
    sync::{Arc, Mutex, PoisonError},
};

use facts::{
    columns::{self, Fact},
    disk,
    inputs::{Hourly, Inputs, RawCoin},
};
use lab_core::day::{DAY, HOUR};
use map_core::{Future, sees};
use outcomes::{Bar, Bars};

/// Every fact of the table looks back less than this (`facts/tests/leaks.rs`).
const BEFORE: i64 = 130 * DAY;
/// So far ahead a leak is looked for. A fact that knows more than ten days too much is caught by the rows themselves.
const AFTER: i64 = 10 * DAY;

enum Source {
    Disk,
    Given,
}

/// The hourly inputs of the table of facts, read once and shared by all studies.
pub struct Shelf {
    source: Source,
    facts: fn() -> Vec<Fact>,
    kept: Mutex<Option<Arc<Inputs>>>,
}

impl Shelf {
    /// The market data of this PC. Nothing is read before it is needed.
    pub fn disk() -> Arc<Self> {
        Self::new(Source::Disk, columns::all, None)
    }

    /// A made-up market.
    pub fn given(inputs: Inputs) -> Arc<Self> {
        Self::planted(inputs, columns::all)
    }

    /// The same with other facts than the usual ones, for the leak check's own test.
    pub fn planted(inputs: Inputs, facts: fn() -> Vec<Fact>) -> Arc<Self> {
        Self::new(Source::Given, facts, Some(Arc::new(inputs)))
    }

    fn new(source: Source, facts: fn() -> Vec<Fact>, kept: Option<Arc<Inputs>>) -> Arc<Self> {
        Arc::new(Self {
            source,
            facts,
            kept: Mutex::new(kept),
        })
    }

    pub fn facts(&self) -> Vec<Fact> {
        (self.facts)()
    }

    pub fn inputs(&self) -> Result<Arc<Inputs>, String> {
        let mut kept = self.kept.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some(inputs) = &*kept {
            return Ok(inputs.clone());
        }
        let inputs = Arc::new(disk::read(Path::new(env!("CARGO_MANIFEST_DIR")))?);
        *kept = Some(inputs.clone());
        Ok(inputs)
    }

    /// Gives 400 MB back. The files are read again, in four seconds, when somebody asks.
    pub fn forget(&self) {
        if matches!(self.source, Source::Disk) {
            *self.kept.lock().unwrap_or_else(PoisonError::into_inner) = None;
        }
    }
}

/// Tells the numbers of one moment apart.
fn which(contract: &str, kind: u64) -> u64 {
    let name = contract.bytes().fold(0xcbf2_9ce4_8422_2325_u64, |h, b| {
        (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3)
    });
    name.wrapping_shl(8) | kind
}

const FUTURES: u64 = 1;
const SPOT: u64 = 2;
const ENTRY: u64 = 3;

/// A price is changed as a logarithm, so that it stays above zero and the four prices of a bar keep their order.
fn price(future: Option<&Future>, known: i64, which: u64, price: f64) -> Option<f64> {
    let log = price.ln();
    let then = sees(future, known, which, log)?;
    Some(if then == log { price } else { then.exp() })
}

fn number(future: &Future, known: i64, which: u64, x: f32) -> Option<f32> {
    Some(sees(Some(future), known, which, f64::from(x))? as f32)
}

/// When an hour that began then is over.
fn over(hour: i32) -> i64 {
    (i64::from(hour) + 1) * HOUR
}

fn other_bar(future: &Future, contract: &str, kind: u64, bar: &Hourly) -> Option<Hourly> {
    let known = over(bar.hour);
    let one = |x: f32| Some(price(Some(future), known, which(contract, kind), f64::from(x))? as f32);
    let size = |k: u64, x: f32| Some(number(future, known, which(contract, kind + 16 * k), x)?.max(0.0));
    Some(Hourly {
        hour: bar.hour,
        o: one(bar.o)?,
        h: one(bar.h)?,
        l: one(bar.l)?,
        c: one(bar.c)?,
        dollars: size(1, bar.dollars)?,
        trades: size(2, bar.trades)?,
        bought: size(3, bar.bought)?,
    })
}

/// The part of the inputs around a cut that decides whether a fact up to it knows what comes after it.
pub fn piece(inputs: &Inputs, cut: i64) -> Inputs {
    let midnight = cut.div_euclid(DAY) * DAY;
    inputs.slice(
        (midnight - BEFORE).max(inputs.from),
        (midnight + AFTER).min(inputs.to),
    )
}

/// The same inputs in another future. Every number goes through [`sees`] with the moment at which it became known: a bar when its
/// hour was over, a settlement right after its stamp.
pub fn other(inputs: &Inputs, future: &Future) -> Inputs {
    let coin = |raw: &RawCoin| {
        let name = &raw.name[..];
        let bars = |rows: &[Hourly], kind| rows.iter().filter_map(|b| other_bar(future, name, kind, b)).collect();
        let x = |hour: i32, kind: u64, x: f32| number(future, over(hour), which(name, kind), x);
        let mut out = RawCoin {
            name: raw.name.clone(),
            futures: bars(&raw.futures, FUTURES),
            spot: bars(&raw.spot, SPOT),
            premium: raw.premium.clone(),
            funding: raw.funding.clone(),
            held: raw.held.clone(),
            depth: raw.depth.clone(),
            coinbase: raw.coinbase.clone(),
            forced: raw.forced.clone(),
        };
        out.premium.retain_mut(|g| x(g.hour, 4, g.c).map(|c| g.c = c).is_some());
        out.funding.retain_mut(|s| {
            let rate = number(future, s.t + 1, which(name, 5), s.rate);
            rate.map(|rate| s.rate = rate).is_some()
        });
        out.held.retain_mut(|h| {
            let (contracts, ratio) = (x(h.hour, 6, h.contracts), x(h.hour, 7, h.ratio));
            contracts.zip(ratio).map(|new| (h.contracts, h.ratio) = new).is_some()
        });
        out.depth.retain_mut(|d| {
            let new = (x(d.hour, 8, d.below), x(d.hour, 9, d.above), x(d.hour, 10, d.back));
            let (Some(below), Some(above), Some(back)) = new else {
                return false;
            };
            (d.below, d.above, d.back) = (below, above, back);
            true
        });
        out.coinbase.retain_mut(|s| x(s.hour, 11, s.x).map(|x| s.x = x).is_some());
        out.forced.retain_mut(|s| x(s.hour, 12, s.x).map(|x| s.x = x).is_some());
        out
    };
    Inputs {
        from: inputs.from,
        to: inputs.to,
        coins: inputs.coins.iter().map(coin).collect(),
    }
}

/// The hourly bars of one coin for the outcomes. Its hours are those of the coin and not of the contract, so nobody holds a
/// contract into its new units. An hour without a trade has no bar.
///
/// The open of a bar is known as soon as the bar begins, the rest an hour later. So when nothing comes after a cut, the bar that
/// begins at it still has its first price.
pub fn bars(raw: &RawCoin, hours: &Range<i32>, to: i64, future: Option<&Future>) -> Bars {
    let one = |b: &Hourly| {
        let begins = i64::from(b.hour) * HOUR;
        let (entry, rest) = (which(&raw.name, ENTRY), which(&raw.name, FUTURES));
        let o = price(future, begins, entry, b.o.into())?;
        let later = |x: f32| price(future, over(b.hour), rest, x.into()).unwrap_or(o);
        let (h, l, c) = (later(b.h), later(b.l), later(b.c));
        Some(Bar {
            t: begins,
            o,
            h: h.max(o).max(c),
            l: l.min(o).min(c),
            c,
        })
    };
    let mine = raw.futures.iter().filter(|b| hours.contains(&b.hour) && b.trades > 0.0);
    Bars::new(HOUR, to, mine.filter_map(one).collect())
}
