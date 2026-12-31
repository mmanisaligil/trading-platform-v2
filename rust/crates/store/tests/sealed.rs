//! Sealed data can't be reached: made-up files with rows on both sides of each date, for every reader there is. Of the
//! real data only what the readers give is looked at.

use std::{
    fs,
    path::{Path, PathBuf},
};

use lab_core::{
    day::{DAY, Day, HOUR},
    sealed::Market,
};
use serde_json::json;
use store::{Data, Figures};

const STOCKS: i64 = Market::Stocks.sealed_from();
const CRYPTO: i64 = Market::Crypto.sealed_from();

/// A market data folder of our own.
struct Made(PathBuf);

impl Made {
    fn new(name: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("sealed {} {name}", std::process::id()));
        let made = Self(dir);
        made.write("equity/calendar.json", json!({ "rows": [] }).to_string());
        made
    }

    fn write(&self, file: &str, content: impl AsRef<[u8]>) {
        let path = self.0.join(file);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, content).unwrap();
    }

    fn table<const N: usize>(&self, file: &str, times: &[i64]) {
        let row = |&t: &i64| {
            let mut row = [1.5; N];
            row[0] = t as f64;
            row
        };
        self.write(
            file,
            times
                .iter()
                .flat_map(row)
                .flat_map(f64::to_le_bytes)
                .collect::<Vec<u8>>(),
        );
    }

    fn data(&self) -> Data {
        Data::at(&self.0).unwrap()
    }
}

