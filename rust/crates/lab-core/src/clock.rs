//! What was known when, after `lab/core/clock.js`.
//!
//! Every value is stored with the moment it became known, and a view at a moment holds only what was known by
//! then. That can't stop a rule from reading the finished list on purpose, so [`crate::run::leak_check`]
//! changes the future and looks whether an earlier decision changes with it.

use jsnum::Seeded;

use crate::{day::DAY, sealed::Market};

/// One value with its times.
pub trait Row: Clone + Send + Sync {
    /// When it became known. A price bar: at its close. A yield: the next morning.
    fn known(&self) -> i64;
    /// The moment it belongs to. Differs from `known` for figures that are published later.
    fn about(&self) -> i64 {
        self.known()
    }
    /// The same row with every number multiplied by its own factor.
    fn scaled(&self, factor: &mut dyn FnMut() -> f64) -> Self;
    /// The same row this many milliseconds later.
    fn moved(&self, by: i64) -> Self;
}

/// Rows in the order in which they became known.
#[derive(Clone, Debug)]
pub struct Series<R> {
    rows: Vec<R>,
    sealed_from: i64,
}

impl<R: Row> Series<R> {
    /// Rows known at the same moment keep the given order. A row from the sealed period is a fault of the
    /// reader and stops the program. One that only becomes known then stays, but no view can show it.
    pub fn new(market: Market, mut rows: Vec<R>) -> Self {
        let sealed_from = market.sealed_from();
        assert!(
            rows.iter().all(|r| r.about() < sealed_from),
            "a row from the sealed period"
        );
        rows.sort_by_key(Row::known);
        Self { rows, sealed_from }
    }

    /// Everything known at `now`, oldest first.
    pub fn at(&self, now: i64) -> &[R] {
        assert!(now < self.sealed_from, "asked for a moment inside the sealed period");
        &self.rows[..self.rows.partition_point(|r| r.known() <= now)]
    }

    /// The last `n` rows known at `now`; none when there were fewer.
    pub fn tail(&self, now: i64, n: usize) -> Option<&[R]> {
        let known = self.at(now);
        Some(&known[known.len().checked_sub(n)?..])
    }

    /// The finished list, for what a bet returned. A decision that reads it looks ahead.
    pub fn finished(&self) -> &[R] {
        &self.rows
    }

    /// The same past with another future.
    pub fn with_future(&self, cut: i64, change: Change, rand: &mut Seeded) -> Self {
        let from = self.rows.partition_point(|r| r.known() <= cut);
        let mut rows = self.rows[..from].to_vec();
        for r in &self.rows[from..] {
            match change {
                Change::Values => rows.push(r.scaled(&mut || factor(rand))),
                Change::Dates if removed(rand) => {}
                Change::Dates => rows.push(r.moved(DAY)),
            }
        }
        rows.retain(|r| r.about() < self.sealed_from);
        Self {
            rows,
            sealed_from: self.sealed_from,
        }
    }
}

/// What is different in the other future.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Change {
    /// Every number is multiplied by its own random factor. The JavaScript lab of `0b1165a` checks only this.
    Values,
    /// A third of the later dates is gone and the rest come later. This finds a rule that knows a calendar
    /// too early, as T27's did.
    Dates,
}

/// Between a half and one and a half.
pub fn factor(rand: &mut Seeded) -> f64 {
    0.5 + rand.draw()
}

/// Whether a later date disappears: one in three.
pub fn removed(rand: &mut Seeded) -> bool {
    rand.draw() < 1.0 / 3.0
}

/// The market data of one theory.
pub trait World: Sized + Sync {
    /// The same past with another future: everything known after `cut` may be different.
    fn with_future(&self, cut: i64, change: Change, rand: &mut Seeded) -> Self;
}
