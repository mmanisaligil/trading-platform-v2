//! The readers of the map with small made-up files: what is known when, what is missing, and that nothing after its years comes out.

use std::{fs, path::PathBuf};

use lab_core::{
    day::{DAY, Day},
    sealed::Market,
};
use serde_json::json;
use store::{
    Data, Map,
    map::{Hours, MapTable, Row},
};

const MINUTE: i64 = 60_000;
const END: i64 = Day::of(2024, 1, 1).start();

struct Made(PathBuf);

impl Made {
    fn new(name: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("map {} {name}", std::process::id()));
        let made = Self(dir);
        made.write("equity/calendar.json", "{}");
        made
    }

    fn write(&self, file: &str, content: impl AsRef<[u8]>) {
        let path = self.0.join(file);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, content).unwrap();
    }

    /// A grid whose rows are all `row(number of the row)`.
    fn grid<const N: usize>(&self, file: &str, start: i64, step: i64, rows: i64, row: impl Fn(i64) -> [f32; N]) {
        let mut bytes = head(b"MAPGRID1", start, step, N);
        bytes.extend((0..rows).flat_map(row).flat_map(f32::to_le_bytes));
        self.write(&format!("map/{file}.bin"), bytes);
    }

    fn map(&self) -> Map {
        Data::at(&self.0).unwrap().open_map()
    }
}

