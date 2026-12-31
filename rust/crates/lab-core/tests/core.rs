//! The core checks of `test/lab-core.test.js`: pure noise and planted signal. The other two are in `leaks.rs` (change the
//! future) and `known.rs` (known results).

use jsnum::Seeded;
use lab_core::{
    account::{Order, Rules, funding_paid, run_account},
    clock::{Row, Series},
    day::Day,
    judge::{Bet, How, Judge, Terms, against, by_date, mean_test, merge_overlaps, verdict},
    sealed::Market,
};

/// Returns with calm and wild stretches and some very wild days.
fn noise(rand: &mut Seeded, n: usize, scale: f64) -> Vec<f64> {
    let mut vol = 1.0;
    let mut day = || {
        let z = (-2.0 * jsnum::log(1.0 - rand.draw())).sqrt() * (std::f64::consts::TAU * rand.draw()).cos();
        vol = 0.94 * vol + 0.06 * z * z;
        scale * z * (0.3 + 0.7 * vol).sqrt() * if rand.draw() < 0.02 { 4.0 } else { 1.0 }
    };
    (0..n).map(|_| day()).collect()
}

fn bet(t: i64, side: f64, ret: f64, cost: f64) -> Bet {
    Bet {
        t,
        key: "X".into(),
        side,
        ret,
        cost,
        start: t,
        end: t,
        skill: None,
    }
}

// ── the clock ──

#[derive(Clone, Copy, Debug, PartialEq)]
struct Price {
    known: i64,
    c: f64,
}

impl Row for Price {
    fn known(&self) -> i64 {
        self.known
    }
    fn scaled(&self, factor: &mut dyn FnMut() -> f64) -> Self {
        Self {
            c: self.c * factor(),
            ..*self
        }
    }
    fn moved(&self, by: i64) -> Self {
        Self {
            known: self.known + by,
            ..*self
        }
    }
}

#[test]
fn a_view_holds_what_was_known() {
    let row = |known, c| Price { known, c };
    let s = Series::new(Market::Stocks, vec![row(5, 2.0), row(1, 1.0), row(9, 9.0)]);
    assert_eq!(s.at(4), [row(1, 1.0)]);
    assert_eq!(s.at(5).last(), Some(&row(5, 2.0)));
    assert!(s.at(0).is_empty());
    assert_eq!(s.tail(5, 2).unwrap().len(), 2);
    assert!(s.tail(5, 3).is_none());
}

#[test]
fn the_sealed_period_stops_the_program() {
    let seal = Market::Stocks.sealed_from();
    let row = |known| Price { known, c: 1.0 };
    let s = Series::new(Market::Stocks, vec![row(seal - 1)]);
    assert_eq!(s.at(seal - 1).len(), 1);
    std::panic::catch_unwind(|| s.at(seal).len()).unwrap_err();
    std::panic::catch_unwind(|| Series::new(Market::Stocks, vec![row(seal)])).unwrap_err();
    Series::new(Market::Crypto, vec![row(seal)]);
}

// ── pure noise ──

#[test]
fn noise_passes_one_look_in_twenty_and_never_all_three() {
    let mut rand = Seeded::new(11);
    const THEORIES: usize = 400;
    let (mut first, mut all) = (0, 0);
    for k in 0..THEORIES {
        let r = noise(&mut rand, 700, 0.01);
        let look = 1 + k % 20;
        let side = |i: usize| if jsnum::sum(&r[i - look..i]) < 0.0 { -1.0 } else { 1.0 };
        let bets: Vec<Bet> = (look..r.len() - 1).map(|i| bet(i as i64, side(i), r[i], 0.0)).collect();
        let (find, confirm) = bets.split_at(400 - look);
        let v = verdict(
            find,
            Some(confirm),
            &Terms {
                resamples: 400,
                most: 25_600,
                ..Terms::new(20, 1, 10, false, Judge::Today)
            },
        );
        first += usize::from(v.find.pass);
        all += usize::from(v.pass);
    }
    let rate = first as f64 / THEORIES as f64;
    assert!(
        (0.02..0.085).contains(&rate),
        "false alarms in the first period: {rate}"
    );
    assert!(all <= 2, "{all} theories made of noise cleared everything");
}

