//! Against `tools/harness/simulator.js` on made-up bars: the same trades where it is right, and each of its known faults as a case
//! of its own (docs/research/2026-12-29/crypto-failure-analysis.md and stocks-failure-analysis.md, "Confirmed errors"). Its answers come from
//! `rust/oracle/outcomes.mjs`.

use std::{fs, path::Path};

use outcomes::{Bar, Bars, Exits, Missing, Order, Outcome, Plan, Side, outcome, resting};
use serde_json::Value;

const H: i64 = 3_600_000;

fn saved() -> Value {
    let file = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/old/simulator.json");
    serde_json::from_str(&fs::read_to_string(file).unwrap()).unwrap()
}

fn bars(rows: &[[f64; 4]]) -> Bars {
    let bar = |(i, &[o, h, l, c]): (usize, &[f64; 4])| Bar {
        t: i as i64 * H,
        o,
        h,
        l,
        c,
    };
    // Two days on top, so that the end of the list isn't the end of what is known.
    Bars::new(
        H,
        (rows.len() as i64 + 48) * H,
        rows.iter().enumerate().map(bar).collect(),
    )
}

fn numbers<const N: usize>(text: &str) -> [f64; N] {
    let all: Vec<f64> = text.split(' ').map(|x| x.parse().unwrap()).collect();
    all.try_into().unwrap()
}

#[test]
fn the_same_trades_where_the_old_one_is_right() {
    let saved = saved();
    let rows: Vec<[f64; 4]> = saved["bars"]
        .as_array()
        .unwrap()
        .iter()
        .map(|b| numbers(b.as_str().unwrap()))
        .collect();
    let bars = bars(&rows);
    let (span, wait) = (saved["span"].as_i64().unwrap() * H, saved["wait"].as_i64().unwrap() * H);
    let (mut same, mut unfilled, mut unsure) = (0, 0, 0);
    for case in saved["cases"].as_array().unwrap() {
        let case = case.as_str().unwrap();
        let parts: Vec<&str> = case.split(" | ").collect();
        let number = |i: usize| parts[i].parse::<f64>().unwrap();
        let side = if parts[2] == "LONG" { Side::Long } else { Side::Short };
        let plan = Plan::hold(side, span).with(Exits {
            stop: number(3),
            target: number(4),
        });
        let t = (parts[1].parse::<i64>().unwrap() + 1) * H; // the bar of the signal has closed
        let ours: Outcome = if parts[0] == "market" {
            outcome(&bars, t, &plan).unwrap()
        } else {
            let order = Order {
                price: number(5),
                wait_ms: wait,
                past_bp: 0.0,
            };
            let ours = resting(&bars, t, &order, &plan).unwrap();
            if parts[6] == "no-fill" {
                assert_eq!((ours.filled_at, ours.free_at), (None, t + wait), "{case}");
                unfilled += 1;
                continue;
            }
            ours.after.unwrap_or_else(|| panic!("not filled: {case}"))
        };
        let words: Vec<&str> = parts[6].split(' ').collect();
        let [first, last, entry, exit] = numbers(&words[1..].join(" "));
        if parts[0] == "limit" && words[0] == "TP2" && first == last {
            // It took the target in the bar of the fill, which is one of its faults.
            assert!(ours.both, "{case}");
            unsure += 1;
            continue;
        }
        let kind = match ours.target_first {
            Some(true) => "TP2",
            Some(false) => "SL",
            None => "TIMEOUT",
        };
        assert_eq!(kind, words[0], "{case}");
        let ret = side.sign() * (exit / entry - 1.0) * 1e4;
        assert!(
            (f64::from(ours.ret) - ret).abs() < 0.001,
            "{case}: {} and {ret}",
            ours.ret
        );
        assert_eq!(ours.entry, entry, "{case}");
        // It stamps the exit with the beginning of its bar, we with the end.
        assert_eq!(ours.entered_at + ours.held_ms, (last as i64 + 1) * H, "{case}");
        same += 1;
    }
    assert!(
        same > 1200 && unfilled > 100,
        "{same} the same, {unfilled} not filled, {unsure} unsure"
    );
}

