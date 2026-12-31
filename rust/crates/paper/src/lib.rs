//! The base of a paper book: a forward test whose rules, start and program are fixed before its first trade.
//!
//! Nothing here knows what a book trades. That comes from outside through [`Rules`].
//!
//! A book is a folder:
//!
//! - `PROTOCOL.md`: written by hand before the start. Its `json book` block says what is run.
//! - `ledger.jsonl`: written by this program only, and only ever added to.
//! - `program/`: a copy of the program that opened the book. Run the book from it, and later work on the sources
//!   can't disturb it.

mod book;
mod ledger;
mod page;
mod time;
mod trade;

pub use book::{Book, Drift, Program, Ran, end, open, read, run};
pub use page::{Block, Page};
pub use trade::{Close, Earned, Fill, Funding, Payment, Trade, earned};

/// Where the trades come from: a theory of the lab, the old engine, or anything else.
pub trait Rules {
    /// Every trade decided from `start` on, with what has become of it up to `now`. Milliseconds since 1970.
    ///
    /// This is computed again from the start in every run. The book compares it with what it logged, so use prices
    /// as they were traded: a price that is adjusted later for splits or dividends looks like changed data. Return
    /// an error if anything is missing. Then nothing is logged.
    fn trades(&self, start: i64, now: i64) -> Result<Seen, String>;
}

pub struct Seen {
    /// Everything up to this moment is known, and no trade decided up to it is missing.
    pub through: i64,
    pub trades: Vec<Trade>,
}
