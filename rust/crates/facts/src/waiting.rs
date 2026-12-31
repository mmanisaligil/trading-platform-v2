//! Facts that the questions ask for and that need data which isn't on disk yet. This is their place: when the data is there, its rows
//! go into `inputs::RawCoin` with the moment they were known, the fact goes into `columns`, and its line leaves this list.
//! `tests/leaks.rs` then checks it like every other column.

/// Name, what it will be, the reader it waits for (docs/MAP-DESIGN.md, "Data folders").
pub const WAITING: &[(&str, &str, &str)] = &[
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