const QUIET: [f64; 4] = [100.0, 100.5, 99.5, 100.0];

/// Quiet hours, one special one at place `at`, quiet hours again.
fn path(at: usize, special: [f64; 4]) -> Bars {
    let mut rows = vec![QUIET; 16];
    rows[at] = special;
    bars(&rows)
}

fn long(hours: i64) -> Plan {
    Plan::hold(Side::Long, hours * H).with(Exits {
        stop: 90.0,
        target: 110.0,
    })
}

const AT_98: Order = Order {
    price: 98.0,
    wait_ms: 5 * H,
    past_bp: 0.0,
};

/// The signal is on bar 0 everywhere here, so the decision is at the start of bar 1.
fn old(fault: &str) -> String {
    saved()["faults"][fault]
        .as_str()
        .unwrap_or_else(|| panic!("{fault}"))
        .to_owned()
}

#[test]
fn an_order_waits_five_bars_when_five_are_asked_for() {
    assert_eq!(old("waits six bars when five are asked for"), "TIMEOUT 6 9 98 100");
    let sixth = resting(&path(6, [100.0, 100.5, 97.0, 100.0]), H, &AT_98, &long(3)).unwrap();
    assert_eq!((sixth.filled_at, sixth.free_at), (None, 6 * H));
    let fifth = resting(&path(5, [100.0, 100.5, 97.0, 100.0]), H, &AT_98, &long(3)).unwrap();
    assert_eq!(fifth.filled_at, Some(6 * H));
}

#[test]
fn a_target_reached_before_the_entry_is_no_target() {
    assert_eq!(old("credits a target reached before the entry"), "TP2 1 1 98 110");
    let ours = resting(&path(1, [100.0, 111.0, 97.0, 98.0]), H, &AT_98, &long(3)).unwrap();
    let after = ours.after.unwrap();
    assert_eq!((after.target_first, after.both), (None, true));
    assert!(
        after.best < 256.0,
        "the high of the bar of the fill isn't counted: {}",
        after.best
    );
}

#[test]
fn a_touch_fills_nothing() {
    assert_eq!(old("fills at a touch"), "TIMEOUT 1 4 98 100");
    let touched = resting(&path(1, [100.0, 100.5, 98.0, 100.0]), H, &AT_98, &long(3)).unwrap();
    assert_eq!(touched.filled_at, None);
    assert_eq!(old("takes the target at a touch"), "TP2 1 2 100 110");
    let target = outcome(&path(2, [100.0, 110.0, 99.0, 100.0]), H, &long(5)).unwrap();
    assert_eq!(target.target_first, None);
    let through = outcome(&path(2, [100.0, 110.01, 99.0, 100.0]), H, &long(5)).unwrap();
    assert_eq!((through.target_first, through.ret), (Some(true), 1000.0));
}

/// Not in the project's documents: found while writing this. `tools/harness/equity.js` has it right.
#[test]
fn a_price_that_opens_beyond_the_stop_leaves_there() {
    assert_eq!(
        old("leaves at the stop although the price opened far below it"),
        "SL 1 2 100 90"
    );
    let ours = outcome(&path(2, [80.0, 81.0, 79.0, 80.0]), H, &long(5)).unwrap();
    assert_eq!(
        (ours.target_first, ours.ret, ours.worst),
        (Some(false), -2000.0, -2000.0)
    );
    assert_eq!(ours.held_ms, H, "it left when the bar opened");
}

#[test]
fn five_bars_are_held_when_five_are_asked_for() {
    assert_eq!(old("holds one bar longer than asked"), "TIMEOUT 1 6 100 100");
    let ours = outcome(&path(0, QUIET), H, &long(5)).unwrap();
    assert_eq!((ours.entered_at, ours.held_ms, ours.target_first), (H, 5 * H, None));
}

/// The stock replay entered two trades whose target had been passed already.
#[test]
fn an_entry_beyond_the_target_is_no_trade() {
    assert_eq!(old("enters beyond the target"), "TP2 1 1 112 110");
    let gone = outcome(&path(1, [112.0, 113.0, 111.0, 112.0]), H, &long(5));
    assert_eq!(gone, Err(Missing::TargetPassed));
}
