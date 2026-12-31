//! Inflation forecasts, inflation as first published, and the weekly positions of large traders. Each value carries the
//! moment it became known, in UTC: New York's clock is put back and forward, so 8:30 there is 12:30 or 13:30.

use std::collections::BTreeMap;

use lab_core::day::Day;
use net::Source;
use serde_json::{Value, json};
use us_session::ny_to_utc_ms;

use super::END;
use crate::{Fetch, Outside, js};

/// The first month of the Cleveland Fed's file is July 2013.
const FROM: Day = Day::of(2013, 1, 1);
/// Inflation comes out at 8:30.
const RELEASE: &str = "08:30";
/// The forecast is made "around 10:00". An hour later it is surely there.
const FORECAST: &str = "11:00";
/// The CFTC publishes at 15:30, and at an unknown hour when it is late.
const POSITIONS: (&str, &str) = ("15:30", "18:00");

/// Prices, seasonally adjusted (the figure in the news), without food and energy, and not adjusted.
const PRICES: [(&str, &str); 3] = [("cpi", "CPIAUCSL"), ("core", "CPILFESL"), ("cpiUnadjusted", "CPIAUCNS")];

/// Bitcoin at the CME (large and small contract) and at the CBOE until 2019; S&P 500 and Nasdaq 100 futures, all sizes together and
/// the main contract alone.
const CONTRACTS: [&str; 7] = ["133741", "133742", "1330E1", "13874+", "13874A", "20974+", "209742"];

impl<O: Outside> Fetch<'_, O> {
    pub async fn map_figures(&self) -> Result<(), String> {
        for (file, rows) in [
            ("inflation-forecasts.json", self.forecasts().await?),
            ("inflation-first.json", self.first_inflation().await?),
            ("positions.json", self.positions().await?),
        ] {
            if rows.is_empty() {
                return Err(format!("{file}: nothing found"));
            }
            (self.say)(&format!("{file}: {} rows", rows.len()));
            if self.folder.wants(file) {
                self.write_json(file, &Value::Array(rows))?;
            }
        }
        Ok(())
    }

    async fn forecasts(&self) -> Result<Vec<Value>, String> {
        let months = self
            .json("the inflation forecasts", Source::InflationForecasts, &[])
            .await?;
        forecasts(&months)
    }

    /// The change from the month before, both as they stood on the day of the release: the month before is often revised with it.
    async fn first_inflation(&self) -> Result<Vec<Value>, String> {
        let last = END.plus(-1).to_string();
        let mut rows = Vec::new();
        for (name, id) in PRICES {
            let query = [
                ("realtime_start", &FROM.to_string()[..]),
                ("realtime_end", &last),
                ("observation_start", "2012-10-01"),
                ("observation_end", &last),
            ];
            let all = self.observations(id, &query).await?;
            rows.extend(first_changes(name, &all)?);
        }
        Ok(rows)
    }

    async fn positions(&self) -> Result<Vec<Value>, String> {
        let names: Vec<String> = CONTRACTS.iter().map(|c| format!("'{c}'")).collect();
        let filter = format!(
            "cftc_contract_market_code in({}) and report_date_as_yyyy_mm_dd >= '2015-12-01' and report_date_as_yyyy_mm_dd < '{END}'",
            names.join(",")
        );
        let query = [
            ("$where", &filter[..]),
            ("$order", "report_date_as_yyyy_mm_dd,cftc_contract_market_code"),
            ("$limit", "50000"),
        ];
        let all = self
            .json("the traders' positions", Source::TraderPositions, &query)
            .await?;
        positions(&all)
    }
}

