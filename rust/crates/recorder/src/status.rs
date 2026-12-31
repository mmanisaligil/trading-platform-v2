//! What the recorder is doing right now, in words.

use std::{fmt::Write, fs, path::Path};

use serde_json::Value;

use crate::{
    disk::{days, size_of},
    is_running,
    keeper::STATUS,
    time::{SECOND, span, stamp},
};

/// The process that wrote the status last.
pub fn process(root: &Path) -> Option<u64> {
    let status: Value = serde_json::from_slice(&fs::read(root.join(STATUS)).ok()?).ok()?;
    status["process"].as_u64()
}

/// The text, and whether everything is as it should be.
pub fn status(root: &Path, now: i64) -> (String, bool) {
    let running = is_running(root);
    let status = fs::read(root.join(STATUS))
        .ok()
        .and_then(|text| serde_json::from_slice::<Value>(&text).ok());
    let Some(status) = status else {
        let text = if running {
            "The recorder is starting.\n"
        } else {
            "No recorder has run here.\n"
        };
        return (text.to_owned(), running);
    };
    let time = |v: &Value| v.as_i64().map_or("never".to_owned(), stamp);
    let mut text = String::new();
    let mut say = |line: String| writeln!(text, "{line}").expect("text grows");
    let shown = status["now"].as_i64().unwrap_or(0);
    let late = now - shown > 60 * SECOND;
    let mut good = running && !late;
    let gb = |v: &Value| v.as_u64().unwrap_or(0) as f64 / 1e9;
    if !running {
        let why = status["stopped"].as_str().unwrap_or("it ended without a goodbye");
        say(format!("NOT RUNNING. Last seen {}: {why}", stamp(shown)));
    } else if late {
        say(format!(
            "It runs (process {}), but last said so at {}. IT MAY HANG.",
            status["process"],
            stamp(shown)
        ));
    } else {
        let since = status["since"].as_i64().unwrap_or(now);
        say(format!(
            "Running since {} UTC, {} (process {})",
            stamp(since),
            span(now - since),
            status["process"]
        ));
    }
    for feed in status["feeds"].as_array().into_iter().flatten() {
        let name = feed["feed"].as_str().unwrap_or("?");
        let state = match &feed["state"] {
            Value::String(state) => match feed["late"].as_i64().unwrap_or(0) {
                late if late > 5 * SECOND => format!("{state}, BUT {} LATE (is the line full?)", span(late)),
                _ => state.clone(),
            },
            gap => {
                good = false;
                let trouble = gap["last_trouble"]
                    .as_str()
                    .map_or(String::new(), |t| format!(", last trouble: {t}"));
                format!(
                    "GAP since {}: {}{trouble}",
                    time(&gap["gap_since"]),
                    gap["why"].as_str().unwrap_or("?")
                )
            }
        };
        say(format!(
            "  {name:<13} {state}; {} messages, last {}",
            feed["messages"],
            time(&feed["last_message"])
        ));
        if feed["thrifty"] == true {
            say("                asks for a snapshot every half second only, because it was late".to_owned());
        }
        let gap = &feed["last_gap"];
        if gap.is_object() {
            let length = gap["to"].as_i64().unwrap_or(0) - gap["from"].as_i64().unwrap_or(0);
            let why = gap["why"].as_str().unwrap_or("?");
            say(format!(
                "                last gap from {}, {}: {why}",
                time(&gap["from"]),
                span(length)
            ));
        }
    }
    let rows = status["rows_today"].as_object().into_iter().flatten();
    let rows: Vec<String> = rows.map(|(kind, rows)| format!("{kind} {rows}")).collect();
    say(format!(
        "  today: {:.3} GB; rows since the start or midnight: {}",
        gb(&status["bytes_today"]),
        rows.join(", ")
    ));
    if status["thinned"] == true {
        say("  the day is large, so prices are thinned out until midnight UTC".to_owned());
    }
    let days = days(root);
    let all: u64 = days.iter().map(|day| size_of(&root.join(day))).sum();
    say(format!(
        "  all {} days: {:.2} GB; free on the disk: {:.0} GB",
        days.len(),
        all as f64 / 1e9,
        gb(&status["free"])
    ));
    let names = status["contracts"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str);
    say(format!("  contracts: {}", names.collect::<Vec<_>>().join(" ")));
    (text, good)
}
