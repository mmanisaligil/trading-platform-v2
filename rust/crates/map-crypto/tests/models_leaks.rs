//! No question knows what comes after its decision, and a study that does is caught.

mod common;

use std::sync::{Arc, LazyLock};

use common::models::shelf;
use facts::{
    coin::At,
    columns::{self, Fact},
    inputs::Inputs,
};
use map_core::{Study, study};
use map_crypto::models::{
    ask::{ALL, ask},
    made_up::{Plant, market},
    market::Shelf,
    register,
    rows::Compared,
    trades::Trades,
};

static SAME: LazyLock<Arc<Shelf>> = LazyLock::new(|| shelf(Plant::Nothing, 3));

fn leaks(study: &dyn Study) -> Vec<String> {
    let work = study.work(None).unwrap();
    study::leaks(study, &register::asked(study.id()), &work).unwrap()
}

fn none_in<'a>(ids: impl IntoIterator<Item = &'a str>) {
    for id in ids {
        let found = leaks(&*map_crypto::models::study(ask(id), SAME.clone()));
        assert_eq!(found, Vec::<String>::new(), "{id}");
    }
}

/// One of each kind of outcome, coins, folds and facts.
#[test]
fn no_question_knows_the_future() {
    none_in([
        "B01", "B06", "C03", "C05", "C08", "C10", "C17", "D02", "D04", "D09", "D14",
    ]);
}

#[test]
fn nor_does_a_model_or_all_facts_together() {
    none_in(["D15", "D16", "I02", "Z02"]);
}

/// The judge checks every question on the real data before it answers, so the others may wait here.
#[test]
#[ignore = "eight minutes: run with --ignored after a change of the cells, the rows or study I"]
fn nor_does_any_other() {
    none_in(ALL.iter().map(|a| a.id));
}

/// One hour is the smallest step of the table.
#[test]
fn facts_read_one_step_too_late_are_caught() {
    for id in ["B01", "C10", "D01", "D09", "D14", "D15", "D16"] {
        let found = leaks(&Compared::late(ask(id), SAME.clone(), 1));
        assert!(found.iter().any(|l| l.starts_with("a fact")), "{id}: {found:?}");
    }
}

/// Of study I the judge sees no facts, but it sees that other trades are chosen.
#[test]
fn choices_made_one_step_too_late_are_caught() {
    let found = leaks(&Trades::late(ask("I02"), SAME.clone(), 1));
    assert!(found.iter().any(|l| l.starts_with("a decision")), "{found:?}");
}

fn with(name: &'static str, make: impl Fn(&facts::coin::Coin) -> Vec<f32> + Send + Sync + 'static) -> Vec<Fact> {
    let mut all = columns::all();
    let place = all.iter().position(|f| f.name == name).unwrap();
    all[place] = Fact::planted(name, move |_, c| make(c));
    all
}

fn later(list: Vec<f32>, hours: usize) -> Vec<f32> {
    (0..list.len())
        .map(|m| list.get(m + hours).copied().unwrap_or(f32::NAN))
        .collect()
}

/// The table itself knows too much: the study reads the right row, and only the changed inputs can show it.
#[test]
fn columns_that_know_too_much_are_caught() {
    let inputs: Inputs = market(Plant::Nothing, 3);
    type Planted = fn() -> Vec<Fact>;
    let planted: [(&str, Planted); 4] = [
        ("C03", || with("spot-demand-4h", |c| later(c.demand(At::Spot, 4), 1))),
        ("C07", || with("premium", |c| later(c.premium(1), 100))),
        ("D13", || with("volatility-7d", |c| later(c.volatility(168, 0), 24))),
        ("C04", || {
            with("move-7d", |c| {
                let list = c.moves(168);
                let known: Vec<f32> = list.iter().copied().filter(|x| !x.is_nan()).collect();
                let mean = known.iter().sum::<f32>() / known.len() as f32;
                list.iter().map(|x| x - mean).collect()
            })
        }),
    ];
    for (id, facts) in planted {
        let found = leaks(&Compared::new(ask(id), Shelf::planted(inputs.clone(), facts)));
        assert!(found.iter().any(|l| l.starts_with("a fact")), "{id}: {found:?}");
    }
}
