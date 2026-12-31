//! How the JavaScript downloaders read text, numbers and times.

use lab_core::day::{DAY, Day};
use serde_json::Value;

pub(crate) use lab_core::list::line as json;

/// `text.trim()`.
pub(crate) fn trim(text: &str) -> &str {
    text.trim_matches(|c: char| c == '\u{feff}' || c.is_whitespace() && c != '\u{85}')
}

/// `Number(text)`, except for the notations 0x, 0o and 0b, which no source uses.
pub(crate) fn number(text: &str) -> f64 {
    let text = trim(text);
    if text.is_empty() {
        return 0.0;
    }
    match text.strip_prefix(['+', '-']).unwrap_or(text) {
        "Infinity" => {}
        digits if digits.starts_with(|c: char| c.is_ascii_digit() || c == '.') => {}
        _ => return f64::NAN,
    }
    text.parse().unwrap_or(f64::NAN)
}

/// `Number(fields[at])`: a missing field is not a number.
pub(crate) fn field(fields: &[&str], at: usize) -> f64 {
    fields.get(at).map_or(f64::NAN, |f| number(f))
}

/// What a `Float64Array` stores for a value of an answer.
pub(crate) fn stored(value: Option<&Value>) -> f64 {
    match value {
        None => f64::NAN,
        Some(Value::Null) => 0.0,
        Some(Value::String(text)) => number(text),
        Some(value) => value.as_f64().unwrap_or(f64::NAN),
    }
}

/// `text.split(/\r?\n/)`.
pub(crate) fn lines(text: &str) -> impl Iterator<Item = &str> {
    text.split('\n').map(|line| line.strip_suffix('\r').unwrap_or(line))
}

pub(crate) fn starts_with_digit(text: &str) -> bool {
    text.starts_with(|c: char| c.is_ascii_digit())
}

/// `new Date(ms).toISOString()`.
pub(crate) fn iso(ms: i64) -> String {
    let rest = ms.rem_euclid(DAY);
    let (hours, minutes) = (rest / 3_600_000, rest / 60_000 % 60);
    let (seconds, thousandths) = (rest / 1000 % 60, rest % 1000);
    format!("{}T{hours:02}:{minutes:02}:{seconds:02}.{thousandths:03}Z", Day::at(ms))
}

/// `Date.parse` for the one form that Alpaca uses, `2016-01-04T14:30:00Z`, with or without parts of a second.
pub(crate) fn time(text: &str) -> Result<i64, String> {
    let read = || -> Option<i64> {
        let (day, clock) = text.strip_suffix('Z')?.split_once('T')?;
        let (clock, part) = clock.split_once('.').unwrap_or((clock, "0"));
        let numbers: Vec<i64> = clock.split(':').map(|n| n.parse().ok()).collect::<Option<_>>()?;
        let [hours, minutes, seconds] = numbers[..] else {
            return None;
        };
        let in_range = (0..24).contains(&hours) && (0..60).contains(&minutes) && (0..60).contains(&seconds);
        if !in_range || clock.len() != 8 || part.is_empty() || !part.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        let thousandths: i64 = format!("{part:0<3}")[..3].parse().ok()?;
        let seconds = (hours * 60 + minutes) * 60 + seconds;
        Some(day.parse::<Day>().ok()?.start() + seconds * 1000 + thousandths)
    };
    read().ok_or_else(|| format!("not a time: {text}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Checked with Node when this was written.
    #[test]
    fn text_becomes_a_number_as_in_javascript() {
        for (text, wanted) in [
            ("1.5\r", 1.5),
            ("", 0.0),
            ("  ", 0.0),
            ("\u{feff}7", 7.0),
            ("-.5", -0.5),
            ("+5.", 5.0),
            ("1e-3", 0.001),
            ("-Infinity", f64::NEG_INFINITY),
            ("0.1000000000000000055511151231257827", 0.1),
        ] {
            assert_eq!(number(text), wanted, "{text:?}");
        }
        for text in [
            "inf", "NaN", "nan", "infinity", "1,5", "1 2", "1_000", "-", ".", "e5", "--1", "7\u{85}",
        ] {
            assert!(number(text).is_nan(), "{text:?}");
        }
        assert!(field(&["1"], 1).is_nan());
        assert_eq!(stored(Some(&Value::Null)), 0.0);
        assert!(stored(None).is_nan());
    }

    #[test]
    fn lines_end_as_in_windows_or_not() {
        assert_eq!(lines("a\r\nb\n\nc\r").collect::<Vec<_>>(), ["a", "b", "", "c"]);
    }

    #[test]
    fn times() {
        assert_eq!(time("2016-01-04T14:30:00Z"), Ok(1_451_917_800_000));
        assert_eq!(time("2016-01-04T14:30:00.1239Z"), Ok(1_451_917_800_123));
        assert_eq!(time("2016-01-04T14:30:00.5Z"), Ok(1_451_917_800_500));
        for bad in [
            "",
            "2016-01-04",
            "2016-01-04T14:30Z",
            "2016-01-04T14:30:00",
            "2016-13-04T14:30:00Z",
            "2016-01-04T24:30:00Z",
        ] {
            assert!(time(bad).is_err(), "{bad}");
        }
        assert_eq!(iso(1_451_917_800_123), "2016-01-04T14:30:00.123Z");
    }
}
