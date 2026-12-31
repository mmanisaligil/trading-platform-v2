//! The register refuses what isn't meant, and nothing changes after it is frozen.

use lab_core::day::Day;
use map_core::{Family, Fold, Market, Measure, Model, Register, Way, folds, register::freeze};

const EXAMPLE: &str = include_str!("made-up/register.json");

fn refused(from: &str, to: &str) -> String {
    let changed = EXAMPLE.replacen(from, to, 1);
    assert_ne!(changed, EXAMPLE, "{from} isn't in the example");
    Register::parse(&changed).expect_err(to)
}

fn frozen() -> String {
    freeze(EXAMPLE, Day::of(2027, 1, 1)).unwrap()
}

#[test]
fn the_example_is_read() {
    let register = Register::parse(EXAMPLE).unwrap();
    assert!(!register.frozen);
    assert_eq!(register.questions.len(), 4);
    let q = register.question("A04").unwrap();
    assert_eq!(
        (q.measure, q.way, q.side, q.direction),
        (Measure::Gain, Way::Adds, 1, Some(1))
    );
    assert_eq!(q.span_ms, 3_600_000);
    assert_eq!(q.base.len(), 8, "@base stands for the whole group");
    assert_eq!(q.folds, folds(Market::Crypto));
    assert!(matches!(q.model(), Some(Model::Adds(_))));
    assert_eq!(register.question("F01").unwrap().model(), None);
    assert_eq!(register.length(Family::Risk), 2);
}

#[test]
fn the_years_are_those_of_the_design_page() {
    let year = |y: i32| Day::of(y, 1, 1).start();
    let crypto = folds(Market::Crypto);
    assert_eq!(crypto.len(), 3);
    assert_eq!(
        crypto[1],
        Fold {
            learn: (year(2020), year(2022)),
            score: (year(2022), year(2023))
        }
    );
    let stocks = folds(Market::Stocks);
    assert_eq!(
        (stocks[0].learn.0, stocks[0].score.0, stocks[3].score.1),
        (year(2016), year(2018), year(2022))
    );
}

#[test]
fn faults_are_refused() {
    for (from, to, why) in [
        ("\"asks\": \"Does Bitcoin", "\"askes\": \"Does Bitcoin", "unknown field"),
        ("\"id\": \"D13\"", "\"id\": \"a04\"", "twice"),
        ("\"id\": \"D13\"", "\"id\": \"../D13\"", "letters"),
        ("\"id\": \"D13\"", "\"id\": \"Overview\"", "letters"),
        ("\"span\": \"1h\"", "\"span\": \"an hour\"", "span"),
        ("\"span\": \"1h\"", "\"span\": \"0h\"", "span"),
        ("\"share\": 0.05", "\"share\": 0.06", "0.10"),
        ("[\"@base\"]", "[\"@bse\"]", "group"),
        ("\"new\": [\"btc-move-1h-in-units\"]", "\"new\": [\"hour\"]", "twice"),
        ("\"new\": [\"btc-move-1h-in-units\"]", "\"new\": []", "needed"),
        ("\"learner\": \"line\",\n", "", "learner"),
        ("\"side\": 1,", "\"side\": 0,", "side"),
        ("\"side\": 1,", "\"side\": 2,", "side"),
        ("\"folds\": \"crypto\",", "\"folds\": \"crypt\",", "folds"),
        ("\"folds\": \"crypto\",", "\"folds\": \"crypto-all\",", "learning time"),
        ("\"market\": \"crypto\"", "\"market\": \"stocks\"", "years"),
        ("\"least\": 200", "\"least\": 0", "least"),
        (
            "[\"2023-01-01\", \"2024-01-01\"]",
            "[\"2023-01-01\", \"2024-02-01\"]",
            "years",
        ),
        (
            "[\"2021-01-01\", \"2022-01-01\"]",
            "[\"2020-12-01\", \"2022-01-01\"]",
            "scored time",
        ),
        ("\"event\": \"First", "\"moments\": \"First", "duplicate"),
        ("\"version\": 1", "\"version\": 2", "version"),
    ] {
        let said = refused(from, to);
        assert!(said.contains(why), "{to}: {said}");
    }
}

#[test]
fn nothing_is_answered_before_freezing() {
    let register = Register::parse(EXAMPLE).unwrap();
    assert!(register.may_answer("A04").unwrap_err().contains("frozen"));
    let register = Register::parse(&frozen()).unwrap();
    assert_eq!(register.may_answer("A04").unwrap().id, "A04");
    assert!(
        register
            .may_answer("A05")
            .unwrap_err()
            .contains("isn't in the register")
    );
    assert!(register.may_answer("B-table").unwrap_err().contains("described"));
    assert!(freeze(&frozen(), Day::of(2027, 1, 2)).is_err(), "only once");
}

/// Every single covered word matters, and the layout doesn't.
#[test]
fn a_change_after_freezing_is_noticed() {
    let frozen = frozen();
    for (from, to) in [
        ("\"least\": 200", "\"least\": 199"),
        ("Ether follows", "Ether leads"),
        ("\"share\": 0.05", "\"share\": 0.04"),
        ("\"hour\"", "\"minute\""),
        ("worst fall", "best fall"),
        ("\"2020-01-01\"", "\"2020-01-02\""),
    ] {
        let changed = frozen.replacen(from, to, 1);
        assert_ne!(changed, frozen, "{from}");
        assert!(Register::parse(&changed).unwrap_err().contains("changed after"), "{to}");
    }
    let packed = serde_json::from_str::<serde_json::Value>(&frozen).unwrap().to_string();
    assert_eq!(
        Register::parse(&packed).unwrap().hash,
        Register::parse(&frozen).unwrap().hash
    );
    let note = frozen.replacen("An example", "Another example", 1);
    assert!(Register::parse(&note).is_ok(), "a note may change");
}

/// Without an answer the page still tells about outcomes that are missing.
#[test]
fn a_page_without_an_answer_shows_what_is_missing() {
    use map_core::{Compared, answers::Record, page};
    let register = Register::parse(EXAMPLE).unwrap();
    let record = Record {
        register: register.hash.clone(),
        sources: String::new(),
        commit: None,
        data: String::new(),
        data_words: "Made up".into(),
        day: "2026-12-31".into(),
        answer: None,
        too_few: None,
        compared: Some(Compared {
            missing: 7,
            no_outcome: 3,
            ..Compared::default()
        }),
        cost: None,
    };
    let mut results = page::Results::new(&register, &map_core::answers::Log::default()).unwrap();
    let state = results.states.iter_mut().find(|(q, _)| q.id == "A04").unwrap();
    state.1 = page::State::NoAnswer("too few dates".into());
    let page = page::question(&results, "A04", &[record]).unwrap();
    assert!(page.contains("Can't be answered:** too few dates"), "{page}");
    assert!(page.contains("**3 of them have every fact and no outcome.**"), "{page}");
}
