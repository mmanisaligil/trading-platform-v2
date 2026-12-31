//! Random entries to hold a rule against, after `matchedEntries` in `tools/harness/equity.js` and `nullTest` in
//! `tools/equity-p2.js`: the same ticker, side, time of day and stop distance (in average ranges) on another session, at most 60
//! sessions away. All trades of one real day move to the same random session where they can.

use std::collections::BTreeMap;

use rayon::prelude::*;
use stocks_live::{
    days::Day,
    sizing::Side,
    strategies::{Signal, min_stop_pct},
};

use crate::{
    trade::{SLIPPAGE, sign},
    world::Days,
};

pub const SPAN: usize = 60;
const SESSIONS: usize = 2 * SPAN + 1;

/// What is averaged over trades. Each measure is one number per trade.
pub const MEASURES: usize = 4;
pub type Measures = [f64; MEASURES];

/// A real trade, and the same trade on every other session near it.
#[derive(Clone)]
pub struct Matched {
    pub session: usize,
    pub real: Measures,
    /// By distance to the real session, from 60 before to 60 after. Not a number where the trade couldn't be placed.
    others: Vec<Measures>,
    placed: Vec<u16>,
}

/// The trade to repeat elsewhere: its slot and side, and its stop distance in average ranges.
pub struct Shape {
    pub slot: usize,
    pub side: Side,
    pub ranges: f64,
}

impl Matched {
    /// `outcome` is what the trade would have given on another day.
    pub fn new(
        session: usize,
        real: Measures,
        shape: &Shape,
        days: &Days,
        outcome: impl Fn(&Day, &Signal) -> Option<Measures>,
    ) -> Self {
        let mut others = vec![[f64::NAN; MEASURES]; SESSIONS];
        let mut placed = Vec::new();
        for (at, other) in others.iter_mut().enumerate() {
            let Some(there) = (session + at).checked_sub(SPAN).filter(|t| *t != session) else {
                continue;
            };
            let Some(day) = days.get(there).and_then(Option::as_ref) else {
                continue;
            };
            let Some(close) = day.c.get(shape.slot).copied().filter(|c| *c > 0.0) else {
                continue;
            };
            let risk = shape.ranges * day.atr;
            // The stop may not be too close for the registered costs. "Too wide" is measured in ranges, so it holds already.
            if risk / close < min_stop_pct(SLIPPAGE) {
                continue;
            }
            let signal = Signal {
                slot: shape.slot,
                dir: shape.side,
                close,
                stop: close - sign(shape.side) * risk,
                rel_vol: f64::NAN,
                vetoes: Vec::new(),
            };
            if let Some(found) = outcome(day, &signal) {
                *other = found;
                placed.push(at as u16);
            }
        }
        Self {
            session,
            real,
            others,
            placed,
        }
    }

    pub fn alternatives(&self) -> usize {
        self.placed.len()
    }

    /// The average over every session where the trade could have been placed.
    pub fn usual(&self) -> Measures {
        let mut sum = [0.0; MEASURES];
        for &at in &self.placed {
            for (s, x) in sum.iter_mut().zip(self.others[at as usize]) {
                *s += x;
            }
        }
        sum.map(|s| s / self.placed.len() as f64)
    }
}

/// `seeded` in `tools/lib/significance.js`. Its middle shift copies the sign, as `>>` does in JavaScript.
struct Xorshift(u32);

impl Xorshift {
    fn below(&mut self, count: usize) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= (self.0.cast_signed() >> 17).cast_unsigned();
        self.0 ^= self.0 << 5;
        (f64::from(self.0) / 4_294_967_296.0 * count as f64) as usize
    }
}

/// The real averages against those of many random repeats.
#[derive(Clone, Copy, Debug)]
pub struct Against {
    pub real: f64,
    pub random: f64,
    /// One standard deviation of the random averages.
    pub scatter: f64,
    /// Share of random repeats at least as good as the real trades.
    pub p: f64,
}

