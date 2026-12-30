//! What was known when, after `lab/core/clock.js`.
//!
//! Every value is stored with the moment it became known, and a view at a moment holds only what was known by
//! then. That can't stop a rule from reading the finished list on purpose, so [`crate::run::leak_check`]
//! changes the future and looks whether an earlier decision changes with it.

use std::collections::HashMap;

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

    /// When the first row after `cut` becomes known.
    pub fn next(&self, cut: i64) -> Option<i64> {
        self.rows
            .get(self.rows.partition_point(|r| r.known() <= cut))
            .map(Row::known)
    }

    /// The same past with another future.
    pub fn with_future(&self, future: &mut Future) -> Self {
        let from = self.rows.partition_point(|r| r.known() <= future.cut);
        let mut rows = self.rows[..from].to_vec();
        for r in &self.rows[from..] {
            match future.change {
                Change::Values => rows.push(r.scaled(&mut || future.factor())),
                Change::Removed => {
                    if !future.removes(r.known()) {
                        rows.push(r.clone());
                    }
                }
                Change::Moved => rows.push(r.moved(DAY)),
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
    /// Every number is multiplied by its own random factor.
    Values,
    /// The first day after the cut is missing in every series, and so is about one later day in ten, as if markets had
    /// closed without notice. This finds a rule that knows a calendar too early, as T27's did.
    Removed,
    /// Everything after the cut comes a day later.
    Moved,
}

/// One other future, shared by all series of a world: a day that is missing is missing everywhere. The random numbers
/// come in the order of the JavaScript, so both labs see the same other futures.
pub struct Future<'a> {
    pub cut: i64,
    pub change: Change,
    pub rand: &'a mut Seeded,
    /// The day on which the first value after the cut becomes known.
    first: Option<i64>,
    removed: HashMap<i64, bool>,
}

impl<'a> Future<'a> {
    pub fn of(world: &impl World, cut: i64, change: Change, rand: &'a mut Seeded) -> Self {
        Self {
            cut,
            change,
            rand,
            first: world.next(cut).map(|t| t.div_euclid(DAY)),
            removed: HashMap::new(),
        }
    }

    /// Between a half and one and a half.
    pub fn factor(&mut self) -> f64 {
        0.5 + self.rand.draw()
    }

    /// Is the day of this later moment missing?
    pub fn removes(&mut self, t: i64) -> bool {
        let day = t.div_euclid(DAY);
        let rand = &mut *self.rand;
        let first = self.first == Some(day);
        *self.removed.entry(day).or_insert_with(|| first || rand.draw() < 0.1)
    }
}

/// The market data of one theory.
pub trait World: Sized + Sync {
    /// Does the JavaScript lab change the dates of this world too? If not, the changes that only Rust makes draw from random
    /// numbers of their own, so that the changed values stay the same as there.
    const DATES_IN_JAVASCRIPT: bool = true;

    /// When the first value after `cut` becomes known, in whichever series that is.
    fn next(&self, cut: i64) -> Option<i64>;

    /// The same past with another future: everything known after its cut may be different.
    fn with_future(&self, future: &mut Future) -> Self;
}
