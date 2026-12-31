//! The rules at the top of the crate, one by one, and that finer bars never contradict coarser ones.

use outcomes::{Bar, Bars, Exits, Missing, Order, Plan, Side, Tally, all, funding::paid, in_turn, outcome, resting};

const M: i64 = 60_000;
const H: i64 = 60 * M;
const D: i64 = 24 * H;

fn bars(rows: &[[f64; 4]], until: i64) -> Bars {
    let bar = |(i, &[o, h, l, c]): (usize, &[f64; 4])| Bar {
        t: i as i64 * H,
        o,
        h,
        l,
        c,
    };
    Bars::new(H, until, rows.iter().enumerate().map(bar).collect())
}

const PATH: [[f64; 4]; 6] = [
    [100.0, 101.0, 99.0, 100.0],
    [100.0, 104.0, 98.0, 103.0],
    [103.0, 106.0, 97.0, 99.0],
    [98.0, 99.0, 95.0, 96.0],
    [96.0, 97.0, 94.0, 95.0],
    [95.0, 96.0, 94.0, 95.0],
];

fn close(a: f32, b: f64) -> bool {
    (f64::from(a) - b).abs() < 0.01
}

#[test]
fn return_best_worst_and_volatility_both_ways() {
    let bars = bars(&PATH, 6 * H);
    let long = outcome(&bars, H, &Plan::hold(Side::Long, 3 * H)).unwrap();
    assert_eq!((long.entered_at, long.entry, long.held_ms), (H, 100.0, 3 * H));
    assert!(
        close(long.ret, -400.0) && close(long.best, 600.0) && close(long.worst, -500.0),
        "{long:?}"
    );
    let short = outcome(&bars, H, &Plan::hold(Side::Short, 3 * H)).unwrap();
    assert!(
        close(short.ret, 400.0) && close(short.best, 500.0) && close(short.worst, -600.0),
        "{short:?}"
    );
    let moves = [103.0_f64 / 100.0, 99.0 / 103.0, 96.0 / 99.0].map(|x| x.ln().powi(2));
    assert!(close(long.vol_after, moves.iter().sum::<f64>().sqrt() * 1e4));
    assert_eq!(long.vol_after, short.vol_after);
    assert_eq!(long.target_first, None);
}

/// The bar that begins at the decision is the first that counts, and it changes nothing that was known then.
#[test]
fn entered_at_the_first_price_after_the_decision() {
    let bars = bars(&PATH, 6 * H);
    let plan = Plan::hold(Side::Long, H);
    assert_eq!(outcome(&bars, H + 1, &plan).unwrap().entered_at, 2 * H);
    assert_eq!((bars.known(H), bars.known(H - 1)), (Some(100.0), None));
    assert_eq!(bars.known(2 * H), Some(103.0));
}

#[test]
fn a_bar_that_touches_both_is_a_stop_and_is_counted() {
    let bars = bars(&PATH, 6 * H);
    for (side, stop, target) in [(Side::Long, 97.5, 105.0), (Side::Short, 105.0, 97.5)] {
        let plan = Plan::hold(side, 3 * H).with(Exits { stop, target });
        let ours = outcome(&bars, H, &plan);
        let known = ours.unwrap();
        assert_eq!(
            (known.target_first, known.both, known.held_ms),
            (Some(false), true, 2 * H)
        );
        assert!(close(known.ret, -(stop - 100.0_f64).abs() * 100.0), "{known:?}");
        assert!(known.best < 450.0, "nothing of that bar's best point: {known:?}");
        let tally = Tally::of([&ours, &Err(Missing::NoPrice)]);
        assert_eq!((tally.known(), tally.both_share(), tally.no_price), (1, 1.0, 1));
    }
}

/// Counting only trades that ended early would favour whichever of stop and target is nearer.
#[test]
fn a_span_that_isnt_over_has_no_outcome() {
    let bars = bars(&PATH, 6 * H);
    let plan = Plan::hold(Side::Long, 4 * H).with(Exits {
        stop: 99.0,
        target: 120.0,
    });
    assert!(outcome(&bars, H, &plan).is_ok());
    assert_eq!(outcome(&bars, 2 * H, &plan), Err(Missing::NotYet));
    assert_eq!(outcome(&bars, 9 * H, &plan), Err(Missing::NotYet));
}

