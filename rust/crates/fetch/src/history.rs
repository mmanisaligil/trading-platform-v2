//! Alpaca's calendar, and five-minute bars of regular hours, after `tools/lib/alpaca.js`, `tools/lib/equity-rth.js` and
//! `tools/equity-history.js`. Both go past the sealed date: `store` cuts them while reading.

use futures_util::{StreamExt, stream};
use lab_core::day::{DAY, Day};
use net::Source;
use serde::Deserialize;
use serde_json::{Value, json};
use us_session::{CalendarRow, Session, normalize_calendar};

use crate::{
    Fetch, Outside, all_done,
    alpaca::{Bars, bar},
    js,
};

const CALENDAR: &str = "equity/calendar.json";
/// The last sixteen minutes are refused without a paid plan.
const DELAY: i64 = 16 * 60_000;

/// The research list `us-eq-v1` of `src/stocks/universe.js`, frozen on 2026-10-11. It says there how it was chosen, and why it
/// favours the winners of the decade.
pub(crate) const UNIVERSE: &str = "SPCX MU SKHY MSTR CRCL NVDA INTC QQQ TSLA GOOGL DRAM AMD LITE SPY MRVL EWY AAOI NBIS AAPL META \
    CBRS COIN AVGO HOOD ORCL AMZN BMNR WDC BE MSFT RKLB AXTI ARM DELL GLW PLTR CRWV QCOM COHR BABA \
    MRNA TSM NFLX IREN BNC ASTS CRDO AMAT NOK ALAB SMCI CRWD USAR FLNC HIMS LLY GME IBM CYPH PENG";

#[derive(Deserialize)]
struct Calendar {
    from: String,
    to: String,
    rows: Vec<Row>,
}

#[derive(Deserialize)]
struct Row {
    date: String,
    open: String,
    close: String,
    session_open: Option<String>,
    session_close: Option<String>,
}

