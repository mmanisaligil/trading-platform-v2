//! The questions with many facts and trees, and study I. Slow: minutes on two threads.

mod common;

use common::models::{found, not_found, shelf, told};
use map_core::Study;
use map_crypto::models::{ask::ask, made_up::Plant, trades::Trades};

/// Beyond two thirds of its scatter on either side the premium pushes up, within it down. No line sees that.
#[test]
fn all_facts_find_a_bend() {
    let shelf = shelf(Plant::PremiumBent(6.0), 1);
    for id in ["C17", "Z02"] {
        let (answer, compared) = told(&shelf, id);
        assert!(answer.mean > 0.0 && answer.p < 0.001, "{id}: {}", answer.p);
        assert!(compared.unwrap().over_line.unwrap() > 0.0, "{id} doesn't beat the line");
    }
}

#[test]
fn all_facts_find_nothing_where_nothing_is() {
    not_found(&shelf(Plant::Nothing, 1), "Z02");
}

/// Coins that rise often and sometimes fall a lot, and coins that do the opposite. Who learns the direction buys the first, who learns
/// the result the second.
#[test]
fn the_result_is_better_to_learn_than_the_direction() {
    let shelf = shelf(Plant::Skew, 1);
    let study = Trades::new(ask("I01"), shelf);
    let (answer, _) = common::models::judged(&study, "I01");
    // 70% of 100 bp and 30% of a loss that the stop cuts to one unit of about 340 bp, against 30% of 600 bp and 70% of -100.
    assert!((80.0..180.0).contains(&answer.mean), "{}", answer.mean);
    assert!(answer.p < 0.001);
    let cost = study.cost().unwrap();
    assert!(cost.alone.unwrap() > 50.0 && cost.bp > 5.0, "{cost:?}");
}

#[test]
fn neither_is_better_where_nothing_works() {
    not_found(&shelf(Plant::Nothing, 1), "I02");
}

#[test]
fn trees_find_a_straight_effect_too() {
    found(&shelf(Plant::Premium(3.0), 1), "C17");
}