#[test]
fn a_contract_that_stops_trading_leaves_at_its_last_price() {
    let dead = bars(&PATH, 6 * H + 3 * D);
    let ours = outcome(&dead, 4 * H, &Plan::hold(Side::Long, D)).unwrap();
    assert!(
        ours.stopped_trading && close(ours.ret, (95.0 / 96.0 - 1.0) * 1e4),
        "{ours:?}"
    );
    assert_eq!(ours.held_ms, 2 * H);
    assert_eq!(
        outcome(&dead, 8 * H, &Plan::hold(Side::Long, D)),
        Err(Missing::NoPrice),
        "there is nothing to buy any more"
    );
    // Quiet for less than a day before the end of what is known: nobody can say yet.
    assert_eq!(
        outcome(&bars(&PATH, 6 * H + D), 4 * H, &Plan::hold(Side::Long, 8 * H)),
        Err(Missing::NotYet)
    );
}

/// Held through a halt until there is a price again, never at the last price before it. The stock replay closed two trades at a
/// price from long before.
#[test]
fn a_halt_is_held_through() {
    let mut rows = Vec::new();
    for (i, &[o, h, l, c]) in PATH.iter().enumerate() {
        let late = if i < 3 { 0 } else { 10 };
        rows.push([((i as i64 + late) * H) as f64, o, h, l, c, 1.0, 1.0, 0.0]);
    }
    rows.insert(3, [(3 * H) as f64, 99.0, 99.0, 99.0, 99.0, 0.0, 0.0, 0.0]); // a flat bar without a trade
    let halted = Bars::from_store(H, 30 * H, &rows);
    assert_eq!(halted.rows().len(), 6, "a bar without a trade is no price");
    let ours = outcome(&halted, H, &Plan::hold(Side::Long, 3 * H)).unwrap();
    assert_eq!((ours.held_ms, ours.stopped_trading), (12 * H, false));
    assert!(close(ours.ret, -200.0), "{ours:?}");
    assert_eq!(
        outcome(&halted, 3 * H, &Plan::hold(Side::Long, H)),
        Err(Missing::NoPrice)
    );
}

#[test]
fn an_order_is_filled_by_a_price_beyond_it() {
    let bars = bars(&PATH, 20 * H);
    let plan = Plan::hold(Side::Long, H);
    let at = |price, past_bp| {
        let order = Order {
            price,
            wait_ms: 3 * H,
            past_bp,
        };
        resting(&bars, H, &order, &plan).unwrap().filled_at
    };
    assert_eq!(at(97.0, 0.0), Some(4 * H), "97 was only touched in the bar before");
    assert_eq!(at(97.01, 0.0), Some(3 * H));
    assert_eq!(at(97.01, 5.0), Some(4 * H), "five bp beyond it are asked for");
    assert_eq!(at(95.0, 0.0), None);
    let sale = Order::away(&bars, H, &Plan::hold(Side::Short, H), 300.0, 3 * H).unwrap();
    assert!((sale.price - 103.0).abs() < 1e-9);
    let sold = resting(&bars, H, &sale, &Plan::hold(Side::Short, H)).unwrap();
    assert_eq!(sold.filled_at, Some(2 * H));
    let after = sold.after.unwrap();
    assert!(close(after.ret, (1.0 - 98.0 / 103.0) * 1e4), "{after:?}");
}

#[test]
fn a_stop_in_the_bar_of_the_fill_counts() {
    let bars = bars(&PATH, 20 * H);
    let plan = Plan::hold(Side::Long, 2 * H).with(Exits {
        stop: 97.5,
        target: 110.0,
    });
    let order = Order {
        price: 98.5,
        wait_ms: 3 * H,
        past_bp: 0.0,
    };
    let ours = resting(&bars, 2 * H, &order, &plan).unwrap();
    let after = ours.after.unwrap();
    assert_eq!(
        (ours.filled_at, after.target_first, after.held_ms),
        (Some(3 * H), Some(false), 0)
    );
    assert!(close(after.ret, (97.5 / 98.5 - 1.0) * 1e4));
    assert_eq!(ours.free_at, 3 * H, "at the end of the bar, not at its beginning");
}

