//! Funds minute by minute over all exchanges (SIP), with the hours before and after the regular session.

use net::Source;
use serde_json::{Value, json};
use us_session::{CalendarRow, Session, normalize_calendar};

use super::{END, START};
use crate::{Fetch, Outside, alpaca, js};

/// Before, during and after the regular session, and at any other time.
const HOURS: [f64; 4] = [0.0, 1.0, 2.0, 3.0];

impl<O: Outside> Fetch<'_, O> {
    /// `<ticker>.bin`: time, open, high, low, close, shares, trades, hours. Adjusted for splits, not for dividends.
    pub async fn map_funds(&self, tickers: &[String]) -> Result<(), String> {
        let days = self.trading_days().await?;
        for ticker in tickers {
            let file = format!("{ticker}.bin");
            if !self.folder.wants(&file) {
                continue;
            }
            let (start, end) = (js::iso(START.start()), js::iso(END.start() - 1));
            let query = [
                ("timeframe", "1Min"),
                ("start", &start[..]),
                ("end", &end),
                ("limit", "10000"),
                ("feed", "sip"),
                ("adjustment", "split"),
                ("sort", "asc"),
            ];
            let mut rows: Vec<[f64; 8]> = Vec::new();
            self.pages(ticker, Source::AlpacaBarsOf(ticker), &query, |page| {
                for bar in page.get("bars").and_then(Value::as_array).into_iter().flatten() {
                    let [t, o, h, l, c, v] = alpaca::bar(bar)?;
                    if t < END.start() as f64 {
                        rows.push([t, o, h, l, c, v, js::stored(bar.get("n")), hours(t as i64, &days)]);
                    }
                }
                Ok(true)
            })
            .await?;
            let count = |kind: f64| rows.iter().filter(|r| r[7] == kind).count();
            let without: Vec<&str> = days
                .iter()
                .filter(|d| {
                    rows.partition_point(|r| r[0] < d.open as f64) == rows.partition_point(|r| r[0] < d.close as f64)
                })
                .map(|d| &d.date[..])
                .collect();
            let about = json!({
                "source": "alpaca", "feed": "sip", "adjustment": "split", "tradingDays": days.len(),
                "before": count(HOURS[0]), "regular": count(HOURS[1]), "after": count(HOURS[2]), "other": count(HOURS[3]),
                "tradingDaysWithoutBars": without,
            });
            self.folder.write_rows(&file, &rows)?;
            self.write_json(&format!("{ticker}.json"), &about)?;
            (self.say)(&format!("{ticker}: {about}"));
        }
        Ok(())
    }

    async fn trading_days(&self) -> Result<Vec<Session>, String> {
        let (from, to) = (START.to_string(), END.plus(-1).to_string());
        let query = [("start", &from[..]), ("end", &to)];
        let rows = self.json("the calendar", Source::AlpacaCalendar, &query).await?;
        let text = |row: &Value, name: &str| row.get(name).and_then(Value::as_str).map(str::to_owned);
        let row = |r: &Value| {
            Some(CalendarRow {
                date: text(r, "date")?,
                open: text(r, "open")?,
                close: text(r, "close")?,
                session_open: text(r, "session_open"),
                session_close: text(r, "session_close"),
            })
        };
        let rows: Option<Vec<CalendarRow>> = rows.as_array().into_iter().flatten().map(row).collect();
        let days = normalize_calendar(&rows.ok_or("a trading day without its hours")?);
        if days.is_empty() {
            return Err("the calendar has no days".into());
        }
        Ok(days)
    }
}

fn hours(t: i64, days: &[Session]) -> f64 {
    let day = days.partition_point(|d| d.post_close <= t);
    match days.get(day) {
        Some(d) if t < d.pre_open => HOURS[3],
        Some(d) if t < d.open => HOURS[0],
        Some(d) if t < d.close => HOURS[1],
        Some(_) => HOURS[2],
        None => HOURS[3],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 25 November 2022 closed at 1 pm. The clocks had been put back on the 6th.
    #[test]
    fn the_hours_of_a_short_day_in_winter() {
        let row = CalendarRow {
            date: "2022-11-25".into(),
            open: "09:30".into(),
            close: "13:00".into(),
            session_open: None,
            session_close: None,
        };
        let days = normalize_calendar(&[row]);
        let at = |clock: &str| hours(js::time(&format!("2022-11-25T{clock}:00Z")).unwrap(), &days);
        assert_eq!(
            [at("08:59"), at("14:29"), at("14:30"), at("17:59"), at("18:00")],
            [3.0, 0.0, 1.0, 1.0, 2.0]
        );
        let evening = js::time("2022-11-26T01:00:00Z").unwrap();
        assert_eq!([hours(evening - 1, &days), hours(evening, &days)], [2.0, 3.0]);
    }
}
