use std::{collections::HashMap, path::PathBuf};

use lab_core::{day::Day, sealed::Market};
use serde::Deserialize;

use crate::{Figures, json, names, table};

const SEAL: i64 = Market::Stocks.sealed_from();

/// US stock data up to the end of 2024.
#[derive(Clone, Debug)]
pub struct Stocks {
    root: PathBuf,
}

/// A trading day of Alpaca's calendar, in New York time.
#[derive(Clone, Debug, Deserialize)]
pub struct CalendarDay {
    pub date: String,
    pub open: String,
    pub close: String,
    pub session_open: Option<String>,
    pub session_close: Option<String>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Bar {
    pub t: i64,
    pub o: f64,
    pub h: f64,
    pub l: f64,
    pub c: f64,
    pub v: f64,
}

impl Bar {
    fn of([t, o, h, l, c, v]: [f64; 6]) -> Self {
        Self {
            t: t as i64,
            o,
            h,
            l,
            c,
            v,
        }
    }
}

impl Stocks {
    pub(crate) fn new(root: PathBuf) -> Self {
        Self { root }
    }

    pub fn calendar(&self) -> Result<Vec<CalendarDay>, String> {
        #[derive(Deserialize)]
        struct File {
            rows: Vec<CalendarDay>,
        }
        let rows = json::<File>(&self.root.join("equity/calendar.json"))?.rows;
        let mut kept = Vec::with_capacity(rows.len());
        for row in rows {
            if row.date.parse::<Day>()? < Market::Stocks.sealed_day() {
                kept.push(row);
            }
        }
        Ok(kept)
    }

    /// Company names by ticker. The list was made after the sealed date and says nothing about prices.
    pub fn titles(&self) -> Result<HashMap<String, String>, String> {
        #[derive(Deserialize)]
        struct Asset {
            symbol: String,
            name: Option<String>,
        }
        let assets: Vec<Asset> = json(&self.root.join("equity/all-assets.json"))?;
        Ok(assets
            .into_iter()
            .map(|a| (a.symbol, a.name.unwrap_or_default()))
            .collect())
    }

    /// Every ticker with daily bars, in order.
    pub fn tickers(&self) -> Result<Vec<String>, String> {
        names(&self.root.join("equity/daily"))
    }

    fn bars(&self, folder: &str, ticker: &str) -> Result<Option<Vec<Bar>>, String> {
        let rows = table(&self.root.join(format!("equity/{folder}/{ticker}.bin")))?;
        Ok(rows.map(|rows| rows.into_iter().map(Bar::of).filter(|b| b.t < SEAL).collect()))
    }

    pub fn daily(&self, ticker: &str) -> Result<Option<Vec<Bar>>, String> {
        self.bars("daily", ticker)
    }

    /// Five-minute bars of regular hours.
    pub fn five_minutes(&self, ticker: &str) -> Result<Option<Vec<Bar>>, String> {
        self.bars("rth", &ticker.replacen('.', "-", 1))
    }

    /// Dollar volume by day. Only stocks that ever averaged $5 million a day have it.
    pub fn dollars(&self, ticker: &str) -> Result<Option<Vec<(i64, f64)>>, String> {
        let rows = table(&self.root.join(format!("equity/dollars/{ticker}.bin")))?;
        Ok(rows.map(|rows| {
            rows.into_iter()
                .map(|[t, v]| (t as i64, v))
                .filter(|r| r.0 < SEAL)
                .collect()
        }))
    }

    pub fn figures(&self) -> Figures {
        Figures::new(self.root.clone(), Market::Stocks)
    }
}
