//! Effects that were planted are found, of the right kind and about the right size. Without one nothing is found.

mod common;

use common::{found, not_found, shelf, told};
use facts::inputs::{Inputs, RawCoin};
use map_crypto::models::{
    made_up::{BACK, DEAD, Plant, QUIET, market, name},
    market::Shelf,
};

/// What a forecast of the right shape earns when what it foresees is spread like a bell with this scatter: positions are cut at the
/// usual size, so it is the average of |z| × min(|z| ÷ 0.8, 1).
fn earns(scatter: f64) -> f64 {
    0.72 * scatter
}

fn about(what: &str, is: f64, should: f64) {
    assert!(
        (0.7..1.25).contains(&(is / should)),
        "{what}: {is} instead of about {should}"
    );
}

#[test]
fn the_premium() {
    let shelf = shelf(Plant::Premium(3.0), 1);
    // The premium keeps 95% of itself each hour.
    let hours: f64 = (0..4).map(|h| 0.95_f64.powi(h)).sum();
    about("C07", found(&shelf, "C07").mean, earns(3.0 * hours));
    let day: f64 = (0..24).map(|h| 0.95_f64.powi(h)).sum();
    about("C08", found(&shelf, "C08").mean, earns(3.0 * day));
}

#[test]
fn open_interest_from_december_2021_on() {
    let shelf = shelf(Plant::Interest(4.0), 1);
    // Of the change over four hours, three, two and one hours are left in the next ones.
    let answer = found(&shelf, "C05");
    about("C05", answer.mean, earns(4.0 * 2.5));
    assert_eq!(answer.by_year.iter().map(|y| y.0).collect::<Vec<_>>(), [2022, 2023]);
}

#[test]
fn spot_demand() {
    let shelf = shelf(Plant::Demand(50.0), 1);
    // The demand of four hours has a scatter of a tenth.
    about("C03", found(&shelf, "C03").mean, earns(50.0 * 0.1 * 2.5));
    not_found(&shelf, "C07");
}

#[test]
fn bitcoin_and_ether() {
    found(&shelf(Plant::Coinbase(5.0), 1), "C10");
    let demand = shelf(Plant::EtherDemand(8.0), 1);
    found(&demand, "B01");
    // The same facts are a straight line here, so trees have nothing to add.
    let (answer, _) = told(&demand, "B03");
    assert!(answer.mean < 0.0, "trees beat a line that is right: {}", answer.mean);
}

#[test]
fn only_trees_see_a_bend() {
    let bent = shelf(Plant::EtherBent(8.0), 1);
    found(&bent, "B03");
    not_found(&bent, "B01");
    found(&shelf(Plant::VolumeBent(0.4), 1), "D17");
}

#[test]
fn volatility_after_a_change_of_volume() {
    let shelf = shelf(Plant::Volume(0.3), 1);
    for id in ["D01", "D02", "D07", "D13"] {
        found(&shelf, id);
    }
    not_found(&shelf, "D09");
}

#[test]
fn the_spread_between_coins() {
    let shelf = shelf(Plant::Breadth(1.0), 1);
    found(&shelf, "D09");
    found(&shelf, "D14");
}

#[test]
fn hidden_states_and_breaks() {
    let shelf = shelf(Plant::Regimes, 1);
    let (answer, compared) = told(&shelf, "D15");
    assert!(answer.mean > 0.0 && answer.p < 0.001);
    // Nothing is said before the first fit in July 2020, so half a year is left to learn from.
    let learned = compared.unwrap().folds[0].learned;
    assert!((1500..3000).contains(&learned), "{learned}");
    found(&shelf, "D16");
}

/// One market in which nothing works, and every question that a line or trees with few facts can answer.
#[test]
fn nothing_is_found_where_nothing_is() {
    let shelf = shelf(Plant::Nothing, 2);
    for id in [
        "B01", "B02", "B03", "B04", "B06", "C04", "C05", "C06", "C07", "C08", "C09", "C10", "C17", "D01", "D02", "D03",
        "D04", "D05", "D06", "D07", "D08", "D09", "D10", "D13", "D14", "D15", "D16",
    ] {
        not_found(&shelf, id);
    }
}

/// Coins of different usual volatility return to different levels, and a line has one level for all of them: trees beat it in D17
/// though nothing was planted. With coins that are alike they don't.
#[test]
fn trees_beat_the_line_only_where_coins_differ() {
    not_found(&Shelf::given(alike(market(Plant::Nothing, 2))), "D17");
    let (differ, _) = told(&shelf(Plant::Nothing, 2), "D17");
    let (planted, _) = told(&shelf(Plant::VolumeBent(0.4), 1), "D17");
    assert!(differ.mean < planted.mean / 4.0, "{} and {}", differ.mean, planted.mean);
}

/// Without the dead, the halted and the quiet coin, and with a coin like the others as Bitcoin.
fn alike(mut inputs: Inputs) -> Inputs {
    inputs
        .coins
        .retain(|c| ![DEAD, BACK, QUIET].map(name).contains(&c.name));
    let place = inputs.coins.iter().position(|c| c.name == name(8)).unwrap();
    let other = inputs.coins.remove(place);
    let bitcoin = inputs.coins.iter_mut().find(|c| c.name == name(0)).unwrap();
    *bitcoin = RawCoin { name: name(0), ..other };
    inputs
}
