//! Daily series that reach back decades, from three free sources, after `lab/macro/fetch-long.js`. Rows from 2025 on are
//! dropped before anything is saved: those years are sealed.

use net::Source;
use serde_json::{Value, json};

use crate::{Fetch, Outside, all_done, cboe::LAST, js, zip::unzip};

/// Kenneth French's data library: our name and his file.
const FRENCH: [(&str, &str); 11] = [
    ("factors", "F-F_Research_Data_Factors_daily"),
    ("momentum", "F-F_Momentum_Factor_daily"),
    ("reversal", "F-F_ST_Reversal_Factor_daily"),
    ("industries12", "12_Industry_Portfolios_daily"),
    ("industries49", "49_Industry_Portfolios_daily"),
    ("developed", "Developed_ex_US_3_Factors_Daily"),
    ("europe", "Europe_3_Factors_Daily"),
    ("japan", "Japan_3_Factors_Daily"),
    ("asia", "Asia_Pacific_ex_Japan_3_Factors_Daily"),
    ("america", "North_America_3_Factors_Daily"),
    ("beta", "Portfolios_Formed_on_BETA"),
];
const CBOE: &str = "SPX PUT BXM BXMD CNDR BFLY CLL VIX VIX3M VIX9D VVIX SKEW RUT NDX OVX GVZ";
/// Currencies, oil, rates, and short rates abroad.
const FRED: &str = "DEXJPUS DEXUSUK DEXSZUS DEXCAUS DEXUSAL DEXUSEU DEXGEUS DEXSDUS DEXNOUS DEXUSNZ \
    DCOILWTICO DCOILBRENTEU DGS1 DGS2 DGS5 DGS7 DGS10 DGS20 DGS30 DTB3 DBAA DAAA \
    IR3TIB01JPM156N IR3TIB01GBM156N IR3TIB01CHM156N IR3TIB01CAM156N IR3TIB01AUM156N IR3TIB01DEM156N \
    IR3TIB01SEM156N IR3TIB01NOM156N IR3TIB01NZM156N IR3TIB01USM156N";

impl<O: Outside> Fetch<'_, O> {
    /// A series that its source doesn't have is left out and named. Any other fault is an error at the end.
    pub async fn long_histories(&self) -> Result<(), String> {
        let mut failed = Vec::new();
        for (name, theirs) in FRENCH {
            let load = async || {
                let zip = self.file(theirs, Source::French(theirs), &[]).await?;
                let Some(zip) = zip else { return Ok(None) };
                // Latin-1: every byte is one character.
                let text: String = unzip(&zip)?.into_iter().map(char::from).collect();
                Ok(first_table(&text))
            };
            failed.extend(self.long("french", name, load).await.err());
        }
        for name in CBOE.split_whitespace() {
            let load = async || {
                let csv = self.file(name, Source::CboeIndex(name), &[]).await?;
                Ok(csv.map(|csv| closes(&String::from_utf8_lossy(&csv))))
            };
            failed.extend(self.long("cboe", name, load).await.err());
        }
        for name in FRED.split_whitespace() {
            let load = async || {
                let figures = match self.figures(name, &[("observation_end", LAST)]).await {
                    Ok(figures) => figures,
                    // What FRED says about a series that it no longer has, such as the German mark's.
                    Err(why) if why.ends_with("HTTP 400") => return Ok(None),
                    Err(why) => return Err(why),
                };
                let kept = figures.iter().filter(|f| &f.day[..] <= LAST);
                Ok(Some(kept.map(|f| json!([f.day, f.value])).collect()))
            };
            failed.extend(self.long("fred", name, load).await.err());
        }
        all_done("series", &failed)
    }

    async fn long(
        &self,
        kind: &str,
        name: &str,
        load: impl AsyncFnOnce() -> Result<Option<Value>, String>,
    ) -> Result<(), String> {
        let file = format!("long/{kind}/{name}.json");
        if !self.folder.wants(&file) {
            return Ok(());
        }
        let Some(content) = load().await.map_err(|why| format!("{kind}/{name}: {why}"))? else {
            (self.say)(&format!("{file}: left out, its source has no daily table"));
            return Ok(());
        };
        (self.say)(&file);
        self.folder.write(&file, js::json(&content).as_bytes())
    }
}

/// The first table of a file: value-weighted daily returns in percent. −99.99 and −999 mean missing.
fn first_table(text: &str) -> Option<Value> {
    let lines: Vec<Vec<&str>> = js::lines(text).map(|l| l.split(',').map(js::trim).collect()).collect();
    let is_day = |line: &&Vec<&str>| line[0].len() == 8 && line[0].bytes().all(|b| b.is_ascii_digit());
    let start = lines.iter().position(|l| is_day(&l))?;
    let names = lines[start.checked_sub(1)?][1..].iter().filter(|n| !n.is_empty());
    let mut rows = Vec::new();
    for line in lines[start..].iter().take_while(is_day) {
        let day = format!("{}-{}-{}", &line[0][..4], &line[0][4..6], &line[0][6..]);
        if &day[..] <= LAST {
            let returns = line[1..].iter().filter(|r| !r.is_empty()).map(|r| js::number(r));
            let returns = returns.map(|r| if r <= -99.98 { Value::Null } else { json!(r) });
            rows.push([Value::from(day)].into_iter().chain(returns).collect::<Value>());
        }
    }
    Some(json!({ "names": names.collect::<Vec<_>>(), "rows": rows }))
}

/// Days written `mm/dd/yyyy`, and the last number of the line.
fn closes(csv: &str) -> Value {
    let shape = |(i, b): (usize, u8)| {
        if i == 2 || i == 5 {
            b == b'/'
        } else {
            b.is_ascii_digit()
        }
    };
    let mut rows = Vec::new();
    for line in js::lines(csv) {
        let fields: Vec<&str> = line.split(',').collect();
        if fields[0].len() != 10 || !fields[0].bytes().enumerate().all(shape) {
            continue;
        }
        let day = format!("{}-{}-{}", &fields[0][6..], &fields[0][..2], &fields[0][3..5]);
        let close = js::field(&fields, fields.len() - 1);
        if &day[..] <= LAST && close > 0.0 {
            rows.push(json!([day, close]));
        }
    }
    Value::Array(rows)
}