/// S1's backtest skipped orders depending on which of the earlier ones would be filled later.
#[test]
fn a_waiting_order_keeps_its_place_whatever_becomes_of_it() {
    let one = |low: f64| {
        let mut path = vec![[100.0, 101.0, 99.5, 100.0]; 12];
        path[3][2] = low;
        let bars = bars(&path, 40 * H);
        let plan = Plan::hold(Side::Long, 2 * H);
        let order = |price| Order {
            price,
            wait_ms: 4 * H,
            past_bp: 0.0,
        };
        let placed: Vec<(i64, i64)> = [(H, 99.0), (2 * H, 99.9), (6 * H, 99.9)]
            .map(|(t, price)| (t, resting(&bars, t, &order(price), &plan).unwrap().free_at))
            .into();
        in_turn(&placed)
    };
    assert_eq!(one(99.5), [true, false, true]);
    assert_eq!(one(98.0), [true, false, true], "a later low changes no earlier choice");
}

/// The payment is stamped a few milliseconds after its hour.
#[test]
fn a_payment_belongs_to_its_full_hour() {
    let settled = [(8 * H + 2, 0.001), (16 * H, 0.002)];
    assert_eq!(paid(&settled, true, 7 * H, 8 * H), 0.001, "left at the very hour");
    assert_eq!(paid(&settled, true, 8 * H, 15 * H), 0.0, "entered after it");
    assert_eq!(paid(&settled, false, 7 * H, 16 * H), -0.003);
}

/// The same path of minutes, seen in bars of a minute, five minutes and an hour.
#[test]
fn finer_bars_only_make_it_more_exact() {
    let mut seed = 7_u64;
    let mut rand = || {
        seed = seed
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        (seed >> 33) as f64 / (1_u64 << 31) as f64 - 0.5
    };
    let (mut rows, mut price) = (Vec::new(), 100.0_f64);
    for i in 0..40 * 24 * 60 {
        let o = price * (1.0 + rand() * 0.0002);
        let c = o * (1.0 + rand() * 0.002);
        let (h, l) = (
            o.max(c) * (1.0 + rand().abs() * 0.001),
            o.min(c) * (1.0 - rand().abs() * 0.001),
        );
        rows.push(Bar { t: i * M, o, h, l, c });
        price = c;
    }
    let until = 41 * D;
    let coarser = |minutes: usize| {
        let join = |b: &[Bar]| Bar {
            t: b[0].t,
            o: b[0].o,
            h: b.iter().map(|b| b.h).fold(0.0, f64::max),
            l: b.iter().map(|b| b.l).fold(f64::INFINITY, f64::min),
            c: b[b.len() - 1].c,
        };
        Bars::new(minutes as i64 * M, until, rows.chunks(minutes).map(join).collect())
    };
    let by = [1, 5, 60].map(coarser);
    let moments: Vec<i64> = (1..900).map(|i| i * H).collect();
    for side in [Side::Long, Side::Short] {
        let held = by
            .each_ref()
            .map(|b| all(b, &moments, |_| Some(Plan::hold(side, 6 * H))));
        for i in 0..moments.len() {
            let [a, b, c] = held.each_ref().map(|h| h[i].unwrap().unwrap());
            assert_eq!((a.ret, a.best, a.worst), (b.ret, b.best, b.worst));
            assert_eq!((a.ret, a.best, a.worst), (c.ret, c.best, c.worst));
        }
        let with = by.each_ref().map(|b| {
            all(b, &moments, |t| {
                let around = Exits::around(b.known(t)?, side, 35.0, 35.0);
                Some(Plan::hold(side, 6 * H).with(around))
            })
        });
        let known = |i: usize| with[i].iter().map(|o| o.unwrap());
        for fine in 0..2 {
            for (f, c) in known(fine).zip(known(fine + 1)) {
                let (Ok(f), Ok(c)) = (f, c) else { continue };
                // What coarse bars call a target or a timeout is one. Only their stops can turn out to be something else.
                if c.target_first != Some(false) {
                    assert_eq!(f.target_first, c.target_first, "{f:?} {c:?}");
                } else if !c.both {
                    assert_eq!(f.target_first, Some(false), "{f:?} {c:?}");
                }
            }
        }
        let share = with.each_ref().map(|w| Tally::of(w.iter().flatten()).both_share());
        assert!(
            share[0] <= share[1] && share[1] <= share[2] && share[2] > 0.0,
            "{share:?}"
        );
    }
}

#[test]
#[should_panic(expected = "out of order")]
fn bars_out_of_order_are_refused() {
    let bar = Bar {
        t: H,
        o: 1.0,
        h: 1.0,
        l: 1.0,
        c: 1.0,
    };
    Bars::new(H, D, vec![bar, Bar { t: 0, ..bar }]);
}