/// One row for each month, day and kind that has a forecast (`forecast`) or the published figure (`actual`), in percent from month to month.
fn forecasts(months: &Value) -> Result<Vec<Value>, String> {
    const KINDS: [(&str, &str); 4] = [
        ("CPI Inflation", "cpi"),
        ("Core CPI Inflation", "core"),
        ("PCE Inflation", "pce"),
        ("Core PCE Inflation", "corePce"),
    ];
    let mut rows = Vec::new();
    for month in months.as_array().ok_or("no list of months")? {
        let name = month["chart"]["subcaption"].as_str().ok_or("a chart without a month")?;
        let of = name
            .split_once('-')
            .and_then(|(y, m)| Some((y.parse().ok()?, m.parse().ok()?)));
        let (year, number): (i32, i32) = of.ok_or("a chart without a month")?;
        let labels = month["categories"][0]["category"]
            .as_array()
            .ok_or("a chart without days")?;
        // Releases stand between the days as lines of their own.
        let days = labels.iter().filter(|l| l.get("vline").is_none());
        let days: Vec<Day> = days
            .map(|l| day_of(l["label"].as_str().unwrap_or_default(), year, number))
            .collect::<Option<_>>()
            .ok_or("a day that can't be read")?;
        if days.windows(2).any(|pair| pair[0] >= pair[1]) {
            return Err(format!("{name}: the days are not in order"));
        }
        for line in month["dataset"].as_array().ok_or("a chart without lines")? {
            let title = line["seriesname"].as_str().unwrap_or_default();
            let actual = title.strip_prefix("Actual ");
            let Some((_, kind)) = KINDS.iter().find(|k| k.0 == actual.unwrap_or(title)) else {
                continue;
            };
            let values = line["data"].as_array().ok_or("a line without values")?;
            if values.len() != days.len() {
                return Err(format!("{name}: {} values for {} days", values.len(), days.len()));
            }
            for (day, value) in days.iter().zip(values) {
                let value = js::stored(value.get("value"));
                let empty = value == 0.0 && line_is_empty(line, *day, &days);
                let clock = if actual.is_some() { RELEASE } else { FORECAST };
                let known = ny_to_utc_ms(&day.to_string(), clock);
                if !empty && value.is_finite() && known < END.start() {
                    let what = if actual.is_some() { "actual" } else { "forecast" };
                    rows.push(json!({
                        "month": format!("{year}-{number:02}"), "kind": kind, "what": what,
                        "day": day.to_string(), "known": known, "percent": value,
                    }));
                }
            }
        }
    }
    Ok(rows)
}

fn line_is_empty(line: &Value, day: Day, days: &[Day]) -> bool {
    let at = days.iter().position(|d| *d == day).unwrap_or(0);
    line["data"][at]["value"]
        .as_str()
        .is_none_or(|text| text.trim().is_empty())
}

/// `07/05` in the chart of a month: the year isn't there. A chart begins up to a month before its own month or later.
fn day_of(label: &str, year: i32, month: i32) -> Option<Day> {
    let (m, d) = label.split_once('/')?;
    let (m, d): (i32, i32) = (m.parse().ok()?, d.parse().ok()?);
    let after = (m - month).rem_euclid(12);
    let months = year * 12 + month - 1 + if after == 11 { -1 } else { after };
    let day = format!("{}-{:02}-{d:02}", months.div_euclid(12), months.rem_euclid(12) + 1);
    day.parse().ok()
}

/// `all`: every value a figure ever had, with the first and the last day on which it stood.
fn first_changes(name: &str, all: &[Value]) -> Result<Vec<Value>, String> {
    struct Seen {
        from: String,
        to: String,
        value: f64,
    }
    let mut months: BTreeMap<Day, Vec<Seen>> = BTreeMap::new();
    for o in all {
        let text = |field: &str| {
            o.get(field)
                .and_then(Value::as_str)
                .ok_or("a figure with missing fields")
        };
        let value = js::number(text("value")?);
        if value.is_finite() && value > 0.0 {
            months.entry(text("date")?.parse()?).or_default().push(Seen {
                from: text("realtime_start")?.to_owned(),
                to: text("realtime_end")?.to_owned(),
                value,
            });
        }
    }
    let mut rows = Vec::new();
    for (month, seen) in &months {
        let first = seen.iter().min_by(|a, b| a.from.cmp(&b.from)).expect("not empty");
        let day: Day = first.from.parse()?;
        let before = months.get(&month.plus(-1).month());
        let stood = |s: &&Seen| s.from <= first.from && first.from <= s.to;
        let before = before.and_then(|all| all.iter().find(stood));
        // Months from before the first day asked for look as if they had come out on that day.
        if day <= FROM {
            continue;
        }
        let Some(before) = before else { continue };
        let percent = (first.value / before.value - 1.0) * 100.0;
        rows.push(json!({
            "month": month.to_string()[..7], "kind": name, "day": day.to_string(),
            "known": ny_to_utc_ms(&first.from, RELEASE),
            "level": first.value, "levelBefore": before.value, "percent": percent,
        }));
    }
    Ok(rows)
}

