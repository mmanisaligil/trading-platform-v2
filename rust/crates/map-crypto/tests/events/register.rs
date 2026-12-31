//! The questions in docs/research/map/register/events.json are the ones the program answers.

use std::sync::Arc;

use facts::inputs::Inputs;
use map_core::Register;
use map_crypto::events::{ASKED, LIMIT, LIMIT_FREE_DAYS, market::Source, told};

use crate::made_up::Given;

const TEXT: &str = include_str!("../../../../../docs/research/map/register/events.json");
const WORDS: &str = include_str!("../../../../../docs/research/map/QUESTIONS.md");

#[test]
fn the_register_asks_what_the_program_answers() {
    let register = Register::parse(TEXT).expect("a register");
    assert_eq!(register.questions.len(), ASKED.len());
    for asked in ASKED {
        let (of, is) = (asked.question(), register.question(asked.id).expect("in the register"));
        assert_eq!(
            (is.study, is.family, is.measure, is.way, is.side, is.span_ms, is.market),
            (of.study, of.family, of.measure, of.way, of.side, of.span_ms, of.market),
            "{}",
            asked.id
        );
        assert_eq!(
            (&is.folds, is.least, is.least_days),
            (&of.folds, of.least, of.least_days),
            "{}",
            asked.id
        );
        // Word for word. E01 and E02 share a row, and the options of the table stand beside the words.
        assert!(WORDS.contains(&is.asks), "{}: {}", asked.id, is.asks);
        let equals = is.equals.clone().unwrap_or_default();
        if asked.compares() {
            let days = LIMIT.age / 86_400_000;
            let words = if asked.limit() == LIMIT_FREE_DAYS {
                format!("Each serves at most {} moments.", LIMIT_FREE_DAYS.moments)
            } else {
                format!(
                    "Each serves at most {} moments, all within {days} days after it.",
                    LIMIT.moments
                )
            };
            assert!(equals.contains(&words), "{}: {equals}", asked.id);
            let near = asked.limit().near;
            let bitcoin = if near.bitcoin.is_finite() {
                near.bitcoin.to_string()
            } else {
                "any distance".into()
            };
            let words = format!(
                "none may be further from the event than {} or {}% of the event's size, whichever is more, in size, {} in volatility and {bitcoin} in Bitcoin's move",
                near.size.0,
                100.0 * near.size.1,
                near.volatility
            );
            assert!(equals.contains(&words), "{}: {words} isn't in {equals}", asked.id);
        }
    }
}

#[test]
fn every_description_of_the_register_is_there() {
    let register = Register::parse(TEXT).expect("a register");
    let nothing: Arc<dyn Source> = Arc::new(Given::new(Inputs {
        from: 0,
        to: 0,
        coins: Vec::new(),
    }));
    let there: Vec<String> = told(&nothing)
        .iter()
        .map(|t| map_core::Description::id(t).to_owned())
        .collect();
    let named: Vec<String> = register.described.iter().map(|d| d.id.clone()).collect();
    assert_eq!(there, named);
}
