//! The stock hub's answers are what the panel's JavaScript says to the same input. `rust/oracle/stocks.mjs` made
//! `node.json`, and `rust/oracle/stocks-many.mjs` compares thousands more without saving them.

#[path = "../examples/answer.rs"]
mod answer;
#[path = "../../../oracle/saved.rs"]
mod saved;

use std::sync::LazyLock;

use answer::{Ask, answer};
use serde_json::{Map, Value, json};
use stocks_live::{sizing, strategies::Code, universe::UNIVERSE, verdicts::verdict};

static NODE: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("node.json")).unwrap());

/// An answer in the form that is compared, as `plain` in `rust/oracle/stock-answers.mjs`. Numbers become their bits.
fn plain(value: &Value, key: &str) -> Value {
    match value {
        Value::Null => Value::Null,
        _ if ["perpsError", "tapeError", "failed"].contains(&key) => true.into(),
        Value::Number(x) => {
            let x = x.as_f64().unwrap();
            if x == 0.0 && x.is_sign_negative() {
                "minus zero".into()
            } else {
                saved::bits(x).into()
            }
        }
        Value::Array(list) => list.iter().map(|v| plain(v, "")).collect(),
        Value::Object(map) => {
            let there = map.iter().map(|(k, v)| (k.clone(), plain(v, k)));
            Value::Object(there.filter(|(_, v)| !v.is_null()).collect())
        }
        other => other.clone(),
    }
}

/// Where two answers differ, Node's first.
fn differences(node: &Value, rust: &Value, at: &str, found: &mut Vec<String>) {
    let mut each = |keys: Vec<String>, of: &dyn Fn(&Value, &str) -> Value| {
        for key in keys {
            differences(&of(node, &key), &of(rust, &key), &format!("{at}.{key}"), found);
        }
    };
    match (node, rust) {
        (Value::Object(a), Value::Object(b)) => {
            let both: Map<String, Value> = a.iter().chain(b).map(|(k, _)| (k.clone(), Value::Null)).collect();
            each(both.keys().cloned().collect(), &|v, key| {
                v.get(key).cloned().unwrap_or_default()
            });
        }
        (Value::Array(a), Value::Array(b)) => {
            let of = |v: &Value, key: &str| v.get(key.parse::<usize>().unwrap()).cloned().unwrap_or_default();
            each((0..a.len().max(b.len())).map(|i| i.to_string()).collect(), &of);
        }
        (a, b) if a == b => {}
        (a, b) => found.push(format!("{at}: {a} / {b}")),
    }
}

/// Puts the texts back in place of their numbers.
fn with_texts(value: &mut Value, key: &str) {
    const FIELDS: [&str; 7] = ["calendar", "snapshots", "text", "info", "tickers", "premium", "book"];
    let text = |number: &mut Value| {
        if let Some(number_in_list) = number.as_u64() {
            *number = NODE["texts"][number_in_list as usize].clone();
        }
    };
    match value {
        Value::Object(map) if key != "question" => map.iter_mut().for_each(|(k, v)| with_texts(v, k)),
        Value::Array(pages) if key == "pages" => pages.iter_mut().for_each(text),
        _ if FIELDS.contains(&key) => text(value),
        _ => {}
    }
}

fn parsed(case: &Value, name: &str) -> Value {
    serde_json::from_str(case[name].as_str().unwrap()).unwrap()
}

fn rust(case: &Value) -> Value {
    let mut ask = parsed(case, "ask");
    with_texts(&mut ask, "");
    match answer(serde_json::from_value::<Ask>(ask).unwrap()) {
        Ok(value) => json!({ "ok": value }),
        Err(why) => json!({ "failed": why }),
    }
}

#[test]
fn every_answer_is_the_same() {
    let cases = NODE["cases"].as_array().unwrap();
    let mut wrong = Vec::new();
    let mut compared = 0;
    for case in cases.iter().filter(|case| case["stricter"].is_null()) {
        let mut found = Vec::new();
        differences(
            &plain(&parsed(case, "answer"), ""),
            &plain(&rust(case), ""),
            "",
            &mut found,
        );
        if let Some(first) = found.first() {
            wrong.push(format!("{}: {} differ, first {first}", case["name"], found.len()));
        }
        compared += 1;
    }
    assert!(wrong.is_empty(), "{} of {compared}:\n{}", wrong.len(), wrong.join("\n"));
    // Each kind of question is there, so that a file that lost its cases can't pass.
    for kind in ["days", "recon", "contract", "last", "watch", "plan", "levels"] {
        let start = format!("{{\"ask\":\"{kind}\"");
        let count = cases
            .iter()
            .filter(|c| c["ask"].as_str().unwrap().starts_with(&start))
            .count();
        assert!(count >= 13, "{count} cases of {kind}");
    }
}

/// JavaScript shows something for these. Rust says that the answer couldn't be read.
#[test]
fn a_garbled_answer_is_refused_as_a_whole() {
    let stricter = NODE["cases"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|c| c["stricter"] == true);
    let mut names = Vec::new();
    for case in stricter {
        let answer = rust(case);
        let refused = answer["failed"].is_string() || answer["ok"]["tapeError"].is_string();
        assert!(refused, "{}: {answer}", case["name"]);
        assert!(
            parsed(case, "answer")["failed"].is_null(),
            "{}: no longer an exception",
            case["name"]
        );
        names.push(case["name"].as_str().unwrap());
    }
    assert_eq!(
        names,
        [
            "days: a date that does not exist",
            "days: a time that does not exist",
            "days: a day that ends before it opens",
            "recon: null instead of snapshots",
            "recon: a list instead of snapshots",
            "recon: a snapshot with a price as text",
            "last: a list",
            "watch: a page that is a list",
        ]
    );
}

#[test]
fn the_fixed_lists_are_the_same() {
    let ours: Vec<String> = UNIVERSE
        .iter()
        .map(|(ticker, perp)| format!("{ticker} {perp}"))
        .collect();
    assert_eq!(NODE["universe"], ours.join(" "));
    let account = json!({
        "equityUsd": sizing::EQUITY,
        "marginPerPositionUsd": sizing::MARGIN_PER_POSITION,
        "leverage": sizing::LEVERAGE,
        "maxPositions": sizing::MAX_POSITIONS,
        "tp1Fraction": sizing::TP1_FRACTION,
        "breakEvenAfterTp1": true,
        "takerFee": sizing::TAKER_FEE,
        "makerFee": sizing::MAKER_FEE,
    });
    assert_eq!(plain(&NODE["account"], ""), plain(&account, ""));
    let verdicts = json!({ "E1": verdict(Code::E1), "E2": verdict(Code::E2), "E3": verdict(Code::E3) });
    assert_eq!(NODE["verdicts"], verdicts);
}
