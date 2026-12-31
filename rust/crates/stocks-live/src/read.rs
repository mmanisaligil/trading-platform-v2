//! Reads the exchanges' answers with JavaScript's rules, so that odd input gives the same odd number.
//!
//! An answer that isn't what was asked for at all is refused as a whole ([`Unreadable`]). The JavaScript goes a little
//! further with such an answer before it fails.

use std::fmt;

use serde::{Deserialize, Deserializer, de::DeserializeOwned};

/// Whose answer couldn't be read. The words are for the screen.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Unreadable(pub &'static str);

impl fmt::Display for Unreadable {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.0)
    }
}

impl std::error::Error for Unreadable {}

pub(crate) const BINANCE: Unreadable = Unreadable("Binance answered with something other than the data asked for");
pub(crate) const ALPACA: Unreadable = Unreadable("Alpaca answered with something other than the data asked for");

pub(crate) fn json<T: DeserializeOwned>(text: &str, or: Unreadable) -> Result<T, Unreadable> {
    serde_json::from_str(text).map_err(|_| or)
}

/// A value that should be a number and may be written as text.
#[derive(Clone, Debug, Deserialize)]
#[serde(untagged)]
pub(crate) enum Raw {
    Number(f64),
    Text(String),
    Other(serde::de::IgnoredAny),
}

impl Raw {
    /// `Number(x)`, except for `true` and lists, which no exchange sends as a number.
    pub(crate) fn number(&self) -> f64 {
        match self {
            Raw::Number(x) => *x,
            Raw::Text(text) => number(text),
            Raw::Other(_) => f64::NAN,
        }
    }

    /// `parseFloat(x)`.
    pub(crate) fn parse_float(&self) -> f64 {
        match self {
            Raw::Number(x) => *x,
            Raw::Text(text) => parse_float(text),
            Raw::Other(_) => f64::NAN,
        }
    }
}

/// `parseFloat(x)` of a field that may be missing.
pub(crate) fn float(value: Option<&Raw>) -> f64 {
    value.map_or(f64::NAN, Raw::parse_float)
}

/// A number as JavaScript calculates with it: null counts as 0, a missing field as NaN.
#[derive(Clone, Copy, Debug)]
pub struct Cell(pub f64);

impl Default for Cell {
    fn default() -> Cell {
        Cell(f64::NAN)
    }
}

impl<'de> Deserialize<'de> for Cell {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Cell, D::Error> {
        Ok(Cell(Option::<Raw>::deserialize(from)?.map_or(0.0, |raw| raw.number())))
    }
}

/// A number from the page, where null stands for "not a number".
#[derive(Clone, Copy, Debug)]
pub struct Maybe(pub f64);

impl Default for Maybe {
    fn default() -> Maybe {
        Maybe(f64::NAN)
    }
}

impl<'de> Deserialize<'de> for Maybe {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Maybe, D::Error> {
        Ok(Maybe(Option::<f64>::deserialize(from)?.unwrap_or(f64::NAN)))
    }
}

/// Counts as true in JavaScript: neither missing, nor 0, nor NaN.
pub(crate) fn truthy(x: Option<f64>) -> Option<f64> {
    x.filter(|x| *x != 0.0 && !x.is_nan())
}

fn is_space(c: char) -> bool {
    c.is_whitespace() || c == '\u{feff}'
}

/// The longest start of the text that is a decimal number, as the length in bytes.
fn decimal(text: &str) -> Option<usize> {
    let bytes = text.as_bytes();
    let digits = |from: usize| bytes[from..].iter().take_while(|b| b.is_ascii_digit()).count();
    let mut at = usize::from(matches!(bytes.first(), Some(b'+' | b'-')));
    if text[at..].starts_with("Infinity") {
        return Some(at + 8);
    }
    let whole = digits(at);
    at += whole;
    if bytes.get(at) == Some(&b'.') {
        let part = digits(at + 1);
        if whole + part == 0 {
            return None;
        }
        at += 1 + part;
    } else if whole == 0 {
        return None;
    }
    if matches!(bytes.get(at), Some(b'e' | b'E')) {
        let sign = usize::from(matches!(bytes.get(at + 1), Some(b'+' | b'-')));
        let power = digits(at + 1 + sign);
        if power > 0 {
            at += 1 + sign + power;
        }
    }
    Some(at)
}

fn parse_float(text: &str) -> f64 {
    let text = text.trim_start_matches(is_space);
    decimal(text).map_or(f64::NAN, |end| text[..end].parse().expect("a decimal number"))
}

/// `Number(text)`. Text with 0x, 0o or 0b in front isn't read.
fn number(text: &str) -> f64 {
    let text = text.trim_matches(is_space);
    match decimal(text) {
        _ if text.is_empty() => 0.0,
        Some(end) if end == text.len() => text.parse().expect("a decimal number"),
        _ => f64::NAN,
    }
}

const DAY: i64 = 86_400_000;

/// Days since 1970 (Howard Hinnant's `days_from_civil`). A day past the end of a month runs into the next.
fn days(year: i64, month: i64, day: i64) -> i64 {
    let year = if month <= 2 { year - 1 } else { year };
    let era = year.div_euclid(400);
    let of_era = year.rem_euclid(400);
    let of_year = (153 * ((month + 9) % 12) + 2) / 5 + day - 1;
    era * 146_097 + of_era * 365 + of_era / 4 - of_era / 100 + of_year - 719_468
}

