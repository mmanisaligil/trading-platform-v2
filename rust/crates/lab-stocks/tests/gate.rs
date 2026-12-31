//! T14, T18b and T27 give in Rust what they gave in JavaScript, day by day, and T27's fault is found.

#[path = "../../../oracle/gate.rs"]
mod gate;
#[path = "../../../oracle/saved.rs"]
mod saved;

use std::sync::LazyLock;

use gate::{Saved, data, leaks, refuses_sealed_files, same_as_node};
use jsnum::Seeded;
use lab_core::{
    clock::{Change, Future, World},
    day::Day,
    judge::{Bet, How, Judge, Terms, by_date, mean_test, verdict},
    run::{self, Theory},
    sealed::Market,
};
use lab_stocks::{
    bonds::{AsLocked, Planned, Treasuries, bond_return},
    index::{Closes, TurnOfTheMonth},
    panel::StockPanel,
    weekly::Weekly,
};

const T14: &str = include_str!("T14.json");
const T18B: &str = include_str!("T18b.json");
const T27: &str = include_str!("T27.json");
const PLANNED: &str = include_str!("T27-planned.json");

static PANEL: LazyLock<StockPanel> = LazyLock::new(|| Weekly.load(&data().open_stocks()).unwrap());
static BONDS: LazyLock<Treasuries> = LazyLock::new(|| AsLocked.load(&data().open_stocks()).unwrap());
static INDEX: LazyLock<Closes> = LazyLock::new(|| TurnOfTheMonth.load(&data().open_stocks()).unwrap());

fn saved(text: &str) -> Saved {
    Saved::new(text, Market::Stocks).unwrap()
}

// ── T14, a thousand stocks a week: first period only ──

#[test]
fn t14_every_bet_and_day() {
    same_as_node(&Weekly, &PANEL, &saved(T14));
}

/// The fingerprint of tickers in order, and every price and volume of every stock.
fn prices(panel: &StockPanel) -> String {
    let mut bytes = panel
        .stocks
        .iter()
        .map(|s| &s.sym[..])
        .collect::<Vec<_>>()
        .join("\n")
        .into_bytes();
    for s in &panel.stocks {
        for field in [&s.o, &s.h, &s.l, &s.c, &s.v, &s.dv] {
            bytes.extend(field.iter().flat_map(|x| x.to_le_bytes()));
        }
    }
    saved::hash(bytes)
}

/// The leak check compares with other futures. These are the same ones as in the JavaScript, to the last bit: two in
/// a row, because they share their random numbers.
#[test]
fn the_other_futures_of_all_stocks() {
    let node: serde_json::Value = serde_json::from_str(include_str!("futures.json")).unwrap();
    let mut rand = Seeded::new(17);
    for other in node["futures"].as_array().unwrap() {
        let cut = other["cut"].as_i64().unwrap();
        let mut future = Future::of(&*PANEL, cut, Change::Values, &mut rand);
        assert_eq!(prices(&PANEL.with_future(&mut future)), other["hash"], "{cut}");
    }
}

#[test]
fn t14_the_loaded_prices() {
    let node = saved(T14).0["data"].clone();
    assert_eq!(
        (PANEL.days.len(), PANEL.stocks.len()),
        (count(&node["days"]), count(&node["names"]))
    );
    assert_eq!(prices(&PANEL), node["hash"]);
}

fn count(value: &serde_json::Value) -> usize {
    value.as_u64().unwrap() as usize
}

#[test]
fn t14_sees_no_future() {
    assert_eq!(leaks(&Weekly, &PANEL), Vec::<&str>::new());
}

/// T14 failed its first period, so nobody has ever looked at the second one. A look would use it up: these years
/// could never again serve as a fresh test of a similar rule. So neither language computes it.
#[test]
fn t14_never_opens_its_second_period() {
    assert!(Weekly.info().periods.confirm.is_none());
    assert!(
        run::bets(&Weekly, &PANEL, true)
            .err()
            .unwrap()
            .contains("may not open its second period")
    );
    assert!(saved(T14).0["stages"]["confirm"].is_null());
}

// ── T18b, the S&P 500 ──

