//! Asks a question on a made-up market, the whole way from the study to the judge.
#![allow(dead_code)] // each test file uses its own part

use std::sync::Arc;

use map_core::{Answer, Compared, Study, Work, answer, compare_fully, study::fits};
use map_crypto::models::{
    ask::ask,
    made_up::{Plant, market},
    market::Shelf,
    register,
};

pub fn shelf(plant: Plant, seed: u64) -> Arc<Shelf> {
    Shelf::given(market(plant, seed))
}

/// The answer, and how the models did. Study I has none of the latter.
pub fn told(shelf: &Arc<Shelf>, id: &str) -> (Answer, Option<Compared>) {
    let study = map_crypto::models::study(ask(id), shelf.clone());
    judged(&*study, id)
}

pub fn judged(study: &dyn Study, id: &str) -> (Answer, Option<Compared>) {
    let question = register::asked(id);
    let work = study.work(None).unwrap();
    fits(study, &question, &work).unwrap();
    let (points, compared) = match work {
        Work::Points(points) => (points, None),
        Work::Rows(rows) => {
            let all = compare_fully(&rows.view(), &question.folds, question.model().unwrap(), &question);
            (all.points.clone(), Some(all))
        }
    };
    let answer = answer(&points, &question).unwrap_or_else(|why| panic!("{id} {why}"));
    println!(
        "{id}: {:.4} ± {:.4}, p {:.5}, by year {:?}, over line {:?}, missing {:?} of {}",
        answer.mean,
        answer.error,
        answer.p,
        answer
            .by_year
            .iter()
            .map(|y| (y.0, (y.2 * 1e4).round() / 1e4))
            .collect::<Vec<_>>(),
        compared.as_ref().and_then(|c| c.over_line),
        compared.as_ref().map(|c| c.missing),
        points.len(),
    );
    (answer, compared)
}

/// Found, and in every year.
pub fn found(shelf: &Arc<Shelf>, id: &str) -> Answer {
    let (answer, _) = told(shelf, id);
    assert!(
        answer.mean > 0.0 && answer.p < 0.001,
        "{id}: {} with p {}",
        answer.mean,
        answer.p
    );
    assert!(answer.by_year.iter().all(|y| y.2 > 0.0), "{id}: {:?}", answer.by_year);
    answer
}

pub fn not_found(shelf: &Arc<Shelf>, id: &str) {
    let (answer, _) = told(shelf, id);
    assert!(answer.p > 0.01, "{id}: {} with p {}", answer.mean, answer.p);
}
