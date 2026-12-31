//! The figures of the Macro screen: rates, the dollar, volatility, gold, mood. For looking at only: no rule reads them.
//!
//! Each figure is asked for on its own and can fail on its own. What was read before stays, with the reason why nothing
//! newer came. It is kept in memory and never written to disk.

use std::{
    path::Path,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use net::{Downloads, Source, Trouble};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::sync::Mutex;

const MINUTE: i64 = 60_000;
/// After a failure. A press on the button may ask again sooner.
const AGAIN: i64 = MINUTE;
const AGAIN_BY_HAND: i64 = 5_000;
const PATIENCE: Duration = Duration::from_secs(20);

#[derive(Clone, Copy)]
enum From {
    Fred(&'static str),
    Gold,
    Mood,
    Dominance,
}

struct Figure {
    id: &'static str,
    from: From,
    /// How long an answer is good for.
    every: i64,
}

const fn fred(id: &'static str, series: &'static str) -> Figure {
    Figure {
        id,
        from: From::Fred(series),
        every: 60 * MINUTE, // new once a day at most
    }
}

const FIGURES: [Figure; 10] = [
    fred("fed_high", "DFEDTARU"),
    fred("fed_low", "DFEDTARL"),
    fred("y10", "DGS10"),
    fred("curve", "T10Y2Y"),
    fred("real10", "DFII10"),
    fred("dollar", "DTWEXBGS"),
    fred("vix", "VIXCLS"),
    Figure {
        id: "gold",
        from: From::Gold,
        every: 5 * MINUTE,
    },
    Figure {
        id: "mood",
        from: From::Mood,
        every: 60 * MINUTE, // new once a day
    },
    // Without a key about five questions a minute are allowed.
    Figure {
        id: "dominance",
        from: From::Dominance,
        every: 15 * MINUTE,
    },
];
/// More than a year of days.
const DAYS: &str = "400";

/// Oldest first: when, as a day or as milliseconds since 1970, and how much.
type Points = Vec<(Value, f64)>;

#[derive(Clone, Default)]
struct Kept {
    points: Points,
    read: Option<i64>,
    tried: Option<i64>,
    error: Option<String>,
}

impl Kept {
    fn due(&self, every: i64, now: i64, by_hand: bool) -> bool {
        let Some(tried) = self.tried else { return true };
        let wait = match (&self.error, by_hand) {
            (Some(_), true) => AGAIN_BY_HAND,
            (Some(_), false) => AGAIN,
            (None, _) => every,
        };
        // A clock that was set back must not keep a figure for ever.
        now - tried >= wait || now < tried
    }

    fn take(&mut self, answer: Result<Points, String>, now: i64) {
        self.tried = Some(now);
        match answer {
            Ok(points) => {
                *self = Kept {
                    points,
                    read: Some(now),
                    tried: Some(now),
                    error: None,
                }
            }
            Err(why) => self.error = Some(why),
        }
    }
}

pub struct Background {
    downloads: Downloads,
    kept: Mutex<[Kept; FIGURES.len()]>,
}

impl Background {
    /// `project` is the folder that holds `.env`.
    pub fn new(project: &Path) -> Self {
        Self {
            downloads: Downloads::new(project),
            kept: Mutex::default(),
        }
    }

    /// Every figure as JSON. Only those that are due are asked for; `by_hand` asks sooner for the ones that failed.
    pub async fn figures(&self, by_hand: bool) -> String {
        // Held until the answers are here, so that two questions at once don't ask everything twice.
        let mut kept = self.kept.lock().await;
        let now = now();
        let ask = async |i: usize| {
            let due = kept[i].due(FIGURES[i].every, now, by_hand);
            if due {
                Some(self.ask(FIGURES[i].from).await)
            } else {
                None
            }
        };
        let (a, b, c, d, e, f, g, h, i, j) = tokio::join!(
            ask(0),
            ask(1),
            ask(2),
            ask(3),
            ask(4),
            ask(5),
            ask(6),
            ask(7),
            ask(8),
            ask(9)
        );
        for (kept, answer) in kept.iter_mut().zip([a, b, c, d, e, f, g, h, i, j]) {
            if let Some(answer) = answer {
                kept.take(answer, now);
            }
        }
        let figures = FIGURES.iter().zip(kept.iter()).map(
            |(figure, kept)| json!({"id": figure.id, "points": kept.points, "read": kept.read, "error": kept.error}),
        );
        json!({"now": now, "figures": figures.collect::<Vec<_>>()}).to_string()
    }

    async fn ask(&self, from: From) -> Result<Points, String> {
        match from {
            From::Fred(series) => {
                let query = [
                    ("series_id", series),
                    ("sort_order", "desc"),
                    ("limit", DAYS),
                    ("file_type", "json"),
                ];
                fred_points(&self.body("FRED", Source::Fred, &query).await?)
            }
            From::Gold => {
                let query = [("symbol", "XAUUSDT"), ("interval", "1d"), ("limit", DAYS)];
                gold_points(&self.body("Binance", Source::BinanceBars, &query).await?, now())
            }
            From::Mood => {
                let query = [("limit", DAYS), ("format", "json")];
                mood_points(&self.body("Alternative.me", Source::FearGreed, &query).await?)
            }
            From::Dominance => dominance_points(&self.body("CoinGecko", Source::CoinGlobal, &[]).await?),
        }
    }

    async fn body(&self, who: &str, source: Source<'_>, query: &[(&str, &str)]) -> Result<Vec<u8>, String> {
        let asked = async {
            let mut tries = 0;
            loop {
                match self.downloads.get(source, query).await {
                    // Binance cuts some new connections at once (net/src/web.rs).
                    Err(Trouble::NoConnection | Trouble::Interrupted) if tries < 4 => {
                        tries += 1;
                        tokio::time::sleep(Duration::from_millis(100)).await;
                    }
                    done => return done,
                }
            }
        };
        match tokio::time::timeout(PATIENCE, asked).await {
            Err(_) => Err(format!("{who} did not answer within {} seconds", PATIENCE.as_secs())),
            Ok(Err(Trouble::NoConnection)) => Err(format!("no connection to {who}")),
            Ok(Err(trouble)) => Err(format!("{who}: {trouble}")),
            Ok(Ok(answer)) if answer.status == 200 => Ok(answer.body),
            Ok(Ok(answer)) if answer.status == 429 => Err(format!("{who} asks for fewer requests (HTTP 429)")),
            Ok(Ok(answer)) => Err(format!("{who} refused the request (HTTP {})", answer.status)),
        }
    }
}

fn now() -> i64 {
    let since = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default();
    i64::try_from(since.as_millis()).unwrap_or(i64::MAX)
}

/// Reads an answer. The error never repeats what the server wrote.
fn read<'a, T: Deserialize<'a>>(who: &str, body: &'a [u8]) -> Result<T, String> {
    serde_json::from_slice(body).map_err(|_| unexpected(who))
}

fn unexpected(who: &str) -> String {
    format!("{who} answered in another form than expected")
}

/// At least one point, all of them numbers.
fn checked(who: &str, points: Option<Points>) -> Result<Points, String> {
    points
        .filter(|p| !p.is_empty() && p.iter().all(|(_, x)| x.is_finite()))
        .ok_or_else(|| unexpected(who))
}

fn fred_points(body: &[u8]) -> Result<Points, String> {
    #[derive(Deserialize)]
    struct Observation {
        date: String,
        value: String,
    }
    #[derive(Deserialize)]
    struct Answer {
        observations: Vec<Observation>,
    }
    let answer: Answer = read("FRED", body)?;
    let real = answer.observations.into_iter().rev().filter(|o| o.value != "."); // a holiday
    let points = real.map(|o| Some((Value::from(o.date), o.value.parse().ok()?)));
    checked("FRED", points.collect())
}

/// Daily closes of Binance's gold contract. The last day is still open, so its price is the one of this moment.
fn gold_points(body: &[u8], now: i64) -> Result<Points, String> {
    let bars: Vec<Vec<Value>> = read("Binance", body)?;
    let points = bars.iter().map(|bar| {
        let closes = bar.get(6)?.as_i64()?;
        Some((Value::from(closes.min(now)), bar.get(4)?.as_str()?.parse().ok()?))
    });
    checked("Binance", points.collect())
}

fn mood_points(body: &[u8]) -> Result<Points, String> {
    #[derive(Deserialize)]
    struct Day {
        value: String,
        timestamp: String,
    }
    #[derive(Deserialize)]
    struct Answer {
        data: Vec<Day>,
    }
    let answer: Answer = read("Alternative.me", body)?;
    let points = answer.data.iter().rev().map(|day| {
        let value: f64 = day.value.parse().ok().filter(|v| (0.0..=100.0).contains(v))?;
        Some((
            Value::from(day.timestamp.parse::<i64>().ok()?.checked_mul(1000)?),
            value,
        ))
    });
    checked("Alternative.me", points.collect())
}

fn dominance_points(body: &[u8]) -> Result<Points, String> {
    let answer: Value = read("CoinGecko", body)?;
    let data = &answer["data"];
    let point = data["market_cap_percentage"]["btc"]
        .as_f64()
        .filter(|share| (0.0..=100.0).contains(share))
        .zip(data["updated_at"].as_i64().and_then(|at| at.checked_mul(1000)));
    checked("CoinGecko", point.map(|(share, at)| vec![(Value::from(at), share)]))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn answers_become_points_oldest_first_and_gaps_are_left_out() {
        let fred = br#"{"count":3,"observations":[{"date":"2026-12-30","value":"5.06"},{"date":"2026-12-25","value":"."},{"date":"2026-12-24","value":"-0.23"}]}"#;
        assert_eq!(
            fred_points(fred).unwrap(),
            [("2026-12-24".into(), -0.23), ("2026-12-30".into(), 5.06)]
        );
        let gold = br#"[[0,"1","1","1","4271.20","9",99,"9",1,"1","1","0"],[100,"1","1","1","3584.46","9",199,"9",1,"1","1","0"]]"#;
        // The day that is still open is as old as this moment.
        assert_eq!(
            gold_points(gold, 150).unwrap(),
            [(99.into(), 4271.2), (150.into(), 3584.46)]
        );
        let mood =
            br#"{"data":[{"value":"19","timestamp":"200","time_until_update":"7"},{"value":"10","timestamp":"100"}]}"#;
        assert_eq!(
            mood_points(mood).unwrap(),
            [(100_000.into(), 10.0), (200_000.into(), 19.0)]
        );
        let coins = br#"{"data":{"market_cap_percentage":{"btc":54.5,"eth":10},"updated_at":7}}"#;
        assert_eq!(dominance_points(coins).unwrap(), [(7000.into(), 54.5)]);
    }

    #[test]
    fn a_strange_answer_is_an_error_and_never_repeats_the_servers_words() {
        for bad in [
            &b"<html>their words</html>"[..],
            br#"{"observations":[]}"#,
            br#"{"observations":[{"date":"2026-12-30","value":"their words"}]}"#,
            br#"{"observations":[{"date":"2026-12-30","value":"NaN"}]}"#,
            br#"[[0,"1","1","1",null,"9",99]]"#,
            b"[]",
            br#"{"data":[{"value":"101","timestamp":"200"}]}"#,
            br#"{"data":[]}"#,
            br#"{"data":{"market_cap_percentage":{"btc":154.5},"updated_at":7}}"#,
            br#"{"data":{"market_cap_percentage":{"btc":54.5}}}"#,
        ] {
            for error in [
                fred_points(bad),
                gold_points(bad, 0),
                mood_points(bad),
                dominance_points(bad),
            ] {
                let error = error.unwrap_err();
                assert!(error.ends_with("in another form than expected"), "{error}");
            }
        }
    }

    #[test]
    fn each_figure_has_its_own_clock_and_a_failure_keeps_what_was_read() {
        let mut kept = Kept::default();
        assert!(kept.due(60 * MINUTE, 0, false));
        kept.take(Ok(vec![(1.into(), 5.0)]), 1000);
        assert!(!kept.due(60 * MINUTE, 1000 + 59 * MINUTE, true), "still good");
        assert!(kept.due(60 * MINUTE, 1000 + 60 * MINUTE, false));
        assert!(kept.due(60 * MINUTE, 0, false), "the clock was set back");

        let failed = 1000 + 60 * MINUTE;
        kept.take(Err("no connection to FRED".into()), failed);
        assert_eq!((kept.points.len(), kept.read), (1, Some(1000)));
        assert!(!kept.due(60 * MINUTE, failed + 30_000, false));
        assert!(kept.due(60 * MINUTE, failed + 30_000, true), "asked by hand");
        assert!(!kept.due(60 * MINUTE, failed + 1000, true), "but not at every click");
        assert!(kept.due(60 * MINUTE, failed + MINUTE, false));

        kept.take(Ok(vec![(2.into(), 6.0)]), failed + MINUTE);
        assert_eq!((kept.points[0].1, kept.error), (6.0, None));
    }
}
