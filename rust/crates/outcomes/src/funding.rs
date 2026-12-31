//! Which funding payments fall into a holding.

use lab_core::day::HOUR;

/// What the holder paid, as a share of the position: positive means paid, negative means received. `settlements` are
/// moments and rates as the exchange stamps them, in order.
///
/// A settlement belongs to its full hour, although it is stamped a few milliseconds late. It counts when the position was
/// entered before that hour and left at that hour or later. The old code compared the raw stamps, and a stamp two
/// milliseconds after the exit made the payment vanish.
pub fn paid(settlements: &[(i64, f64)], long: bool, entry: i64, exit: i64) -> f64 {
    let hour = |t: i64| (t + HOUR / 2).div_euclid(HOUR) * HOUR;
    let sum: f64 = settlements
        .iter()
        .filter(|(t, _)| entry < hour(*t) && hour(*t) <= exit)
        .map(|(_, rate)| rate)
        .sum();
    if long { sum } else { -sum }
}
