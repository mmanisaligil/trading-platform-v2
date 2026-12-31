//! What the panel may ask Alpaca, with every value checked before it is used.
//!
//! Answers are handed on exactly as Alpaca wrote them, once they are known to be JSON of the expected kind.
//! `src/adapters/alpaca.js` reads them, in the browser and in the window alike.

use std::{collections::BTreeMap, fmt, path::Path};

use net::{AlpacaPath, Failure};
use serde::{Deserialize, de::IgnoredAny};

/// A real date, written `2026-12-30`.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(try_from = "String")]
pub struct Day(String);

/// A moment in UTC as JavaScript's `toISOString` writes it: `2026-12-30T14:30:00.000Z`.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(try_from = "String")]
pub struct Moment(String);

/// 1 to 100 tickers, such as `NVDA` or `BRK.B`.
#[derive(Clone, Debug, Deserialize)]
#[serde(try_from = "Vec<String>")]
pub struct Tickers(String);

/// Alpaca's mark for the next page of bars.
#[derive(Clone, Debug, Deserialize)]
#[serde(try_from = "String")]
pub struct PageToken(String);

/// `text` has the form of `pattern`, where `0` stands for any digit.
fn looks_like(text: &str, pattern: &str) -> bool {
    text.len() == pattern.len()
        && text
            .bytes()
            .zip(pattern.bytes())
            .all(|(t, p)| if p == b'0' { t.is_ascii_digit() } else { t == p })
}

fn is_date(text: &str) -> bool {
    if !looks_like(text, "0000-00-00") {
        return false;
    }
    let number = |range: std::ops::Range<usize>| text[range].parse::<u32>().expect("digits");
    let (year, month, day) = (number(0..4), number(5..7), number(8..10));
    let leap = year.is_multiple_of(4) && (!year.is_multiple_of(100) || year.is_multiple_of(400));
    let days = match month {
        2 => 28 + u32::from(leap),
        4 | 6 | 9 | 11 => 30,
        1..=12 => 31,
        _ => return false,
    };
    year >= 1970 && (1..=days).contains(&day)
}

impl TryFrom<String> for Day {
    type Error = &'static str;
    fn try_from(text: String) -> Result<Day, Self::Error> {
        if is_date(&text) {
            Ok(Day(text))
        } else {
            Err("not a date")
        }
    }
}

impl TryFrom<String> for Moment {
    type Error = &'static str;
    fn try_from(text: String) -> Result<Moment, Self::Error> {
        let good = looks_like(&text, "0000-00-00T00:00:00.000Z")
            && is_date(&text[..10])
            && text[11..13] < *"24"
            && text[14..16] < *"60"
            && text[17..19] < *"60";
        if good { Ok(Moment(text)) } else { Err("not a time") }
    }
}

impl TryFrom<Vec<String>> for Tickers {
    type Error = &'static str;
    fn try_from(tickers: Vec<String>) -> Result<Tickers, Self::Error> {
        let good = |t: &String| {
            (1..=10).contains(&t.len())
                && t.bytes()
                    .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit() || b == b'.')
                && t.starts_with(|c: char| c.is_ascii_uppercase())
        };
        if (1..=100).contains(&tickers.len()) && tickers.iter().all(good) {
            Ok(Tickers(tickers.join(",")))
        } else {
            Err("not a list of 1 to 100 tickers")
        }
    }
}

impl TryFrom<String> for PageToken {
    type Error = &'static str;
    fn try_from(text: String) -> Result<PageToken, Self::Error> {
        let good = |b: u8| b.is_ascii_alphanumeric() || b"+/=-_|".contains(&b);
        if (1..=200).contains(&text.len()) && text.bytes().all(good) {
            Ok(PageToken(text))
        } else {
            Err("not a page token")
        }
    }
}

/// Why there is no data, in words for the screen.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Problem {
    Net(Failure),
    NotData,
    Backwards,
}

impl From<Failure> for Problem {
    fn from(failure: Failure) -> Problem {
        Problem::Net(failure)
    }
}

impl fmt::Display for Problem {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Problem::Net(failure) => failure.fmt(f),
            Problem::NotData => write!(f, "Alpaca answered with something other than the data asked for"),
            Problem::Backwards => write!(f, "the start is after the end"),
        }
    }
}

impl std::error::Error for Problem {}

pub struct Alpaca(net::Alpaca);

impl Alpaca {
    /// `project` is the folder that holds `.env`.
    pub fn new(project: &Path) -> Alpaca {
        Alpaca(net::Alpaca::new(project))
    }

    /// US trading days from `start` to `end`: a JSON list.
    pub async fn calendar(&self, start: &Day, end: &Day) -> Result<String, Problem> {
        if start > end {
            return Err(Problem::Backwards);
        }
        let answer = self
            .0
            .get(AlpacaPath::Calendar, &[("start", &start.0), ("end", &end.0)])
            .await?;
        list(answer)
    }

    /// The latest IEX trade, quote and daily bars per ticker: a JSON object.
    pub async fn snapshots(&self, tickers: &Tickers) -> Result<String, Problem> {
        let query = [("symbols", tickers.0.as_str()), ("feed", "iex")];
        object(self.0.get(AlpacaPath::Snapshots, &query).await?)
    }

