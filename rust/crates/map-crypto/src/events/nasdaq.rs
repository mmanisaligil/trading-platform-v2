//! E06: does what Bitcoin, Nasdaq (QQQ) and the dollar (UUP) leave of Ether's hour come back in the next one?
//!
//! - **Full hours inside the regular US session,** measured hour and next hour both. The session is taken from QQQ's own bars, which trade
//!   in every minute of it; when it ends is known long before.
//! - **The shares** come from least squares with an intercept over such hours of the 60 days before the decision, the measured one
//!   included, as everywhere in the map. They stay for the next hour.
//! - **Every hour is a decision.** The position is the rest in units with its sign turned, cut at ±1, as every position of the map: a
//!   rest of nearly nothing is hardly a bet. One unit is the standard deviation of the rests of the 30 days before.
//! - **An old price isn't a price.** UUP has no trade in a quarter of the minutes; a price more than five minutes old leaves the hour out.
//! - Ether and Bitcoin come from hourly bars: at full hours these hold the same prices as minutes.

use std::collections::{BTreeMap, HashMap};

use costs::{Account, Order, Venue};
use lab_core::day::{DAY, HOUR};
use map_core::Point;
use store::map::{FundBar, Hours};

use super::{
    Counts, Judged,
    market::{BITCOIN, ETHER, Eye, SHUT, Seen, Source, bars, held},
    round_trip,
};

const FRESH: i64 = 5 * 60_000;
/// At least so many hours for the shares and for one unit: about nine tenths of the regular hours in 60 and 30 days.
const LEAST: usize = 200;
const LEAST_UNIT: usize = 100;

/// Ether, Bitcoin, Nasdaq, dollar.
type Four<T> = [T; 4];

/// A full hour that has just ended inside the session.
#[derive(Clone, Copy, Debug)]
pub struct Hour {
    pub t: i64,
    /// Logarithmic moves of the hour, bp.
    moves: Four<Seen>,
    /// What a holder earned in the next hour, bp. None for the last hour of a session.
    next: Option<Four<Seen>>,
}

/// The regular minutes of a fund.
struct Fund(Vec<FundBar>);

impl Fund {
    /// The last price at `t`, at most five minutes old.
    fn last(&self, t: i64) -> Option<f64> {
        let ended = self.0.partition_point(|b| b.known <= t);
        let bar = self.0[..ended].last()?;
        (bar.known > t - FRESH).then_some(bar.close)
    }

    /// The first price from `t` on, at most five minutes later.
    fn first(&self, t: i64) -> Option<f64> {
        let bar = self.0.get(self.0.partition_point(|b| b.t < t))?;
        (bar.t < t + FRESH).then_some(bar.open)
    }
}

pub fn hours(source: &dyn Source, ahead: usize) -> Result<Vec<Hour>, String> {
    let regular = |ticker: &str| -> Result<Fund, String> {
        let mut bars = source.fund(ticker)?;
        bars.retain(|b| b.hours == Hours::Regular);
        Ok(Fund(bars))
    };
    let funds = [regular("QQQ")?, regular("UUP")?];
    let mut sessions: BTreeMap<i64, (i64, i64)> = BTreeMap::new();
    for b in &funds[0].0 {
        let day = sessions.entry(b.t.div_euclid(DAY)).or_insert((b.t, b.known));
        day.1 = b.known;
    }
    let coins = [source.hours(ETHER)?, source.hours(BITCOIN)?];
    let closes = coins.each_ref().map(|rows| -> HashMap<i64, f64> {
        let traded = rows.iter().filter(|b| b.trades > 0.0);
        traded.map(|b| ((i64::from(b.hour) + 1) * HOUR, b.c.into())).collect()
    });
    let coins = coins.map(|rows| bars(&rows, 0..i64::MAX, SHUT));
    let log = |a: f64, b: f64| (b / a).ln() * 1e4;
    let mut all = Vec::new();
    for (open, close) in sessions.into_values() {
        let first = (open + HOUR - 1).div_euclid(HOUR) * HOUR + HOUR;
        for t in (first..=close).step_by(HOUR as usize) {
            let coin = |k: usize| Some(log(*closes[k].get(&(t - HOUR))?, *closes[k].get(&t)?));
            let fund = |k: usize| Some(log(funds[k].last(t - HOUR)?, funds[k].last(t)?));
            let number = |x: Option<f64>| Seen {
                known: t,
                x: x.map_or(f32::NAN, |x| x as f32),
            };
            let next = || -> Option<Four<Seen>> {
                let coin = |k: usize| Some(held(&coins[k], t, HOUR)?.1);
                let fund = |k: usize| {
                    let ret = (funds[k].last(t + HOUR)? / funds[k].first(t)? - 1.0) * 1e4;
                    Some(Seen {
                        known: t + HOUR,
                        x: ret as f32,
                    })
                };
                Some([coin(0)?, coin(1)?, fund(0)?, fund(1)?])
            };
            all.push(Hour {
                t,
                moves: [number(coin(0)), number(coin(1)), number(fund(0)), number(fund(1))],
                next: (t + HOUR <= close).then(next).flatten(),
            });
        }
    }
    if ahead > 0 {
        for i in 0..all.len() {
            all[i].moves = all[(i + ahead).min(all.len() - 1)].moves;
        }
    }
    Ok(all)
}

