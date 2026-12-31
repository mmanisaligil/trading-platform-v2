use std::path::PathBuf;

use lab_core::{day::Day, sealed::Market};
use serde::Deserialize;

use crate::json;

/// The series there are. Names are looked up here, so that no other spelling of one gets another sealed date. They follow
/// the date of the market that asks.
const RATES: &[&str] = &[
    "BAA10Y",
    "DFII10",
    "DGS10",
    "DGS2",
    "DGS3MO",
    "DTB3",
    "DTWEXBGS",
    "T10YIE",
    "first-DGS10",
    "first-DGS2",
    "first-DTWEXBGS",
];
/// Prices of the US stock market. They follow the stock date, whichever market asks: a crypto theory must not
/// open the sealed stock years by the back door.
const STOCK_PRICES: &[&str] = &["NASDAQCOM", "VIXCLS", "first-NASDAQCOM", "first-VIXCLS"];

/// Rates, indexes and release days, as downloaded: `lab/macro/fetch.js` stores everything up to today.
#[derive(Clone, Debug)]
pub struct Figures {
    root: PathBuf,
    market: Market,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Figure {
    pub day: Day,
    pub value: f64,
    /// When it first appeared, where the file says so.
    pub published: Option<Day>,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum Row {
    Published(String, f64, String),
    Plain(String, f64),
}

impl Figures {
    pub(crate) fn new(root: PathBuf, market: Market) -> Self {
        Self { root, market }
    }

    /// The market whose sealed date applies.
    pub fn market(&self) -> Market {
        self.market
    }

    fn read(&self, file: &str, seal: Day) -> Result<Vec<Figure>, String> {
        let rows: Vec<Row> = json(&self.root.join(format!("{file}.json")))?;
        let mut figures = Vec::with_capacity(rows.len());
        for row in rows {
            let (day, value, published) = match row {
                Row::Plain(day, value) => (day, value, None),
                Row::Published(day, value, on) => (day, value, Some(on.parse::<Day>()?)),
            };
            let day = day.parse::<Day>()?;
            if day < seal && published.is_none_or(|on| on < seal) {
                figures.push(Figure { day, value, published });
            }
        }
        Ok(figures)
    }

    /// A daily series by its FRED name, or `first-` and the name for the figures as first published.
    pub fn series(&self, id: &str) -> Result<Vec<Figure>, String> {
        let market = if STOCK_PRICES.contains(&id) {
            Market::Stocks
        } else if RATES.contains(&id) {
            self.market
        } else {
            return Err(format!("no series {id}"));
        };
        self.read(&format!("macro/{id}"), market.sealed_day())
    }

    /// Daily closes of the S&P 500 since 1975.
    pub fn sp500(&self) -> Result<Vec<Figure>, String> {
        self.read("cboe/spx", Market::Stocks.sealed_day())
    }

    /// Days on which a figure came out: `cpi` or `jobs`.
    pub fn release_days(&self, name: &str) -> Result<Vec<Day>, String> {
        if !["cpi", "jobs"].contains(&name) {
            return Err(format!("no releases of {name}"));
        }
        let days: Vec<String> = json(&self.root.join(format!("macro/release-{name}.json")))?;
        let days = days.iter().map(|d| d.parse()).collect::<Result<Vec<Day>, _>>()?;
        Ok(days.into_iter().filter(|&d| d < self.market.sealed_day()).collect())
    }
}
