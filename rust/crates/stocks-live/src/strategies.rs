//! The rules of the three candidates E1, E2 and E3 (docs/STOCKS-P2-SPEC.md), after `src/stocks/strategies.js`.
//! Nothing here is a confirmed edge: see `verdicts.rs`.
//!
//! Only the main version of each candidate is here. The six variants of the backtest stay with the backtest.

use jsnum::{max, min};
use serde::Serialize;

use crate::{days::Day, sizing::Side};

pub const SLOT_MS: f64 = 300_000.0;
/// Sessions before the day that the average range and the usual volume come from.
pub const ATR_DAYS: usize = 14;
/// Share of a day's bars that must exist up to the signal.
pub const MIN_COVERAGE: f64 = 0.9;
pub const MAX_STOP_ATR: f64 = 1.0;
const TAKER: f64 = 0.0005;
/// The stop must be this many losing round trips away.
const COST_ROOM: f64 = 4.0;

/// The least distance to the stop, as a share of the price.
pub fn min_stop_pct(slippage: f64) -> f64 {
    COST_ROOM * 2.0 * (TAKER + slippage)
}

/// Running values at the end of each slot.
#[derive(Clone, Debug, Default)]
pub struct Stats {
    pub vwap: Vec<f64>,
    pub vol: Vec<f64>,
    pub missing: Vec<usize>,
}

impl Stats {
    pub(crate) fn of(h: &[f64], l: &[f64], c: &[f64], v: &[f64]) -> Stats {
        let mut stats = Stats::default();
        let (mut pv, mut vol, mut missing) = (0.0, 0.0, 0);
        for i in 0..c.len() {
            if c[i].is_finite() {
                pv += (h[i] + l[i] + c[i]) / 3.0 * v[i];
                vol += v[i];
            } else {
                missing += 1;
            }
            stats.vwap.push(if vol > 0.0 { pv / vol } else { f64::NAN });
            stats.vol.push(vol);
            stats.missing.push(missing);
        }
        stats
    }
}

/// The extreme of the bars that exist, from `from` (which may lie before the day) to `to`.
fn extreme(a: &[f64], from: isize, to: usize, pick: fn(f64, f64) -> f64) -> f64 {
    let from = usize::try_from(from).unwrap_or(0);
    let seen = (from..=to).filter_map(|i| a.get(i)).filter(|x| x.is_finite());
    seen.copied().reduce(pick).unwrap_or(f64::NAN)
}

