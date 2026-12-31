//! US stocks from Alpaca, over all exchanges, after `lab/stocks/fetch-daily.js`, `find-tickers.js`, `fetch-splits.js` and
//! `fetch-funds.js`. Everything here ends with 2024, so the sealed period never reaches the disk.

use std::collections::{BTreeSet, HashMap, HashSet};

use futures_util::{StreamExt, stream};
use lab_core::day::Day;
use net::Source;
use serde_json::{Map, Value, json};

use crate::{Fetch, Outside, js};

pub(crate) const START: i64 = Day::of(2016, 1, 1).start();
const SEALED: i64 = Day::of(2025, 1, 1).start();
/// Tickers in one request.
const TOGETHER: usize = 150;
const ASSETS: &str = "equity/all-assets.json";
const TICKERS: &str = "equity/tickers.json";
const TICKERS_SO_FAR: &str = "equity/tickers.part.json";
const SPLITS: &str = "equity/reverse-splits.json";

/// One question about bars, without the part that names the tickers.
#[derive(Clone, Copy)]
pub(crate) struct Bars<'a> {
    pub timeframe: &'a str,
    pub start: &'a str,
    pub end: &'a str,
    pub adjustment: &'a str,
}

impl<O: Outside> Fetch<'_, O> {
    /// Every page of an answer about bars. `each` gets the pages in order and says whether it wants another.
    pub(crate) async fn pages(
        &self,
        what: &str,
        source: Source<'_>,
        query: &[(&str, &str)],
        mut each: impl FnMut(&Value) -> Result<bool, String>,
    ) -> Result<(), String> {
        let mut token: Option<String> = None;
        loop {
            let mut query = query.to_vec();
            query.extend(token.as_deref().map(|t| ("page_token", t)));
            let page = self.json(what, source, &query).await?;
            let more = each(&page).map_err(|why| format!("{what}: {why}"))?;
            let next = page.get("next_page_token").and_then(Value::as_str);
            match next.filter(|t| more && !t.is_empty()) {
                Some(next) if token.as_deref() == Some(next) => return Err(format!("{what}: the same page again")),
                Some(next) => token = Some(next.to_owned()),
                None => return Ok(()),
            }
        }
    }

    /// The bars of several tickers. A ticker without any has an empty list.
    pub(crate) async fn bars<R>(
        &self,
        tickers: &[String],
        ask: Bars<'_>,
        row: impl Fn(&Value) -> Result<R, String>,
    ) -> Result<Vec<Vec<R>>, String> {
        let at: HashMap<&str, usize> = tickers.iter().enumerate().map(|(i, t)| (&t[..], i)).collect();
        let mut found: Vec<Vec<R>> = tickers.iter().map(|_| Vec::new()).collect();
        let symbols = tickers.join(",");
        let query = [
            ("symbols", &symbols[..]),
            ("timeframe", ask.timeframe),
            ("start", ask.start),
            ("end", ask.end),
            ("limit", "10000"),
            ("feed", "sip"),
            ("adjustment", ask.adjustment),
            ("sort", "asc"),
        ];
        let what = match tickers {
            [one] => format!("{} bars of {one}", ask.timeframe),
            _ => format!("{} bars of {} and others", ask.timeframe, tickers[0]),
        };
        self.pages(&what, Source::AlpacaBars, &query, |page| {
            for (ticker, bars) in page.get("bars").and_then(Value::as_object).into_iter().flatten() {
                let to = at.get(&ticker[..]).ok_or("an answer about another ticker")?;
                for bar in bars.as_array().into_iter().flatten() {
                    found[*to].push(row(bar)?);
                }
            }
            Ok(true)
        })
        .await?;
        Ok(found)
    }

    /// Daily bars of every US stock, five-minute bars of SPY and QQQ with extended hours, and dollar volume.
    ///
    /// Daily prices are adjusted for splits and dividends, so only their ratios may be used. Adjusted prices would put later
    /// dividends into earlier rankings, so dollar volume comes from its own request, for every stock that ever averaged more
    /// than $5 million a day over a quarter.
    pub async fn daily(&self) -> Result<(), String> {
        let (start, end) = (js::iso(START), js::iso(SEALED - 1000));
        let ask = |timeframe, adjustment| Bars {
            timeframe,
            start: &start,
            end: &end,
            adjustment,
        };
        for ticker in ["SPY", "QQQ"] {
            let file = format!("equity/ext/{ticker}.bin");
            if self.folder.wants(&file) {
                let bars = self.bars(&[ticker.to_owned()], ask("5Min", "split"), bar).await?;
                (self.say)(&format!("{file}: {} bars", bars[0].len()));
                self.folder.write_rows(&file, &bars[0])?;
            }
        }
        if self.folder.wants(ASSETS) {
            self.assets().await?;
        }
        let tickers = self.tickers_to_fetch()?;
        self.table(&tickers, "equity/daily", ask("1Day", "all"), bar).await?;
        let mut busy = Vec::new();
        for ticker in &tickers {
            if is_busy(&self.folder.rows(&format!("equity/daily/{ticker}.bin"))?) {
                busy.push(ticker.clone());
            }
        }
        let dollars = |b: &Value| {
            let [t, _, _, _, close, volume] = bar(b)?;
            Ok([t, close * volume])
        };
        self.table(&busy, "equity/dollars", ask("1Day", "split"), dollars).await
    }

    /// One file per ticker, for the ones that have none yet.
    async fn table<const N: usize>(
        &self,
        tickers: &[String],
        folder: &str,
        ask: Bars<'_>,
        row: impl Fn(&Value) -> Result<[f64; N], String>,
    ) -> Result<(), String> {
        let file = |ticker: &str| format!("{folder}/{ticker}.bin");
        let todo = tickers.iter().filter(|t| self.folder.wants(&file(t))).cloned();
        let todo: Vec<String> = todo.collect();
        (self.say)(&format!("{folder}: {} tickers, {} to fetch", tickers.len(), todo.len()));
        for (i, group) in todo.chunks(TOGETHER).enumerate() {
            let found = self.bars(group, ask, &row).await?;
            for (ticker, rows) in group.iter().zip(found) {
                self.folder.write_rows(&file(ticker), &rows)?;
            }
            if i % 5 == 0 {
                (self.say)(&format!("{} of {}", i * TOGETHER + group.len(), todo.len()));
            }
        }
        Ok(())
    }

    /// Names, exchange and status of everything Alpaca lists today.
    async fn assets(&self) -> Result<(), String> {
        let mut rows = Vec::new();
        for status in ["active", "inactive"] {
            let query = [("status", status), ("asset_class", "us_equity")];
            let list = self.json("the list of stocks", Source::AlpacaAssets, &query).await?;
            for asset in list.as_array().ok_or("the list of stocks is no list")? {
                rows.push(only(asset, &["symbol", "name", "exchange", "status"]));
            }
        }
        self.folder.write(ASSETS, js::json(&Value::Array(rows)).as_bytes())
    }

    /// Plain tickers on the listed exchanges: no over-the-counter names, units, warrants or preferred shares. A and B
    /// classes stay. Then the ones that `tickers` found, if they ever traded for more than $3 million a day.
    fn tickers_to_fetch(&self) -> Result<Vec<String>, String> {
        let list = |name: &str| -> Result<Vec<Value>, String> {
            serde_json::from_slice(&self.folder.read(name)?).map_err(|e| format!("{name}: {e}"))
        };
        let text = |row: &Value, name: &str| row.get(name).and_then(Value::as_str).unwrap_or_default().to_owned();
        let listed: BTreeSet<String> = list(ASSETS)?
            .iter()
            .filter(|a| text(a, "exchange") != "OTC")
            .map(|a| text(a, "symbol"))
            .filter(|t| is_ticker(t))
            .collect();
        let mut tickers: Vec<String> = listed.iter().cloned().collect();
        if self.folder.has(TICKERS) {
            let known = list(TICKERS)?.into_iter();
            let busy = known.filter(|t| t.get("dollars").and_then(Value::as_f64).is_some_and(|d| d > 3e6));
            tickers.extend(busy.map(|t| text(&t, "sym")).filter(|t| !listed.contains(t)));
        }
        if let Some(bad) = tickers.iter().find(|t| !is_file_name(t)) {
            return Err(format!("not a ticker: {bad}"));
        }
        Ok(tickers)
    }

    /// Every ticker with a bar in 2016 to 2024 that has no daily file yet.
    ///
    /// Alpaca's list leaves out hundreds of companies that were bought or went bankrupt, although their prices are still
    /// served. A list made today would miss them. So every possible ticker is asked for: one to four letters, the ones with five
    /// letters on FINRA's dated lists, and the .A and .B forms of what was found.
    pub async fn tickers(&self) -> Result<(), String> {
        if !self.folder.wants(TICKERS) {
            return Ok(());
        }
        let have = self.folder.names("equity/daily")?.unwrap_or_default();
        let mut so_far = SoFar::read(self)?;
        let letters: Vec<String> = ('A'..='Z').map(String::from).collect();
        let longer = |names: &[String]| -> Vec<String> {
            let each = names
                .iter()
                .flat_map(|n| letters.iter().map(move |l| format!("{n}{l}")));
            each.collect()
        };
        let two = longer(&letters);
        let three = longer(&two);
        let four = longer(&three);
        let short = [&letters[..], &two, &three].concat();
        self.try_tickers("one to three letters", &short, &have, &mut so_far)
            .await?;
        self.try_tickers("four letters", &four, &have, &mut so_far).await?;
        let plain = |t: &&String| t.len() <= 4 && t.bytes().all(|b| b.is_ascii_uppercase());
        let base: BTreeSet<&String> = have.iter().chain(so_far.found.keys()).filter(plain).collect();
        let classes: Vec<String> = base.iter().flat_map(|t| [format!("{t}.A"), format!("{t}.B")]).collect();
        self.try_tickers("share classes", &classes, &have, &mut so_far).await?;
        let five = self.five_letters().await?;
        self.try_tickers("five letters", &five, &have, &mut so_far).await?;

        let mut found: Vec<(&String, &Value)> = so_far.found.iter().collect();
        found.sort_by_key(|(ticker, _)| *ticker);
        let row =
            |(ticker, f): &(&String, &Value)| json!({ "sym": ticker, "months": f["months"], "dollars": f["dollars"] });
        (self.say)(&format!("{TICKERS}: {}", found.len()));
        let rows: Value = found.iter().map(row).collect();
        self.folder.write(TICKERS, js::json(&rows).as_bytes())
    }

    /// Asks for monthly bars of these names and adds up what there is: months, and dollars a day in the best one.
    async fn try_tickers(
        &self,
        label: &str,
        names: &[String],
        have: &[String],
        so_far: &mut SoFar,
    ) -> Result<(), String> {
        const GROUP: usize = 400;
        const SIDE_BY_SIDE: usize = 8;
        let have: HashSet<&String> = have.iter().collect();
        let names: Vec<String> = names.iter().filter(|n| !have.contains(n)).cloned().collect();
        let groups: Vec<&[String]> = names.chunks(GROUP).collect();
        let ask = Bars {
            timeframe: "1Month",
            start: "2016-01-01T00:00:00Z",
            end: "2024-12-31T00:00:00Z",
            adjustment: "raw",
        };
        let row = |b: &Value| Ok(jsnum::round(js::stored(b.get("c")) * js::stored(b.get("v")) / 21.0));
        let from = so_far.asked.get(label).and_then(Value::as_u64).unwrap_or(0) as usize;
        (self.say)(&format!("{label}: {} requests, from {from}", groups.len()));
        for (i, batch) in groups.chunks(SIDE_BY_SIDE).enumerate().skip(from / SIDE_BY_SIDE) {
            let answers = stream::iter(batch)
                .map(|group| self.bars(group, ask, row))
                .buffered(SIDE_BY_SIDE);
            let answers: Vec<_> = answers.collect().await;
            for (group, found) in batch.iter().zip(answers) {
                for (ticker, months) in group.iter().zip(found?).filter(|(_, m)| !m.is_empty()) {
                    let best = months.iter().copied().fold(0.0, jsnum::max);
                    let row = json!({ "months": months.len(), "dollars": best });
                    so_far.found.insert(ticker.clone(), row);
                }
            }
            let next = (i + 1) * SIDE_BY_SIDE;
            so_far.asked.insert(label.into(), next.into());
            so_far.write(self)?;
            if next % 40 == 0 {
                (self.say)(&format!(
                    "{label}: {next} of {}, {} found",
                    groups.len(),
                    so_far.found.len()
                ));
            }
        }
        Ok(())
    }

    /// Tickers with five letters: those in FINRA's daily files (from August 2018, one a quarter), and the busy ones that had
    /// gone by then.
    async fn five_letters(&self) -> Result<Vec<String>, String> {
        const GONE: &str = "LMCA LMCK LVNTA LVNTB QVCA QVCB STRZA LBTYA LBTYB LBTYK CMCSA CMCSK GOOGL DISCA DISCK LILAK \
            LSXMK LSXMA LMCAD NWSLA TFCFA";
        let mut five: BTreeSet<String> = GONE.split_whitespace().map(str::to_owned).collect();
        for year in 2018..=2024 {
            for month in ["02", "05", "08", "11"] {
                for day in 1..=5 {
                    let day = format!("{year}{month}{day:02}");
                    let file = self.file("FINRA's list", Source::ShortSales(&day), &[]).await?;
                    let Some(file) = file else { continue };
                    let text = String::from_utf8_lossy(&file);
                    let names = js::lines(&text).filter_map(|line| line.split('|').nth(1));
                    let plain = |t: &&str| t.len() == 5 && t.bytes().all(|b| b.is_ascii_uppercase());
                    five.extend(names.filter(plain).map(str::to_owned));
                    break;
                }
            }
        }
        Ok(five.into_iter().collect())
    }

    /// Alpaca's list of reverse splits, 2016 to 2024. What the filings say about fractions isn't ported: it needs the SEC.
    pub async fn splits(&self) -> Result<(), String> {
        if !self.folder.wants(SPLITS) {
            return Ok(());
        }
        let mut all = Vec::new();
        for year in 2016..=2024 {
            let (start, end) = (format!("{year}-01-01"), format!("{year}-12-31"));
            let query = [
                ("types", "reverse_split"),
                ("start", &start),
                ("end", &end),
                ("limit", "1000"),
            ];
            let source = Source::AlpacaCorporateActions;
            self.pages("reverse splits", source, &query, |page| {
                let splits = page
                    .pointer("/corporate_actions/reverse_splits")
                    .and_then(Value::as_array);
                let fields = ["symbol", "ex_date", "old_rate", "new_rate"];
                all.extend(splits.into_iter().flatten().map(|s| only(s, &fields)));
                Ok(true)
            })
            .await?;
        }
        (self.say)(&format!("{SPLITS}: {}", all.len()));
        self.folder.write(SPLITS, js::json(&Value::Array(all)).as_bytes())
    }

    /// Funds minute by minute: one block per session up to the sealed date, 390 minutes of open, high, low, close, volume and
    /// average price as 32-bit numbers. Not a number when nothing traded or the session was shorter. Regular hours only,
    /// adjusted for splits but not for dividends.
    pub async fn funds(&self, tickers: &[String]) -> Result<(), String> {
        const MINUTES: usize = 390;
        const FIELDS: usize = 6;
        if let Some(bad) = tickers.iter().find(|t| !is_file_name(t)) {
            return Err(format!("not a ticker: {bad}"));
        }
        let mut days = self.sessions()?;
        days.retain(|d| d.open >= START && d.close <= SEALED);
        for ticker in tickers {
            let file = format!("equity/funds/{ticker}.bin");
            if !self.folder.wants(&file) {
                continue;
            }
            let mut table = vec![f32::NAN; days.len() * MINUTES * FIELDS];
            let (start, end) = (js::iso(START), js::iso(SEALED - 1));
            let query = [
                ("timeframe", "1Min"),
                ("start", &start[..]),
                ("end", &end),
                ("limit", "10000"),
                ("feed", "sip"),
                ("adjustment", "split"),
                ("sort", "asc"),
            ];
            let (mut day, mut kept) = (0, 0);
            self.pages(ticker, Source::AlpacaBarsOf(ticker), &query, |page| {
                for bar in page.get("bars").and_then(Value::as_array).into_iter().flatten() {
                    let t = time(bar)?;
                    while day < days.len() && t >= days[day].close {
                        day += 1;
                    }
                    if day == days.len() {
                        return Ok(false);
                    }
                    if t < days[day].open {
                        continue;
                    }
                    let minute = (t - days[day].open) as usize / 60_000;
                    if minute >= MINUTES {
                        return Err("a session of more than 390 minutes".into());
                    }
                    let at = (day * MINUTES + minute) * FIELDS;
                    let values = ["o", "h", "l", "c", "v", "vw"].map(|name| js::stored(bar.get(name)) as f32);
                    table[at..at + FIELDS].copy_from_slice(&values);
                    kept += 1;
                }
                Ok(true)
            })
            .await?;
            (self.say)(&format!("{file}: {kept} minutes in {} sessions", days.len()));
            let bytes: Vec<u8> = table.iter().flat_map(|x| x.to_le_bytes()).collect();
            self.folder.write(&file, &bytes)?;
        }
        Ok(())
    }
}

