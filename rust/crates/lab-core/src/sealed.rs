//! The exam nobody has seen, after `lab/core/sealed.js`. `store` cuts at these moments and has no option to go
//! past them. Opening them is the user's decision, once per theory.

use crate::day::Day;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Market {
    Stocks,
    Crypto,
}

impl Market {
    /// The first sealed day.
    pub const fn sealed_day(self) -> Day {
        match self {
            Market::Stocks => Day::of(2025, 1, 1),
            Market::Crypto => Day::of(2026, 9, 4),
        }
    }

    /// The first sealed moment, in milliseconds since 1970.
    pub const fn sealed_from(self) -> i64 {
        self.sealed_day().start()
    }
}

/// `from` up to but not including `to`, in milliseconds since 1970.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Period {
    pub from: i64,
    pub to: i64,
}

impl Period {
    pub const fn contains(&self, t: i64) -> bool {
        self.from <= t && t < self.to
    }
}

/// `find` = look for the effect, `confirm` = check it. A theory without `confirm` can't open a second period.
#[derive(Clone, Copy, Debug)]
pub struct Periods {
    pub find: Period,
    pub confirm: Option<Period>,
}

const fn periods(from: Day, middle: Day, market: Market) -> Periods {
    let middle = middle.start();
    Periods {
        find: Period {
            from: from.start(),
            to: middle,
        },
        confirm: Some(Period {
            from: middle,
            to: market.sealed_from(),
        }),
    }
}

pub const STOCKS: Periods = periods(Day::of(2016, 1, 1), Day::of(2022, 1, 1), Market::Stocks);
pub const STOCKS_LONG: Periods = periods(Day::of(1976, 1, 1), Day::of(2016, 1, 1), Market::Stocks);
pub const CRYPTO: Periods = periods(Day::of(2019, 1, 1), Day::of(2024, 1, 1), Market::Crypto);