#[test]
fn t18b_every_bet_and_day() {
    same_as_node(&TurnOfTheMonth, &INDEX, &saved(T18B));
}

/// The comparison itself is checked: one other fingerprint, one day a hair away, and it fails.
#[test]
fn a_difference_is_noticed() {
    let fails = |mut file: Saved, change: &dyn Fn(&mut serde_json::Value), same: &dyn Fn(&Saved)| {
        change(&mut file.0["stages"]["confirm"]);
        std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| same(&file))).unwrap_err();
    };
    let index = |file: &Saved| same_as_node(&TurnOfTheMonth, &INDEX, file);
    let bonds = |file: &Saved| same_as_node(&AsLocked, &BONDS, file);
    fails(
        saved(T18B),
        &|stage| stage["bets"]["2020"] = "0000000000000000".into(),
        &index,
    );
    fails(
        saved(T18B),
        &|stage| stage["days"]["2020"] = "0000000000000000".into(),
        &index,
    );
    fails(saved(T18B), &|stage| stage["tests"] = 20.into(), &index);
    fails(
        saved(T27),
        &|stage| stage["terms"]["2020"] = "0000000000000000".into(),
        &bonds,
    );
    let nudge = |stage: &mut serde_json::Value| {
        let mut days: serde_json::Value = serde_json::from_str(stage["full"].as_str().unwrap()).unwrap();
        days[7][3] = (days[7][3].as_f64().unwrap() + 2e-12).into();
        stage["full"] = days.to_string().into();
    };
    fails(saved(T27), &nudge, &bonds);
}

/// A rule that counts back from the end of a month finds other moments when a day is missing or comes later.
const CLOSURES: [&str; 2] = ["moment moved", "moment removed"];

/// Same fault as T27. It failed its second period, so its verdict stands.
#[test]
fn t18b_knows_closures_too_early() {
    assert_eq!(leaks(&TurnOfTheMonth, &INDEX), CLOSURES);
}

// ── T27, ten-year Treasuries ──

#[test]
fn t27_every_day() {
    same_as_node(&AsLocked, &BONDS, &saved(T27));
}

/// The JavaScript check of that time changed values only and let T27 through. The change of dates finds the fault, and
/// the corrected calendar passes everything.
#[test]
fn t27_knows_closures_too_early_and_the_corrected_calendar_does_not() {
    assert_eq!(saved(T27).0["leaks"], 0);
    assert_eq!(leaks(&AsLocked, &BONDS), CLOSURES);
    assert_eq!(leaks(&Planned, &BONDS), Vec::<&str>::new());
}

/// The replay above really runs under the judge of its time. Today's draws more resamples for T27's second period, so
/// its p-values are no longer the recorded ones. The verdict is the same.
#[test]
fn t27_shows_which_judge_was_used() {
    assert_eq!(AsLocked.info().judge, Judge::UntilT27);
    let bets = run::bets(&AsLocked, &BONDS, true).unwrap();
    let look = |judge| {
        let v = verdict(
            &bets.find,
            bets.confirm.as_deref(),
            &Terms::new(31, 7, 12, false, judge),
        );
        let second = v.confirm.unwrap();
        (v.pass, second.net.p, second.skill.unwrap().p)
    };
    let (then, today) = (look(Judge::UntilT27), look(Judge::Today));
    assert_eq!((then.0, today.0), (true, true));
    assert!(then.1 != today.1 && then.2 != today.2, "{then:?} {today:?}");
}

/// The two months the correction moves: hurricanes Gloria and Sandy.
#[test]
fn t27_the_correction_changes_two_months() {
    let entries = |moments: Vec<i64>| moments.into_iter().map(Day::at).collect::<Vec<_>>();
    let (locked, planned) = (entries(AsLocked.moments(&BONDS)), entries(Planned.moments(&BONDS)));
    let only_in = |a: &[Day], b: &[Day]| a.iter().filter(|d| !b.contains(d)).copied().collect::<Vec<_>>();
    assert_eq!(
        only_in(&locked, &planned),
        [Day::of(1985, 9, 24), Day::of(2012, 10, 25)]
    );
    assert_eq!(
        only_in(&planned, &locked),
        [Day::of(1985, 9, 25), Day::of(2012, 10, 26)]
    );
}

