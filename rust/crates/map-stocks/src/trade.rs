//! One trade of E1, E2 or E3 inside its session, after `tools/harness/equity.js`, with that simulator's conventions: entry at the
//! open of the next bar, the stop first when a bar touches both, half out at the first target and the stop then at the entry, the
//! rest out at the second target or at the open of the last bar.
//!
//! Its known small faults stay (docs/research/2026-12-29/stocks-failure-analysis.md, part 6), so that the trades are the published ones.

use stocks_live::{
    days::Day,
    sizing::Side,
    strategies::{SLOT_MS, Signal, targets},
};
use us_session::ny_to_utc_ms;

/// Slippage that the registered rules assume, as a share of the price. It is part of the rules: a stop that is too close for these
/// costs is no trade. So it stays when the result is counted without costs.
pub const SLIPPAGE: f64 = 0.0003;

/// What a trade pays, as shares of the price.
#[derive(Clone, Copy, Debug)]
pub struct Paid {
    /// At the market: entry, stop and the forced exit.
    pub market: f64,
    /// At a target.
    pub resting: f64,
    /// Open across 16:00 UTC.
    pub funding: f64,
}

pub const NOTHING: Paid = Paid {
    market: 0.0,
    resting: 0.0,
    funding: 0.0,
};
/// The costs of the registered test: 0.05% plus slippage, 0.02% and 0.01%.
pub const REGISTERED: Paid = Paid {
    market: 0.0005 + SLIPPAGE,
    resting: 0.0002,
    funding: 0.0001,
};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Why {
    Stop,
    BreakEven,
    SecondTarget,
    Close,
    CloseAfterFirstTarget,
}

#[derive(Clone, Copy, Debug)]
pub struct Trade {
    /// Return on the position, after what was paid.
    pub ret: f64,
    /// The planned risk as a share of the price.
    pub risk: f64,
    /// Return without stop and targets: in at the same price, out at the open of the last bar. Never with costs.
    pub held: f64,
    pub why: Why,
    pub entry: usize,
    pub exit: usize,
}

impl Trade {
    /// The return in planned risks.
    pub fn r(&self) -> f64 {
        self.ret / self.risk
    }
}

pub fn sign(side: Side) -> f64 {
    if side.is_long() { 1.0 } else { -1.0 }
}

/// None when there is no bar to enter at.
pub fn resolve(day: &Day, signal: &Signal, paid: Paid) -> Option<Trade> {
    let (first, last) = (signal.slot + 1, day.n - 1);
    if first >= last || !day.o[first].is_finite() {
        return None;
    }
    let long = signal.dir.is_long();
    let s = sign(signal.dir);
    let plan = targets(signal);
    let entry = day.o[first];
    let (mut stop, mut left, mut ret) = (signal.stop, 1.0, -paid.market);
    let mut close = |price: f64, part: f64, fee: f64, left: &mut f64| {
        ret += part * (s * (price / entry - 1.0) - fee * price / entry);
        *left -= part;
    };
    let mut why = None;
    let mut exit = last;
    for i in first..last {
        if !day.c[i].is_finite() {
            continue;
        }
        let (worst, best) = if long {
            (day.l[i], day.h[i])
        } else {
            (day.h[i], day.l[i])
        };
        if s * (worst - stop) <= 0.0 {
            let price = if s * (day.o[i] - stop) < 0.0 { day.o[i] } else { stop };
            close(price, left, paid.market, &mut left);
            why = Some(if stop == entry { Why::BreakEven } else { Why::Stop });
            exit = i;
            break;
        }
        if left == 1.0 && s * (best - plan.tp1) >= 0.0 {
            close(plan.tp1, 0.5, paid.resting, &mut left);
            stop = entry;
        }
        if left < 1.0 && s * (best - plan.tp2) >= 0.0 {
            close(plan.tp2, left, paid.resting, &mut left);
            why = Some(Why::SecondTarget);
            exit = i;
            break;
        }
    }
    let end = Some(day.o[last])
        .filter(|p| p.is_finite())
        .or_else(|| day.c[..last].iter().rev().copied().find(|p| p.is_finite()))?;
    let why = why.unwrap_or_else(|| {
        close(end, left, paid.market, &mut left);
        if stop == entry {
            Why::CloseAfterFirstTarget
        } else {
            Why::Close
        }
    });
    let at = |slot: usize| day.open + slot as i64 * SLOT_MS as i64;
    let settle = utc(&day.date, 16);
    if at(first) < settle && at(exit) >= settle {
        ret -= paid.funding;
    }
    Some(Trade {
        ret,
        risk: plan.risk / signal.close,
        held: s * (end / entry - 1.0),
        why,
        entry: first,
        exit,
    })
}

