//! Stretches of time: `(from, to)` in milliseconds.

pub type Span = (i64, i64);

/// Sorted, and joined where they touch or overlap.
pub fn merged(mut spans: Vec<Span>) -> Vec<Span> {
    spans.retain(|(from, to)| from < to);
    spans.sort_unstable();
    let mut joined: Vec<Span> = Vec::new();
    for (from, to) in spans {
        match joined.last_mut() {
            Some(last) if from <= last.1 => last.1 = last.1.max(to),
            _ => joined.push((from, to)),
        }
    }
    joined
}

/// What of `whole` lies in none of `taken`, which are merged.
pub fn without(whole: Span, taken: &[Span]) -> Vec<Span> {
    let (mut left, mut from) = (Vec::new(), whole.0);
    for &(a, b) in taken {
        if a > from && from < whole.1 {
            left.push((from, a.min(whole.1)));
        }
        from = from.max(b);
    }
    if from < whole.1 {
        left.push((from, whole.1));
    }
    left
}

pub fn length(spans: &[Span]) -> i64 {
    spans.iter().map(|(from, to)| to - from).sum()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn joins_and_cuts() {
        let spans = merged(vec![(5, 7), (1, 2), (2, 3), (9, 9), (6, 8)]);
        assert_eq!(spans, [(1, 3), (5, 8)]);
        assert_eq!(length(&spans), 5);
        assert_eq!(without((0, 10), &spans), [(0, 1), (3, 5), (8, 10)]);
        assert_eq!(without((2, 6), &spans), [(3, 5)]);
        assert_eq!(without((5, 8), &spans), []);
        assert_eq!(without((3, 4), &spans), [(3, 4)]);
        assert_eq!(without((0, 1), &[]), [(0, 1)]);
    }
}