/// `new Date(ms).toISOString()`, for the years 0 to 9999.
pub fn iso(ms: i64) -> String {
    let z = ms.div_euclid(DAY) + 719_468;
    let of_day = ms.rem_euclid(DAY);
    let era = z.div_euclid(146_097);
    let of_era = z.rem_euclid(146_097);
    let year_of_era = (of_era - of_era / 1460 + of_era / 36_524 - of_era / 146_096) / 365;
    let of_year = of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let shifted = (5 * of_year + 2) / 153;
    let day = of_year - (153 * shifted + 2) / 5 + 1;
    let month = if shifted < 10 { shifted + 3 } else { shifted - 9 };
    let year = year_of_era + era * 400 + i64::from(month <= 2);
    let (h, m, s, thousandths) = (
        of_day / 3_600_000,
        of_day / 60_000 % 60,
        of_day / 1000 % 60,
        of_day % 1000,
    );
    format!("{year:04}-{month:02}-{day:02}T{h:02}:{m:02}:{s:02}.{thousandths:03}Z")
}

/// `HH:MM` in UTC.
pub(crate) fn hhmm(ms: i64) -> String {
    iso(ms)[11..16].to_owned()
}

/// Two or four digits at a place, and nothing else.
fn digits(text: &str, from: usize, count: usize) -> Option<i64> {
    let part = text.get(from..from + count)?;
    part.bytes()
        .all(|b| b.is_ascii_digit())
        .then(|| part.parse().expect("digits"))
}

/// `Date.parse` for the forms Alpaca writes: a date, or a date and time with seconds and a time zone. Fractions are
/// cut off after three digits. Anything else is NaN.
pub(crate) fn date_parse(text: &str) -> f64 {
    parse_moment(text).map_or(f64::NAN, |ms| ms as f64)
}

fn parse_moment(text: &str) -> Option<i64> {
    let mark = |at: usize, wanted: u8| (text.as_bytes().get(at) == Some(&wanted)).then_some(());
    let (year, month, day) = (digits(text, 0, 4)?, digits(text, 5, 2)?, digits(text, 8, 2)?);
    mark(4, b'-')?;
    mark(7, b'-')?;
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    let date = days(year, month, day) * DAY;
    if text.len() == 10 {
        return Some(date);
    }
    mark(10, b'T')?;
    mark(13, b':')?;
    mark(16, b':')?;
    let (hour, minute, second) = (digits(text, 11, 2)?, digits(text, 14, 2)?, digits(text, 17, 2)?);
    if hour > 23 || minute > 59 || second > 59 {
        return None;
    }
    let mut at = 19;
    let mut thousandths = 0;
    if mark(at, b'.').is_some() {
        let count = text[at + 1..].bytes().take_while(u8::is_ascii_digit).count();
        if count == 0 {
            return None;
        }
        let kept = count.min(3);
        thousandths = digits(text, at + 1, kept)? * 10_i64.pow(3 - kept as u32);
        at += 1 + count;
    }
    let offset = match text.get(at..)? {
        "Z" => 0,
        zone if zone.len() == 6 && matches!(zone.as_bytes()[0], b'+' | b'-') && zone.as_bytes()[3] == b':' => {
            let (h, m) = (digits(zone, 1, 2)?, digits(zone, 4, 2)?);
            if h > 23 || m > 59 {
                return None;
            }
            (h * 60 + m) * if zone.starts_with('-') { -1 } else { 1 }
        }
        _ => return None,
    };
    Some(date + ((hour * 60 + minute - offset) * 60 + second) * 1000 + thousandths)
}

/// A date that exists, written `2026-12-30`.
pub(crate) fn is_date(text: &str) -> bool {
    text.len() == 10 && parse_moment(text).is_some_and(|ms| iso(ms)[..10] == *text)
}

/// `09:30` or `0930`.
pub(crate) fn is_time(text: &str) -> bool {
    let text = text.replacen(':', "", 1);
    text.len() == 4 && digits(&text, 0, 2).is_some_and(|h| h < 24) && digits(&text, 2, 2).is_some_and(|m| m < 60)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Lines like `"12abc" 7ff8000000000000 4028000000000000`: the text, then what Node made of it.
    fn same_as_node(list: &str, ours: impl Fn(&str) -> Vec<f64>) {
        let node: serde_json::Value = serde_json::from_str(include_str!("../tests/node.json")).unwrap();
        let lines = node[list].as_array().unwrap();
        assert!(lines.len() >= 20);
        for line in lines {
            let line = line.as_str().unwrap();
            let (quoted, answers) = line.split_at(line.rfind('"').unwrap() + 1);
            let text: String = serde_json::from_str(quoted).unwrap();
            let bits = |x: f64| if x.is_nan() { 0x7ff8_0000_0000_0000 } else { x.to_bits() };
            let ours: String = ours(&text).iter().map(|&x| format!(" {:016x}", bits(x))).collect();
            assert_eq!(ours, answers, "{quoted}");
        }
    }

    #[test]
    fn numbers_as_text() {
        same_as_node("numbers", |text| vec![number(text), parse_float(text)]);
    }

    #[test]
    fn times_as_text() {
        same_as_node("times", |text| vec![date_parse(text)]);
    }

    #[test]
    fn only_dates_and_times_that_exist() {
        for good in ["2026-11-25", "2028-02-29"] {
            assert!(is_date(good), "{good}");
        }
        for bad in [
            "2026-02-29",
            "2026-11-31",
            "2026-13-01",
            "2026-1-01",
            "26-11-25",
            "2026-11-25T00:00:00Z",
            "",
        ] {
            assert!(!is_date(bad), "{bad}");
        }
        for good in ["09:30", "0400", "23:59", "00:00"] {
            assert!(is_time(good), "{good}");
        }
        for bad in ["24:00", "09:60", "9:30", "093", "09:3", "09-30", "ab:cd", "+9:30", ""] {
            assert!(!is_time(bad), "{bad}");
        }
    }
}