fn positions(all: &Value) -> Result<Vec<Value>, String> {
    const FIELDS: [(&str, &str); 14] = [
        ("openInterest", "open_interest_all"),
        ("dealerLong", "dealer_positions_long_all"),
        ("dealerShort", "dealer_positions_short_all"),
        ("dealerSpread", "dealer_positions_spread_all"),
        ("managerLong", "asset_mgr_positions_long"),
        ("managerShort", "asset_mgr_positions_short"),
        ("managerSpread", "asset_mgr_positions_spread"),
        ("fundLong", "lev_money_positions_long"),
        ("fundShort", "lev_money_positions_short"),
        ("fundSpread", "lev_money_positions_spread"),
        ("otherLong", "other_rept_positions_long"),
        ("otherShort", "other_rept_positions_short"),
        ("smallLong", "nonrept_positions_long_all"),
        ("smallShort", "nonrept_positions_short_all"),
    ];
    let mut rows = Vec::new();
    for report in all.as_array().ok_or("no list of reports")? {
        let text = |field: &str| report.get(field).and_then(Value::as_str);
        let date = text("report_date_as_yyyy_mm_dd")
            .and_then(|d| d.get(..10))
            .ok_or("a report without a date")?;
        let day: Day = date.parse()?;
        let (out, clock) = published(day);
        let known = ny_to_utc_ms(&out.to_string(), clock);
        if known >= END.start() {
            continue;
        }
        let mut row = json!({
            "contract": text("cftc_contract_market_code").ok_or("a report without a contract")?,
            "name": text("contract_market_name"), "day": date, "published": out.to_string(), "known": known,
        });
        for (ours, theirs) in FIELDS {
            let value = text(theirs).and_then(|v| v.trim().parse::<f64>().ok());
            row[ours] = value.map_or(Value::Null, Value::from);
        }
        rows.push(row);
    }
    Ok(rows)
}

/// When a report about a Tuesday (or a Monday before a holiday) came out: on Friday, or on the next working day when a holiday
/// lay between. Where the rule could be read in two ways, the later day is taken.
fn published(report: Day) -> (Day, &'static str) {
    // The government stood still from 22 December 2018 (CFTC release 7864-19: from 1 February 2019 one report each Friday and Tuesday).
    // After the attack on ION in January 2023 the reports came late (the CFTC's special announcements).
    type Date = (i32, i32, i32);
    const LATE: [(Date, Date); 17] = [
        ((2018, 12, 24), (2019, 2, 1)),
        ((2018, 12, 31), (2019, 2, 5)),
        ((2019, 1, 8), (2019, 2, 8)),
        ((2019, 1, 15), (2019, 2, 12)),
        ((2019, 1, 22), (2019, 2, 15)),
        ((2019, 1, 29), (2019, 2, 19)),
        ((2019, 2, 5), (2019, 2, 22)),
        ((2019, 2, 12), (2019, 2, 26)),
        ((2019, 2, 19), (2019, 3, 1)),
        ((2019, 2, 26), (2019, 3, 5)),
        ((2023, 1, 31), (2023, 2, 24)),
        ((2023, 2, 7), (2023, 3, 3)),
        ((2023, 2, 14), (2023, 3, 8)),
        ((2023, 2, 21), (2023, 3, 10)),
        ((2023, 2, 28), (2023, 3, 14)),
        ((2023, 3, 7), (2023, 3, 16)),
        ((2023, 3, 14), (2023, 3, 21)),
    ];
    let day = |(y, m, d): Date| Day::of(y, m, d);
    if let Some((_, out)) = LATE.iter().find(|(of, _)| day(*of) == report) {
        return (day(*out), POSITIONS.1);
    }
    let weekday = Day::of(2020, 1, 6); // a Monday
    let since_monday = report.since(weekday).rem_euclid(7);
    let friday = report.plus((4 - since_monday).rem_euclid(7));
    let holiday_before = (1..=friday.since(report)).any(|i| closed(report.plus(i)));
    let mut out = friday;
    if holiday_before {
        out = friday.plus(3);
        while closed(out) {
            out = out.plus(1);
        }
    }
    (out, POSITIONS.0)
}

