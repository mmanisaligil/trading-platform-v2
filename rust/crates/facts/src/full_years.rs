//! Which columns are "all facts with full years" for C16, C17, I01, I02, Z01 and Z02. Nobody chooses them by hand.
//!
//! **The rule:** a column has full years when it is known in at least 85% of the rows that count, in each of the years 2020, 2021,
//! 2022 and 2023. A row counts when its coin is busy and its contract has traded for at least 130 days, which is more than any
//! column looks back. So a column fails for missing data, not for its long memory.

use lab_core::day::Day;

use crate::Table;

/// Share of the rows that count which must be known, in every year.
pub const LEAST: f64 = 0.85;
/// Days a contract must have traded for its rows to count.
pub const DAYS: f32 = 130.0;

/// The rows that count: the year after 2020 and the place in a column.
pub struct Rows(Vec<(usize, usize)>);

impl Rows {
    pub fn of(table: &Table) -> Self {
        let age = table.compute("age-days").expect("a column");
        let mut rows = Vec::new();
        for (h, &t) in table.hours.iter().enumerate() {
            let year = (Day::at(t).parts().0 - 2020) as usize;
            let coins = (0..table.coins.len()).filter(|&c| table.busy(c, h));
            let all = coins.map(|c| table.at(c, h));
            rows.extend(all.filter(|&row| age[row] >= DAYS).map(|row| (year, row)));
        }
        Self(rows)
    }

    /// The share of them in which a column is known, for 2020 to 2023. NAN for a year without rows.
    pub fn known(&self, column: &[f32]) -> [f64; 4] {
        let mut count = [[0_u32; 2]; 4];
        for &(year, row) in &self.0 {
            count[year][0] += u32::from(!column[row].is_nan());
            count[year][1] += 1;
        }
        count.map(|[known, all]| f64::from(known) / f64::from(all))
    }

    /// The rule above.
    pub fn full(&self, column: &[f32]) -> bool {
        self.known(column).iter().all(|&share| share >= LEAST)
    }
}

/// What the rule says about the files of today. Written by `cargo run --locked -p facts --example table`.
#[rustfmt::skip]
pub const FULL_YEARS: &[&str] = &[
    "move-1h",
    "move-4h",
    "move-1d",
    "move-3d",
    "move-7d",
    "move-28d",
    "move-1h-units",
    "unit-1h",
    "move-4h-units",
    "unit-4h",
    "move-1d-units",
    "unit-1d",
    "move-7d-units",
    "unit-7d",
    "move-56d-before-7d",
    "best-day-30d",
    "volatility-1d",
    "volatility-7d",
    "volatility-30d",
    "volatility-1d-units",
    "volatility-change-1d",
    "volatility-before-1h",
    "volatility-before-1h-units",
    "volatility-before-1d",
    "volatility-before-1d-units",
    "from-high-20d",
    "from-high-12w",
    "rest-1h",
    "rest-1h-units",
    "rest-4h",
    "rest-4h-units",
    "rest-1d",
    "rest-1d-units",
    "rest-7d",
    "rest-7d-units",
    "share-bitcoin",
    "share-ether",
    "share-own",
    "share-explained",
    "against-bitcoin-1d",
    "against-bitcoin-7d",
    "age-days",
    "volume-1h",
    "volume-4h",
    "volume-1d",
    "volume-7d",
    "volume-1h-place",
    "dollars-30d",
    "trade-count-1h",
    "trade-size-1h",
    "move-per-dollar-1d",
    "move-per-dollar-7d",
    "futures-demand-1h",
    "futures-demand-4h",
    "futures-demand-1d",
    "futures-demand-3d",
    "futures-demand-7d",
    "futures-demand-1h-place",
    "futures-demand-4h-place",
    "futures-demand-1d-place",
    "spot-demand-1h",
    "spot-demand-4h",
    "spot-demand-1d",
    "spot-demand-3d",
    "spot-demand-7d",
    "spot-demand-1h-place",
    "spot-demand-4h-place",
    "spot-demand-1d-place",
    "demand-gap-1h",
    "demand-gap-4h",
    "demand-gap-1d",
    "spot-demand-1d-change-1d",
    "spot-share-1d",
    "futures-ahead-1h",
    "futures-ahead-1h-units",
    "premium",
    "premium-7d",
    "premium-units",
    "premium-change-1h",
    "premium-change-4h",
    "premium-change-1d",
    "funding",
    "funding-7d",
    "funding-change",
    "funding-units",
    "funding-hours",
    "funding-hours-usual",
    "funding-age",
    "crowded-longs",
    "one-sided-7d",
    "week-move-per-dollar",
    "from-weekly-high-12w",
    "one-sided-1h",
    "one-sided-3h",
    "trade-size-3h",
    "volume-3h-before-1h",
    "one-sided-3h-before-1h",
    "round-price",
    "range-1h",
    "same-hour-bought-7d",
    "coins-bought-1h",
    "bitcoin-move-1h",
    "bitcoin-move-4h",
    "bitcoin-move-1d",
    "bitcoin-move-7d",
    "bitcoin-move-1h-units",
    "bitcoin-move-4h-units",
    "bitcoin-move-1d-units",
    "bitcoin-move-7d-units",
    "bitcoin-from-high-20d",
    "bitcoin-volatility-1d",
    "ether-move-1h",
    "ether-move-4h",
    "ether-move-1d",
    "ether-move-7d",
    "ether-move-1h-units",
    "ether-move-4h-units",
    "ether-move-1d-units",
    "ether-move-7d-units",
    "ether-from-high-20d",
    "ether-volatility-1d",
    "bitcoin-volume-1h",
    "bitcoin-volume-1d",
    "bitcoin-volume-1h-place",
    "ether-spot-demand-1d",
    "ether-crowded-longs",
    "ether-bitcoin-4h",
    "ether-bitcoin-1d",
    "ether-bitcoin-7d",
    "coins-rising-4h",
    "coins-spread-4h",
    "coins-rising-1d",
    "coins-spread-1d",
    "coins-rising-7d",
    "coins-spread-7d",
    "coins-spread-1d-week",
    "coins-spread-1d-month",
    "coins-move-4h",
    "coins-move-1d",
    "bitcoin-ahead-1d",
    "moves-down-together",
    "rests-down-together",
    "volatility-1d-place-90d",
    "volatility-1d-change-3d",
    "volume-1d-place-90d",
    "volume-1d-change-3d",
    "move-per-dollar-1d-place-90d",
    "move-per-dollar-1d-change-3d",
    "price-place-90d",
    "price-change-3d",
    "bitcoin-price-place-90d",
    "bitcoin-price-change-3d",
    "coins-rising-1d-place-90d",
    "coins-rising-1d-change-3d",
    "coins-spread-1d-place-90d",
    "coins-spread-1d-change-3d",
    "hour-of-day",
    "hour-sine",
    "hour-cosine",
    "weekday",
    "london-price-hour",
];
