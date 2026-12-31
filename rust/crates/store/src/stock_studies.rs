//! What only the stock studies of the map read (`map-stocks`): the first half hours of the busiest stocks, the prices of a fund
//! before and after regular hours, and what companies filed with the SEC. All of it is cut at the sealed date, like the rest.

use std::collections::BTreeMap;

use lab_core::{day::Day, sealed::Market};
use serde::Deserialize;

use crate::{Bar, Data, file, json, table};

const SEAL: i64 = Market::Stocks.sealed_from();

/// The 550 stocks with the most dollar volume over the 60 sessions before a day, busiest first, so the list was known the evening
/// before. Funds aren't in it, and neither is a second ticker with the same prices.
///
/// `equity/morning/<date>.json`, written by `lab/stocks/fetch-mornings.js`: SIP, adjusted for splits only. The tickers are today's:
/// META, not FB, in 2016.
#[derive(Clone, Debug, Deserialize)]
pub struct Morning {
    pub syms: Vec<String>,
    /// For each stock 14 bars of five minutes from 09:00 to 10:10 New York time: open, close, volume. None when nothing traded.
    pub bars: Vec<Vec<Option<[f64; 3]>>>,
}

/// One form on which a company wrote its tickers.
#[derive(Clone, Debug, PartialEq)]
pub struct Form {
    /// The day it was filed.
    pub day: Day,
    pub tickers: Vec<String>,
    /// How many forms of that day said the same.
    pub count: u32,
}

impl Data {
    /// None for a day without a file.
    pub fn morning(&self, day: Day) -> Result<Option<Morning>, String> {
        let path = self.0.join(format!("equity/morning/{day}.json"));
        if day.start() >= SEAL || !path.is_file() {
            return Ok(None);
        }
        let morning: Morning = json(&path)?;
        if morning.syms.len() != morning.bars.len() || morning.bars.iter().any(|b| b.len() != 14) {
            return Err(format!("{}: not 14 bars for each stock", path.display()));
        }
        Ok(Some(morning))
    }

    /// Five-minute bars from 04:00 to 20:00 New York time. Only SPY and QQQ have them.
    pub fn all_hours(&self, ticker: &str) -> Result<Option<Vec<Bar>>, String> {
        let rows = table(&file(self.0.join("equity/ext"), ticker)?)?;
        let bar = |[t, o, h, l, c, v]: [f64; 6]| Bar {
            t: t as i64,
            o,
            h,
            l,
            c,
            v,
        };
        Ok(rows.map(|rows| rows.into_iter().map(bar).filter(|b| b.t < SEAL).collect()))
    }

    /// When the SEC accepted each announcement of results (Form 8-K, item 2.02, amendments left out), in milliseconds UTC and in
    /// order of time, by the company's number at the SEC. From October 2015 on.
    ///
    /// `sec/results.json`, written by `lab/stocks/build-sec.js`.
    pub fn results(&self) -> Result<BTreeMap<u32, Vec<i64>>, String> {
        let all: BTreeMap<String, Vec<i64>> = json(&self.0.join("sec/results.json"))?;
        all.into_iter()
            .map(|(company, times)| {
                let mut times: Vec<i64> = times.into_iter().filter(|&t| t < SEAL).collect();
                times.sort_unstable();
                Ok((number(&company)?, times))
            })
            .collect()
    }

    /// The tickers each company wrote on its insiders' forms, in order of time, by the company's number at the SEC. From 2016 on.
    ///
    /// `sec/names.json`, written by `lab/stocks/build-sec.js`.
    pub fn tickers_on_forms(&self) -> Result<BTreeMap<u32, Vec<Form>>, String> {
        let all: BTreeMap<String, Vec<(String, Vec<String>, u32)>> = json(&self.0.join("sec/names.json"))?;
        all.into_iter()
            .map(|(company, rows)| {
                let mut forms = Vec::with_capacity(rows.len());
                for (day, tickers, count) in rows {
                    let day: Day = day.parse()?;
                    if day.start() < SEAL {
                        forms.push(Form { day, tickers, count });
                    }
                }
                Ok((number(&company)?, forms))
            })
            .collect()
    }
}

fn number(company: &str) -> Result<u32, String> {
    company
        .parse()
        .map_err(|_| format!("not a company's number: {company}"))
}
