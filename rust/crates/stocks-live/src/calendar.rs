//! Alpaca's calendar as trading days, and the phases of the US market they make. `us-session` knows the clock.

use serde::{Deserialize, Serialize};
use us_session::{CalendarRow, Session, State, normalize_calendar, session_at};

use crate::read::{ALPACA, Unreadable, is_date, is_time, json};

/// A trading day the way the page keeps it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TradingDay {
    pub date: String,
    pub pre_open: i64,
    pub open: i64,
    pub close: i64,
    pub post_close: i64,
    pub early_close: bool,
}

impl From<&Session> for TradingDay {
    fn from(s: &Session) -> TradingDay {
        TradingDay {
            date: s.date.clone(),
            pre_open: s.pre_open,
            open: s.open,
            close: s.close,
            post_close: s.post_close,
            early_close: s.early_close,
        }
    }
}

impl From<TradingDay> for Session {
    fn from(d: TradingDay) -> Session {
        Session {
            date: d.date,
            pre_open: d.pre_open,
            open: d.open,
            close: d.close,
            post_close: d.post_close,
            early_close: d.early_close,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Market {
    #[serde(rename = "PRE")]
    Pre,
    #[serde(rename = "RTH")]
    Open,
    #[serde(rename = "POST")]
    Post,
    #[serde(rename = "CLOSED")]
    Closed,
}

impl From<State> for Market {
    fn from(state: State) -> Market {
        match state {
            State::Pre => Market::Pre,
            State::Regular => Market::Open,
            State::Post => Market::Post,
            State::Closed => Market::Closed,
        }
    }
}

/// The market from one moment to the next change. The first phase has no start.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Phase {
    pub from: Option<i64>,
    pub state: Market,
    /// The trading day it belongs to, none when closed.
    pub day: Option<TradingDay>,
    pub next_open: Option<i64>,
    pub next_close: Option<i64>,
}

/// Trading days in order. A row with a date or time that doesn't exist, or a day that ends before it begins, spoils
/// the whole calendar: `us-session` would stop on it, and JavaScript would count with NaN.
pub fn sessions(calendar: &str) -> Result<Vec<Session>, Unreadable> {
    #[derive(Deserialize)]
    struct Row {
        date: String,
        open: String,
        close: String,
        session_open: Option<String>,
        session_close: Option<String>,
    }
    let rows: Vec<Row> = json(calendar, ALPACA)?;
    let good = |r: &Row| {
        let times = [
            Some(&r.open),
            Some(&r.close),
            r.session_open.as_ref(),
            r.session_close.as_ref(),
        ];
        is_date(&r.date) && times.into_iter().flatten().all(|t| is_time(t))
    };
    if !rows.iter().all(good) {
        return Err(ALPACA);
    }
    let rows: Vec<CalendarRow> = rows
        .into_iter()
        .map(|r| CalendarRow {
            date: r.date,
            open: r.open,
            close: r.close,
            session_open: r.session_open,
            session_close: r.session_close,
        })
        .collect();
    let days = normalize_calendar(&rows);
    let forward = |d: &Session| d.pre_open <= d.open && d.open < d.close && d.close <= d.post_close;
    if days.iter().all(forward) {
        Ok(days)
    } else {
        Err(ALPACA)
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct TradingDays {
    pub days: Vec<TradingDay>,
    pub phases: Vec<Phase>,
}

/// The days and the state at every moment, so that the page only has to look it up.
pub fn trading_days(calendar: &str) -> Result<TradingDays, Unreadable> {
    let days = sessions(calendar)?;
    let mut times: Vec<i64> = days
        .iter()
        .flat_map(|d| [d.pre_open, d.open, d.close, d.post_close])
        .collect();
    times.sort_unstable();
    times.dedup();
    let phase = |from: Option<i64>, at: i64| {
        let now = session_at(at, &days);
        Phase {
            from,
            state: now.state.into(),
            day: now.day.map(TradingDay::from),
            next_open: now.next_open,
            next_close: now.next_close,
        }
    };
    let before = times.first().map(|&first| phase(None, first - 1));
    Ok(TradingDays {
        phases: before
            .into_iter()
            .chain(times.iter().map(|&t| phase(Some(t), t)))
            .collect(),
        days: days.iter().map(TradingDay::from).collect(),
    })
}