impl Drop for Made {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

// ── stocks: 1 January 2025 ──

#[test]
fn stock_prices_and_volumes() {
    let made = Made::new("prices");
    let times = [STOCKS - DAY, STOCKS - 1, STOCKS, STOCKS + 1, STOCKS + 500 * DAY];
    made.table::<6>("equity/daily/A.bin", &times);
    made.table::<6>("equity/rth/A-B.bin", &times);
    made.table::<6>("map/iex/A-B.bin", &times);
    made.table::<2>("equity/dollars/A.bin", &times);
    let stocks = made.data().open_stocks();
    let times = |bars: Vec<store::Bar>| bars.iter().map(|b| b.t).collect::<Vec<_>>();
    assert_eq!(times(stocks.daily("A").unwrap().unwrap()), [STOCKS - DAY, STOCKS - 1]);
    assert_eq!(
        times(stocks.five_minutes("A.B").unwrap().unwrap()),
        [STOCKS - DAY, STOCKS - 1]
    );
    let iex = |ticker| made.data().iex_five_minutes(ticker);
    assert_eq!(times(iex("A.B").unwrap().unwrap()), [STOCKS - DAY, STOCKS - 1]);
    assert!(iex("C").unwrap().is_none() && iex("../iex/A-B").is_err());
    assert_eq!(
        stocks.dollars("A").unwrap().unwrap(),
        [(STOCKS - DAY, 1.5), (STOCKS - 1, 1.5)]
    );
    assert_eq!(stocks.tickers().unwrap(), ["A"]);
    assert!(stocks.daily("B").unwrap().is_none());
}

#[test]
fn trading_days() {
    let made = Made::new("days");
    let day = |date: &str| json!({ "date": date, "open": "09:30", "close": "16:00" });
    made.write(
        "equity/calendar.json",
        json!({ "rows": [day("2024-12-31"), day("2025-01-01"), day("2026-05-05")] }).to_string(),
    );
    let days = made.data().open_stocks().calendar().unwrap();
    assert_eq!(days.iter().map(|d| &d.date[..]).collect::<Vec<_>>(), ["2024-12-31"]);
}

// ── macro data: the date of the market that asks, and for US stock prices always the stock date ──

fn dates(figures: &Figures, id: &str) -> Vec<String> {
    figures.series(id).unwrap().iter().map(|f| f.day.to_string()).collect()
}

#[test]
fn rates_and_indexes() {
    let made = Made::new("rates");
    let days = ["2024-12-31", "2025-01-01", "2026-09-03", "2026-09-04", "2026-12-28"];
    let plain = json!(days.map(|d| json!([d, 4.5]))).to_string();
    let published = json!(days.map(|d| json!([d, 4.5, d]))).to_string();
    for id in ["DGS10", "NASDAQCOM", "VIXCLS"] {
        made.write(&format!("macro/{id}.json"), &plain);
        made.write(&format!("macro/first-{id}.json"), &published);
    }
    made.write("macro/release-cpi.json", json!(days).to_string());
    made.write("cboe/spx.json", &plain);

    let (stocks, crypto) = (made.data().open_stocks().figures(), made.data().open_crypto().figures());
    for id in ["DGS10", "first-DGS10"] {
        assert_eq!(dates(&stocks, id), days[..1], "{id}");
        assert_eq!(dates(&crypto, id), days[..3], "{id}");
    }
    for id in ["NASDAQCOM", "VIXCLS", "first-NASDAQCOM", "first-VIXCLS"] {
        assert_eq!(dates(&stocks, id), days[..1], "{id}");
        assert_eq!(
            dates(&crypto, id),
            days[..1],
            "{id}: a crypto theory must not see sealed US stock prices"
        );
    }
    for figures in [&stocks, &crypto] {
        assert_eq!(figures.sp500().unwrap().len(), 1);
    }
    assert_eq!(stocks.release_days("cpi").unwrap().len(), 1);
    assert_eq!(crypto.release_days("cpi").unwrap().len(), 3);
}

/// A December figure that came out in January is sealed as well.
#[test]
fn a_figure_published_after_the_sealed_date() {
    let made = Made::new("published");
    let row = |published: &str| json!(["2024-12-27", 120.5, published]);
    made.write(
        "macro/first-DTWEXBGS.json",
        json!([row("2024-12-31"), row("2025-01-01"), row("2025-01-06")]).to_string(),
    );
    let kept = made.data().open_stocks().figures().series("first-DTWEXBGS").unwrap();
    assert_eq!(
        kept.iter().map(|f| f.published).collect::<Vec<_>>(),
        [Some(Day::of(2024, 12, 31))]
    );
    assert_eq!(
        made.data()
            .open_crypto()
            .figures()
            .series("first-DTWEXBGS")
            .unwrap()
            .len(),
        3
    );
}

// ── crypto: 4 September 2026 ──

/// The bar that closes at the sealed moment is known by then, and the next one isn't.
#[test]
fn coins() {
    let made = Made::new("coins");
    made.table::<8>(
        "vision/1h/XUSDT.bin",
        &[CRYPTO - 2 * HOUR, CRYPTO - HOUR, CRYPTO, CRYPTO + HOUR],
    );
    made.table::<3>("vision/funding/XUSDT.bin", &[CRYPTO - 1, CRYPTO, CRYPTO + 8 * HOUR]);
    let crypto = made.data().open_crypto();
    assert_eq!(crypto.contracts().unwrap(), ["XUSDT"]);
    let hours: Vec<i64> = crypto.hours("XUSDT").unwrap().iter().map(|r| r[0] as i64).collect();
    assert_eq!(hours, [CRYPTO - 2 * HOUR, CRYPTO - HOUR]);
    assert_eq!(crypto.funding("XUSDT").unwrap().len(), 1);
    assert!(crypto.hours("YUSDT").is_err());
}

// ── other ways to write a name ──

/// Every one of these would have opened a file under a later sealed date, or a file of another kind.
#[test]
fn a_name_leads_only_to_its_own_file() {
    let made = Made::new("names");
    made.write("macro/NASDAQCOM.json", json!([["2025-06-02", 4.5]]).to_string());
    made.write("macro/release-cpi.json", json!(["2025-06-02"]).to_string());
    made.table::<6>("equity/rth/SPY.bin", &[STOCKS + DAY, STOCKS + 2 * DAY]);
    made.table::<6>("vision/1h/X.bin", &[STOCKS]);
    let crypto = made.data().open_crypto();
    for name in [
        "./NASDAQCOM",
        "nasdaqcom",
        "../macro/NASDAQCOM",
        "NASDAQCOM ",
        "release-cpi",
    ] {
        assert!(
            crypto.figures().series(name).unwrap_err().contains("no series"),
            "{name}"
        );
    }
    assert!(crypto.figures().release_days("x/../release-cpi").is_err());
    for name in ["../../equity/rth/SPY", "..\\..\\equity\\rth\\SPY", "C:SPY", "/SPY", ""] {
        assert!(crypto.funding(name).unwrap_err().contains("not a ticker"), "{name}");
        assert!(crypto.hours(name).unwrap_err().contains("not a ticker"), "{name}");
        let stocks = made.data().open_stocks();
        for bars in [stocks.daily(name), stocks.five_minutes(name)] {
            assert!(bars.unwrap_err().contains("not a ticker"), "{name}");
        }
        assert!(stocks.dollars(name).unwrap_err().contains("not a ticker"), "{name}");
    }
}

// ── the real data, as the readers give it ──

fn real() -> Data {
    Data::find(Path::new(env!("CARGO_MANIFEST_DIR"))).unwrap()
}

/// How far the readers get in the files that reach beyond the sealed date.
#[test]
fn the_real_files_end_before_the_sealed_dates() {
    let (stocks, crypto) = (real().open_stocks(), real().open_crypto());
    let (figures, coin_figures) = (stocks.figures(), crypto.figures());
    let last = |figures: &Figures, id: &str| figures.series(id).unwrap().last().unwrap().day;
    for id in ["DGS10", "DGS2", "DTB3", "NASDAQCOM", "VIXCLS"] {
        assert_eq!(last(&figures, id), Day::of(2024, 12, 31), "{id}");
    }
    assert_eq!(last(&coin_figures, "DGS10"), Day::of(2026, 9, 3));
    for id in ["NASDAQCOM", "VIXCLS"] {
        assert_eq!(
            last(&coin_figures, id),
            Day::of(2024, 12, 31),
            "{id}, asked by a crypto theory"
        );
    }
    assert_eq!(figures.sp500().unwrap().last().unwrap().day, Day::of(2024, 12, 31));
    assert_eq!(stocks.calendar().unwrap().last().unwrap().date, "2024-12-31");
    let spy = stocks.five_minutes("SPY").unwrap().unwrap();
    assert!((STOCKS - DAY..STOCKS).contains(&spy.last().unwrap().t));
    for contract in crypto.contracts().unwrap() {
        assert!(
            crypto.hours(&contract).unwrap().iter().all(|r| (r[0] as i64) < CRYPTO),
            "{contract}"
        );
        assert!(
            crypto
                .funding(&contract)
                .unwrap()
                .iter()
                .all(|r| (r[0] as i64) < CRYPTO),
            "{contract}"
        );
    }
}

// ── faults in the data are errors ──

#[test]
fn missing_and_broken_files_are_errors() {
    let made = Made::new("broken");
    assert!(Data::at(&made.0.join("nowhere")).is_err());
    let nowhere = std::env::temp_dir().join(format!("nothing {}", std::process::id()));
    assert!(Data::find(&nowhere).is_err());
    let stocks = made.data().open_stocks();
    assert!(stocks.tickers().is_err());
    assert!(stocks.figures().series("DGS10").is_err());
    made.write("equity/daily/A.bin", [0; 47]);
    made.write("equity/daily/B.bin", [0; 56]);
    assert!(stocks.daily("A").unwrap_err().contains("middle of a row"));
    assert!(stocks.daily("B").unwrap_err().contains("middle of a row"));
    made.write("macro/DGS10.json", r#"[["2024-13-01", 4.5]]"#);
    assert!(stocks.figures().series("DGS10").is_err());
}
