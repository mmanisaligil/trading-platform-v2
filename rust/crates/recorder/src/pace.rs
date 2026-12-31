//! Every length of time and every limit in one place. Tests use shorter ones.

use std::time::Duration;

use crate::{format::Feed, time::SECOND};

const GB: u64 = 1_000_000_000;

#[derive(Clone, Copy, Debug)]
pub struct Pace {
    /// How many connections share the contracts of the book.
    pub groups: u8,
    // Milliseconds.
    /// A block is written at least this often. A kill loses at most this much.
    pub flush: i64,
    pub show: i64,
    pub clocks: i64,
    /// A pause in Binance's own times, longer than this, is a gap even while the connection stands.
    pub hole: i64,
    /// Nothing at all happened in the program: the PC slept.
    pub stalled: i64,
    /// One contract without a snapshot, while others have some.
    pub quiet: i64,
    /// No liquidation in the whole market. On an ordinary morning there is one a second.
    pub doubt: i64,
    pub depth_every: i64,
    pub anew_at_most: i64,
    /// A group whose messages arrive this much later than the quickest ones changes to half-second snapshots, a quarter of the traffic.
    pub late: i64,
    /// After so long it tries the full stream again, after twice as long the next time, and so on.
    pub thrifty: i64,
    pub thrifty_most: i64,
    /// Bytes of rows that wait in memory at most.
    pub largest_block: usize,

    /// A connection without any message for so long is dead. Both have several a second, or one a second at least.
    pub dead: Duration,
    /// Binance ends every connection after 24 hours. A new one takes over long before.
    pub renew: Duration,
    /// Both connections run side by side for so long.
    pub overlap: Duration,
    /// The pause before the next try, doubled each time.
    pub first_pause: Duration,
    pub longest_pause: Duration,
    /// After so long a connection counts as good, and the pauses begin again with the first.
    pub steady: Duration,
    pub iex_every: Duration,
    /// When Alpaca asks for fewer requests. The panel and the stock trial use the same keys.
    pub iex_pause: Duration,
    pub free_every: Duration,
    /// The list is chosen anew this long after midnight UTC.
    pub list_after: i64,
    pub list_again: Duration,

    pub thin_after: u64,
    pub keep_free: u64,
}

impl Default for Pace {
    fn default() -> Pace {
        Pace {
            groups: 7,
            flush: 10 * SECOND,
            show: 5 * SECOND,
            clocks: 600 * SECOND,
            hole: 5 * SECOND,
            stalled: 15 * SECOND,
            quiet: 60 * SECOND,
            doubt: 600 * SECOND,
            depth_every: SECOND / 2,
            anew_at_most: 60 * SECOND,
            late: 5 * SECOND,
            thrifty: 900 * SECOND,
            thrifty_most: 4 * 3600 * SECOND,
            largest_block: 8_000_000,
            dead: Duration::from_secs(10),
            renew: Duration::from_secs(12 * 3600),
            overlap: Duration::from_secs(10),
            first_pause: Duration::from_millis(250),
            longest_pause: Duration::from_secs(60),
            steady: Duration::from_secs(60),
            iex_every: Duration::from_secs(10),
            iex_pause: Duration::from_secs(300),
            free_every: Duration::from_secs(600),
            list_after: 300 * SECOND,
            list_again: Duration::from_secs(300),
            thin_after: 5 * GB / 2,
            keep_free: 50 * GB,
        }
    }
}

fn ms(time: Duration) -> i64 {
    i64::try_from(time.as_millis()).expect("a short time")
}

impl Pace {
    /// The longest pause between two messages that isn't a gap.
    pub fn hole(&self, feed: Feed) -> i64 {
        match feed {
            Feed::Iex => ms(self.iex_every) * 7 / 2,
            _ => self.hole,
        }
    }

    /// After so long without a readable message the feed counts as dark, whatever the connection says.
    pub fn unreadable(&self, feed: Feed) -> i64 {
        match feed {
            Feed::Iex => self.hole(feed),
            _ => ms(self.dead) * 3 / 2,
        }
    }

    /// The goodbye when the disk gets too full.
    pub fn too_full(&self, free: Option<u64>) -> Option<String> {
        let free = free.filter(|&free| free < self.keep_free)?;
        Some(format!(
            "only {:.1} GB are free on the disk, and {} GB have to stay free",
            free as f64 / GB as f64,
            self.keep_free / GB
        ))
    }
}