impl<O: Outside> Fetch<'_, O> {
    /// US trading days with their hours, from 2016 to the end of next year unless given.
    pub async fn calendar(&self, from: Option<Day>, to: Option<Day>) -> Result<(), String> {
        let year = Day::at(self.outside.now()).year();
        let mut from = from.unwrap_or(Day::of(2016, 1, 1)).to_string();
        let mut to = to.unwrap_or(Day::of(year + 1, 12, 31)).to_string();
        if self.folder.has(CALENDAR) {
            // The file never gets shorter.
            let have = self.read_calendar()?;
            if have.from <= from && have.to >= to {
                return Ok(());
            }
            if !self.folder.refresh() {
                let covered = format!("{CALENDAR} covers {} to {}", have.from, have.to);
                return Err(format!("{covered}: say --refresh to make it longer"));
            }
            (from, to) = (from.min(have.from), to.max(have.to));
        }
        let rows = self
            .json(
                "the calendar",
                Source::AlpacaCalendar,
                &[("start", &from), ("end", &to)],
            )
            .await?;
        if rows.as_array().is_none_or(Vec::is_empty) {
            return Err("the calendar has no days".into());
        }
        let file = json!({ "from": from, "to": to, "fetchedAt": js::iso(self.outside.now()), "rows": rows });
        self.folder.write(CALENDAR, js::json(&file).as_bytes())
    }

    fn read_calendar(&self) -> Result<Calendar, String> {
        if !self.folder.has(CALENDAR) {
            return Err("this needs the calendar first".into());
        }
        serde_json::from_slice(&self.folder.read(CALENDAR)?).map_err(|e| format!("{CALENDAR}: {e}"))
    }

    /// The trading days of the calendar in this folder, in order.
    pub(crate) fn sessions(&self) -> Result<Vec<Session>, String> {
        let row = |r: Row| CalendarRow {
            date: r.date,
            open: r.open,
            close: r.close,
            session_open: r.session_open,
            session_close: r.session_close,
        };
        let rows: Vec<CalendarRow> = self.read_calendar()?.rows.into_iter().map(row).collect();
        Ok(normalize_calendar(&rows))
    }

    /// Five-minute bars of regular hours, adjusted for splits only: one file of numbers per ticker, and one that says where
    /// they come from. A file is never made longer, because a later split would mix two scales. To move the end, fetch again.
    pub async fn history(&self, only: Option<&[String]>, from: Day, to: Day) -> Result<(), String> {
        let calendar = self.read_calendar()?;
        let (first, last) = (from.to_string(), to.to_string());
        if calendar.from > first || calendar.to < last {
            return Err(format!(
                "the calendar covers {} to {}: fetch it for {first} to {last} with --refresh",
                calendar.from, calendar.to
            ));
        }
        let mut days = self.sessions()?;
        days.retain(|d| d.date >= first && d.date <= last);
        let (Some(start), Some(end)) = (days.first().map(|d| d.open), days.last().map(|d| d.close)) else {
            return Err(format!("no trading day from {first} to {last}"));
        };
        let picked = |t: &&str| only.is_none_or(|only| only.iter().any(|o| o == t));
        let tickers: Vec<&str> = UNIVERSE.split_whitespace().filter(picked).collect();
        if let Some(other) = only.into_iter().flatten().find(|o| !tickers.contains(&&o[..])) {
            return Err(format!("{other} is not in the research list"));
        }
        let requested = json!([js::iso(start), js::iso(end)]);
        let one = async |ticker: &str| -> Result<(), String> {
            let name = ticker.replacen('.', "-", 1);
            let (bin, about) = (format!("equity/rth/{name}.bin"), format!("equity/rth/{name}.json"));
            if self.folder.has(&about) && self.folder.has(&bin) {
                let have: Value = serde_json::from_slice(&self.folder.read(&about)?).unwrap_or_default();
                if !self.folder.refresh() {
                    if have["requested"] == requested {
                        return Ok(());
                    }
                    return Err(format!("{ticker} is there for other days: say --refresh"));
                }
            }
            let (from, to) = (js::iso(start), js::iso(end.min(self.outside.now() - DELAY)));
            let ask = Bars {
                timeframe: "5Min",
                start: &from,
                end: &to,
                adjustment: "split",
            };
            let all = self.bars(&[ticker.to_owned()], ask, bar).await?;
            let rows = regular_hours(&all[0], &days);
            let time = |row: Option<&[f64; 6]>| row.map(|r| js::iso(r[0] as i64));
            let content = json!({
                "source": "alpaca", "feed": "sip", "adjustment": "split", "session": "regular hours",
                "ticker": ticker, "timeframe": "5Min", "requested": requested,
                "firstBar": time(rows.first()), "lastBar": time(rows.last()),
                "integrity": integrity(&rows), "fetchedAt": js::iso(self.outside.now()),
            });
            // The description last: a ticker counts as fetched when it is there.
            self.folder.write_rows(&bin, &rows)?;
            let content = serde_json::to_string_pretty(&content).map_err(|e| e.to_string())?;
            self.folder.write(&about, content.as_bytes())?;
            (self.say)(&format!("{ticker}: {} bars", rows.len()));
            Ok(())
        };
        let results = stream::iter(tickers).map(one).buffer_unordered(4).collect::<Vec<_>>();
        let mut failed: Vec<String> = results.await.into_iter().filter_map(Result::err).collect();
        failed.sort();
        all_done("tickers", &failed)
    }
}

/// The bars that open inside a regular session.
pub(crate) fn regular_hours(bars: &[[f64; 6]], days: &[Session]) -> Vec<[f64; 6]> {
    let mut day = 0;
    let mut kept = Vec::new();
    for bar in bars {
        let t = bar[0] as i64;
        while day < days.len() && t >= days[day].close {
            day += 1;
        }
        if day == days.len() {
            break;
        }
        if t >= days[day].open {
            kept.push(*bar);
        }
    }
    kept
}

/// Nights and minutes without trades are normal. More than ten days without a bar is a halt, a hole or a reused ticker.
pub(crate) fn integrity(bars: &[[f64; 6]]) -> Value {
    let (mut twice, mut ordered, mut gaps) = (0, true, Vec::new());
    for pair in bars.windows(2) {
        let (from, to) = (pair[0][0] as i64, pair[1][0] as i64);
        match to - from {
            0 => twice += 1,
            ..0 => ordered = false,
            gap if gap > 10 * DAY => {
                let days = jsnum::round(gap as f64 / DAY as f64) as i64;
                gaps.push(json!({ "from": js::iso(from), "to": js::iso(to), "days": days }));
            }
            _ => {}
        }
    }
    json!({ "count": bars.len(), "duplicates": twice, "ordered": ordered, "longGaps": gaps })
}
