//! New York time and US trading sessions, after `src/markets/us-session.js`. One copy for the lab and the panel.
//!
//! The trading day comes from Alpaca's calendar, never from fixed hours: it carries holidays and early closes,
//! and daylight saving moves the regular session between 13:30-20:00 and 14:30-21:00 UTC. Clocks change at two
//! on a Sunday, when no session is open, so one offset per date is exact.

use std::sync::LazyLock;

use jiff::{
    Timestamp, civil,
    tz::{Offset, TimeZone},
};

const MINUTE: i64 = 60_000;

static NEW_YORK: LazyLock<TimeZone> =
    LazyLock::new(|| TimeZone::get("America/New_York").expect("jiff carries the time zones"));

/// Milliseconds since 1970 of a wall-clock time read as UTC. Panics on a date or time that doesn't exist.
fn utc(date: &str, hour: i8, minute: i8) -> i64 {
    let date: civil::Date = date.parse().unwrap_or_else(|_| panic!("not a date: {date}"));
    Offset::UTC
        .to_timestamp(date.at(hour, minute, 0, 0))
        .expect("a time in range")
        .as_millisecond()
}

/// Minutes east of UTC for New York on a date (`YYYY-MM-DD`): -240 in summer, -300 in winter.
pub fn ny_offset_minutes(date: &str) -> i64 {
    let noon = Timestamp::from_millisecond(utc(date, 16, 0)).expect("a time in range");
    i64::from(NEW_YORK.to_offset(noon).seconds()) / 60
}

/// New York wall-clock time (`HH:MM` or `HHMM`) in milliseconds since 1970.
pub fn ny_to_utc_ms(date: &str, time: &str) -> i64 {
    let digits = time.replace(':', "");
    let part = |range| digits.get(range).and_then(|p: &str| p.parse().ok());
    let (Some(hour), Some(minute)) = (part(0..2), part(2..4)) else {
        panic!("not a time: {time}")
    };
    utc(date, hour, minute) - ny_offset_minutes(date) * MINUTE
}

/// A day as Alpaca's calendar gives it, in New York time.
#[derive(Clone, Debug)]
pub struct CalendarRow {
    pub date: String,
    pub open: String,
    pub close: String,
    pub session_open: Option<String>,
    pub session_close: Option<String>,
}

/// A trading day, in milliseconds since 1970.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Session {
    pub date: String,
    pub pre_open: i64,
    pub open: i64,
    pub close: i64,
    pub post_close: i64,
    pub early_close: bool,
}

/// Trading days in order.
pub fn normalize_calendar(rows: &[CalendarRow]) -> Vec<Session> {
    let mut days: Vec<Session> = rows
        .iter()
        .map(|r| Session {
            date: r.date.clone(),
            pre_open: ny_to_utc_ms(&r.date, r.session_open.as_deref().unwrap_or("0400")),
            open: ny_to_utc_ms(&r.date, &r.open),
            close: ny_to_utc_ms(&r.date, &r.close),
            post_close: ny_to_utc_ms(&r.date, r.session_close.as_deref().unwrap_or("2000")),
            early_close: r.close != "16:00",
        })
        .collect();
    days.sort_by_key(|d| d.open);
    days
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum State {
    /// 04:00 to the opening.
    Pre,
    /// Regular hours.
    Regular,
    /// To 20:00, or 17:00 after an early close.
    Post,
    Closed,
}

#[derive(Clone, Copy, Debug)]
pub struct Now<'a> {
    pub state: State,
    /// The trading day this moment belongs to; none when closed.
    pub day: Option<&'a Session>,
    pub next_open: Option<i64>,
    pub next_close: Option<i64>,
}

/// The last day whose pre-market had begun.
fn latest(ms: i64, days: &[Session]) -> Option<&Session> {
    days[..days.partition_point(|d| d.pre_open <= ms)].last()
}

/// `days` in order, from [`normalize_calendar`].
pub fn session_at(ms: i64, days: &[Session]) -> Now<'_> {
    let day = latest(ms, days).filter(|d| ms < d.post_close);
    let state = match day {
        None => State::Closed,
        Some(d) if ms < d.open => State::Pre,
        Some(d) if ms < d.close => State::Regular,
        Some(_) => State::Post,
    };
    let next = days.iter().find(|d| d.open > ms);
    let next_close = if state == State::Regular { day } else { next }.map(|d| d.close);
    Now {
        state,
        day,
        next_open: next.map(|d| d.open),
        next_close,
    }
}

/// The trading day whose regular session contains this moment.
pub fn regular_day_at(ms: i64, days: &[Session]) -> Option<&Session> {
    latest(ms, days).filter(|d| ms >= d.open && ms < d.close)
}
