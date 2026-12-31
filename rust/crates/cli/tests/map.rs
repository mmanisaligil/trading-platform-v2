//! From a made-up server through the files on the disk to the readers: what `fetch` writes is what `store` reads.

use std::{collections::HashMap, fs, path::PathBuf, sync::Mutex, time::Duration};

use fetch::{Fetch, Folder, Outside, Table, Turns};
use lab_core::{
    day::{DAY, Day},
    sealed::Market,
};
use net::{Answer, Source, Trouble};
use serde_json::json;
use store::{
    Data, Map,
    map::{MapTable, Row},
};

const LIST: &str = "https://s3-ap-northeast-1.amazonaws.com/data.binance.vision";
const ARCHIVE: &str = "https://data.binance.vision/data/";

/// Files by address. Everything else is a 404.
#[derive(Default)]
struct Server {
    files: HashMap<String, Vec<u8>>,
    asked: Mutex<Vec<String>>,
    turns: Mutex<Turns>,
}

impl Server {
    fn put(&mut self, name: &str, text: &str) {
        self.files.insert(format!("{ARCHIVE}{name}"), zip(text.as_bytes()));
    }

    fn asked(&self) -> Vec<String> {
        self.asked.lock().unwrap().drain(..).collect()
    }

    /// The archive's list: two names an answer, so that it has to be asked again.
    fn list(&self, query: &[(&str, &str)]) -> Vec<u8> {
        let value = |name: &str| query.iter().find(|q| q.0 == name).unwrap().1;
        let key = |file: &String| file.strip_prefix("https://data.binance.vision/").map(str::to_owned);
        let mut names: Vec<String> = self.files.keys().filter_map(key).collect();
        names.retain(|n| n.starts_with(value("prefix")) && &n[..] > value("marker"));
        names.sort();
        let more = names.len() > 2;
        names.truncate(2);
        let keys: String = names
            .iter()
            .map(|n| format!("<Contents><Key>{n}</Key></Contents>"))
            .collect();
        format!("<IsTruncated>{more}</IsTruncated>{keys}").into_bytes()
    }
}

impl Outside for Server {
    async fn get(&self, source: Source<'_>, query: &[(&str, &str)]) -> Result<Answer, Trouble> {
        let address = source.address();
        let body = if address == LIST {
            Some(self.list(query))
        } else {
            self.files.get(&address).cloned()
        };
        if address != LIST {
            self.asked.lock().unwrap().push(address);
        }
        Ok(Answer {
            status: if body.is_some() { 200 } else { 404 },
            body: body.unwrap_or_default(),
            wait: None,
        })
    }

    async fn rest(&self, _: Duration) {}

    fn now(&self) -> i64 {
        0
    }

    fn turns(&self) -> &Mutex<Turns> {
        &self.turns
    }
}

/// A zip with one stored file.
fn zip(text: &[u8]) -> Vec<u8> {
    let crc = !text.iter().fold(!0u32, |crc, &b| {
        (0..8).fold(crc ^ u32::from(b), |c, _| {
            if c & 1 == 1 { c >> 1 ^ 0xedb8_8320 } else { c >> 1 }
        })
    });
    let size = (text.len() as u32).to_le_bytes();
    let sizes = [crc.to_le_bytes(), size, size].concat();
    let mut zip = [
        b"PK\x03\x04\x14\0\0\0\0\0\0\0\0\0",
        &sizes[..],
        &[1, 0, 0, 0, b'a'],
        text,
    ]
    .concat();
    let list = (zip.len() as u32).to_le_bytes();
    zip.extend(
        [
            b"PK\x01\x02\x14\0\x14\0\0\0\0\0\0\0\0\0",
            &sizes[..],
            &[1, 0],
            &[0; 16],
            b"a",
        ]
        .concat(),
    );
    zip.extend([b"PK\x05\x06\0\0\0\0\x01\0\x01\0\x2f\0\0\0", &list[..], &[0, 0]].concat());
    zip
}

struct Made(PathBuf);