/// Intercept and three shares by least squares. None when the leaders moved as one.
fn shares(rows: &[(i64, Four<f64>)]) -> Option<Four<f64>> {
    let n = rows.len() as f64;
    let mean: Four<f64> = std::array::from_fn(|k| rows.iter().map(|r| r.1[k]).sum::<f64>() / n);
    let with = |i: usize, j: usize| {
        rows.iter()
            .map(|r| (r.1[i] - mean[i]) * (r.1[j] - mean[j]))
            .sum::<f64>()
            / n
    };
    // The three leaders among themselves, and in the last column with Ether.
    let mut m: [[f64; 4]; 3] =
        std::array::from_fn(|i| std::array::from_fn(|j| if j < 3 { with(i + 1, j + 1) } else { with(i + 1, 0) }));
    let own: [f64; 3] = std::array::from_fn(|i| m[i][i]);
    for i in 0..3 {
        if m[i][i] <= 1e-6 * own[i] {
            return None;
        }
        for k in 0..3 {
            if k != i {
                let factor = m[k][i] / m[i][i];
                let line = m[i];
                m[k].iter_mut().zip(line).for_each(|(x, y)| *x -= factor * y);
            }
        }
    }
    let share: [f64; 3] = std::array::from_fn(|i| m[i][3] / m[i][i]);
    let own = mean[0] - (0..3).map(|i| share[i] * mean[i + 1]).sum::<f64>();
    Some([own, share[0], share[1], share[2]])
}

/// What the intercept and the shares leave of the first.
fn rest(of: Four<f64>, by: Four<f64>) -> f64 {
    of[0] - by[0] - by[1] * of[1] - by[2] * of[2] - by[3] * of[3]
}

pub(super) fn judged(all: &[Hour], eye: Eye, scored: impl Fn(i64) -> bool, counts: &mut Counts) -> Vec<Judged> {
    let four = |of: &Four<Seen>, field: u64| -> Option<Four<f64>> {
        let mut x = [0.0; 4];
        for (k, x) in x.iter_mut().enumerate() {
            *x = eye.read(0, field + k as u64, of[k])?;
        }
        Some(x)
    };
    let mut known: Vec<(i64, Four<f64>)> = Vec::new();
    let mut rests: Vec<(i64, f64)> = Vec::new();
    let mut found = Vec::new();
    for hour in all {
        let t = hour.t;
        counts.add(t, "full hours inside the session");
        let Some(moves) = four(&hour.moves, 0) else {
            counts.add(t, "left out: an old price in the measured hour");
            continue;
        };
        known.push((t, moves));
        let window = &known[known.partition_point(|k| k.0 <= t - 60 * DAY)..];
        let Some(by) = (window.len() >= LEAST).then(|| shares(window)).flatten() else {
            counts.add(t, "left out: too few hours for the shares");
            continue;
        };
        let now = rest(moves, by);
        let month = &rests[rests.partition_point(|r| r.0 <= t - 30 * DAY)..];
        let n = month.len() as f64;
        let mean = month.iter().map(|r| r.1).sum::<f64>() / n;
        let unit = (month.iter().map(|r| (r.1 - mean).powi(2)).sum::<f64>() / (n - 1.0)).sqrt();
        let enough = month.len() >= LEAST_UNIT && unit > 0.0;
        rests.push((t, now));
        if !enough {
            counts.add(t, "left out: too few hours for one unit");
            continue;
        }
        if !scored(t) {
            continue;
        }
        counts.add(t, "scored hours with a position");
        let Some((next, end)) = hour.next.and_then(|n| {
            let end = n.iter().map(|s| s.known).max()?;
            Some((four(&n, 100)?, end))
        }) else {
            counts.add(t, "left out: the session's last hour, or an old price in the next one");
            continue;
        };
        counts.add(t, "judged");
        let position = -(now / unit).clamp(-1.0, 1.0);
        let nasdaq = Account::OURS.round_trip(Venue::BinanceStocks, "QQQUSDT", None, t, Order::Market, Order::Market);
        let cost = round_trip(ETHER, f64::NAN, t)
            + by[1].abs() * round_trip(BITCOIN, f64::NAN, t)
            + by[2].abs() * nasdaq.total();
        found.push(Judged {
            point: Point {
                t,
                end,
                key: 0,
                // Without the intercept, as in E01 to E05.
                better: position * (rest(next, by) + by[0]),
            },
            decided: vec![position, by[1], by[2]],
            own: position * (next[0] - by[1] * next[1] - by[2] * next[2]),
            cost: position.abs() * cost,
        });
    }
    found
}
