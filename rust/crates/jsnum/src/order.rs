use std::cmp::Ordering;

/// The comparison `(a, b) => a - b`, for `sort_by`. Leave NaN out before sorting, as the JavaScript does.
/// Always use the stable `sort_by`: JavaScript keeps equal values in their order.
pub fn ascending(a: &f64, b: &f64) -> Ordering {
    a.partial_cmp(b).unwrap_or(Ordering::Equal)
}

/// `ranks` of `lab/stocks/model.js`: from -0.5 to 0.5. Equal values share the middle of their places, and
/// a missing value becomes 0, the middle.
pub fn ranks(values: &[f64]) -> Vec<f32> {
    let mut order: Vec<usize> = (0..values.len()).filter(|&i| values[i].is_finite()).collect();
    order.sort_by(|&a, &b| ascending(&values[a], &values[b]));
    let mut out = vec![0.0; values.len()];
    let mut from = 0;
    while from < order.len() {
        let mut to = from;
        while to + 1 < order.len() && values[order[to + 1]] == values[order[from]] {
            to += 1;
        }
        if order.len() > 1 {
            let rank = (from + to) as f64 / 2.0 / (order.len() - 1) as f64 - 0.5;
            for &i in &order[from..=to] {
                out[i] = rank as f32;
            }
        }
        from = to + 1;
    }
    out
}

/// `values.slice(from, to)`: a negative place counts from the end, and a place outside the list is allowed.
pub fn slice<T>(values: &[T], from: isize, to: isize) -> &[T] {
    let place = |i: isize| match usize::try_from(i) {
        Ok(i) => i.min(values.len()),
        Err(_) => values.len().saturating_sub(i.unsigned_abs()),
    };
    let from = place(from);
    &values[from..place(to).max(from)]
}
