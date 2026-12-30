use std::{fmt, str::FromStr};

pub const HOUR: i64 = 3_600_000;
pub const DAY: i64 = 24 * HOUR;

/// A calendar date, as days since 1970-01-01.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Day(i32);

impl Day {
    /// Panics on a month or day that can't exist.
    pub const fn of(year: i32, month: i32, day: i32) -> Self {
        assert!(month >= 1 && month <= 12 && day >= 1 && day <= 31, "not a date");
        // Counts from March, so that the leap day comes last (Howard Hinnant's days_from_civil).
        let year = if month <= 2 { year - 1 } else { year };
        let era = year.div_euclid(400);
        let of_era = year.rem_euclid(400);
        let of_year = (153 * (month + if month > 2 { -3 } else { 9 }) + 2) / 5 + day - 1;
        Self(era * 146_097 + of_era * 365 + of_era / 4 - of_era / 100 + of_year - 719_468)
    }

    /// The UTC date of a moment.
    pub const fn at(ms: i64) -> Self {
        Self(ms.div_euclid(DAY) as i32)
    }

    /// Midnight UTC, in milliseconds since 1970.
    pub const fn start(self) -> i64 {
        self.0 as i64 * DAY
    }

    pub const fn plus(self, days: i32) -> Self {
        Self(self.0 + days)
    }

    /// Days from `earlier` to this one.
    pub const fn since(self, earlier: Self) -> i32 {
        self.0 - earlier.0
    }

    /// Year, month and day.
    pub const fn parts(self) -> (i32, i32, i32) {
        let z = self.0 + 719_468;
        let era = z.div_euclid(146_097);
        let of_era = z.rem_euclid(146_097);
        let years = (of_era - of_era / 1460 + of_era / 36_524 - of_era / 146_096) / 365;
        let of_year = of_era - (365 * years + years / 4 - years / 100);
        let shifted = (5 * of_year + 2) / 153;
        let month = if shifted < 10 { shifted + 3 } else { shifted - 9 };
        (
            years + era * 400 + if month <= 2 { 1 } else { 0 },
            month,
            of_year - (153 * shifted + 2) / 5 + 1,
        )
    }

    pub const fn year(self) -> i32 {
        self.parts().0
    }

    /// The first day of this date's month.
    pub const fn month(self) -> Self {
        self.plus(1 - self.parts().2)
    }

    pub const fn is_weekend(self) -> bool {
        matches!((self.0 + 4).rem_euclid(7), 0 | 6) // 1970-01-01 was a Thursday
    }

    pub const fn next_weekday(self) -> Self {
        let mut day = self.plus(1);
        while day.is_weekend() {
            day = day.plus(1);
        }
        day
    }
}

impl fmt::Display for Day {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let (year, month, day) = self.parts();
        write!(f, "{year:04}-{month:02}-{day:02}")
    }
}

impl FromStr for Day {
    type Err = String;

    /// `YYYY-MM-DD` and nothing else.
    fn from_str(text: &str) -> Result<Self, String> {
        let bad = || format!("not a date: {text}");
        let mut parts = text.split('-').map(|p| p.parse::<i32>().map_err(|_| bad()));
        let mut next = || parts.next().unwrap_or_else(|| Err(bad()));
        let (year, month, day) = (next()?, next()?, next()?);
        if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
            return Err(bad());
        }
        let date = Self::of(year, month, day);
        if date.to_string() == text { Ok(date) } else { Err(bad()) }
    }
}
