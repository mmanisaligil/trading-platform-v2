//! Cboe's public files, after `lab/stocks/fetch-cboe.js`. Everything after 2024 is dropped before it is saved.

use futures_util::{StreamExt, stream};
use lab_core::day::Day;
use net::Source;
use serde_json::{Value, json};

use crate::{Fetch, Outside, js};

pub(crate) const LAST: &str = "2024-12-31";
/// Until this day the futures were quoted at ten times the index.
const TIMES_TEN: &str = "2007-03-23";
const MONTH_CODES: &[u8; 12] = b"FGHJKMNQUVXZ";
const INDEX: &str = "cboe/spx.json";
const FUTURES: &str = "cboe/vix-futures.json";

impl<O: Outside> Fetch<'_, O> {
    /// The S&P 500 from 1975 without dividends, and every monthly VIX future from 2004.
    pub async fn cboe(&self) -> Result<(), String> {
        if self.folder.wants(INDEX) {
            let csv = self.csv(Source::CboeIndex("SPX")).await?;
            let mut rows = Vec::new();
            for line in js::lines(&csv.ok_or("Cboe has no S&P 500 file")?).skip(1) {
                let fields: Vec<&str> = line.split(',').collect();
                let (day, close) = (iso(fields[0]), js::field(&fields, 1));
                if !line.is_empty() && &day[..] <= LAST && close > 0.0 {
                    rows.push(json!([day, close]));
                }
            }
            (self.say)(&format!("{INDEX}: {} days", rows.len()));
            self.folder.write(INDEX, js::json(&Value::Array(rows)).as_bytes())?;
        }
        if self.folder.wants(FUTURES) {
            // January 2004 to September 2025: the last ones had begun to trade in 2024.
            let months = (0..21 * 12 + 9).map(|k| (2004 + k / 12, k % 12 + 1));
            let answers: Vec<_> = stream::iter(months)
                .map(|(year, month)| self.future(year, month))
                .buffered(8)
                .collect()
                .await;
            let (mut futures, mut missing) = (Vec::new(), 0);
            for answer in answers {
                match answer? {
                    None => missing += 1,
                    Some((_, days)) if days.is_empty() => {}
                    Some(future) => futures.push(future),
                }
            }
            futures.sort_by(|a, b| a.0.cmp(&b.0));
            (self.say)(&format!(
                "{FUTURES}: {} futures, {missing} months without one",
                futures.len()
            ));
            let rows = futures
                .into_iter()
                .map(|(expiry, days)| json!({ "expiry": expiry, "days": days }));
            self.folder.write(FUTURES, js::json(&rows.collect()).as_bytes())?;
        }
        Ok(())
    }

    async fn csv(&self, source: Source<'_>) -> Result<Option<String>, String> {
        let bytes = self.file("a file of Cboe", source, &[]).await?;
        Ok(bytes.map(|b| String::from_utf8_lossy(b.strip_prefix("\u{feff}".as_bytes()).unwrap_or(&b)).into_owned()))
    }

    /// The last day of a future and its daily settlements. None when Cboe has no file.
    async fn future(&self, year: i32, month: i32) -> Result<Option<(String, Vec<Value>)>, String> {
        let (mut new, mut old) = (None, None);
        if year >= 2013 {
            for early in 0..3 {
                if new.is_none() {
                    let day = settlement(year, month).plus(-early).to_string();
                    new = self.csv(Source::CboeFuture(&day)).await?;
                }
            }
        }
        if year <= 2014 {
            let code = format!(
                "{}{:02}",
                char::from(MONTH_CODES[month as usize - 1]),
                year.rem_euclid(100)
            );
            old = self.csv(Source::CboeOldFuture(&code)).await?;
        }
        let Some(newest) = new.as_ref().or(old.as_ref()) else {
            return Ok(None);
        };
        let last = js::lines(js::trim(newest)).last().unwrap_or_default();
        let expiry = iso(last.split(',').next().unwrap_or_default());

        // The newer files of contracts that ended in 2013 begin in January 2013; the archive has the weeks before.
        let recent = days(new.as_deref().unwrap_or_default());
        let begins = recent.first().map_or("9999", |d| &d.0).to_owned();
        let mut all = days(old.as_deref().unwrap_or_default());
        all.retain(|d| d.0 < begins);
        all.extend(recent);
        let kept = all.into_iter().filter(|(day, price)| *price > 0.0 && &day[..] <= LAST);
        Ok(Some((expiry, kept.map(|(day, price)| json!([day, price])).collect())))
    }
}

/// The daily prices in the file of one future.
fn days(csv: &str) -> Vec<(String, f64)> {
    let rows = js::lines(csv).filter(|line| js::starts_with_digit(line));
    rows.map(|line| {
        let fields: Vec<&str> = line.split(',').collect();
        let day = iso(fields[0]);
        let scale = if &day[..] <= TIMES_TEN { 10.0 } else { 1.0 };
        // Cboe left the settlement empty for months at a time in 2013; the last trade stands in for it.
        let (settled, traded) = (js::field(&fields, 6) / scale, js::field(&fields, 5) / scale);
        (day, if settled > 0.0 { settled } else { traded })
    })
    .collect()
}

/// `3/5/2009` as `2009-03-05`. Anything without a slash stays as it is.
fn iso(day: &str) -> String {
    match day.split('/').collect::<Vec<_>>()[..] {
        [month, day, year, ..] => format!("{year}-{month:0>2}-{day:0>2}"),
        _ => day.to_owned(),
    }
}

/// A VIX future settles on the Wednesday 30 days before the third Friday of the next month; a day earlier when a holiday
/// is in the way.
fn settlement(year: i32, month: i32) -> Day {
    const A_FRIDAY: Day = Day::of(1970, 1, 2);
    let next = if month == 12 {
        Day::of(year + 1, 1, 1)
    } else {
        Day::of(year, month + 1, 1)
    };
    let to_friday = (-next.since(A_FRIDAY)).rem_euclid(7);
    next.plus(to_friday + 14 - 30)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_future_settles_on_a_wednesday() {
        for (year, month, day) in [
            (2024, 1, "2024-01-17"),
            (2024, 12, "2024-12-18"),
            (2013, 3, "2013-03-20"),
        ] {
            assert_eq!(settlement(year, month).to_string(), day);
        }
        assert_eq!(iso("3/5/2009"), "2009-03-05");
        assert_eq!(iso("2009-03-05"), "2009-03-05");
    }
}
