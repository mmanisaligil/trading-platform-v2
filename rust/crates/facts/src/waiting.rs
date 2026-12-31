//! Facts that the questions ask for and that need data which isn't on disk yet. This is their place: when a reader exists, its rows
//! go into `inputs::RawCoin` with the moment they were known, the fact goes into `columns`, and its line leaves this list.
//! `tests/leaks.rs` then checks it like every other column.

/// Name, what it will be, the reader it waits for (docs/MAP-DESIGN.md, "Data folders").
pub const WAITING: &[(&str, &str, &str)] = &[
    (
        "open-interest-change-1h, -4h, -1d",
        "Change of the number of open contracts, never of dollars. 5-minute rows count from their own stamp plus five minutes at the earliest",
        "data/map/open-interest",
    ),
    (
        "open-interest-place-90d, -change-3d",
        "The same measurement as a place among 90 days, and its change",
        "data/map/open-interest",
    ),
    (
        "long-short-units",
        "Accounts long against accounts short, in units",
        "data/map/open-interest",
    ),
    (
        "crowded-longs, ether-crowded-longs",
        "Average of funding, premium and long/short ratio, each in units. Until then: crowded-longs-without-ratio",
        "data/map/open-interest",
    ),
    (
        "coinbase-gap-1h, -4h, -1d",
        "Coinbase's price against Binance's spot price for Bitcoin and Ether, and its change",
        "data/map/coinbase-1m",
    ),
    (
        "depth-below, depth-above, -change-1h",
        "Dollars within 1% on both sides at the last minute before the hour, and their change over an hour",
        "data/map/depth",
    ),
    (
        "depth-refill-10m",
        "Share of the depth lost in the hour's largest minute that was back ten minutes later, both over before the hour",
        "data/map/depth",
    ),
    (
        "forced-sales-1h",
        "Reported liquidations of longs in the last hour, on the free first days of a month",
        "data/map/first-days",
    ),
    (
        "dealers-position",
        "Position of the option dealers, estimated from Deribit's trades (G03)",
        "nobody downloads it yet",
    ),
];
