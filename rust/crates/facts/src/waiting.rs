//! Facts that the questions ask for and that need data nobody has yet. This is their place: when the data is there, its rows go into
//! `inputs::RawCoin` with the moment they were known, the fact goes into `columns`, and its line leaves this list.
//! `tests/leaks.rs` then checks it like every other column.

/// Name, what it will be, what it waits for.
pub const WAITING: &[(&str, &str, &str)] = &[(
    "dealers-position",
    "Position of the option dealers, estimated from Deribit's trades (G03)",
    "Deribit's free archive has no trades from before 2024",
)];