/// Too few of the bars exist. The margin keeps exactly 90% on the right side.
pub fn too_thin(missing: usize, bars: usize) -> bool {
    missing as f64 > (1.0 - MIN_COVERAGE) * bars as f64 + 1e-9
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Signal {
    pub slot: usize,
    pub dir: Side,
    pub close: f64,
    pub stop: f64,
    pub rel_vol: f64,
    pub vetoes: Vec<&'static str>,
}

struct Found {
    slot: usize,
    dir: Side,
    stop: f64,
    min_rel_vol: f64,
    vol_slot: usize,
    extra: Option<&'static str>,
}

/// Adds the relative volume and every veto. None when the day's data can't support a signal.
fn finish(day: &Day, found: Found, slippage: f64) -> Option<Signal> {
    let Found {
        slot,
        dir,
        stop,
        min_rel_vol,
        vol_slot,
        extra,
    } = found;
    if too_thin(day.stats.missing[slot], slot + 1) {
        return None;
    }
    let close = day.c[slot];
    let usual = day.vol_mean.get(vol_slot).copied().unwrap_or(f64::NAN);
    let rel_vol = day.stats.vol[vol_slot] / usual;
    let risk = if dir.is_long() { close - stop } else { stop - close };
    if risk.is_nan() || risk <= 0.0 || !rel_vol.is_finite() {
        return None;
    }
    let mut vetoes: Vec<&str> = extra.into_iter().collect();
    if rel_vol < min_rel_vol {
        vetoes.push("volume");
    }
    if risk / close < min_stop_pct(slippage) {
        vetoes.push("too-tight");
    }
    if risk > MAX_STOP_ATR * day.atr {
        vetoes.push("too-wide");
    }
    Some(Signal {
        slot,
        dir,
        close,
        stop,
        rel_vol,
        vetoes,
    })
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub enum Code {
    E1,
    E2,
    E3,
}

/// A candidate with the numbers it was tested with.
#[derive(Clone, Copy, Debug)]
pub struct Trial {
    pub code: Code,
    pub label: &'static str,
    pub min_rel_vol: f64,
}

pub const TRIALS: [Trial; 3] = [
    Trial {
        code: Code::E1,
        label: "Opening-range breakout",
        min_rel_vol: 1.5,
    },
    Trial {
        code: Code::E2,
        label: "Relative-strength pullback",
        min_rel_vol: 1.0,
    },
    Trial {
        code: Code::E3,
        label: "Gap continuation",
        min_rel_vol: 1.5,
    },
];

// E1: the range is the first 15 minutes, and the breakout comes within two hours of the open.
const RANGE_SLOTS: usize = 3;
const E1_LAST_SLOT: usize = 23;
// E2
const LEAD_ATR: f64 = 0.5;
const E2_FIRST_SLOT: usize = 11;
const END_GAP_SLOTS: isize = 24;
const STOP_SLOTS: isize = 6;
const STOP_PAD_ATR: f64 = 0.05;
// E3
const GAP_ATR: f64 = 0.5;
const E3_SLOT: usize = 5;

impl Trial {
    /// The last slot whose close can still give this candidate a signal. Negative on a day too short for it.
    pub fn last_slot(&self, day: &Day) -> isize {
        match self.code {
            Code::E1 => E1_LAST_SLOT as isize,
            Code::E2 => day.n as isize - 1 - END_GAP_SLOTS,
            Code::E3 => E3_SLOT as isize,
        }
    }

    /// The day's signal. `market` is SPY's day.
    pub fn find(&self, day: &Day, slippage: f64, market: Option<&Day>) -> Option<Signal> {
        let found = match self.code {
            Code::E1 => self.opening_range(day),
            Code::E2 => self.strength_pullback(day, market?),
            Code::E3 => self.gap_continuation(day),
        }?;
        finish(day, found, slippage)
    }

    fn opening_range(&self, day: &Day) -> Option<Found> {
        if day.c.len() <= RANGE_SLOTS {
            return None;
        }
        let hi = extreme(&day.h, 0, RANGE_SLOTS - 1, max);
        let lo = extreme(&day.l, 0, RANGE_SLOTS - 1, min);
        if hi.is_nan() || lo.is_nan() || hi <= lo {
            return None;
        }
        (RANGE_SLOTS..day.c.len().min(E1_LAST_SLOT + 1)).find_map(|slot| {
            let (dir, stop) = if day.c[slot] > hi {
                (Side::Long, lo)
            } else if day.c[slot] < lo {
                (Side::Short, hi)
            } else {
                return None;
            };
            Some(Found {
                slot,
                dir,
                stop,
                min_rel_vol: self.min_rel_vol,
                vol_slot: RANGE_SLOTS - 1,
                extra: None,
            })
        })
    }

    fn strength_pullback(&self, day: &Day, market: &Day) -> Option<Found> {
        let first = |a: &[f64]| a.first().copied().filter(|x| x.is_finite());
        let (open, market_open) = (first(&day.o)?, first(&market.o)?);
        let need = LEAD_ATR * day.atr / day.prev_close;
        let end = usize::try_from(self.last_slot(day) + 1).unwrap_or(0).min(day.c.len());
        (E2_FIRST_SLOT..end).find_map(|slot| {
            let c = day.c[slot];
            let m = market.c.get(slot).copied().filter(|m| m.is_finite())?;
            if !c.is_finite() {
                return None;
            }
            let lead = c / open - m / market_open;
            let w = day.stats.vwap[slot];
            let long = lead >= need && day.l[slot] <= w && c > w && c > day.o[slot];
            let short = lead <= -need && day.h[slot] >= w && c < w && c < day.o[slot];
            if !long && !short {
                return None;
            }
            let from = slot as isize - STOP_SLOTS + 1;
            let pad = STOP_PAD_ATR * day.atr;
            let (dir, stop) = if long {
                (Side::Long, extreme(&day.l, from, slot, min) - pad)
            } else {
                (Side::Short, extreme(&day.h, from, slot, max) + pad)
            };
            Some(Found {
                slot,
                dir,
                stop,
                min_rel_vol: self.min_rel_vol,
                vol_slot: slot,
                extra: None,
            })
        })
    }

    fn gap_continuation(&self, day: &Day) -> Option<Found> {
        let slot = E3_SLOT;
        let open = day.o.first().copied().filter(|x| x.is_finite())?;
        let close = day.c.get(slot).copied().filter(|x| x.is_finite())?;
        let gap = open - day.prev_close;
        let enough = gap.abs() >= GAP_ATR * day.atr;
        let long = gap > 0.0;
        if !enough || (if long { close <= open } else { close >= open }) {
            return None;
        }
        let lo = extreme(&day.l, 0, slot, min);
        let hi = extreme(&day.h, 0, slot, max);
        let half = day.prev_close + gap / 2.0;
        let given_back = if long { lo < half } else { hi > half };
        Some(Found {
            slot,
            dir: if long { Side::Long } else { Side::Short },
            stop: if long { lo } else { hi },
            min_rel_vol: self.min_rel_vol,
            vol_slot: slot,
            extra: given_back.then_some("gap-given-back"),
        })
    }
}

/// First target at one risk, second at two, from the close of the signal's bar.
#[derive(Clone, Copy, Debug, Serialize)]
pub struct Targets {
    pub risk: f64,
    pub tp1: f64,
    pub tp2: f64,
}

pub fn targets(signal: &Signal) -> Targets {
    let s = signal.dir.sign();
    let risk = (signal.close - signal.stop).abs();
    Targets {
        risk,
        tp1: signal.close + s * risk,
        tp2: signal.close + 2.0 * s * risk,
    }
}
