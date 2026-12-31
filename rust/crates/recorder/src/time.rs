//! Our own time in milliseconds since 1970, and its days and hours in UTC.

use std::time::{SystemTime, UNIX_EPOCH};

pub const SECOND: i64 = 1000;
pub const HOUR: i64 = 3600 * SECOND;
pub const DAY: i64 = 24 * HOUR;

/// This PC's clock. Tests set it ahead, to see midnight pass.
#[derive(Clone, Copy, Debug, Default)]
pub struct Clock {
    pub ahead: i64,
}

impl Clock {
    pub fn now(self) -> i64 {
        let since = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("the clock is past 1970");
        i64::try_from(since.as_millis()).expect("a time in range") + self.ahead
    }
}

/// The first moment of the day that `ms` belongs to.
pub fn day_start(ms: i64) -> i64 {
    ms.div_euclid(DAY) * DAY
}

/// `2026-12-31`.
pub fn day(ms: i64) -> String {
    // Howard Hinnant's days to civil date, with years that begin in March.
    let z = ms.div_euclid(DAY) + 719_468;
    let era = z.div_euclid(146_097);
    let of_era = z.rem_euclid(146_097);
    let year = (of_era - of_era / 1460 + of_era / 36_524 - of_era / 146_096) / 365;
    let of_year = of_era - (365 * year + year / 4 - year / 100);
    let shifted = (5 * of_year + 2) / 153;
    let date = of_year - (153 * shifted + 2) / 5 + 1;
    let month = if shifted < 10 { shifted + 3 } else { shifted - 9 };
    let year = year + era * 400 + i64::from(month <= 2);
    format!("{year:04}-{month:02}-{date:02}")
}

/// The first moment of `2026-12-31`, or nothing if there is no such day.
pub fn parse_day(text: &str) -> Option<i64> {
    let mut parts = text.split('-').map(|part| part.parse::<i64>().ok());
    let (year, month, date) = (parts.next()??, parts.next()??, parts.next()??);
    if !(1970..=2200).contains(&year) || !(1..=12).contains(&month) || !(1..=31).contains(&date) {
        return None;
    }
    // Near enough to look for it, and the comparison refuses dates that don't exist.
    let near = ((year - 1970) * 365 + (year - 1969) / 4 + (month - 1) * 30 + date - 1) * DAY;
    (-3..=8).map(|off| near + off * DAY).find(|&ms| day(ms) == text)
}

/// `14` for any moment between 14:00 and 15:00.
pub fn hour(ms: i64) -> i64 {
    ms.rem_euclid(DAY) / HOUR
}

/// `2026-12-31 14:05:09`.
pub fn stamp(ms: i64) -> String {
    let second = ms.rem_euclid(DAY) / SECOND;
    let (h, m, s) = (second / 3600, second / 60 % 60, second % 60);
    format!("{} {h:02}:{m:02}:{s:02}", day(ms))
}

/// `45 s`, `12 min`, `5.5 h`.
pub fn span(ms: i64) -> String {
    match ms {
        i64::MIN..10_000 => format!("{:.1} s", ms as f64 / 1000.0),
        10_000..120_000 => format!("{} s", ms / 1000),
        120_000..7_200_000 => format!("{} min", ms / 60_000),
        _ => format!("{:.1} h", ms as f64 / HOUR as f64),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn days_go_there_and_back() {
        assert_eq!(day(0), "1970-01-01");
        assert_eq!(day(1_798_715_204_067), "2026-12-31");
        assert_eq!(stamp(1_798_715_204_067), "2026-12-31 11:06:44");
        for n in 0..80_000 {
            let ms = n * DAY;
            assert_eq!(parse_day(&day(ms)), Some(ms));
            assert_eq!(day(ms), day(ms + DAY - 1));
        }
        let last = (0..80_000).map(|n| day(n * DAY)).collect::<Vec<_>>();
        assert!(last.is_sorted() && last.contains(&"2028-02-29".to_owned()));
        for wrong in ["2027-02-29", "2026-13-01", "2026-1-1", "today", "", "../2026-01-01"] {
            assert_eq!(parse_day(wrong), None, "{wrong}");
        }
    }
}
