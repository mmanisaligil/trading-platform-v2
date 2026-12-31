//! Days as text and moments in milliseconds since 1970, in UTC. The lab has the same, but the window uses this part
//! and must not get the lab with it.

const DAY: i64 = 86_400_000;

/// `2027-02-01` as the moment it begins. Nothing else is accepted.
pub fn day(text: &str) -> Option<i64> {
    let mut parts = text.split('-').map(|p| p.parse::<i64>().ok());
    let (year, month, day) = (parts.next()??, parts.next()??, parts.next()??);
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    // Counts from March, so that the leap day comes last (Howard Hinnant's days_from_civil).
    let from_march = if month <= 2 { year - 1 } else { year };
    let of_year = (153 * ((month + 9) % 12) + 2) / 5 + day - 1;
    let of_era = from_march.rem_euclid(400);
    let days = from_march.div_euclid(400) * 146_097 + of_era * 365 + of_era / 4 - of_era / 100 + of_year - 719_468;
    let ms = days * DAY;
    (iso(ms).strip_suffix("T00:00:00.000Z") == Some(text)).then_some(ms)
}

/// `2027-02-01T15:10:00.000Z`. Two such texts are in the order of their moments.
pub fn iso(ms: i64) -> String {
    let (days, rest) = (ms.div_euclid(DAY) + 719_468, ms.rem_euclid(DAY));
    let of_era = days.rem_euclid(146_097);
    let year = (of_era - of_era / 1460 + of_era / 36_524 - of_era / 146_096) / 365;
    let of_year = of_era - (365 * year + year / 4 - year / 100);
    let from_march = (5 * of_year + 2) / 153;
    let (day, month) = (of_year - (153 * from_march + 2) / 5 + 1, (from_march + 2) % 12 + 1);
    let year = days.div_euclid(146_097) * 400 + year + i64::from(month <= 2);
    let (hour, minute, second) = (rest / 3_600_000, rest / 60_000 % 60, rest / 1000 % 60);
    format!(
        "{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}.{:03}Z",
        rest % 1000
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Counts every day of 80 years by hand and compares.
    #[test]
    fn every_day_has_its_date() {
        let mut ms = 0;
        for year in 1970..2050 {
            let leap = year % 4 == 0; // 2000 was one, and 2100 is far away
            let long = [31, if leap { 29 } else { 28 }, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
            for (month, days) in (1..).zip(long) {
                for date in 1..=days {
                    let text = format!("{year}-{month:02}-{date:02}");
                    assert_eq!(day(&text), Some(ms), "{text}");
                    assert_eq!(iso(ms + 54_601_007), format!("{text}T15:10:01.007Z"));
                    ms += DAY;
                }
            }
        }
    }

    #[test]
    fn what_is_no_date_is_refused() {
        for text in [
            "",
            "soon",
            "2027-2-1",
            "2027-02-29",
            "2027-13-01",
            "2027-02-00",
            "2027-02-01T00:00",
            "01.02.2027",
        ] {
            assert_eq!(day(text), None, "{text}");
        }
    }
}
