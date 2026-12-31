//! This module's part of the register, written from the same entries that the studies run on (docs/research/map/register/models.json).

use map_core::{Learner, Question, Register, model::Model};
use serde_json::{Map, Value, json};

use super::{
    ask::{ALL, After, Ask, Folds, How, Span, Who},
    described,
};

fn who(ask: &Ask) -> &'static str {
    match ask.who {
        Who::Ether => "Ether's contract",
        Who::Leaders => "Bitcoin and Ether together",
        Who::Busy => "The 50 busy coins, averaged at each moment",
        Who::Grown => {
            "The busy coins without Bitcoin and Ether whose contract is at least 130 days old, averaged at each moment"
        }
        Who::Market => "The market of the busy coins without Bitcoin and Ether: one number for each moment",
    }
}

fn moments(ask: &Ask) -> &'static str {
    match (ask.every, ask.folds) {
        (1, Folds::From2021) => "Every full hour UTC from 2021 on",
        (1, Folds::Late) => "Every full hour UTC from December 2021 on",
        (1, _) => "Every full hour UTC",
        (4, _) => "Every fourth full hour UTC (0, 4, 8, 12, 16 and 20 o'clock)",
        (_, Folds::Late) => "Every midnight UTC from December 2021 on",
        _ => "Every midnight UTC",
    }
}

fn outcome(ask: &Ask) -> String {
    let span = match ask.span {
        Span::H4 => "four hours",
        Span::D1 => "24 hours",
        Span::W1 => "seven days",
    };
    match ask.after {
        After::Move => format!("Move over the next {span}, entered at the first price after the decision"),
        After::Volatility => format!("Volatility of the next {span}: root of the average squared hourly move"),
        After::Spread => format!("Standard deviation of the coins' moves over the next {span}"),
        After::VolatilityTop => {
            format!(
                "1 if the volatility of the next {span} is in the top fifth of the 90 days before the decision, else 0"
            )
        }
        After::VolatilityMiddle => {
            format!(
                "1 if the volatility of the next {span} is in the middle three fifths of the 90 days before the decision, else 0"
            )
        }
        After::SpreadTop => format!(
            "1 if the standard deviation of the coins' moves over the next {span} is in the top fifth of the 90 days before the \
             decision, else 0"
        ),
        After::Fall => {
            format!("1 if the price falls by more than one unit within the next {span}, from start to end, else 0")
        }
        After::Large => {
            format!(
                "1 if the price moves by more than one unit over the next {span}, up or down, from start to end, else 0"
            )
        }
        After::Trades => format!(
            "Average result of buying the tenth of the coins with the best forecasts, with equal money, a stop at one unit and a target at \
             two, closed after {span}: chosen by the trees that learned the result, minus chosen by the trees that learned the \
             direction. A bar that touches both stop and target is a stop"
        ),
    }
}

fn question(ask: &Ask) -> Value {
    let family = if matches!(ask.after, After::Move | After::Trades) {
        "money"
    } else {
        "risk"
    };
    let measure = match ask.measure() {
        map_core::Measure::Gain => "gain",
        map_core::Measure::Risk => "risk",
        map_core::Measure::Chance => "chance",
    };
    let (way, learner) = match ask.how {
        How::Adds(Learner::Line) => ("adds", Some("line")),
        How::Adds(Learner::Trees) => ("adds", Some("trees")),
        How::TreesBeatLine => ("trees-beat-line", None),
        How::BestTenth => ("own", None),
    };
    let mut all = Map::new();
    let mut put = |name: &str, value: Value| all.insert(name.to_owned(), value);
    put("id", json!(ask.id));
    put("study", json!(ask.study().to_string()));
    put("family", json!(family));
    put("asks", json!(ask.asks));
    put("measure", json!(measure));
    put("way", json!(way));
    if let Some(learner) = learner {
        put("learner", json!(learner));
    }
    put("side", json!(i8::from(ask.how != How::BestTenth)));
    put("span", json!(ask.span.text()));
    put("who", json!(who(ask)));
    put("market", json!("crypto"));
    put("moments", json!(moments(ask)));
    put("outcome", json!(outcome(ask)));
    put("folds", json!(ask.folds.name()));
    put("least", json!(ask.least));
    put("base", json!(ask.base));
    put("new", json!(ask.new));
    Value::Object(all)
}

/// The part as it is on disk. The coordinating session puts it together with the others.
pub fn part() -> String {
    let folds: Map<String, Value> = (Folds::ALL.iter())
        .map(|f| {
            let years = f
                .days()
                .iter()
                .map(|[a, b, c, d]| json!({ "learn": [a, b], "score": [c, d] }));
            (f.name().to_owned(), years.collect())
        })
        .collect();
    let all = json!({
        "version": 1,
        "frozen": false,
        "note": "The questions of rust/crates/map-crypto/src/models. Written by: cargo run -p map-crypto --example models -- register",
        "families": { "money": { "share": 0.05 }, "timing": { "share": 0.025 }, "risk": { "share": 0.025 } },
        "folds": folds,
        "facts": {},
        "questions": ALL.iter().map(question).collect::<Vec<_>>(),
        "described": described::ENTRIES.iter().map(|&(id, study, asks, who)| {
            json!({ "id": id, "study": study, "asks": asks, "who": who, "market": "crypto" })
        }).collect::<Vec<_>>(),
    });
    serde_json::to_string_pretty(&all).expect("a register") + "\n"
}

/// The same, read as the judge reads it.
pub fn read() -> Register {
    Register::parse(&part()).expect("the part is a whole register")
}

/// The question as the judge knows it.
pub fn asked(id: &str) -> Question {
    read()
        .question(id)
        .unwrap_or_else(|| panic!("no question {id}"))
        .clone()
}

/// Which two models are compared. None for study I.
pub fn model(ask: &Ask) -> Option<Model> {
    match ask.how {
        How::Adds(learner) => Some(Model::Adds(learner)),
        How::TreesBeatLine => Some(Model::TreesBeatLine),
        How::BestTenth => None,
    }
}
