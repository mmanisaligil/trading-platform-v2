//! Which earlier moves an event is compared with, on lists written by hand.

use lab_core::day::HOUR;
use map_crypto::equals::{Candidate, Kind, Limit, Near, choose};

fn plain(t: i64, size: f32) -> Candidate {
    Candidate {
        t: t * HOUR,
        key: 0,
        pool: 0,
        rising: false,
        kind: Kind::Plain,
        at: [size, 0.0, 0.0],
        over: Some((t + 4) * HOUR),
    }
}

fn event(t: i64, size: f32) -> Candidate {
    Candidate {
        kind: Kind::Event,
        ..plain(t, size)
    }
}

/// The comparisons of the last move, by their hour.
fn chosen(all: &[Candidate], limit: Limit) -> Option<Vec<i64>> {
    let (choices, _) = choose(all, |_| true, limit);
    let last = choices.iter().find(|c| c.event == all.len() - 1)?;
    Some(last.equals.iter().map(|&i| all[i].t / HOUR).collect())
}

#[test]
fn the_five_nearest_are_taken_and_the_earlier_one_when_two_are_as_near() {
    let sizes = [9.0, 3.5, 3.0, 2.5, 5.0, 3.1, 2.9, 8.0];
    let mut all: Vec<Candidate> = (1..).zip(sizes).map(|(t, size)| plain(t, size)).collect();
    all.push(event(100, 3.0));
    // 3.0, then 3.1 and 2.9, then 3.5 before 2.5, which is as near.
    let mut five = chosen(&all, Limit::NONE).expect("five");
    assert_eq!((five[0], &five[3..]), (3, &[2, 4][..]));
    five[1..3].sort_unstable();
    assert_eq!(five[1..3], [6, 7]);
}

#[test]
fn all_three_numbers_count() {
    let mut all: Vec<Candidate> = (1..=7).map(|t| plain(t, 3.0)).collect();
    all[1].at[1] = 4.0;
    all[4].at[2] = -4.0;
    all.push(event(100, 3.0));
    assert_eq!(chosen(&all, Limit::NONE), Some(vec![1, 3, 4, 6, 7]));
}

#[test]
fn a_move_whose_outcome_is_not_over_or_that_is_another_kind_is_no_comparison() {
    let five: Vec<Candidate> = (1..=5).map(|t| plain(t, 9.0)).collect();
    let wrong: [fn(&mut Candidate); 7] = [
        // Over at the very moment of the decision: not before it.
        |c| c.over = Some(100 * HOUR),
        |c| c.over = None,
        |c| c.kind = Kind::Event,
        |c| c.kind = Kind::Unknown,
        |c| c.rising = true,
        |c| c.pool = 1,
        |c| c.at[1] = f32::NAN,
    ];
    for (i, wrong) in wrong.iter().enumerate() {
        let mut all = five.clone();
        all.push(plain(50, 3.0));
        all.push(event(100, 3.0));
        assert!(chosen(&all, Limit::NONE).expect("five").contains(&50));
        wrong(&mut all[5]);
        assert_eq!(chosen(&all, Limit::NONE), Some(vec![1, 2, 3, 4, 5]), "{i}");
        // Without it there are four and the wrong one: too few.
        all.remove(0);
        assert_eq!(chosen(&all, Limit::NONE), None, "{i}");
    }
}

#[test]
fn the_limit_counts_moments_and_age_and_says_so() {
    let mut all: Vec<Candidate> = (1..=5)
        .map(|t| plain(t, 3.0))
        .chain((6..=10).map(|t| plain(t, 9.0)))
        .collect();
    // Two coins at one moment are one use.
    all.extend([
        event(100, 3.0),
        Candidate {
            key: 1,
            ..event(100, 3.0)
        },
        event(110, 3.0),
        event(120, 3.0),
    ]);
    let limit = Limit {
        moments: 2,
        age: i64::MAX,
        ..Limit::NONE
    };
    let (choices, tally) = choose(&all, |_| true, limit);
    let limited: Vec<bool> = choices.iter().map(|c| c.limited).collect();
    assert_eq!(limited, [false, false, false, true]);
    assert_eq!(choices[3].equals, [5, 6, 7, 8, 9]);
    assert_eq!(
        (tally.events, tally.kept, tally.limited, tally.used, tally.most),
        (4, 4, 1, 10, 2)
    );
    let young = Limit {
        moments: 9,
        age: 114 * HOUR,
        ..Limit::NONE
    };
    assert_eq!(chosen(&all, young), Some(vec![6, 7, 8, 9, 10]));
    let (choices, tally) = choose(
        &all,
        |_| true,
        Limit {
            age: 105 * HOUR,
            ..young
        },
    );
    assert_eq!((choices.len(), tally.too_few_by_limit, tally.too_few), (3, 1, 0));
}

#[test]
fn only_scored_events_use_up_a_comparison() {
    let mut all: Vec<Candidate> = (1..=5).map(|t| plain(t, 3.0)).collect();
    all.extend([event(100, 3.0), event(200, 3.0)]);
    let once = Limit {
        moments: 1,
        age: i64::MAX,
        ..Limit::NONE
    };
    let (choices, tally) = choose(&all, |t| t >= 200 * HOUR, once);
    assert_eq!((choices.len(), tally.events), (1, 1));
}

#[test]
fn a_move_that_is_too_far_away_is_no_comparison() {
    let near = Limit {
        near: Near {
            size: (0.5, 0.25),
            volatility: 1.0,
            bitcoin: 1.0,
        },
        ..Limit::NONE
    };
    // A quarter of the size is more than half a unit here: 3 to 5 are near enough for 4.
    let edge = [
        (3.0, 0.0, 0.0),
        (5.0, 0.0, 0.0),
        (4.0, 1.0, 0.0),
        (4.0, 0.0, -1.0),
        (4.0, 0.0, 0.0),
    ];
    let all = |change: (usize, [f32; 3])| -> Vec<Candidate> {
        let mut all: Vec<Candidate> = (1..)
            .zip(edge)
            .map(|(t, (a, b, c))| Candidate {
                at: [a, b, c],
                ..plain(t, a)
            })
            .collect();
        all[change.0].at = change.1;
        all.push(event(100, 4.0));
        all
    };
    assert!(chosen(&all((4, [4.0, 0.0, 0.0])), near).is_some());
    for far in [[2.9, 0.0, 0.0], [5.1, 0.0, 0.0], [4.0, 1.1, 0.0], [4.0, 0.0, 1.1]] {
        let all = all((4, far));
        assert_eq!(chosen(&all, near), None, "{far:?}");
        assert_eq!(choose(&all, |_| true, near).1.too_far, 1);
        assert!(chosen(&all, Limit::NONE).is_some());
    }
}
