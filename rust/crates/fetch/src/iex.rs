//! Five-minute bars from IEX alone, for the comparison with all exchanges (docs/research/map/briefs/stock-feeds.md).
//!
//! `<TICKER>.bin` and `<TICKER>.json` have the format of `equity/rth`. The end is fixed at the end of 2024, so nothing sealed is
//! downloaded.

use std::time::Duration;

use lab_core::day::Day;
use net::Source;
use serde_json::{Value, json};
use us_session::Session;

use crate::{Fetch, Outside, all_done, alpaca::bar, history, js};

/// Before IEX has anything. The first bar that comes back says when it begins.
const START: i64 = Day::of(2020, 1, 1).start();
const SEALED: i64 = Day::of(2025, 1, 1).start();
/// Together with the time an answer takes, fewer than 90 requests a minute: other programs use the same keys.
const PAUSE: Duration = Duration::from_millis(700);

impl<O: Outside> Fetch<'_, O> {
    /// Regular hours of every ticker of the research list, one after the other, straight into this folder. `sessions` are the
    /// trading days before the sealed date. A ticker that is there stays as it is.
    pub async fn iex(&self, sessions: &[Session]) -> Result<(), String> {
        let mut failed = Vec::new();
        for ticker in history::UNIVERSE.split_whitespace() {
            if let Err(why) = self.iex_ticker(ticker, sessions).await {
                (self.say)(&why);
                failed.push(ticker.to_owned());
            }
        }
        all_done("tickers", &failed)
    }

    async fn iex_ticker(&self, ticker: &str, sessions: &[Session]) -> Result<(), String> {
        let (bin, about) = (format!("{ticker}.bin"), format!("{ticker}.json"));
        if !self.folder.wants(&about) && !self.folder.wants(&bin) {
            return Ok(());
        }
        let (start, end) = (js::iso(START), js::iso(SEALED - 1000));
        let mut query = vec![
            ("symbols", ticker.to_owned()),
            ("timeframe", "5Min".into()),
            ("start", start.clone()),
            ("end", end.clone()),
            ("limit", "10000".into()),
            ("feed", "iex".into()),
            ("adjustment", "split".into()),
            ("sort", "asc".into()),
        ];
        let what = format!("IEX bars of {ticker}");
        let mut bars = Vec::new();
        loop {
            self.outside.rest(PAUSE).await;
            let asked: Vec<(&str, &str)> = query.iter().map(|(name, value)| (*name, &value[..])).collect();
            let page = self.json(&what, Source::AlpacaBars, &asked).await?;
            let rows = page.get("bars").and_then(|b| b.get(ticker)).and_then(Value::as_array);
            for row in rows.into_iter().flatten() {
                bars.push(bar(row)?);
            }
            let next = page.get("next_page_token").and_then(Value::as_str).unwrap_or_default();
            if next.is_empty() {
                break;
            }
            match query.last_mut() {
                Some(("page_token", token)) if token == next => return Err(format!("{what}: the same page again")),
                Some(("page_token", token)) => *token = next.to_owned(),
                _ => query.push(("page_token", next.to_owned())),
            }
        }
        if bars.iter().any(|b| b[0] as i64 >= SEALED) {
            return Err(format!("{what}: an answer from the sealed time"));
        }
        let rows = history::regular_hours(&bars, sessions);
        let time = |row: Option<&[f64; 6]>| row.map(|r| js::iso(r[0] as i64));
        let content = json!({
            "source": "alpaca", "feed": "iex", "adjustment": "split", "session": "regular hours",
            "ticker": ticker, "timeframe": "5Min", "requested": [start, end],
            "firstBar": time(rows.first()), "lastBar": time(rows.last()),
            "integrity": history::integrity(&rows), "fetchedAt": js::iso(self.outside.now()),
        });
        // The description last: a ticker counts as fetched when it is there.
        self.folder.write_rows(&bin, &rows)?;
        let content = serde_json::to_string_pretty(&content).map_err(|e| e.to_string())?;
        self.folder.write(&about, content.as_bytes())?;
        (self.say)(&format!("{ticker}: {} bars", rows.len()));
        Ok(())
    }
}
