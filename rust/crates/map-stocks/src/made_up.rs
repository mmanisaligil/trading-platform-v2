//! Days for the tests.

use stocks_live::{
    days::{Day, build_days},
    sizing::Side,
    strategies::Signal,
};
use us_session::{CalendarRow, Session, normalize_calendar};

/// Sessions from Tuesday 2024-01-02 on, `slots` bars long.
pub fn sessions(count: usize, slots: usize) -> Vec<Session> {
    let weekdays = (2..).filter(|d| !matches!(d % 7, 6 | 0)).take(count);
    let close = 9 * 60 + 30 + 5 * slots;
    let rows: Vec<CalendarRow> = weekdays
        .map(|d| CalendarRow {
            date: format!("2024-{:02}-{:02}", 1 + (d - 1) / 28, 1 + (d - 1) % 28),
            open: "09:30".into(),
            close: format!("{:02}:{:02}", close / 60, close % 60),
            session_open: None,
            session_close: None,
        })
        .collect();
    normalize_calendar(&rows)
}

/// The last of 16 sessions. The 15 before it are flat at 100 with a volume of 100 a bar.
pub fn day(bars: &[[f64; 4]]) -> Day {
    let sessions = sessions(16, bars.len());
    let mut rows = Vec::new();
    for (i, session) in sessions.iter().enumerate() {
        for (slot, bar) in bars.iter().enumerate() {
            let [o, h, l, c] = if i < 15 { [100.0; 4] } else { *bar };
            if c.is_finite() {
                rows.push([(session.open + slot as i64 * 300_000) as f64, o, h, l, c, 100.0]);
            }
        }
    }
    build_days(&rows, &sessions).pop().unwrap().unwrap()
}

pub fn signal(slot: usize, dir: Side, close: f64, stop: f64) -> Signal {
    Signal {
        slot,
        dir,
        close,
        stop,
        rel_vol: 2.0,
        vetoes: Vec::new(),
    }
}