/// A full hour UTC on a date. Noon in New York is 16:00 or 17:00 UTC, so the offset is taken off again.
fn utc(date: &str, hour: i64) -> i64 {
    let noon = ny_to_utc_ms(date, "12:00");
    noon - noon.rem_euclid(86_400_000) + hour * 3_600_000
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::made_up::{day, signal};

    #[test]
    fn half_at_the_first_target_and_the_rest_at_the_second() {
        // Signal at 100 with the stop at 99: targets at 101 and 102.
        let day = day(&[
            [100.0, 100.0, 100.0, 100.0],
            [100.0, 101.0, 99.5, 100.5],
            [100.5, 102.5, 100.2, 102.0],
            [105.0, 105.0, 105.0, 105.0],
        ]);
        let trade = resolve(&day, &signal(0, Side::Long, 100.0, 99.0), NOTHING).unwrap();
        assert_eq!((trade.why, trade.entry, trade.exit), (Why::SecondTarget, 1, 2));
        assert!((trade.ret - 0.015).abs() < 1e-12 && (trade.r() - 1.5).abs() < 1e-9);
        assert!((trade.held - 0.05).abs() < 1e-12);
    }

    #[test]
    fn the_stop_comes_first_and_a_gap_past_it_fills_at_the_open() {
        let both = day(&[[100.0; 4], [100.0, 103.0, 98.0, 100.0], [100.0; 4], [100.0; 4]]);
        let trade = resolve(&both, &signal(0, Side::Long, 100.0, 99.0), NOTHING).unwrap();
        assert!((trade.ret + 0.01).abs() < 1e-12 && trade.why == Why::Stop);
        let gap = day(&[[100.0; 4], [100.0; 4], [103.0, 103.0, 103.0, 103.0], [100.0; 4]]);
        let trade = resolve(&gap, &signal(0, Side::Short, 100.0, 101.0), NOTHING).unwrap();
        assert!((trade.ret + 0.03).abs() < 1e-12 && trade.why == Why::Stop);
        assert_eq!(trade.held, 0.0);
    }

    #[test]
    fn after_the_first_target_the_stop_is_the_entry_and_missing_bars_are_passed_over() {
        let nan = [f64::NAN; 4];
        let day = day(&[
            [100.0; 4],
            [100.0, 101.0, 100.0, 101.0],
            nan,
            [101.0, 101.0, 99.0, 99.0],
            nan,
        ]);
        let trade = resolve(&day, &signal(0, Side::Long, 100.0, 99.0), NOTHING).unwrap();
        assert!((trade.ret - 0.005).abs() < 1e-12 && trade.why == Why::BreakEven);
        assert!(
            (trade.held + 0.01).abs() < 1e-12,
            "the last bar is missing, so the close before it counts"
        );
    }

    #[test]
    fn costs_are_what_the_registration_says() {
        // In at 09:35, out at the open of the last bar at 09:45 New York: 14:45 UTC, before funding.
        let day = day(&[[100.0; 4], [100.0; 4], [100.0; 4], [100.0; 4]]);
        let trade = resolve(&day, &signal(0, Side::Long, 100.0, 99.0), REGISTERED).unwrap();
        assert!((trade.ret + 0.0016).abs() < 1e-12);
        assert_eq!(utc("2024-01-02", 16), ny_to_utc_ms("2024-01-02", "11:00"));
        assert_eq!(utc("2024-07-02", 16), ny_to_utc_ms("2024-07-02", "12:00"));
    }

    #[test]
    fn no_trade_without_a_bar_to_enter_at() {
        let day = day(&[[100.0; 4], [f64::NAN; 4], [100.0; 4], [100.0; 4]]);
        assert!(resolve(&day, &signal(0, Side::Long, 100.0, 99.0), NOTHING).is_none());
        assert!(resolve(&day, &signal(2, Side::Long, 100.0, 99.0), NOTHING).is_none());
    }
}
