//! What the made-up markets of all three studies need.
#![allow(dead_code)]

use map_core::{
    Compared, Fold, Question, Register, Study, Work, compare_fully,
    judge::{Answer, answer},
    study::{fits, leaks},
};

/// The part of the register that a session hands over.
pub fn question(part: &str, id: &str) -> Question {
    let register = Register::parse(part).expect("the register's part can be read");
    register.question(id).expect("the question is there").clone()
}

pub struct Judged {
    pub answer: Answer,
    /// None for events.
    pub compared: Option<Compared>,
}

/// The whole way of `map ask`, without the leak check.
pub fn judge(study: &dyn Study, question: &Question) -> Judged {
    let work = study.work(None).expect("made-up data is always there");
    fits(study, question, &work).unwrap();
    let (points, compared) = match &work {
        Work::Points(points) => (points.clone(), None),
        Work::Rows(rows) => {
            let model = question.model().expect("rows belong to a model");
            let all = compare_fully(&rows.view(), &question.folds, model, question);
            (all.points.clone(), Some(all))
        }
    };
    let answer = answer(&points, question).unwrap_or_else(|few| panic!("{}: {few}", question.id));
    Judged { answer, compared }
}

pub fn found_leaks(study: &dyn Study, question: &Question) -> Vec<String> {
    let work = study.work(None).unwrap();
    leaks(study, question, &work).unwrap()
}

pub fn with_folds(question: Question, folds: Vec<Fold>, least: usize) -> Question {
    Question {
        folds,
        least,
        least_days: least,
        least_learned: 60,
        ..question
    }
}

/// What a fact with this effect for each of its own scatters earns, when a position is the forecast over its usual size, cut at 1:
/// the average of |z| × min(|z| ÷ 0.798, 1).
pub fn earns(effect: f64) -> f64 {
    let steps = 100_000;
    let (mut sum, usual) = (0.0, (2.0 / std::f64::consts::PI).sqrt());
    for i in 0..steps {
        let z = 8.0 * (f64::from(i) + 0.5) / f64::from(steps);
        let density = (-z * z / 2.0).exp() * usual;
        sum += density * z * (z / usual).min(1.0) * 8.0 / f64::from(steps);
    }
    effect * sum
}

/// Slope of y on each new fact by itself, over the rows where both are known.
pub fn slope(work: &Work, fact: usize) -> f64 {
    let Work::Rows(rows) = work else { panic!("no rows") };
    let known: Vec<(f64, f64)> = (rows.view().iter())
        .map(|r| (f64::from(r.new[fact]), f64::from(r.y)))
        .filter(|(x, y)| x.is_finite() && y.is_finite())
        .collect();
    let n = known.len() as f64;
    let middle = known.iter().fold((0.0, 0.0), |s, p| (s.0 + p.0 / n, s.1 + p.1 / n));
    let both: f64 = known.iter().map(|p| (p.0 - middle.0) * (p.1 - middle.1)).sum();
    let own: f64 = known.iter().map(|p| (p.0 - middle.0).powi(2)).sum();
    both / own
}

/// For the questions of `models`: a made-up market, and the answer of one question on it.
pub mod models {
    use std::sync::Arc;

    use map_core::{Answer, Compared, Study};
    use map_crypto::models::{
        ask::ask,
        made_up::{Plant, market},
        market::Shelf,
        register,
    };

    use super::{Judged, judge};

    pub fn shelf(plant: Plant, seed: u64) -> Arc<Shelf> {
        Shelf::given(market(plant, seed))
    }

    /// The answer, and how the models did. Study I has none of the latter.
    pub fn told(shelf: &Arc<Shelf>, id: &str) -> (Answer, Option<Compared>) {
        judged(&*map_crypto::models::study(ask(id), shelf.clone()), id)
    }

    pub fn judged(study: &dyn Study, id: &str) -> (Answer, Option<Compared>) {
        let Judged { answer, compared } = judge(study, &register::asked(id));
        println!(
            "{id}: {:.4} ± {:.4}, p {:.5}, by year {:?}, over line {:?}, missing {:?}",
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
}
