//! The numbers. Each one is for one order, in bp of the position.

use crate::{Group, Number, Order, Standing, Venue};

/// From this moment on (milliseconds since 1970 UTC), until a later row of the same venue and order.
#[derive(Clone, Copy, Debug)]
pub struct FeeRow {
    pub venue: Venue,
    pub order: Order,
    pub from: i64,
    pub fee: Number,
}

/// What a market order gives up on one side.
#[derive(Clone, Copy, Debug)]
pub struct SpreadRow {
    pub venue: Venue,
    pub group: Group,
    /// From how many dollars a day on. Only for [`Group::Busy`].
    pub least: f64,
    pub spread: Number,
}

const ALWAYS: i64 = i64::MIN;
/// 2026-12-30, 00:00 UTC.
const REPORTED_CHANGE: i64 = 1_798_588_800_000;

const REGULAR: &str = "Binance's fee table for regular users, USDT contracts: 0.05% market, 0.02% resting \
                       (docs/STOCKS-PLAN.md; docs/research/2026-12-31-lab/attack-T29-result-grok.md)";
const TRADFI: &str = "The regular contract fees, as the stock track charged them (docs/STOCKS-P2-SPEC.md, Costs)";
const NEWS: &str = "A news site on the change of 2026-12-30, \"until further notice\"; Binance's own notice wasn't found \
                    (docs/ROADMAP.md, section 2)";
const SPOT: &str = "Binance's standard spot commission, 0.10% (docs/research/2026-12-30-lab/round9-codex.md)";

const fn fee(venue: Venue, order: Order, from: i64, bp: f64, standing: Standing, source: &'static str) -> FeeRow {
    FeeRow {
        venue,
        order,
        from,
        fee: Number { bp, standing, source },
    }
}

/// In order of time for each venue and order.
///
/// Today's regular fee stands for every date before it, on purpose: the map asks what a trade would cost us, not what
/// somebody paid in 2020. The old crypto simulator charged 4 bp for market orders (`src/config/costs.js`); that was never
/// our fee and isn't used.
pub const FEES: &[FeeRow] = &[
    fee(
        Venue::BinanceFutures,
        Order::Market,
        ALWAYS,
        5.0,
        Standing::Published,
        REGULAR,
    ),
    fee(
        Venue::BinanceFutures,
        Order::Resting,
        ALWAYS,
        2.0,
        Standing::Published,
        REGULAR,
    ),
    fee(
        Venue::BinanceStocks,
        Order::Market,
        ALWAYS,
        5.0,
        Standing::Published,
        TRADFI,
    ),
    fee(
        Venue::BinanceStocks,
        Order::Resting,
        ALWAYS,
        2.0,
        Standing::Published,
        TRADFI,
    ),
    fee(
        Venue::BinanceStocks,
        Order::Market,
        REPORTED_CHANGE,
        4.0,
        Standing::Reported,
        NEWS,
    ),
    fee(
        Venue::BinanceStocks,
        Order::Resting,
        REPORTED_CHANGE,
        0.0,
        Standing::Reported,
        NEWS,
    ),
    fee(
        Venue::BinanceSpot,
        Order::Market,
        ALWAYS,
        10.0,
        Standing::Published,
        SPOT,
    ),
    fee(
        Venue::BinanceSpot,
        Order::Resting,
        ALWAYS,
        10.0,
        Standing::Published,
        SPOT,
    ),
];

const LARGE: &str = "About 0.5 bp there and back (docs/ROADMAP.md, section 2)";
const BUSY: &str = "8 bp a side with the fee, from $100 million a day on (lab/crypto/rollout.js, cross.js). Careful: quotes \
                    of 2026-12-31 gave 1 bp there and back (docs/research/2026-12-31-lab/round23-venues.md)";
const THIN: &str = "12 bp a side with the fee, below $100 million a day (lab/crypto/rollout.js, cross.js). Quotes of \
                    2026-12-31 gave 2 to 3 bp there and back (docs/research/2026-12-31-lab/round23-venues.md)";
const STOCK: &str =
    "3 bp a side, fixed before the first run; the middle ticker had 0.94 bp (docs/STOCKS-P2-FINDINGS.md)";
const SPOT_BUSY: &str = "12 bp a side with the fee, from $20 million a day on (lab/crypto/carry.js)";
const SPOT_THIN: &str = "15 bp a side with the fee, below $20 million a day (lab/crypto/carry.js)";

const fn spread(venue: Venue, group: Group, least: f64, bp: f64, source: &'static str) -> SpreadRow {
    SpreadRow {
        venue,
        group,
        least,
        spread: Number {
            bp,
            standing: Standing::Assumed,
            source,
        },
    }
}

pub const SPREADS: &[SpreadRow] = &[
    spread(Venue::BinanceFutures, Group::Large, 0.0, 0.25, LARGE),
    spread(Venue::BinanceFutures, Group::Busy, 1e8, 3.0, BUSY),
    spread(Venue::BinanceFutures, Group::Thin, 0.0, 7.0, THIN),
    spread(Venue::BinanceStocks, Group::Stock, 0.0, 3.0, STOCK),
    spread(Venue::BinanceSpot, Group::Large, 0.0, 2.0, SPOT_BUSY),
    spread(Venue::BinanceSpot, Group::Busy, 2e7, 2.0, SPOT_BUSY),
    spread(Venue::BinanceSpot, Group::Thin, 0.0, 5.0, SPOT_THIN),
];

/// Half of the quoted spread of the stock contracts that were wider than the 3 bp above. One session only.
pub const WIDE_STOCKS: &[(&str, f64)] = &[
    ("FLNC", 3.1),
    ("ALAB", 3.1),
    ("BNC", 3.4),
    ("IREN", 3.6),
    ("BMNR", 3.7),
    ("SMCI", 3.8),
    ("GME", 4.7),
    ("PENG", 5.2),
    ("CYPH", 7.2),
    ("HIMS", 7.8),
];
pub(crate) const MEASURED_STOCK: Number = Number {
    bp: 0.0,
    standing: Standing::Measured,
    source: "Half of the quoted spread, middle of the samples of one session (tools/equity-spread.js, results/equity-spread.log)",
};

pub(crate) const NOTHING: Number = Number {
    bp: 0.0,
    standing: Standing::Published,
    source: "A resting order is filled at its own price",
};
