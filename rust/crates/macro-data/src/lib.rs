//! Rates, indexes, release days and US sessions, each with the moment it became known, after `lab/macro/`.
//! `store` has already cut them at the sealed date of the market that asks.
//!
//! Measured on 2023-2024 first-release dates: a day's Treasury yield reaches FRED the next business day, index
//! closes the same evening. The times here are never earlier.

mod fomc;
mod sessions;

use lab_core::{
    clock::Row,
    day::{DAY, Day},
};
use store::{Figure, Figures, Stocks};
pub use us_session::{Session, ny_to_utc_ms};

pub use sessions::{DaySession, sessions};

/// New York time on a date.
pub fn new_york(day: Day, time: &str) -> i64 {
    ny_to_utc_ms(&day.to_string(), time)
}

/// A daily figure and the moment it became known.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Known {
    pub known: i64,
    pub day: Day,
    pub value: f64,
}

impl Row for Known {
    fn known(&self) -> i64 {
        self.known
    }
    fn about(&self) -> i64 {
        self.day.start()
    }
    fn scaled(&self, factor: &mut dyn FnMut() -> f64) -> Self {
        Self {
            value: self.value * factor(),
            ..*self
        }
    }
    fn moved(&self, by: i64) -> Self {
        Self {
            known: self.known + by,
            day: Day::at(self.day.start() + by),
            ..*self
        }
    }
}

/// A daily series by its FRED name.
///
/// The dollar index is revised later (88% of its values, and 2% of its one-month directions), so it comes as
/// first published, from 2019 on. Yields since 2015 were never revised. A figure as first published (`first-`) is
/// known on the evening of that day.
pub fn figures(from: &Figures, id: &str) -> Result<Vec<Known>, String> {
    let next_morning = |day: Day| new_york(day.next_weekday(), "08:00"); // the Treasury posts its yields the evening before
    let same_evening = |day| new_york(day, "17:00");
    let id = if id == "DTWEXBGS" { "first-DTWEXBGS" } else { id };
    let known = |f: &Figure| {
        if id.starts_with("first-") {
            let missing = || format!("{id}: {} has no publication date", f.day);
            return f.published.map(same_evening).ok_or_else(missing);
        }
        let index = matches!(id, "NASDAQCOM" | "VIXCLS");
        Ok(if index {
            same_evening(f.day)
        } else {
            next_morning(f.day)
        })
    };
    let rows = from.series(id)?;
    rows.iter()
        .map(|f| {
            Ok(Known {
                known: known(f)?,
                day: f.day,
                value: f.value,
            })
        })
        .collect()
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Fomc,
    Cpi,
    Jobs,
}

/// A scheduled release. The date is public weeks ahead; `known` says one week.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Release {
    pub kind: Kind,
    pub day: Day,
    pub at: i64,
    pub known: i64,
}

/// Fed decisions, consumer prices and jobs reports, in order.
pub fn releases(from: &Figures) -> Result<Vec<Release>, String> {
    let seal = from.market().sealed_day();
    let fomc = fomc::days().filter(|&d| d < seal).collect();
    let mut all = Vec::new();
    for (kind, days, time) in [
        (Kind::Fomc, fomc, "14:00"),
        (Kind::Cpi, from.release_days("cpi")?, "08:30"),
        (Kind::Jobs, from.release_days("jobs")?, "08:30"),
    ] {
        all.extend(days.into_iter().map(|day| {
            let at = new_york(day, time);
            Release {
                kind,
                day,
                at,
                known: at - 7 * DAY,
            }
        }));
    }
    all.sort_by_key(|r| r.at);
    Ok(all)
}

/// US trading days before the sealed date, from Alpaca's calendar.
pub fn calendar(from: &Stocks) -> Result<Vec<Session>, String> {
    let rows: Vec<us_session::CalendarRow> = from
        .calendar()?
        .into_iter()
        .map(|r| us_session::CalendarRow {
            date: r.date,
            open: r.open,
            close: r.close,
            session_open: r.session_open,
            session_close: r.session_close,
        })
        .collect();
    Ok(us_session::normalize_calendar(&rows))
}
