//! Averages with an error that allows for trades of one day (or month) moving together.

use std::collections::BTreeMap;

/// An average over trades. `error` is one standard error, counted over groups of trades and not over trades.
#[derive(Clone, Copy, Debug)]
pub struct Mean {
    pub groups: usize,
    pub mean: f64,
    pub error: f64,
}

/// The average of values that come with the group they belong to. Not a number without values, the error not below two groups.
pub fn mean(values: impl IntoIterator<Item = (i64, f64)>) -> Mean {
    let values: Vec<(i64, f64)> = values.into_iter().collect();
    let n = values.len() as f64;
    let mean = values.iter().map(|v| v.1).sum::<f64>() / n;
    let mut sums: BTreeMap<i64, f64> = BTreeMap::new();
    for (group, x) in &values {
        *sums.entry(*group).or_default() += (x - mean) / n;
    }
    Mean {
        groups: sums.len(),
        mean,
        error: spread(sums.values()),
    }
}

/// How much higher the first average is than the second, when both contain trades of the same days.
pub fn difference(a: &[(i64, f64)], b: &[(i64, f64)]) -> Mean {
    let average = |x: &[(i64, f64)]| x.iter().map(|v| v.1).sum::<f64>() / x.len() as f64;
    let (ma, mb) = (average(a), average(b));
    let mut sums: BTreeMap<i64, f64> = BTreeMap::new();
    for (group, x) in a {
        *sums.entry(*group).or_default() += (x - ma) / a.len() as f64;
    }
    for (group, x) in b {
        *sums.entry(*group).or_default() -= (x - mb) / b.len() as f64;
    }
    Mean {
        groups: sums.len(),
        mean: ma - mb,
        error: spread(sums.values()),
    }
}

/// Every group's pull on the average, squared and added up.
fn spread<'a>(pulls: impl ExactSizeIterator<Item = &'a f64>) -> f64 {
    let groups = pulls.len() as f64;
    (pulls.map(|x| x * x).sum::<f64>() * groups / (groups - 1.0)).sqrt()
}

/// The value below which `share` of the values lie. The list gets sorted.
pub fn quantile(values: &mut [f64], share: f64) -> f64 {
    values.sort_by(f64::total_cmp);
    match values.len() {
        0 => f64::NAN,
        n => values[((n - 1) as f64 * share).round() as usize],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn single_trades_have_the_textbook_error() {
        let m = mean([(1, 1.0), (2, 2.0), (3, 3.0), (4, 6.0)]);
        // Standard deviation 2.1602, over the root of 4.
        assert_eq!((m.groups, m.mean), (4, 3.0));
        assert!((m.error - 1.080_123_449_734_643_5).abs() < 1e-12);
    }

    #[test]
    fn copies_of_a_trade_on_one_day_add_no_certainty() {
        let once = [(1, 1.0), (2, 2.0), (3, 6.0)];
        let thrice: Vec<(i64, f64)> = once.iter().flat_map(|v| [*v; 3]).collect();
        let (a, b) = (mean(once), mean(thrice));
        assert!((a.error - b.error).abs() < 1e-12 && a.groups == b.groups);
    }

    #[test]
    fn what_both_sides_share_cancels() {
        let a = [(1, 5.0), (2, -5.0), (3, 1.0)];
        let b = a.map(|(day, x)| (day, x - 2.0));
        let d = difference(&a, &b);
        assert!((d.mean - 2.0).abs() < 1e-12 && d.error < 1e-12);
        let other = b.map(|(day, x)| (day + 10, x));
        assert!(difference(&a, &other).error > 1.0);
    }

    #[test]
    fn a_quantile_is_a_value_of_the_list() {
        assert_eq!(quantile(&mut [3.0, 1.0, 2.0], 0.5), 2.0);
        assert_eq!(quantile(&mut [3.0, 1.0, 2.0], 1.0), 3.0);
        assert!(quantile(&mut [], 0.5).is_nan());
    }
}