impl Drop for Made {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn head(kind: &[u8; 8], start: i64, step: i64, columns: usize) -> Vec<u8> {
    let numbers = [start, step, columns as i64].into_iter().flat_map(i64::to_le_bytes);
    kind.iter().copied().chain(numbers).collect()
}

#[test]
fn a_row_of_open_interest_is_known_five_minutes_after_its_stamp() {
    let made = Made::new("interest");
    let start = END - 3 * DAY;
    // Nothing on the second day. The last day belongs to 2024.
    made.grid(
        "open-interest/A.bin".trim_end_matches(".bin"),
        start,
        5 * MINUTE,
        4 * 288,
        |i| {
            let n = if (288..576).contains(&i) { f32::NAN } else { i as f32 };
            [n, 2.0, 3.0, 4.0, 5.0, 6.0]
        },
    );
    let map = made.map();
    assert_eq!(map.contracts(MapTable::OpenInterest).unwrap(), ["A"]);
    assert!(map.open_interest("B").unwrap().is_none());
    assert!(map.open_interest("../A").is_err());
    let a = map.open_interest("A").unwrap().unwrap();
    assert_eq!(a.rows().len(), 3 * 288);
    assert_eq!(a.known(a.rows().len() - 1), END);
    assert_eq!((a.time(1), a.known(1)), (start + 5 * MINUTE, start + 10 * MINUTE));
    let noon = start + DAY / 2;
    assert_eq!(a.newest(noon), Some(143));
    assert_eq!(a.newest(noon - 1), Some(142));
    assert_eq!(a.newest(start + 5 * MINUTE - 1), None);
    assert_eq!(a.newest(END), Some(3 * 288 - 1));
    assert_eq!(a.newest(END + 5 * MINUTE), None);
    assert_eq!(a.missing_days(), [Day::at(start).plus(1)]);
    assert_eq!(a.days().iter().map(|d| d.1).collect::<Vec<_>>(), [287, 0, 288]);
    let row = a.rows()[7];
    assert_eq!((row.contracts, row.dollars, row.taker), (7.0, 2.0, 6.0));
    assert!(row.is_there() && !a.rows()[300].is_there());
    // Zero open interest is a hole in the archive, not a contract without positions.
    assert!(!a.rows()[0].is_there() && a.rows()[0].contracts.is_nan());
}

/// 2022-03-10 from 18:10 to 21:00 is on the list of faults for every contract that traded then.
#[test]
fn open_interest_after_an_outage_is_missing_and_its_ratios_stay() {
    let made = Made::new("faults");
    let start = Day::of(2022, 3, 10).start();
    for contract in ["BTCUSDT", "MADEUPUSDT"] {
        made.grid(&format!("open-interest/{contract}"), start, 5 * MINUTE, 288, |i| {
            [100.0 + i as f32, 2.0, 3.0, 4.0, 5.0, 6.0]
        });
    }
    let map = made.map();
    let missing = |contract: &str| -> Vec<usize> {
        let all = map.open_interest(contract).unwrap().unwrap();
        assert!(all.rows().iter().all(|r| r.all_accounts == 5.0 && r.taker == 6.0));
        let gone = |i: &usize| !all.rows()[*i].is_there() && all.rows()[*i].dollars.is_nan();
        (0..288).filter(gone).collect()
    };
    // 18:10 is row 218, 21:00 is row 252.
    assert_eq!(missing("BTCUSDT"), (218..=252).collect::<Vec<_>>());
    assert!(missing("MADEUPUSDT").is_empty());
    let raw = map.open_interest_as_delivered("BTCUSDT").unwrap().unwrap();
    assert_eq!(raw.rows()[218].contracts, 318.0);
}

#[test]
fn depth_is_turned_so_that_the_nearest_comes_first() {
    let made = Made::new("depth");
    let start = Day::of(2023, 5, 1).start();
    made.grid::<21>("depth/A", start, MINUTE, 1440, |_| std::array::from_fn(|i| i as f32));
    let depth = made.map().depth("A").unwrap().unwrap();
    let row = depth.rows()[0];
    assert_eq!(row.second, 0.0);
    // Columns 1 to 10 are -5%, -4%, … -1%, 1%, … 5%.
    assert_eq!(row.coins_below, [5.0, 4.0, 3.0, 2.0, 1.0]);
    assert_eq!(row.coins_above, [6.0, 7.0, 8.0, 9.0, 10.0]);
    assert_eq!(row.dollars_below, [15.0, 14.0, 13.0, 12.0, 11.0]);
    assert_eq!(row.dollars_above, [16.0, 17.0, 18.0, 19.0, 20.0]);
    assert_eq!(depth.known(0), start + MINUTE);
}

#[test]
fn prices_by_the_minute_and_by_the_second() {
    let made = Made::new("prices");
    let first = Day::of(2023, 12, 1);
    let quiet = |i: i64| -> [f32; 9] {
        let price = if i == 1 { f32::NAN } else { 10.0 };
        [price, price, price, price, 1.0, (i != 1) as u8 as f32, 2.0, 3.0, 4.0]
    };
    made.grid("spot-1s/A/2023-12", first.start(), 1000, 31 * 86_400, quiet);
    made.grid("futures-1m/A", first.start(), MINUTE, 40 * 1440, quiet);
    made.grid::<4>("premium-1m/A", first.start(), MINUTE, 1440, |_| [1.0, 2.0, 3.0, 4.0]);
    made.grid::<5>("coinbase-1m/BTC-USD/2023-12", first.start(), MINUTE, 31 * 1440, |_| {
        [1.0; 5]
    });
    let map = made.map();
    let seconds = map.spot_seconds("A", first.plus(20)).unwrap().unwrap();
    assert_eq!(seconds.known(0), first.start() + 1000);
    assert_eq!(seconds.known(seconds.rows().len() - 1), END);
    let nothing_traded = seconds.rows()[1];
    assert!(nothing_traded.is_there() && nothing_traded.close.is_nan() && nothing_traded.trades == 0.0);
    assert!(map.spot_seconds("A", Day::of(2023, 11, 1)).unwrap().is_none());
    assert!(map.futures_seconds("A", first).unwrap().is_none());
    // Rows of 2024 stay away, although the file has them.
    let minutes = map.minutes("A").unwrap().unwrap();
    assert_eq!(minutes.rows().len(), 31 * 1440);
    assert_eq!(map.premium("A").unwrap().unwrap().rows()[0].close, 4.0);
    assert_eq!(
        map.coinbase_minutes("BTC-USD", first).unwrap().unwrap().rows().len(),
        31 * 1440
    );
    assert!(map.coinbase_minutes("../BTC-USD", first).is_err());
}

#[test]
fn a_file_of_another_shape_is_refused() {
    let made = Made::new("shape");
    let start = Day::of(2023, 5, 1).start();
    made.grid::<4>("open-interest/COLUMNS", start, 5 * MINUTE, 288, |_| [1.0; 4]);
    made.grid::<6>("open-interest/STEP", start, MINUTE, 288, |_| [1.0; 6]);
    made.grid::<6>("open-interest/START", start + 1, 5 * MINUTE, 288, |_| [1.0; 6]);
    let mut half = head(b"MAPGRID1", start, 5 * MINUTE, 6);
    half.extend([0; 10]);
    made.write("map/open-interest/HALF.bin", half);
    made.write("map/open-interest/OTHER.bin", head(b"MAPROWS1", start, 5 * MINUTE, 6));
    made.write("map/open-interest/SHORT.bin", b"MAPGRID1");
    for name in ["COLUMNS", "STEP", "START", "HALF", "OTHER", "SHORT"] {
        assert!(made.map().open_interest(name).is_err(), "{name}");
    }
}

#[test]
fn the_book_and_the_forced_sales_of_a_free_day() {
    let made = Made::new("book");
    let day = Day::of(2022, 6, 1);
    let mut bytes = head(b"MAPROWS1", day.start(), 100, 30);
    for (slot, late) in [(3u32, -20.0f32), (9, 250.5)] {
        bytes.extend(slot.to_le_bytes());
        let mut row: [f32; 30] = std::array::from_fn(|i| i as f32);
        row[29] = late;
        bytes.extend(row.into_iter().flat_map(f32::to_le_bytes));
    }
    made.write(&format!("map/first-days/book/{day}/A.bin"), bytes);
    let table = "contract,time_us,arrived_us,side,price,coins\nA,1654041603328000,1654041609749943,sell,2.9,3\nB,5000,4000,buy,1,2\n";
    made.write(&format!("map/first-days/liquidations/{day}.csv"), table);
    let map = made.map();
    assert_eq!(map.books(day).unwrap(), ["A"]);
    let book = map.book(day, "A").unwrap().unwrap();
    assert_eq!((book[0].t, book[0].known), (day.start() + 300, day.start() + 400));
    assert_eq!((book[1].t, book[1].known), (day.start() + 900, day.start() + 1251));
    assert_eq!((book[0].asks[1], book[0].bids[0]), ((1.0, 6.0), (10.0, 15.0)));
    assert_eq!(
        (book[0].best.bids_added, book[0].five.asks_taken, book[0].changes),
        (20.0, 27.0, 28.0)
    );
    let sales = map.liquidations(day).unwrap().unwrap();
    assert_eq!(
        (sales[0].t, sales[0].known, sales[0].sold),
        (1_654_041_603_328, 1_654_041_609_750, true)
    );
    assert_eq!((sales[1].known, sales[1].sold, sales[1].coins), (6, false, 2.0));
    assert!(map.liquidations(day.plus(30)).unwrap().is_none());
    made.write(&format!("map/first-days/liquidations/{day}.csv"), "x\nA,1,2,sell,\n");
    assert!(map.liquidations(day).is_err());
    let days = map.free_days();
    assert_eq!(
        (days.len(), days[1], days[47]),
        (48, Day::of(2020, 2, 1), Day::of(2023, 12, 1))
    );
}

#[test]
fn figures_come_out_when_they_were_published_and_stop_with_the_years() {
    let made = Made::new("figures");
    let known = |y, m, d| Day::of(y, m, d).start() + DAY / 2;
    let forecast = |what: &str, known: i64| json!({ "month": "2021-12", "kind": "cpi", "what": what, "day": "2022-01-11", "known": known, "percent": 0.4 });
    made.write(
        "map/macro/inflation-forecasts.json",
        json!([
            forecast("forecast", known(2022, 1, 11)),
            forecast("forecast", known(2021, 12, 30)),
            forecast("actual", known(2022, 1, 12)),
            forecast("forecast", known(2024, 1, 5)),
        ])
        .to_string(),
    );
    let map = made.map();
    let all = map.inflation_forecasts(Market::Crypto).unwrap();
    assert_eq!(
        all.iter().map(|i| i.known).collect::<Vec<_>>(),
        [known(2021, 12, 30), known(2022, 1, 11)]
    );
    assert_eq!(all[0].month, Day::of(2021, 12, 1));
    assert_eq!(map.inflation_forecasts(Market::Stocks).unwrap().len(), 1);
    assert_eq!(map.inflation_actuals(Market::Crypto).unwrap().len(), 1);

    made.write(
        "map/macro/positions.json",
        json!([
            { "contract": "133741", "day": "2021-12-28", "known": known(2022, 1, 3), "openInterest": 5.0, "fundLong": 1.0, "fundShort": 2.0 },
            { "contract": "133741", "day": "2023-12-29", "known": known(2024, 1, 5), "openInterest": 5.0 },
        ])
        .to_string(),
    );
    let positions = map.positions(Market::Crypto).unwrap();
    assert_eq!(positions.len(), 1);
    assert_eq!((positions[0].funds, positions[0].dealers), (Some((1.0, 2.0)), None));
    assert!(map.positions(Market::Stocks).unwrap().is_empty());
}

#[test]
fn a_fund_with_its_hours() {
    let made = Made::new("fund");
    let bar = |t: i64, hours: f64| [t as f64, 1.0, 2.0, 0.5, 1.5, 100.0, 7.0, hours];
    let rows = [bar(END - 2 * MINUTE, 0.0), bar(END - MINUTE, 1.0), bar(END, 1.0)];
    let bytes: Vec<u8> = rows.as_flattened().iter().flat_map(|x| x.to_le_bytes()).collect();
    made.write("map/sip-1m/QQQ.bin", bytes);
    let bars = made.map().fund("QQQ").unwrap().unwrap();
    assert_eq!(bars.len(), 2);
    assert_eq!(
        (bars[0].hours, bars[1].hours, bars[1].known),
        (Hours::Before, Hours::Regular, END)
    );
    assert!(made.map().fund("UUP").unwrap().is_none());
}