#[test]
fn few_dates_raise_no_more_false_alarms() {
    let mut rand = Seeded::new(21);
    let how = How {
        resamples: 800,
        ..How::default()
    };
    let hits = (0..600)
        .filter(|_| mean_test(&noise(&mut rand, 60, 0.01), &how).p <= 0.05)
        .count();
    assert!((12..48).contains(&hits), "{hits} of 600");
}

// ── planted signal ──

#[test]
fn a_planted_signal_is_found_at_its_size() {
    let mut rand = Seeded::new(31);
    let r = noise(&mut rand, 3000, 0.01);
    let mut plant = |(t, r): (i64, f64)| {
        let side = if rand.draw() < 0.5 { -1.0 } else { 1.0 };
        bet(t, side, r + side * 0.003, 0.001)
    };
    let bets: Vec<Bet> = (0..).zip(r).map(&mut plant).collect();
    let v = verdict(
        &bets[..1800],
        Some(&bets[1800..]),
        &Terms::new(10, 2, 5, false, Judge::Today),
    );
    assert!(v.pass);
    let pooled = v.pooled.unwrap();
    assert!(
        (pooled.gross.mean - 0.003).abs() < 2.5 * pooled.gross.se,
        "{:?}",
        pooled.gross
    );
    assert!((pooled.gross.mean - pooled.net.mean - 0.001).abs() < 1e-12);
}

// ── the judge and the account in small ──

#[test]
fn names_on_one_date_count_once_and_a_loser_never_passes() {
    let rows = by_date(&[
        bet(1, 1.0, 0.02, 0.001),
        bet(1, -1.0, 0.04, 0.001),
        bet(2, 0.0, 1.0, 0.0),
    ]);
    assert_eq!(rows.len(), 1);
    assert!((rows[0].gross + 0.01).abs() < 1e-12 && (rows[0].net + 0.011).abs() < 1e-12);
    std::panic::catch_unwind(|| by_date(&[bet(1, f64::NAN, 0.0, 0.0)])).unwrap_err();
    let losers: Vec<Bet> = (0..200)
        .map(|t| bet(t, 1.0, -0.01 + (t % 3) as f64 * 0.001, 0.0))
        .collect();
    assert!(
        !verdict(&losers, None, &Terms::new(1, 1, 1, true, Judge::Today))
            .find
            .pass
    );
}

/// As in `test/lab-repairs.test.js`.
#[test]
fn more_resamples_near_the_mark_few_far_from_it_and_a_tie_is_no_pass() {
    let mut rand = Seeded::new(5);
    let x: Vec<f64> = (0..300).map(|_| rand.draw() - 0.45).collect();
    let how = |resamples| How {
        resamples,
        ..How::default()
    };
    let p = against(&x, 1e-9, &how(200_000), 200_000).test.p;
    let far = against(&x, 0.5, &how(2000), 1_600_000);
    assert_eq!((far.resamples, far.good), (2000, true));
    let near = against(&x, p * 1.15, &how(2000), 128_000);
    assert!(near.resamples > 2000, "{near:?}");
    let tie = against(&x, p, &how(200_000), 200_000);
    assert_eq!((tie.good, tie.tie), (false, true));
    let bets: Vec<Bet> = (0..).zip(&x).map(|(t, &r)| bet(t, 1.0, r, 0.0)).collect();
    assert!(!verdict(&bets, None, &Terms::new(1, 1, 1, false, Judge::Today)).find.tie);
}

#[test]
fn holds_that_overlap_become_one_date() {
    let hold = |t, start, end| Bet {
        start,
        end,
        ..bet(t, 1.0, 0.0, 0.0)
    };
    let merged = merge_overlaps(vec![hold(1, 1, 5), hold(3, 3, 8), hold(7, 8, 9), hold(8, 9, 10)]);
    assert_eq!(merged.iter().map(|b| b.t).collect::<Vec<_>>(), [1, 1, 7, 8]);
}

#[test]
fn resamples_that_miss_the_only_bad_day_count_as_extreme() {
    let x = [vec![0.01; 19], vec![-0.18]].concat();
    assert!(
        mean_test(
            &x,
            &How {
                resamples: 4000,
                ..How::default()
            }
        )
        .p > 0.3
    );
}

