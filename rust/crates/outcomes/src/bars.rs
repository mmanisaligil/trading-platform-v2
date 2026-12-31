use lab_core::day::DAY;

/// One bar with at least one trade. `t` is the moment it begins, in milliseconds since 1970 UTC.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Bar {
    pub t: i64,
    pub o: f64,
    pub h: f64,
    pub l: f64,
    pub c: f64,
}

/// The bars of one contract, in order. Bars without a trade are left out: nobody could have traded at their price.
#[derive(Clone, Debug)]
pub struct Bars {
    pub(crate) width: i64,
    pub(crate) until: i64,
    pub(crate) rows: Vec<Bar>,
}

impl Bars {
    /// `width` in milliseconds. `until` is the moment up to which the prices were read: what comes later isn't known, which
    /// is something else than a contract that stopped trading. Bars that end after it are dropped.
    ///
    /// Panics on bars out of order, off the grid or with impossible prices: those are a fault of the reader.
    pub fn new(width: i64, until: i64, mut rows: Vec<Bar>) -> Self {
        assert!(width > 0, "a bar has a length");
        rows.retain(|b| b.t + width <= until);
        assert!(rows.windows(2).all(|w| w[0].t < w[1].t), "bars out of order");
        for b in &rows {
            assert!(b.t.rem_euclid(width) == 0, "a bar off the grid: {b:?}");
            let inside = |x: f64| b.l <= x && x <= b.h;
            assert!(b.l > 0.0 && inside(b.o) && inside(b.c), "impossible prices: {b:?}");
        }
        Self { width, until, rows }
    }

    /// From rows as `store` gives them: time, open, high, low, close, dollars, trades, dollars bought at market.
    pub fn from_store(width: i64, until: i64, rows: &[[f64; 8]]) -> Self {
        let traded = rows.iter().filter(|r| r[6] > 0.0);
        let bars = traded.map(|&[t, o, h, l, c, ..]| Bar {
            t: t as i64,
            o,
            h,
            l,
            c,
        });
        Self::new(width, until, bars.collect())
    }

    pub fn width(&self) -> i64 {
        self.width
    }

    pub fn until(&self) -> i64 {
        self.until
    }

    pub fn rows(&self) -> &[Bar] {
        &self.rows
    }

    /// The last price known at `t`: the close of the last bar that had ended.
    pub fn known(&self, t: i64) -> Option<f64> {
        let ended = self.rows.partition_point(|b| b.t + self.width <= t);
        Some(self.rows[..ended].last()?.c)
    }

    /// The place of the first bar that begins at `t` or later.
    pub(crate) fn from(&self, t: i64) -> usize {
        self.rows.partition_point(|b| b.t < t)
    }

    /// The first price at `t` or later, and its moment. When there is none: did the contract stop trading, or do we just
    /// not know yet? After a quiet day it has stopped, and is worth its last price.
    pub(crate) fn exit(&self, t: i64) -> Exit {
        match self.rows.get(self.from(t)) {
            Some(b) => Exit::At(b.t, b.o),
            None => match self.rows.last() {
                Some(b) if t + DAY <= self.until => Exit::Stopped(b.t + self.width, b.c),
                _ => Exit::NotYet,
            },
        }
    }
}

pub(crate) enum Exit {
    At(i64, f64),
    /// Closed at the end of its last bar.
    Stopped(i64, f64),
    NotYet,
}
