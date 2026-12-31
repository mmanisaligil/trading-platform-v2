//! Daily series and release dates of the Federal Reserve Bank of St. Louis, after `lab/macro/fetch.js`. They go up to
//! today, past the sealed dates: `store` cuts them while reading.

use std::collections::BTreeSet;

use net::Source;
use serde_json::{Value, json};

use crate::{Fetch, Outside, js};

const SERIES: [&str; 10] = [
    "DGS2",
    "DGS10",
    "DGS3MO",
    "DTB3",
    "DFII10",
    "T10YIE",
    "DTWEXBGS",
    "NASDAQCOM",
    "VIXCLS",
    "BAA10Y",
];
/// A release day is the day on which a month's figure first appeared.
const RELEASES: [(&str, &str); 2] = [("cpi", "CPIAUCNS"), ("jobs", "PAYEMS")];
/// Figures as first published, and the first year of each: the dollar index has no publication record before 2019.
const FIRST: [(&str, i32); 3] = [("DGS2", 2015), ("DGS10", 2015), ("DTWEXBGS", 2019)];
const LAST_YEAR: i32 = 2026;

pub(crate) struct Figure {
    pub day: String,
    pub value: f64,
    published: String,
}

impl<O: Outside> Fetch<'_, O> {
    pub async fn macro_series(&self) -> Result<(), String> {
        for id in SERIES {
            let file = format!("macro/{id}.json");
            if self.folder.wants(&file) {
                let figures = self.figures(id, &[("observation_start", "1960-01-01")]).await?;
                self.keep(&file, figures.iter().map(|f| json!([f.day, f.value])).collect())?;
            }
        }
        for (name, id) in RELEASES {
            let file = format!("macro/release-{name}.json");
            if self.folder.wants(&file) {
                let query = [
                    ("output_type", "4"),
                    ("realtime_start", "1776-07-04"),
                    ("realtime_end", "9999-12-31"),
                    ("observation_start", "1995-01-01"),
                ];
                let all = self.observations(id, &query).await?;
                let days = all.iter().map(|o| text(o, "realtime_start"));
                let days = days.collect::<Result<BTreeSet<_>, _>>()?;
                self.keep(&file, days.into_iter().map(Value::from).collect())?;
            }
        }
        let today = js::iso(self.outside.now())[..10].to_owned();
        for (id, first) in FIRST {
            let file = format!("macro/first-{id}.json");
            if !self.folder.wants(&file) {
                continue;
            }
            // One year a call: FRED limits how many publication days a call may span.
            let mut figures = Vec::new();
            for year in first..=LAST_YEAR {
                let (from, to) = (format!("{year}-01-01"), format!("{year}-12-31"));
                let seen = format!("{}-03-31", year + 1).min(today.clone());
                let query = [
                    ("output_type", "4"),
                    ("realtime_start", &from[..]),
                    ("realtime_end", &seen),
                    ("observation_start", &from),
                    ("observation_end", &to),
                ];
                figures.extend(self.figures(id, &query).await?);
            }
            let row = |f: &Figure| json!([f.day, f.value, f.published]);
            self.keep(&file, figures.iter().map(row).collect())?;
        }
        Ok(())
    }

    fn keep(&self, file: &str, rows: Vec<Value>) -> Result<(), String> {
        if rows.is_empty() {
            return Err(format!("{file}: FRED has no figures"));
        }
        (self.say)(&format!("{file}: {}", rows.len()));
        self.folder.write(file, js::json(&Value::Array(rows)).as_bytes())
    }

    pub(crate) async fn observations(&self, id: &str, query: &[(&str, &str)]) -> Result<Vec<Value>, String> {
        let query = [&[("series_id", id)], query, &[("file_type", "json")]].concat();
        let mut answer = self.json(id, Source::Fred, &query).await?;
        match answer.get_mut("observations").map(Value::take) {
            Some(Value::Array(all)) => Ok(all),
            _ => Err(format!("{id}: no figures in the answer")),
        }
    }

    /// The figures of a series. FRED writes a point where there is none.
    pub(crate) async fn figures(&self, id: &str, query: &[(&str, &str)]) -> Result<Vec<Figure>, String> {
        let mut figures = Vec::new();
        for o in self.observations(id, query).await? {
            let value = text(&o, "value")?;
            if value != "." {
                figures.push(Figure {
                    day: text(&o, "date")?.to_owned(),
                    value: js::number(value),
                    published: text(&o, "realtime_start")?.to_owned(),
                });
            }
        }
        Ok(figures)
    }
}

fn text<'a>(observation: &'a Value, name: &str) -> Result<&'a str, String> {
    let found = observation.get(name).and_then(Value::as_str);
    found.ok_or_else(|| format!("a figure without {name}"))
}