/// One list of averages per repeat, `streams` times `each` of them. One stream with the seed of the registered test repeats that test.
pub fn repeats(trades: &[Matched], seed: u32, streams: u32, each: usize) -> Vec<Measures> {
    // Days in the order of their first trade, as in JavaScript, because they share one stream of random numbers.
    let mut place: BTreeMap<usize, usize> = BTreeMap::new();
    let mut days: Vec<Vec<&Matched>> = Vec::new();
    for trade in trades {
        let at = *place.entry(trade.session).or_insert(days.len());
        if at == days.len() {
            days.push(Vec::new());
        }
        days[at].push(trade);
    }
    let stream = |k: u32| {
        let mut random = Xorshift(seed.wrapping_add(k.wrapping_mul(0x9e37_79b9)).max(1));
        let one = |_| {
            let (mut sum, mut n) = ([0.0; MEASURES], 0.0);
            for day in &days {
                let mut at = SPAN;
                while at == SPAN {
                    at = random.below(SESSIONS);
                }
                for trade in day {
                    if trade.placed.is_empty() {
                        continue;
                    }
                    let mut found = &trade.others[at];
                    if found[0].is_nan() {
                        found = &trade.others[trade.placed[random.below(trade.placed.len())] as usize];
                    }
                    for (s, x) in sum.iter_mut().zip(found) {
                        *s += x;
                    }
                    n += 1.0;
                }
            }
            sum.map(|s| s / n)
        };
        (0..each).map(one).collect::<Vec<_>>()
    };
    (0..streams).into_par_iter().flat_map_iter(stream).collect()
}

/// The first `MEASURES` averages, one by one.
pub fn against(trades: &[Matched], repeats: &[Measures]) -> [Against; MEASURES] {
    std::array::from_fn(|m| {
        let real = trades.iter().map(|t| t.real[m]).sum::<f64>() / trades.len() as f64;
        let as_good = repeats.iter().filter(|r| r[m] >= real).count();
        let n = repeats.len() as f64;
        let random = repeats.iter().map(|r| r[m]).sum::<f64>() / n;
        let squares = repeats.iter().map(|r| (r[m] - random).powi(2)).sum::<f64>();
        Against {
            real,
            random,
            scatter: (squares / (n - 1.0)).sqrt(),
            p: (1 + as_good) as f64 / (repeats.len() + 1) as f64,
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        made_up,
        trade::{NOTHING, resolve},
    };
    use stocks_live::days::build_days;

    /// 140 sessions of six bars that rise by one from bar to bar, and one session that rises by three.
    fn days(special: usize) -> Days {
        let sessions = made_up::sessions(140, 6);
        let mut rows = Vec::new();
        for (i, session) in sessions.iter().enumerate() {
            let step = if i == special { 3.0 } else { 1.0 };
            for slot in 0..6 {
                let p = 100.0 + step * slot as f64;
                rows.push([(session.open + slot * 300_000) as f64, p, p, p, p, 100.0]);
            }
        }
        build_days(&rows, &sessions)
    }

    fn matched(session: usize) -> Matched {
        let days = days(session);
        let shape = Shape {
            slot: 1,
            side: Side::Long,
            ranges: 0.9,
        };
        Matched::new(session, [0.09, 0.09, 0.0, 0.0], &shape, &days, |day, signal| {
            resolve(day, signal, NOTHING).map(|t| [t.ret, t.held, 0.0, 0.0])
        })
    }

    #[test]
    fn a_trade_is_repeated_on_the_sessions_around_it_but_not_on_its_own() {
        let trade = matched(75);
        assert_eq!(trade.alternatives(), 120);
        assert!(trade.others[SPAN][0].is_nan());
        // In at 102 and out at 105, on every other day.
        assert!((trade.usual()[1] - 3.0 / 102.0).abs() < 1e-12);
        // The first 15 sessions have no history, and there is nothing after the last one.
        assert_eq!(matched(20).alternatives(), 5 + 60);
        assert_eq!(matched(139).alternatives(), 60);
    }

    #[test]
    fn a_real_trade_better_than_every_repeat_has_the_smallest_p() {
        let trades = [matched(75)];
        let drawn = repeats(&trades, 1, 2, 50);
        assert_eq!(drawn.len(), 100);
        let result = against(&trades, &drawn);
        assert!((result[1].p - 1.0 / 101.0).abs() < 1e-12);
        assert!((result[1].random - 3.0 / 102.0).abs() < 1e-12);
        assert_eq!(result[2].p, 1.0, "a draw counts against the rule");
    }
}