/// Days on which the federal government is closed, 2015 to 2024.
fn closed(day: Day) -> bool {
    const ONCE: [Day; 4] = [
        Day::of(2018, 12, 5),
        Day::of(2018, 12, 24),
        Day::of(2019, 12, 24),
        Day::of(2020, 12, 24),
    ];
    let (year, month, date) = day.parts();
    let weekday = day.since(Day::of(2020, 1, 6)).rem_euclid(7); // Monday is 0
    // A holiday on a Saturday is kept on Friday, one on a Sunday on Monday.
    let fixed = |m: i32, d: i32| {
        [year, year + 1].into_iter().any(|y| {
            let on = Day::of(y, m, d);
            let kept = match on.since(Day::of(2020, 1, 6)).rem_euclid(7) {
                5 => on.plus(-1),
                6 => on.plus(1),
                _ => on,
            };
            kept == day
        })
    };
    let nth = |m: i32, w: i32, n: i32| month == m && weekday == w && (date - 1) / 7 + 1 == n;
    ONCE.contains(&day)
        || fixed(1, 1)
        || fixed(7, 4)
        || fixed(11, 11)
        || fixed(12, 25)
        || year >= 2021 && fixed(6, 19)
        || nth(1, 0, 3)
        || nth(2, 0, 3)
        || month == 5 && weekday == 0 && date > 24
        || nth(9, 0, 1)
        || nth(10, 0, 2)
        || nth(11, 3, 4)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_year_of_a_day_in_a_chart() {
        let day = |label, y, m| day_of(label, y, m).map(|d| d.to_string());
        assert_eq!(day("06/01", 2022, 6).as_deref(), Some("2022-06-01"));
        assert_eq!(day("01/12", 2022, 12).as_deref(), Some("2023-01-12"));
        assert_eq!(day("12/31", 2023, 1).as_deref(), Some("2022-12-31"));
        assert_eq!(day("08/20", 2013, 7).as_deref(), Some("2013-08-20"));
        assert_eq!(day("CPI Jul", 2013, 7), None);
    }

    #[test]
    fn forecasts_stop_with_the_release_and_with_the_map() {
        let chart = |month: &str, labels: &[&str], forecast: &[&str], actual: &[&str]| {
            let values = |v: &[&str]| v.iter().map(|v| json!({ "value": v })).collect::<Vec<_>>();
            let mut days: Vec<Value> = labels.iter().map(|l| json!({ "label": l })).collect();
            days.insert(1, json!({ "label": "CPI", "vline": "true" }));
            json!({
                "chart": { "subcaption": month }, "categories": [{ "category": days }],
                "dataset": [
                    { "seriesname": "CPI Inflation", "data": values(forecast) },
                    { "seriesname": "Actual CPI Inflation", "data": values(actual) },
                    { "seriesname": "Something else", "data": [] },
                ],
            })
        };
        let all = json!([
            chart(
                "2022-6",
                &["07/11", "07/12", "07/13"],
                &["0.9", "0", ""],
                &["", "", "1.3"]
            ),
            chart(
                "2023-12",
                &["12/29", "01/02", "01/11"],
                &["0.3", "0.3", ""],
                &["", "", "0.4"]
            ),
        ]);
        let rows = forecasts(&all).unwrap();
        let short: Vec<String> = rows
            .iter()
            .map(|r| format!("{} {} {}", r["day"], r["what"], r["percent"]))
            .collect();
        assert_eq!(
            short,
            [
                r#""2022-07-11" "forecast" 0.9"#,
                r#""2022-07-12" "forecast" 0.0"#,
                r#""2022-07-13" "actual" 1.3"#,
                r#""2023-12-29" "forecast" 0.3"#
            ]
        );
        // Summer in New York, then winter.
        assert_eq!(rows[2]["known"], js::time("2022-07-13T12:30:00Z").unwrap());
        assert_eq!(rows[3]["known"], js::time("2023-12-29T16:00:00Z").unwrap());
        assert!(forecasts(&json!([chart("2022-6", &["07/12", "07/11"], &["1", "1"], &["", ""])])).is_err());
        assert!(forecasts(&json!([chart("2022-6", &["07/11", "07/12"], &["1"], &["", ""])])).is_err());
    }

    #[test]
    fn a_change_is_measured_with_the_figures_of_its_day() {
        let row = |date: &str, from: &str, to: &str, value: &str| json!({ "date": date, "realtime_start": from, "realtime_end": to, "value": value });
        let all = [
            row("2022-04-01", "2013-01-01", "2022-06-09", "100"),
            row("2022-04-01", "2022-06-10", "2023-12-31", "101"),
            row("2022-05-01", "2022-06-10", "2022-07-12", "102.01"),
            row("2022-05-01", "2022-07-13", "2023-12-31", "110"),
            row("2022-07-01", "2022-08-10", "2023-12-31", "120"), // the month before is missing
        ];
        let rows = first_changes("cpi", &all).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(
            (&rows[0]["month"], &rows[0]["day"]),
            (&json!("2022-05"), &json!("2022-06-10"))
        );
        assert!((rows[0]["percent"].as_f64().unwrap() - 1.0).abs() < 1e-9);
    }

    /// Dates from the CFTC's own announcements, and its rule of the following Monday.
    #[test]
    fn positions_come_out_on_friday_or_later() {
        let out = |y, m, d| published(Day::of(y, m, d)).0.to_string();
        assert_eq!(out(2022, 3, 8), "2022-03-11");
        assert_eq!(out(2020, 12, 21), "2020-12-28");
        assert_eq!(out(2021, 6, 15), "2021-06-21");
        assert_eq!(out(2021, 11, 23), "2021-11-29"); // Thanksgiving
        assert_eq!(out(2022, 5, 31), "2022-06-03"); // the holiday was the day before
        assert_eq!(out(2018, 12, 18), "2018-12-21");
        assert_eq!(out(2023, 2, 7), "2023-03-03");
        assert_eq!(out(2023, 3, 21), "2023-03-24");
        assert_eq!(out(2021, 12, 28), "2022-01-03"); // New Year's Day was kept on Friday
        for day in [
            (2021, 1, 18),
            (2021, 7, 5),
            (2022, 6, 20),
            (2023, 11, 23),
            (2023, 5, 29),
            (2021, 12, 31),
        ] {
            assert!(closed(Day::of(day.0, day.1, day.2)), "{day:?}");
        }
        assert!(!closed(Day::of(2020, 6, 19)) && !closed(Day::of(2023, 5, 22)));
    }

    #[test]
    fn a_missing_position_is_not_zero() {
        let report = json!([
            { "report_date_as_yyyy_mm_dd": "2022-03-08T00:00:00.000", "cftc_contract_market_code": "133741",
              "contract_market_name": "BITCOIN", "open_interest_all": "13089" },
            { "report_date_as_yyyy_mm_dd": "2023-12-26T00:00:00.000", "cftc_contract_market_code": "133741" },
        ]);
        let rows = positions(&report).unwrap();
        assert_eq!(rows.len(), 2);
        assert_eq!(
            (&rows[0]["openInterest"], &rows[0]["fundLong"]),
            (&json!(13089.0), &Value::Null)
        );
        assert_eq!(rows[0]["known"], js::time("2022-03-11T20:30:00Z").unwrap());
    }
}
