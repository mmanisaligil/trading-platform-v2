//! New York's clock and the session model say what the JavaScript says. `rust/oracle/macro.mjs` made `node.json`.

#[path = "../../../oracle/saved.rs"]
mod saved;

use std::sync::LazyLock;

use saved::lines;
use serde_json::{Value, json};
use us_session::{
    CalendarRow, Session, State, normalize_calendar, ny_offset_minutes, ny_to_utc_ms, regular_day_at, session_at,
};

static NODE: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("node.json")).unwrap());

const MINUTE: i64 = 60_000;
const DAY: i64 = 1440 * MINUTE;

fn parsed(name: &str) -> Value {
    serde_json::from_str(NODE[name].as_str().unwrap()).unwrap()
}

/// Every date from 1960 to 2030.
#[test]
fn the_clock_changes_on_the_same_dates() {
    let first: jiff::civil::Date = "1960-01-01".parse().unwrap();
    let mut changes = Vec::new();
    let mut last = 0;
    let mut dates = 0;
    for date in first.series(jiff::ToSpan::days(1)).take_while(|d| d.year() < 2031) {
        let offset = ny_offset_minutes(&date.to_string());
        if offset != last {
            changes.push(json!([date.to_string(), offset]));
        }
        last = offset;
        dates += 1;
    }
    assert_eq!(dates, NODE["dates"].as_i64().unwrap());
    assert_eq!(Value::from(changes), parsed("changes"));
}

fn days() -> Vec<Session> {
    let rows = parsed("rows");
    let row = |r: &Value| {
        let text = |name: &str| r[name].as_str().map(str::to_owned);
        CalendarRow {
            date: text("date").unwrap(),
            open: text("open").unwrap(),
            close: text("close").unwrap(),
            session_open: text("session_open"),
            session_close: text("session_close"),
        }
    };
    normalize_calendar(&rows.as_array().unwrap().iter().map(row).collect::<Vec<_>>())
}

#[test]
fn the_trading_days() {
    let ours: Vec<Value> = days()
        .iter()
        .map(|d| {
            json!({
                "date": d.date, "preOpen": d.pre_open, "open": d.open, "close": d.close,
                "postClose": d.post_close, "earlyClose": d.early_close,
            })
        })
        .collect();
    assert_eq!(Value::from(ours), parsed("days"));
}

/// One millisecond before and at every boundary, and every 41 minutes over nine months.
#[test]
fn the_state_at_any_moment() {
    let days = days();
    let mut moments = Vec::new();
    for d in &days {
        for t in [d.pre_open, d.open, d.close, d.post_close] {
            moments.extend([t - 1, t]);
        }
    }
    let end = days.last().unwrap().post_close + DAY;
    moments.extend((days[0].pre_open - DAY..end).step_by(41 * MINUTE as usize));
    let or_none = |t: Option<i64>| t.map_or("-".to_owned(), |t| t.to_string());
    let ours: Vec<String> = moments
        .iter()
        .map(|&t| {
            let now = session_at(t, &days);
            let state = match now.state {
                State::Pre => "PRE",
                State::Regular => "RTH",
                State::Post => "POST",
                State::Closed => "CLOSED",
            };
            let day = now.day.map_or("-", |d| &d.date);
            let regular = regular_day_at(t, &days).map_or("-", |d| &d.date);
            format!(
                "{t} {state} {day} {} {} {regular}",
                or_none(now.next_open),
                or_none(now.next_close)
            )
        })
        .collect();
    assert_eq!(ours.len() as u64, NODE["states"]["count"].as_u64().unwrap());
    assert_eq!(lines(&ours), NODE["states"]["hash"]);
}

#[test]
fn both_ways_to_write_a_time() {
    assert_eq!(ny_to_utc_ms("2024-07-01", "09:30"), ny_to_utc_ms("2024-07-01", "0930"));
    assert_eq!(ny_to_utc_ms("2024-07-01", "09:30"), 1_719_840_600_000); // 13:30 UTC
    std::panic::catch_unwind(|| ny_to_utc_ms("2024-02-30", "09:30")).unwrap_err();
}
