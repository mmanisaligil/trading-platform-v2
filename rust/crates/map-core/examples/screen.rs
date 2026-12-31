//! Writes `map/results.json`: every question of the map and where it stands, for the panel's Research screen.
//!
//! `cargo run --release -p map-core --example screen`, after every new answer. The verdicts are map-core's own; the screen
//! only shows them. `tests/screen.rs` fails while the file is older than the answers.
//!
//! An example and not a command of `map`, so that the fingerprint in the answers stays what it was.

use std::{fs, path::Path};

use lab_core::day::{DAY, HOUR};
use map_core::{
    Check, Family, Measure, Register, Standing, Use,
    answers::Answers,
    page::{Results, State},
};
use serde_json::{Value, json};

pub const FILE: &str = "map/results.json";
/// The roadmap's rule: a trade of its own earns at least this many times its cost.
const TIMES_ITS_COST: f64 = 4.0;

fn main() -> Result<(), String> {
    let root = lab_core::rules::repository(&std::env::current_dir().map_err(|e| e.to_string())?)
        .ok_or("start this inside the repository")?;
    fs::write(root.join(FILE), text(&root)?).map_err(|e| format!("{FILE}: {e}"))?;
    println!("{FILE} is written");
    Ok(())
}

/// The whole file, one question a line.
pub fn text(root: &Path) -> Result<String, String> {
    let file = root.join("map/register.json");
    let register = Register::parse(&fs::read_to_string(&file).map_err(|e| format!("{}: {e}", file.display()))?)?;
    let log = Answers::new(&root.join("map/answers.jsonl")).read()?;
    let results = Results::new(&register, &log)?;
    let mut last_day = String::new();
    let mut rows = Vec::new();
    for (q, state) in &results.states {
        let mut row = json!({
            "id": q.id, "family": q.family.name(), "asks": q.asks, "span": span(q.span_ms),
            "measure": match q.measure { Measure::Gain => "bp", Measure::Risk => "QLIKE", Measure::Chance => "Brier" },
        });
        let more = match state {
            State::Open => json!({"standing": "open"}),
            State::Void(why) => json!({"standing": "void", "why": why}),
            State::NoAnswer(why) => json!({"standing": "none", "why": why}),
            State::Answered(both) => {
                let (record, gate) = &**both;
                last_day = last_day.max(record.day.clone());
                let a = record.answer.as_ref().ok_or("an answer without numbers")?;
                let cost = record
                    .cost
                    .as_ref()
                    .filter(|_| q.measure == Measure::Gain)
                    .map(|c| c.bp);
                let smallest = a.smallest(register.hardest_mark(q.family));
                json!({
                    "standing": match gate.standing { Standing::Real => "real", Standing::Promising => "promising", Standing::NotReal => "not" },
                    "use": gate.becomes.map(|u| match u {
                        Use::OwnTrade => "trade", Use::Input => "input", Use::Timing => "timing", Use::PositionSize => "size",
                    }),
                    "mean": a.mean, "error": a.error, "p": a.p, "quarters": a.quarters, "last_year_kept": a.last_year_kept,
                    "cost": cost,
                    "failed": gate.checks.iter().filter(|(_, c)| *c == Check::No).map(|(name, _)| *name).collect::<Vec<_>>(),
                    // The smallest effect the test finds in 80% of all cases is larger than a tradable one.
                    "too_imprecise": cost.is_some_and(|c| smallest > TIMES_ITS_COST * c),
                })
            }
        };
        let row_fields = row.as_object_mut().expect("an object");
        row_fields.extend(more.as_object().expect("an object").clone());
        rows.push(row);
    }
    let bars: serde_json::Map<String, Value> = Family::ALL
        .iter()
        .filter(|f| register.length(**f) > 0)
        .map(|f| (f.name().to_owned(), json!(register.hardest_mark(*f))))
        .collect();
    let rows: Vec<String> = rows.iter().map(|row| format!("  {row}")).collect();
    Ok(format!(
        "{{\"register\":{},\"asked\":{},\"bars\":{},\"questions\":[\n{}\n]}}\n",
        json!(register.hash),
        json!(last_day),
        Value::from(bars),
        rows.join(",\n")
    ))
}

fn span(ms: i64) -> String {
    let (count, name) = match ms {
        _ if ms % DAY == 0 => (ms / DAY, "day"),
        _ if ms % HOUR == 0 => (ms / HOUR, "hour"),
        _ if ms % 60_000 == 0 => (ms / 60_000, "minute"),
        _ => (ms / 1000, "second"),
    };
    format!("{count} {name}{}", if count == 1 { "" } else { "s" })
}
