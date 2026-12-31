//! Windows over a list of hours. Entry `m` of a **bar list** is the hour that begins at m; entry `m` of a **moment list** is
//! what was known at m, made of bars before m. NAN means not known, and a window needs nine tenths of its values.

/// Hours in 30, 60 and 90 days.
pub const MONTH: usize = 720;
pub const TWO_MONTHS: usize = 1440;
pub const QUARTER: usize = 2160;

/// Are `known` of `wanted` values enough?
fn enough(known: u32, wanted: usize) -> bool {
    known as usize * 10 >= wanted * 9 && known > 0
}

/// Running totals, so that a sum over any window is one subtraction.
pub struct Totals {
    count: Vec<u32>,
    sum: Vec<f64>,
    squares: Vec<f64>,
}

impl Totals {
    pub fn of(list: &[f32]) -> Self {
        let mut totals = Self {
            count: vec![0; list.len() + 1],
            sum: vec![0.0; list.len() + 1],
            squares: vec![0.0; list.len() + 1],
        };
        for (i, &x) in list.iter().enumerate() {
            let (known, x) = if x.is_nan() { (0, 0.0) } else { (1, f64::from(x)) };
            totals.count[i + 1] = totals.count[i] + known;
            totals.sum[i + 1] = totals.sum[i] + x;
            totals.squares[i + 1] = totals.squares[i] + x * x;
        }
        totals
    }

    /// Entries a to b - 1. None when they reach back before the list or too few are known.
    fn window(&self, a: Option<usize>, b: usize) -> Option<(f64, f64, f64)> {
        let a = a?;
        let count = self.count[b] - self.count[a];
        enough(count, b - a).then(|| {
            (
                f64::from(count),
                self.sum[b] - self.sum[a],
                self.squares[b] - self.squares[a],
            )
        })
    }

    /// Average of `width` entries that end before entry `end`.
    pub fn mean(&self, end: usize, width: usize) -> Option<f64> {
        let (n, sum, _) = self.window(end.checked_sub(width), end)?;
        Some(sum / n)
    }

    /// Root of the average square, without taking the average off.
    pub fn size(&self, end: usize, width: usize) -> Option<f64> {
        let (n, _, squares) = self.window(end.checked_sub(width), end)?;
        Some((squares / n).max(0.0).sqrt())
    }

    /// Standard deviation. None when the values are all but the same: nothing can be measured in units of that.
    pub fn scatter(&self, end: usize, width: usize) -> Option<f64> {
        let (n, sum, squares) = self.window(end.checked_sub(width), end)?;
        let (mean, square) = (sum / n, squares / n);
        let variance = square - mean * mean;
        (n > 1.0 && variance > 1e-9 * square).then(|| (variance * n / (n - 1.0)).sqrt())
    }
}

/// `f` for every moment; None becomes NAN.
pub fn moments(n: usize, f: impl FnMut(usize) -> Option<f64>) -> Vec<f32> {
    (0..n).map(f).map(|x| x.map_or(f32::NAN, |x| x as f32)).collect()
}

/// Standard deviation of the 720 values that were known `span` hours before each moment: the month before, without the
/// span that is measured. `span` 0 takes the month up to and including the moment itself.
pub fn unit(list: &[f32], span: usize) -> Vec<f32> {
    let totals = Totals::of(list);
    moments(list.len(), |m| totals.scatter((m + 1).checked_sub(span)?, MONTH))
}

/// Each value divided by its [`unit`].
pub fn in_units(list: &[f32], span: usize) -> Vec<f32> {
    let unit = unit(list, span);
    list.iter().zip(unit).map(|(x, unit)| x / unit).collect()
}

/// Beyond so many units a level says nothing more: funding that hardly moves would otherwise count hundreds of them.
pub const MOST: f64 = 5.0;

/// The same for a level that isn't near zero by itself, such as the premium: the average of the same 720 values is taken off first,
/// and the result is cut at ±[`MOST`].
pub fn level_in_units(list: &[f32], span: usize) -> Vec<f32> {
    let totals = Totals::of(list);
    moments(list.len(), |m| {
        let end = (m + 1).checked_sub(span)?;
        let above = f64::from(list[m]) - totals.mean(end, MONTH)?;
        Some((above / totals.scatter(end, MONTH)?).clamp(-MOST, MOST))
    })
}

/// The share of the `width` values before the measured span that were lower; ties count half.
pub fn place(list: &[f32], span: usize, width: usize) -> Vec<f32> {
    let one = |m: usize| {
        let x = list[m];
        let end = (m + 1).checked_sub(span)?;
        let before = &list[end.checked_sub(width)?..end];
        if x.is_nan() {
            return None;
        }
        // No branches: every comparison with NAN is false.
        let (mut lower, mut same, mut known) = (0_u32, 0_u32, 0_u32);
        for &y in before {
            lower += u32::from(y < x);
            same += u32::from(y == x);
            known += u32::from(!y.is_nan());
        }
        enough(known, width).then(|| (f64::from(lower) + 0.5 * f64::from(same)) / f64::from(known))
    };
    moments(list.len(), one)
}

/// What a value was `hours` earlier.
pub fn earlier(list: &[f32], hours: usize) -> Vec<f32> {
    let at = |m: usize| m.checked_sub(hours).map_or(f32::NAN, |m| list[m]);
    (0..list.len()).map(at).collect()
}

pub fn minus(a: &[f32], b: &[f32]) -> Vec<f32> {
    a.iter().zip(b).map(|(a, b)| a - b).collect()
}
