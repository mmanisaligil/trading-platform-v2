//! Which years the map may use, and which ones a model learns from before it is scored.

use lab_core::day::Day;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Market {
    Crypto,
    Stocks,
}

/// Milliseconds UTC, end not included. For questions without learning both ends of `learn` are the same.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Fold {
    pub learn: (i64, i64),
    pub score: (i64, i64),
}

const fn from(year: i32) -> i64 {
    Day::of(year, 1, 1).start()
}

/// All the years of the map. Later prices stay shut.
pub const fn years(market: Market) -> (i64, i64) {
    match market {
        Market::Crypto => (from(2020), from(2024)),
        Market::Stocks => (from(2016), from(2022)),
    }
}

/// Learns on all years before the scored one. Crypto is first scored in 2021, stocks in 2018.
pub fn folds(market: Market) -> Vec<Fold> {
    let (first, scored) = match market {
        Market::Crypto => (2020, 2021..=2023),
        Market::Stocks => (2016, 2018..=2021),
    };
    scored
        .map(|year| Fold {
            learn: (from(first), from(year)),
            score: (from(year), from(year + 1)),
        })
        .collect()
}