    /// One page of 5-minute IEX bars, split-adjusted, oldest first: a JSON object.
    pub async fn bars(
        &self,
        tickers: &Tickers,
        start: &Moment,
        end: &Moment,
        page: Option<&PageToken>,
    ) -> Result<String, Problem> {
        if start > end {
            return Err(Problem::Backwards);
        }
        let mut query = vec![
            ("symbols", tickers.0.as_str()),
            ("timeframe", "5Min"),
            ("feed", "iex"),
            ("adjustment", "split"),
            ("sort", "asc"),
            ("limit", "10000"),
            ("start", &start.0),
            ("end", &end.0),
        ];
        if let Some(page) = page {
            query.push(("page_token", &page.0));
        }
        page_of_bars(self.0.get(AlpacaPath::Bars, &query).await?)
    }
}

/// `bars` may be empty or null. Without it, the answer is something else, not a day without trades.
fn page_of_bars(text: String) -> Result<String, Problem> {
    match serde_json::from_str::<BTreeMap<String, IgnoredAny>>(&text) {
        Ok(page) if page.contains_key("bars") => Ok(text),
        _ => Err(Problem::NotData),
    }
}

fn list(text: String) -> Result<String, Problem> {
    match serde_json::from_str::<Vec<IgnoredAny>>(&text) {
        Ok(_) => Ok(text),
        Err(_) => Err(Problem::NotData),
    }
}

fn object(text: String) -> Result<String, Problem> {
    match serde_json::from_str::<BTreeMap<String, IgnoredAny>>(&text) {
        Ok(_) => Ok(text),
        Err(_) => Err(Problem::NotData),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read<T: for<'a> Deserialize<'a>>(json: &str) -> bool {
        serde_json::from_str::<T>(json).is_ok()
    }

    #[test]
    fn only_real_dates_and_times_pass() {
        for good in ["2026-12-30", "2024-02-29", "2000-02-29"] {
            assert!(read::<Day>(&format!("\"{good}\"")), "{good}");
            assert!(read::<Moment>(&format!("\"{good}T23:59:59.999Z\"")), "{good}");
        }
        for bad in [
            "",
            "2026-13-01",
            "2026-00-10",
            "2026-02-29",
            "1900-02-29",
            "2026-04-31",
            "2026-1-1",
            "2026-12-30&x=1",
            "2026-12-3é",
            "../v2/orders",
            " 2026-12-30",
        ] {
            assert!(!read::<Day>(&format!("\"{bad}\"")), "{bad}");
            assert!(!read::<Moment>(&format!("\"{bad}T00:00:00.000Z\"")), "{bad}");
        }
        for bad in [
            "2026-12-30",
            "2026-12-30T24:00:00.000Z",
            "2026-12-30T10:60:00.000Z",
            "2026-12-30T10:00:00Z",
        ] {
            assert!(!read::<Moment>(&format!("\"{bad}\"")), "{bad}");
        }
        assert!(!read::<Day>("20261230"));
        assert!(!read::<Day>("null"));
    }

    #[test]
    fn only_tickers_pass() {
        assert!(read::<Tickers>(r#"["NVDA","BRK.B"]"#));
        let hundred = serde_json::to_string(&vec!["A"; 100]).unwrap();
        let more = serde_json::to_string(&vec!["A"; 101]).unwrap();
        assert!(read::<Tickers>(&hundred));
        assert!(!read::<Tickers>(&more));
        for bad in [
            "[]",
            r#"[""]"#,
            r#"["nvda"]"#,
            r#"["A,B"]"#,
            r#"["A&feed=sip"]"#,
            r#"["../orders"]"#,
            r#"[".."]"#,
            r#"["ABCDEFGHIJK"]"#,
            r#"["Ä"]"#,
            r#""NVDA""#,
            r#"[1]"#,
        ] {
            assert!(!read::<Tickers>(bad), "{bad}");
        }
    }

    #[test]
    fn a_page_token_is_plain_text() {
        assert!(read::<PageToken>(r#""TlZEQXxNfDE3OTg2NDAyMDAwMDAwMDAwMDA=""#));
        let long = format!("\"{}\"", "a".repeat(201));
        for bad in [r#""""#, r#""a b""#, r#""a&b=c""#, r#""a\nb""#, long.as_str()] {
            assert!(!read::<PageToken>(bad), "{bad}");
        }
    }

    #[test]
    fn an_answer_is_passed_on_untouched_or_refused() {
        let calendar = "[ {\"date\":\"2026-12-30\", \"x\":1.10} ]".to_owned();
        assert_eq!(list(calendar.clone()), Ok(calendar));
        let bars = "{\"bars\":{\"SPY\":[{\"o\":1.0}]},\"next_page_token\":null}".to_owned();
        assert_eq!(object(bars.clone()), Ok(bars));
        for bad in ["", "<html>", "null", "{\"a\":1", "3"] {
            assert_eq!(list(bad.to_owned()), Err(Problem::NotData));
            assert_eq!(object(bad.to_owned()), Err(Problem::NotData));
        }
        assert_eq!(list("{}".to_owned()), Err(Problem::NotData));
        assert!(page_of_bars("{\"bars\":null}".to_owned()).is_ok());
        assert_eq!(page_of_bars("{\"message\":\"x\"}".to_owned()), Err(Problem::NotData));
    }

    #[tokio::test]
    async fn a_backwards_range_is_not_sent() {
        let alpaca = Alpaca::new(Path::new("no-such-folder"));
        let day = |d: &str| Day::try_from(d.to_owned()).unwrap();
        let problem = alpaca.calendar(&day("2026-12-31"), &day("2026-12-30")).await;
        assert_eq!(problem, Err(Problem::Backwards));
    }
}