fn order(key: &str, placed: f64, released: f64, ret: f64, rank: f64) -> Order {
    Order {
        key: key.into(),
        placed,
        released,
        filled: true,
        ret,
        notional: None,
        rank,
    }
}

#[test]
fn a_resting_order_holds_its_slot() {
    let rules = Rules {
        start: 50.0,
        slots: 5,
        notional: 30.0,
        margin: 10.0,
        one_per_key: true,
    };
    let never = Order {
        filled: false,
        ..order("BTC", 0.0, 6.0, 0.0, 0.0)
    };
    let a = run_account(
        &[
            never,
            order("BTC", 3.0, 9.0, 0.1, 0.0),
            order("BTC", 6.0, 8.0, 0.1, 0.0),
        ],
        &rules,
    )
    .unwrap();
    assert_eq!((a.unfilled, a.busy, a.taken, a.end), (1, 1, 1, 53.0));
}

#[test]
fn slots_margin_and_arrival() {
    let rules = Rules {
        start: 20.0,
        slots: 2,
        notional: 30.0,
        margin: 10.0,
        one_per_key: false,
    };
    let run = |orders: &[Order]| run_account(orders, &rules);
    let full = run(&[
        order("a", 0.0, 5.0, 0.0, 1.0),
        order("b", 0.0, 5.0, 0.0, 3.0),
        order("c", 0.0, 5.0, 0.0, 2.0),
    ])
    .unwrap();
    assert_eq!((full.trades, full.no_slot), (vec![1, 2], 1));
    let poor = run(&[
        order("a", 0.0, 1.0, -0.5, 0.0),
        order("b", 2.0, 9.0, 0.0, 0.0),
        order("c", 3.0, 9.0, 0.0, 0.0),
    ])
    .unwrap();
    assert_eq!((poor.taken, poor.no_margin), (1, 2)); // $5 left
    let freed = run(&[
        order("a", 0.0, 5.0, 0.0, 0.0),
        order("b", 0.0, 5.0, 0.0, 0.0),
        order("c", 5.0, 6.0, 0.0, 0.0),
    ])
    .unwrap();
    assert_eq!(freed.taken, 3);
    assert!(run(&[order("a", 5.0, 1.0, 0.0, 0.0)]).is_err());
}

/// JavaScript takes -0 and 0 for the same moment, so the rank decides.
#[test]
fn a_negative_zero_is_no_earlier_moment() {
    let rules = Rules {
        start: 50.0,
        slots: 1,
        notional: 10.0,
        margin: 0.0,
        one_per_key: false,
    };
    let a = run_account(
        &[order("a", -0.0, 1.0, -0.1, 0.0), order("b", 0.0, 1.0, 0.1, 1.0)],
        &rules,
    )
    .unwrap();
    assert_eq!((a.trades, a.end), (vec![1], 51.0));
}

#[test]
fn funding_is_charged_once_per_settlement() {
    let rows = [(8, 0.001), (16, 0.002), (24, -0.001)];
    assert_eq!(funding_paid(&rows, 1.0, 8, 16), 0.002);
    assert_eq!(funding_paid(&rows, -1.0, 0, 8), -0.001);
    assert_eq!(funding_paid(&rows, 1.0, 16, 16), 0.0);
}

// ── dates ──

#[test]
fn dates_are_the_calendars() {
    assert_eq!(Day::of(1970, 1, 1).start(), 0);
    assert_eq!(Day::of(2025, 1, 1).start(), 1_735_689_600_000); // Date.UTC(2025, 0, 1)
    assert_eq!("2024-02-29".parse::<Day>().unwrap().plus(1).to_string(), "2024-03-01");
    assert!("2023-02-29".parse::<Day>().is_err());
    assert!("2023-2-9".parse::<Day>().is_err());
    let (mut day, end) = (Day::of(1899, 12, 31), Day::of(2101, 1, 1));
    while day < end {
        let (y, m, d) = day.parts();
        assert_eq!(Day::of(y, m, d), day);
        assert_eq!(day.month(), Day::of(y, m, 1));
        day = day.plus(1);
    }
    assert_eq!(Day::of(2024, 12, 6).next_weekday(), Day::of(2024, 12, 9)); // Friday to Monday
}
