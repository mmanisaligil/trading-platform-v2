//! T19 gives in Rust what it gave in JavaScript, day by day.

#[path = "../../../oracle/gate.rs"]
mod gate;
#[path = "../../../oracle/saved.rs"]
mod saved;

use std::sync::LazyLock;

use gate::{Saved, data, leaks, refuses_sealed_files, same_as_node};
use lab_core::{day::HOUR, run::Theory, sealed::Market};
use lab_crypto::{panel::Panel, rollout::Rollout};

const T19: &str = include_str!("T19.json");

static PANEL: LazyLock<Panel> = LazyLock::new(|| Rollout.load(&data().open_crypto()).unwrap());

fn saved() -> Saved {
    Saved::new(T19, Market::Crypto).unwrap()
}

#[test]
fn t19_every_bet_and_day() {
    same_as_node(&Rollout, &PANEL, &saved());
}

/// Every contract with its first hour and its number of hours, relisted ones apart.
#[test]
fn t19_the_loaded_coins() {
    let coins: Vec<String> = PANEL
        .coins
        .iter()
        .map(|c| format!("{} {} {}", c.sym, c.first, c.o.len()))
        .collect();
    let node = saved().0["data"].clone();
    assert_eq!(coins.len() as u64, node["coins"].as_u64().unwrap());
    assert_eq!(saved::lines(&coins), node["hash"]);
}

#[test]
fn t19_sees_no_future() {
    assert_eq!(leaks(&Rollout, &PANEL), []);
}

/// "Hours back" can't become hours ahead, however large the number.
#[test]
fn a_view_only_looks_back() {
    let (view, coin) = (PANEL.at(Panel::moment(20_000)), &PANEL.coins[0]);
    for ahead in [usize::MAX, usize::MAX - 5] {
        std::panic::catch_unwind(|| view.price(coin, ahead)).unwrap_err();
        std::panic::catch_unwind(|| view.volume(coin, ahead)).unwrap_err();
    }
}

#[test]
fn a_comparison_file_with_sealed_data_is_refused() {
    refuses_sealed_files(T19, Market::Crypto);
}

#[test]
fn the_loaded_data_ends_before_the_sealed_date() {
    let seal = Market::Crypto.sealed_from();
    assert!(
        PANEL
            .coins
            .iter()
            .all(|c| Panel::moment(c.first + c.o.len() as i64) <= seal)
    );
    assert!(Rollout.moments(&PANEL).iter().all(|t| t + HOUR < seal));
}
