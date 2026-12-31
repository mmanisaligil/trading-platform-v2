//! The readers for the stock studies of the map: sealed days stay shut, and a broken file is an error.

use std::{fs, path::PathBuf};

use lab_core::{day::Day, sealed::Market};
use store::Data;

const SEAL: i64 = Market::Stocks.sealed_from();

struct Made(PathBuf);

impl Made {
    fn new(name: &str) -> Self {
        let made = Self(std::env::temp_dir().join(format!("stock studies {} {name}", std::process::id())));
        made.write("equity/calendar.json", r#"{"rows":[]}"#);
        made
    }

    fn write(&self, file: &str, content: impl AsRef<[u8]>) {
        let path = self.0.join(file);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, content).unwrap();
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

fn morning(bars: usize) -> String {
    let bars = vec!["null"; bars - 1].join(",");
    format!(r#"{{"syms":["A"],"bars":[[[1,2,3],{bars}]]}}"#)
}

#[test]
fn sealed_days_stay_shut() {
    let made = Made::new("sealed");
    for day in ["2024-12-31", "2025-01-02"] {
        made.write(&format!("equity/morning/{day}.json"), morning(14));
    }
    let rows: Vec<u8> = ([SEAL - 1, SEAL].iter())
        .flat_map(|&t| [t as f64, 1.0, 1.0, 1.0, 1.0, 1.0])
        .flat_map(f64::to_le_bytes)
        .collect();
    made.write("equity/ext/SPY.bin", rows);
    made.write("sec/results.json", format!(r#"{{"7":[{},{SEAL}]}}"#, SEAL - 1));
    made.write(
        "sec/names.json",
        r#"{"7":[["2024-12-31",["A","B"],2],["2025-01-01",["C"],1]]}"#,
    );
    let data = made.data();
    let day = |text: &str| text.parse::<Day>().unwrap();
    let last = data.morning(day("2024-12-31")).unwrap().unwrap();
    assert_eq!((last.bars[0][0], last.bars[0][13]), (Some([1.0, 2.0, 3.0]), None));
    assert!(data.morning(day("2025-01-02")).unwrap().is_none());
    assert_eq!(data.all_hours("SPY").unwrap().unwrap().len(), 1);
    assert_eq!(data.results().unwrap()[&7], [SEAL - 1]);
    let forms = &data.tickers_on_forms().unwrap()[&7];
    assert_eq!(forms.len(), 1);
    assert_eq!((forms[0].tickers.len(), forms[0].count), (2, 2));
}

#[test]
fn missing_days_are_none_and_broken_files_are_errors() {
    let made = Made::new("broken");
    let day = Day::of(2020, 1, 2);
    assert!(made.data().morning(day).unwrap().is_none());
    assert!(made.data().all_hours("QQQ").unwrap().is_none());
    assert!(made.data().results().is_err());
    made.write("equity/morning/2020-01-02.json", morning(13));
    assert!(made.data().morning(day).unwrap_err().contains("14 bars"));
    made.write("sec/results.json", r#"{"seven":[1]}"#);
    assert!(made.data().results().unwrap_err().contains("seven"));
}