impl Made {
    fn new(name: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("map download {} {name}", std::process::id()));
        fs::create_dir_all(dir.join("equity")).unwrap();
        fs::write(dir.join("equity/calendar.json"), "{}").unwrap();
        Self(dir)
    }

    fn folder(&self, name: &str) -> Folder {
        Folder::open(&self.0.join("map").join(name), false).unwrap()
    }

    fn map(&self) -> Map {
        Data::at(&self.0).unwrap().open_map()
    }

    fn about(&self, name: &str) -> serde_json::Value {
        serde_json::from_slice(&fs::read(self.0.join("map").join(name)).unwrap()).unwrap()
    }
}

impl Drop for Made {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn quiet(_: &str) {}

#[tokio::test]
async fn open_interest_from_the_archive_to_the_reader() {
    let made = Made::new("interest");
    let mut server = Server::default();
    let day = |d: &str, contracts: u32| {
        format!(
            "create_time,symbol\n{d} 00:00:00,A,{contracts},2,3,4,5,6\n{d} 00:05:00,A,{contracts},2,,4,5,6\n{d} 00:05:00,A,{contracts},2,,4,5,6\n"
        )
    };
    for (date, contracts) in [
        ("2019-12-31", 1),
        ("2023-12-28", 2),
        ("2023-12-29", 3),
        ("2023-12-31", 4),
        ("2024-01-01", 5),
        ("2024-01-02", 6),
    ] {
        let name = format!("futures/um/daily/metrics/A/A-metrics-{date}.zip");
        server.put(&name, &day(date, contracts));
        server.files.insert(format!("{ARCHIVE}{name}.CHECKSUM"), Vec::new());
    }
    let folder = made.folder("open-interest");
    let fetch = Fetch {
        outside: &server,
        folder: &folder,
        say: &quiet,
    };
    let names = ["A".to_owned(), "NOTHING".to_owned()];
    fetch.map_table(Table::OpenInterest, &names).await.unwrap();
    // Nothing before or after the years of the map is even asked for.
    let mut asked = server.asked();
    asked.sort();
    assert_eq!(asked.len(), 3, "{asked:?}");
    assert!(asked[0].ends_with("2023-12-28.zip") && asked[2].ends_with("2023-12-31.zip"));
    let map = made.map();
    assert_eq!(map.contracts(MapTable::OpenInterest).unwrap(), ["A"]);
    let a = map.open_interest("A").unwrap().unwrap();
    assert_eq!(a.time(0), Day::of(2023, 12, 28).start());
    assert_eq!(a.missing_days(), [Day::of(2023, 12, 30)]);
    assert_eq!(a.days().iter().map(|d| d.1).collect::<Vec<_>>(), [2, 2, 0, 2]);
    assert_eq!(a.rows()[0].contracts, 2.0);
    assert!(a.rows()[1].top_accounts.is_nan() && a.rows()[1].is_there());
    let about = made.about("open-interest/A.json");
    assert_eq!(
        (&about["missingDays"], &about["dropped"]["twice"]),
        (&json!(["2023-12-30"]), &json!(3))
    );
    assert_eq!(made.about("open-interest/NOTHING.json")["days"], 0);
    // What is there isn't asked for again.
    fetch.map_table(Table::OpenInterest, &names).await.unwrap();
    assert!(server.asked().is_empty());
}

#[tokio::test]
async fn a_day_that_the_monthly_file_lacks_comes_from_the_daily_one() {
    let made = Made::new("minutes");
    let mut server = Server::default();
    let bar = |day: Day, price: u32| format!("{},{price},{price},{price},{price},1,0,2,3,4,5,0\n", day.start());
    let (first, last) = (Day::of(2022, 2, 25), Day::of(2022, 2, 28));
    server.put(
        "futures/um/monthly/klines/A/1m/A-1m-2022-02.zip",
        &format!("open_time,open\n{}{}", bar(first, 1), bar(last, 4)),
    );
    server.put(
        "futures/um/monthly/klines/A/1m/A-1m-2024-01.zip",
        &bar(Day::of(2024, 1, 1), 9),
    );
    server.put(
        "futures/um/daily/klines/A/1m/A-1m-2022-02-26.zip",
        &bar(first.plus(1), 2),
    );
    let folder = made.folder("futures-1m");
    let fetch = Fetch {
        outside: &server,
        folder: &folder,
        say: &quiet,
    };
    fetch.map_table(Table::Minutes, &["A".to_owned()]).await.unwrap();
    let minutes = made.map().minutes("A").unwrap().unwrap();
    let opens: Vec<f32> = (0..4).map(|d| minutes.rows()[d * 1440].open).collect();
    assert_eq!((opens[0], opens[1], opens[3]), (1.0, 2.0, 4.0));
    assert!(opens[2].is_nan());
    assert_eq!(minutes.missing_days(), [first.plus(2)]);
    let about = made.about("futures-1m/A.json");
    assert_eq!(about["daysFromDailyFiles"], json!(["2022-02-26"]));
    assert_eq!(about["missingDays"], json!(["2022-02-27"]));
}

#[tokio::test]
async fn a_broken_file_is_named_and_the_others_are_saved() {
    let made = Made::new("broken");
    let mut server = Server::default();
    let line = "2023-05-01 00:00:10,-1.00,5,6\n2023-05-01 00:00:10,1.00,7,8\n";
    for contract in ["A", "B"] {
        server.put(
            &format!("futures/um/daily/bookDepth/{contract}/{contract}-bookDepth-2023-05-01.zip"),
            line,
        );
    }
    let broken = server.files.iter_mut().find(|f| f.0.contains("/B/")).unwrap().1;
    broken[40] ^= 1;
    let folder = made.folder("depth");
    let fetch = Fetch {
        outside: &server,
        folder: &folder,
        say: &quiet,
    };
    let why = fetch
        .map_table(Table::Depth, &["A".to_owned(), "B".to_owned()])
        .await
        .unwrap_err();
    assert!(why.contains("B:") && !why.contains("A:"), "{why}");
    let depth = made.map().depth("A").unwrap().unwrap();
    let row = depth.rows()[0];
    assert_eq!((row.second, row.coins_below[0], row.coins_above[0]), (10.0, 5.0, 7.0));
    assert_eq!((row.dollars_below[0], row.dollars_above[0]), (6.0, 8.0));
    assert!(row.coins_below[1].is_nan());
    assert!(made.map().depth("B").unwrap().is_none());
}

#[tokio::test]
async fn a_free_day_with_its_book_trades_and_forced_sales() {
    let made = Made::new("free");
    let day = Day::of(2022, 6, 1);
    let mut server = Server::default();
    let at = |ms: i64| day.start() + ms;
    server.put(
        "futures/um/daily/aggTrades/A/A-aggTrades-2022-06-01.zip",
        &format!("1,10,2,1,3,{},false\n2,9,1,4,4,{},true\n", at(500), at(DAY - 1)),
    );
    let tardis = "https://datasets.tardis.dev/v1/binance-futures";
    let mut book = String::from("exchange,symbol,timestamp,local_timestamp");
    for i in 0..5 {
        book += &format!(",asks[{i}].price,asks[{i}].amount,bids[{i}].price,bids[{i}].amount");
    }
    for (ms, size) in [(100, 5), (150, 7), (160, 6)] {
        book += &format!("\nbinance-futures,A,{0}000,{0}000,11,{size},10,1", at(ms));
        book += ",,,,,,,,,,,,,,,,";
    }
    server.files.insert(
        format!("{tardis}/book_snapshot_5/2022/06/01/A.csv.gz"),
        book.into_bytes(),
    );
    let sales = format!(
        "exchange,symbol,timestamp,local_timestamp,id,side,price,amount\nbinance-futures,A,{0}000,{0}000,,sell,9,3\n",
        at(7)
    );
    server.files.insert(
        format!("{tardis}/liquidations/2022/06/01/PERPETUALS.csv.gz"),
        sales.into_bytes(),
    );
    let days = [(day, vec!["A".to_owned(), "B".to_owned()])];
    for part in ["trades-1s", "book", "liquidations"] {
        let folder = made.folder(&format!("first-days/{part}"));
        let fetch = Fetch {
            outside: &server,
            folder: &folder,
            say: &quiet,
        };
        match part {
            "trades-1s" => fetch.map_first_day_trades(&days).await.unwrap(),
            "book" => fetch.map_books(&days).await.unwrap(),
            _ => fetch.map_liquidations().await.unwrap(),
        }
    }
    let map = made.map();
    let trades = map.free_day_trades(day, "A").unwrap().unwrap();
    assert_eq!(trades.rows().len(), 86_400);
    assert_eq!((trades.rows()[0].trades, trades.rows()[0].coins_bought), (3.0, 2.0));
    assert_eq!(
        (trades.rows()[86_399].coins, trades.rows()[86_399].coins_bought),
        (1.0, 0.0)
    );
    assert!(trades.rows()[1].is_there() && trades.rows()[1].close.is_nan());
    assert_eq!(map.books(day).unwrap(), ["A"]);
    let rows = map.book(day, "A").unwrap().unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!((rows[0].t, rows[0].known), (at(100), at(200)));
    assert_eq!((rows[0].asks[0], rows[0].changes), ((11.0, 6.0), 3.0));
    assert_eq!((rows[0].best.asks_added, rows[0].best.asks_taken), (2.0, 1.0));
    assert_eq!((rows[0].five.asks_added, rows[0].five.asks_taken), (2.0, 1.0));
    let sales = map.liquidations(day).unwrap().unwrap();
    assert_eq!((sales.len(), sales[0].t, sales[0].sold), (1, at(7), true));
}

#[tokio::test]
async fn coinbase_and_the_seconds_of_a_month() {
    let made = Made::new("months");
    let mut server = Server::default();
    let first = Day::of(2023, 12, 1);
    let late = json!([
        [(first.plus(31).start()) / 1000, 1, 1, 1, 1, 1],
        [first.start() / 1000, 1, 4, 2, 3, 5]
    ]);
    server.files.insert(
        "https://api.exchange.coinbase.com/products/BTC-USD/candles".into(),
        late.to_string().into_bytes(),
    );
    server.put(
        "spot/monthly/klines/A/1s/A-1s-2023-12.zip",
        &format!("{},1,1,1,1,1,0,2,3,4,5,0\n", first.start() + 1000),
    );
    let folder = made.folder("coinbase-1m");
    let fetch = Fetch {
        outside: &server,
        folder: &folder,
        say: &quiet,
    };
    fetch.map_coinbase(&["BTC-USD".to_owned()]).await.unwrap();
    let folder = made.folder("spot-1s");
    let fetch = Fetch {
        outside: &server,
        folder: &folder,
        say: &quiet,
    };
    fetch
        .map_seconds(&["A".to_owned()], true, first.plus(-1))
        .await
        .unwrap();
    let map = made.map();
    let bars = map.coinbase_minutes("BTC-USD", first).unwrap().unwrap();
    let there: Vec<usize> = (0..bars.rows().len()).filter(|&i| bars.rows()[i].is_there()).collect();
    assert_eq!(there, [0]);
    let bar = bars.rows()[0];
    assert_eq!(
        (bar.open, bar.high, bar.low, bar.close, bar.coins),
        (2.0, 4.0, 1.0, 3.0, 5.0)
    );
    let seconds = map.spot_seconds("A", first).unwrap().unwrap();
    assert_eq!((seconds.step(), seconds.rows().len()), (1000, 86_400));
    assert!(!seconds.rows()[0].is_there() && seconds.rows()[1].close == 1.0);
    assert_eq!(made.about("spot-1s/A/2023-11.json")["rows"], 0);
    assert!(map.positions(Market::Crypto).is_err()); // no file is an error where there is only one
}
