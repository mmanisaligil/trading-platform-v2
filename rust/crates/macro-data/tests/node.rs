//! Every macro series, release and US session is what the JavaScript lab reads, with the same moments at which each
//! value became known. `rust/oracle/macro.mjs` made `node.json`.

#[path = "../../../oracle/saved.rs"]
mod saved;

use std::{path::Path, sync::LazyLock};

use macro_data::{Kind, calendar, figures, new_york, releases, sessions};
use saved::{bits, lines};
use serde_json::Value;
use store::{Data, Stocks};

static NODE: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("node.json")).unwrap());
static STOCKS: LazyLock<Stocks> =
    LazyLock::new(|| Data::find(Path::new(env!("CARGO_MANIFEST_DIR"))).unwrap().open_stocks());

/// Also refuses a saved file that reaches into the sealed period.
fn compare(name: &str, node: &Value, rows: &[String], last: Option<String>) {
    assert!(
        node["last"].as_str().is_none_or(|day| day < "2025-01-01"),
        "{name}: sealed"
    );
    assert_eq!(last.as_deref(), node["last"].as_str(), "{name}: last date");
    assert_eq!(rows.len() as u64, node["count"].as_u64().unwrap(), "{name}: rows");
    assert_eq!(lines(rows), node["hash"], "{name}");
}

#[test]
fn every_macro_series() {
    let series = NODE["series"].as_object().unwrap();
    assert_eq!(series.len(), 10);
    for (id, node) in series {
        let rows = figures(&STOCKS.figures(), id).unwrap();
        let text: Vec<String> = rows
            .iter()
            .map(|r| format!("{} {} {}", r.known, r.day, bits(r.value)))
            .collect();
        compare(id, node, &text, rows.last().map(|r| r.day.to_string()));
    }
}

/// The JavaScript ignores the date on which such a figure came out, and gives it to a theory days too early.
#[test]
fn a_first_figure_is_known_once_it_was_published() {
    // Those of the Nasdaq and the VIX hold only the two dates, without a figure.
    for id in ["first-NASDAQCOM", "first-VIXCLS"] {
        assert!(figures(&STOCKS.figures(), id).is_err(), "{id}");
    }
    for id in ["first-DGS10", "first-DGS2", "first-DTWEXBGS"] {
        let (rows, raw) = (
            figures(&STOCKS.figures(), id).unwrap(),
            STOCKS.figures().series(id).unwrap(),
        );
        assert!(!rows.is_empty());
        for (row, raw) in rows.iter().zip(&raw) {
            assert_eq!(row.known, new_york(raw.published.unwrap(), "17:00"), "{id}");
        }
    }
}

#[test]
fn every_release() {
    let rows = releases(&STOCKS.figures()).unwrap();
    let kind = |kind| match kind {
        Kind::Fomc => "fomc",
        Kind::Cpi => "cpi",
        Kind::Jobs => "jobs",
    };
    let text: Vec<String> = rows
        .iter()
        .map(|r| format!("{} {} {} {}", kind(r.kind), r.day, r.at, r.known))
        .collect();
    compare(
        "releases",
        &NODE["releases"],
        &text,
        rows.last().map(|r| r.day.to_string()),
    );
}

#[test]
fn every_trading_day() {
    let days = calendar(&STOCKS).unwrap();
    let text: Vec<String> = days
        .iter()
        .map(|d| {
            format!(
                "{} {} {} {} {} {}",
                d.date, d.pre_open, d.open, d.close, d.post_close, d.early_close
            )
        })
        .collect();
    compare(
        "calendar",
        &NODE["calendar"],
        &text,
        days.last().map(|d| d.date.clone()),
    );
}

/// Prices of every five minutes; a ticker without data gives none.
#[test]
fn every_session_of_two_funds() {
    let tickers = NODE["sessions"].as_object().unwrap();
    assert_eq!(tickers.len(), 3);
    for (ticker, node) in tickers {
        let all = sessions(&STOCKS, ticker).unwrap();
        let text: Vec<String> = all
            .iter()
            .map(|x| {
                let (s, start) = (&x.session, [x.open, x.close, x.volume, x.dollars]);
                let numbers: Vec<String> = start.iter().chain(&x.prices).copied().map(bits).collect();
                format!(
                    "{} {} {} {} {} {}",
                    s.close,
                    s.date,
                    s.open,
                    s.close,
                    s.early_close,
                    numbers.join(" ")
                )
            })
            .collect();
        compare(ticker, node, &text, all.last().map(|x| x.session.date.clone()));
    }
}