/// The figures of `docs/research/2026-12-30-lab/t27-calendar.mjs`: as locked, corrected, and without the two months.
#[test]
fn t27_with_the_calendar_that_was_known() {
    let all = |theory: &dyn Fn() -> run::Bets| {
        let bets = theory();
        [bets.find, bets.confirm.unwrap()].concat()
    };
    let locked = all(&|| run::bets(&AsLocked, &BONDS, true).unwrap());
    let planned = all(&|| run::bets(&Planned, &BONDS, true).unwrap());
    let fixed = [Day::of(1985, 9, 1), Day::of(2012, 10, 1)];
    let month = |b: &Bet| Day::at(b.t).month();
    let dropped: Vec<Bet> = locked.iter().filter(|b| !fixed.contains(&month(b))).cloned().collect();

    let mut ours = Vec::new();
    for (name, bets) in [
        ("as locked", &locked),
        ("calendar corrected", &planned),
        ("two months dropped", &dropped),
    ] {
        for (from, to) in [(1976, 2015), (2016, 2024), (1976, 2024)] {
            let days = by_date(bets);
            let inside = days.iter().filter(|d| (from..=to).contains(&Day::at(d.t).year()));
            let (net, skill): (Vec<f64>, Vec<f64>) = inside.map(|d| (d.net * 1e4, d.skill.unwrap() * 1e4)).unzip();
            let how = How {
                block: 12,
                resamples: 200_000,
                ..How::default()
            };
            let text = |x: &[f64]| {
                let test = mean_test(x, &how);
                format!("{} p {}", jsnum::to_fixed(test.mean, 2), jsnum::to_fixed(test.p, 5))
            };
            let (n, net, skill) = (net.len(), text(&net), text(&skill));
            ours.push(format!("{name:<22} {from}-{to} {n} net {net} skill {skill}"));
        }
    }
    let bp = |b: &Bet| jsnum::to_fixed((b.ret - b.cost) * 1e4, 1);
    let text = |b: &Bet| format!("{} {}", &month(b).to_string()[..7], bp(b));
    let moved: Vec<String> = planned.iter().filter(|b| fixed.contains(&month(b))).map(text).collect();
    ours.push(moved.join(", "));
    let node: serde_json::Value = serde_json::from_str(PLANNED).unwrap();
    let node: Vec<&str> = node["lines"].as_array().unwrap()[..10]
        .iter()
        .map(|l| l.as_str().unwrap())
        .collect();
    assert_eq!(ours, node);
}

/// As in `test/lab-bonds.test.js`.
#[test]
fn a_ten_year_bond() {
    assert!(bond_return(5.0, 5.0, 0.0).abs() < 1e-12);
    assert!((bond_return(5.0, 5.0, 365.25 / 2.0) - 0.025).abs() < 1e-9);
    let length = -(bond_return(5.0, 5.01, 0.0) - bond_return(5.0, 4.99, 0.0)) / 0.0002;
    assert!((length - 7.79).abs() < 0.02, "{length}");
    assert!(bond_return(5.0, 4.0, 0.0) > -bond_return(5.0, 6.0, 0.0));
}

// ── sealed data ──

#[test]
fn a_comparison_file_with_sealed_data_is_refused() {
    for text in [T14, T18B, T27] {
        refuses_sealed_files(text, Market::Stocks);
    }
}

/// Nothing the theories loaded reaches the sealed date, and what they loaded ends right before it.
#[test]
fn the_loaded_data_ends_before_the_sealed_date() {
    let last = Day::of(2024, 12, 31);
    assert_eq!(PANEL.days.last().unwrap().date, last.to_string());
    for moments in [
        AsLocked.moments(&BONDS),
        Planned.moments(&BONDS),
        TurnOfTheMonth.moments(&INDEX),
        Weekly.moments(&PANEL),
    ] {
        let end = Day::at(*moments.last().unwrap());
        assert!(Day::of(2024, 11, 1) < end && end <= last, "{end}");
    }
}
