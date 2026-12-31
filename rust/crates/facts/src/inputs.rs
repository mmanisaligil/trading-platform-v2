//! What the table is made of: hourly rows of every coin contract, in memory. `disk` fills it, and the leak check changes it.

use lab_core::day::HOUR;

/// One hour of a market. Known when the hour is over.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Hourly {
    /// Hours since 1970 at its beginning.
    pub hour: i32,
    pub o: f32,
    pub h: f32,
    pub l: f32,
    pub c: f32,
    /// In USDT.
    pub dollars: f32,
    pub trades: f32,
    /// Dollars bought at market.
    pub bought: f32,
}

/// The gap between contract and coin at the end of an hour, as a share. Known when the hour is over.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Gap {
    pub hour: i32,
    pub c: f32,
}

/// A funding settlement. Known from the moment after its stamp on: at a decision at the same millisecond it isn't.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Settled {
    pub t: i64,
    pub rate: f32,
}

/// Who holds the contract, from the newest snapshot that could be used at the end of an hour (`disk::hold`).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Held {
    pub hour: i32,
    /// Number of open contracts, never dollars.
    pub contracts: f32,
    /// Accounts that are long ÷ accounts that are short, over all accounts.
    pub ratio: f32,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct RawCoin {
    pub name: String,
    pub futures: Vec<Hourly>,
    pub spot: Vec<Hourly>,
    pub premium: Vec<Gap>,
    pub funding: Vec<Settled>,
    pub held: Vec<Held>,
}

/// Every contract that isn't something else than a coin, dead ones included, in the order of their names.
#[derive(Clone, Debug)]
pub struct Inputs {
    /// The first and the last-but-one full hour of the table, in milliseconds since 1970 UTC, end not included.
    pub from: i64,
    pub to: i64,
    pub coins: Vec<RawCoin>,
}

/// When an hour that began then is known.
pub(crate) fn over(hour: i32) -> i64 {
    (i64::from(hour) + 1) * HOUR
}

impl Inputs {
    /// Only what was known at `to` and began at `from` or later, as a smaller table. For the checks.
    pub fn slice(&self, from: i64, to: i64) -> Self {
        assert!(from % HOUR == 0 && to % HOUR == 0 && from < to, "full hours, in order");
        let bar = |hour: i32| i64::from(hour) * HOUR >= from && over(hour) <= to;
        let coins = self.coins.iter().map(|c| RawCoin {
            name: c.name.clone(),
            futures: c.futures.iter().filter(|b| bar(b.hour)).copied().collect(),
            spot: c.spot.iter().filter(|b| bar(b.hour)).copied().collect(),
            premium: c.premium.iter().filter(|b| bar(b.hour)).copied().collect(),
            funding: c.funding.iter().filter(|s| from <= s.t && s.t < to).copied().collect(),
            held: c.held.iter().filter(|b| bar(b.hour)).copied().collect(),
        });
        Self {
            from,
            to,
            coins: coins.filter(|c| !c.futures.is_empty()).collect(),
        }
    }
}