/// What `tickers` has found so far, so that it can go on after an interruption.
struct SoFar {
    asked: Map<String, Value>,
    found: Map<String, Value>,
}

impl SoFar {
    fn read<O: Outside>(fetch: &Fetch<'_, O>) -> Result<Self, String> {
        let mut saved = json!({});
        if fetch.folder.has(TICKERS_SO_FAR) {
            let bytes = fetch.folder.read(TICKERS_SO_FAR)?;
            saved = serde_json::from_slice(&bytes).map_err(|e| format!("{TICKERS_SO_FAR}: {e}"))?;
        }
        let mut part = |name: &str| match saved.get_mut(name).map(Value::take) {
            Some(Value::Object(map)) => map,
            _ => Map::new(),
        };
        Ok(Self {
            asked: part("asked"),
            found: part("found"),
        })
    }

    fn write<O: Outside>(&self, fetch: &Fetch<'_, O>) -> Result<(), String> {
        let all = json!({ "asked": self.asked, "found": self.found });
        fetch.folder.write(TICKERS_SO_FAR, js::json(&all).as_bytes())
    }
}

pub(crate) fn time(bar: &Value) -> Result<i64, String> {
    js::time(bar.get("t").and_then(Value::as_str).unwrap_or_default())
}

/// Time, open, high, low, close, volume.
pub(crate) fn bar(bar: &Value) -> Result<[f64; 6], String> {
    let [o, h, l, c, v] = ["o", "h", "l", "c", "v"].map(|name| js::stored(bar.get(name)));
    Ok([time(bar)? as f64, o, h, l, c, v])
}

/// An object with these fields only, in this order. A field that isn't there stays away.
fn only(from: &Value, fields: &[&str]) -> Value {
    let there = fields
        .iter()
        .filter_map(|&f| Some((f.to_owned(), from.get(f)?.clone())));
    Value::Object(there.collect())
}

/// One to five letters, and perhaps class A or B.
fn is_ticker(text: &str) -> bool {
    let name = text.strip_suffix(".A").or(text.strip_suffix(".B")).unwrap_or(text);
    (1..=5).contains(&name.len()) && name.bytes().all(|b| b.is_ascii_uppercase())
}

fn is_file_name(ticker: &str) -> bool {
    let plain = |b: u8| b.is_ascii_uppercase() || b.is_ascii_digit() || b == b'.' || b == b'-';
    !ticker.is_empty() && ticker.bytes().all(plain) && !ticker.starts_with('.')
}

/// Did it ever average more than $5 million a day over sixty days? The sum is kept running, as in the JavaScript, because
/// its last digits depend on that.
fn is_busy(days: &[[f64; 6]]) -> bool {
    let dollars = |i: usize| days[i][4] * days[i][5];
    let mut sum = 0.0;
    for i in 0..days.len() {
        sum += dollars(i);
        if i >= 60 {
            sum -= dollars(i - 60);
        }
        if i >= 59 && sum / 60.0 > 5e6 {
            return true;
        }
    }
    false
}
