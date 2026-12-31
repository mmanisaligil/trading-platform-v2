//! The same answers as the JavaScript downloaders got: Rust asks for the same things and writes the same files.
//! `rust/oracle/fetch.mjs` made `downloads.json`; the made-up servers are in `servers.mjs`.

#[path = "../../../oracle/saved.rs"]
mod saved;

use std::{
    collections::{BTreeMap, BTreeSet, HashMap},
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::{
        LazyLock, Mutex,
        atomic::{AtomicU32, Ordering},
    },
    time::Duration,
};

use fetch::{Fetch, Folder, Kind, Outside, Turns};
use flate2::read::DeflateDecoder;
use lab_core::day::Day;
use net::{Answer, Source, Trouble};
use saved::hash;
use serde_json::Value;
use tokio::time::Instant;

static NODE: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("downloads.json")).unwrap());
static ANSWERS: LazyLock<Answers> = LazyLock::new(|| {
    let mut text = String::new();
    let packed = base64(NODE["answers"].as_str().unwrap());
    DeflateDecoder::new(&packed[..]).read_to_string(&mut text).unwrap();
    serde_json::from_str(&text).unwrap()
});

/// Every request with its answers, in order. The last one is given again and again.
type Answers = HashMap<String, Vec<Value>>;
/// Name and "length hash" of every file in a folder.
type Files = BTreeMap<String, String>;

fn base64(text: &str) -> Vec<u8> {
    let value = |c: u8| match c {
        b'A'..=b'Z' => u32::from(c - b'A'),
        b'a'..=b'z' => u32::from(c - b'a') + 26,
        b'0'..=b'9' => u32::from(c - b'0') + 52,
        b'+' => 62,
        _ => 63,
    };
    let mut bytes = Vec::new();
    for four in text.trim_end_matches('=').as_bytes().chunks(4) {
        let all = four.iter().fold(0, |all, &c| all << 6 | value(c)) << (6 * (4 - four.len()));
        bytes.extend(&all.to_be_bytes()[1..four.len()]);
    }
    bytes
}

/// The made-up servers. Waiting takes no time (tokio's clock stands still and jumps).
struct Saved<'a> {
    answers: &'a Answers,
    given: Mutex<HashMap<String, usize>>,
    /// Every request, and when it came.
    asked: Mutex<Vec<(String, Duration)>>,
    turns: Mutex<Turns>,
    start: Instant,
    /// Node's clock stood still.
    clock_moves: bool,
    /// After so many requests nothing ever comes back.
    silent_after: usize,
    answers_after: Duration,
    at_once: AtomicU32,
    most_at_once: AtomicU32,
}

impl<'a> Saved<'a> {
    fn new(answers: &'a Answers) -> Self {
        Self {
            answers,
            given: Mutex::default(),
            asked: Mutex::default(),
            turns: Mutex::default(),
            start: Instant::now(),
            clock_moves: false,
            silent_after: usize::MAX,
            answers_after: Duration::ZERO,
            at_once: AtomicU32::new(0),
            most_at_once: AtomicU32::new(0),
        }
    }

    /// Everything asked for so far, once each.
    fn take_asked(&self) -> BTreeSet<String> {
        self.asked.lock().unwrap().drain(..).map(|(name, _)| name).collect()
    }
}

impl Outside for Saved<'_> {
    async fn get(&self, source: Source<'_>, query: &[(&str, &str)]) -> Result<Answer, Trouble> {
        let mut pairs: Vec<String> = query.iter().map(|(k, v)| format!("{k}={v}")).collect();
        pairs.sort();
        let address = source.address();
        let mut name = address.strip_prefix("https://").unwrap().to_owned();
        if !pairs.is_empty() {
            name = format!("{name}?{}", pairs.join("&"));
        }
        let count = {
            let mut asked = self.asked.lock().unwrap();
            asked.push((name.clone(), self.start.elapsed()));
            asked.len()
        };
        if count > self.silent_after {
            std::future::pending::<()>().await;
        }
        let at_once = self.at_once.fetch_add(1, Ordering::Relaxed) + 1;
        self.most_at_once.fetch_max(at_once, Ordering::Relaxed);
        tokio::time::sleep(self.answers_after).await;
        self.at_once.fetch_sub(1, Ordering::Relaxed);
        let good = |body: Vec<u8>| Answer {
            status: 200,
            body,
            wait: None,
        };
        let Some(answers) = self.answers.get(&name) else {
            if !name.contains("timeframe=1Month") {
                return Ok(Answer {
                    status: 404,
                    ..good(Vec::new())
                });
            }
            return Ok(good(br#"{"bars":{},"next_page_token":null}"#.to_vec()));
        };
        let turn = {
            let mut given = self.given.lock().unwrap();
            let turn = given.entry(name).or_default();
            *turn += 1;
            *turn - 1
        };
        let answer = &answers[turn.min(answers.len() - 1)];
        let status = answer["status"].as_u64().unwrap() as u16;
        if status == 0 {
            return Err(Trouble::NoConnection);
        }
        let body = match answer["zip"].as_str() {
            Some(zip) => base64(zip),
            None => answer["body"].as_str().unwrap().into(),
        };
        Ok(Answer { status, ..good(body) })
    }

    async fn rest(&self, time: Duration) {
        tokio::time::sleep(time).await;
    }

    fn now(&self) -> i64 {
        let moved = if self.clock_moves {
            self.start.elapsed().as_millis() as i64
        } else {
            0
        };
        NODE["now"].as_i64().unwrap() + moved
    }

    fn turns(&self) -> &Mutex<Turns> {
        &self.turns
    }
}

/// A folder of its own, gone at the end.
struct Place(PathBuf);

impl Place {
    fn new() -> Self {
        static NEXT: AtomicU32 = AtomicU32::new(0);
        let name = format!(
            "downloads {} {}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        );
        let dir = std::env::temp_dir().join(name);
        fs::create_dir_all(&dir).unwrap();
        Self(dir)
    }

    fn put(&self, name: &str, content: &[u8]) {
        let file = self.0.join(name);
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::write(file, content).unwrap();
    }

    /// What was in the folder before a step of the JavaScript.
    fn put_before(&self, step: &Value) {
        for (name, content) in step["before"].as_object().unwrap() {
            if !name.starts_with("sec/") {
                self.put(name, &base64(content.as_str().unwrap()));
            }
        }
    }

    /// Everything but the folder in which files are written.
    fn files(&self) -> Files {
        fn walk(dir: &Path, root: &Path, files: &mut Files) {
            for entry in fs::read_dir(dir).unwrap() {
                let path = entry.unwrap().path();
                if path.is_dir() {
                    walk(&path, root, files);
                } else {
                    let name = path.strip_prefix(root).unwrap().to_str().unwrap().replace('\\', "/");
                    let content = fs::read(&path).unwrap();
                    files.insert(name, format!("{} {}", content.len(), hash(&content)));
                }
            }
        }
        let mut files = Files::new();
        walk(&self.0, &self.0, &mut files);
        files.retain(|name, _| !name.starts_with(".part/"));
        files
    }
}

impl Drop for Place {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

/// One step in Rust.
async fn run<O: Outside>(
    step: &str,
    outside: &O,
    place: &Place,
    refresh: bool,
    say: &dyn Fn(&str),
) -> Result<(), String> {
    let folder = Folder::open(&place.0, refresh || step == "holes")?;
    let fetch = Fetch {
        outside,
        folder: &folder,
        say,
    };
    let names = |names: &[&str]| names.iter().map(|n| n.to_string()).collect::<Vec<_>>();
    match step {
        "klines" => fetch.archive(Kind::Klines, "1h", None).await,
        "klines again" => {
            let two = names(&["BTCUSDT", "DODOXUSDT"]);
            fetch.archive(Kind::Klines, "1h", Some(&two)).await
        }
        "spot" => fetch.archive(Kind::Spot, "1h", None).await,
        "premium" => fetch.archive(Kind::Premium, "1h", Some(&names(&["BTCUSDT"]))).await,
        "funding" => fetch.archive(Kind::Funding, "1h", None).await,
        "holes" => fetch.holes(&|c| c != "TSLAUSDT").await,
        "calendar" => fetch.calendar(None, None).await,
        "daily" | "daily with the found tickers" => fetch.daily().await,
        "tickers" => fetch.tickers().await,
        "splits" => fetch.splits().await,
        "funds" => fetch.funds(&names(&["SPY", "TLT"])).await,
        "history" => {
            let two = names(&["NVDA", "SPY"]);
            let (from, to) = (Day::of(2016, 1, 5), Day::of(2026, 12, 30));
            fetch.history(Some(&two), from, to).await
        }
        "macro" => fetch.macro_series().await,
        "long" => fetch.long_histories().await,
        "cboe" => fetch.cboe().await,
        _ => panic!("no step {step}"),
    }
}

/// Everything in which Rust and the JavaScript differ.
fn differences(
    run: &str,
    step: &Value,
    result: Result<(), String>,
    asked: &BTreeSet<String>,
    files: &Files,
) -> Vec<String> {
    let name = format!("{run}, {}", step["step"].as_str().unwrap());
    let mut found = Vec::new();
    let failed: Vec<&str> = step["failed"]
        .as_array()
        .unwrap()
        .iter()
        .map(|f| f.as_str().unwrap())
        .collect();
    match result {
        Ok(()) if failed.is_empty() => {}
        Err(why)
            if !failed.is_empty()
                && failed.iter().all(|f| why.contains(f))
                && why.starts_with(&failed.len().to_string()) => {}
        other => found.push(format!("{name}: {other:?}, in JavaScript {failed:?} failed")),
    }
    let all: Vec<&str> = asked.iter().map(|a| &a[..]).collect();
    if hash(all.join("\n")) != step["asked"] {
        let new: Vec<_> = asked.iter().filter(|a| !ANSWERS.contains_key(*a)).take(3).collect();
        found.push(format!(
            "{name}: {} other requests than {}, such as {new:?}",
            asked.len(),
            step["requests"]
        ));
    }
    let wanted = step["files"].as_object().unwrap();
    for file in wanted.keys().chain(files.keys()).collect::<BTreeSet<_>>() {
        let (node, rust) = (
            wanted.get(file).and_then(Value::as_str),
            files.get(file).map(|f| &f[..]),
        );
        if node != rust {
            found.push(format!("{name}: {file} is {rust:?} instead of {node:?}"));
        }
    }
    found
}

/// All steps of a run, one after another in one folder.
async fn compare(name: &str, answers: &Answers) -> Vec<String> {
    let place = Place::new();
    let mut found = Vec::new();
    for step in NODE["runs"][name].as_array().unwrap() {
        place.put_before(step);
        let outside = Saved::new(answers);
        let result = run(step["step"].as_str().unwrap(), &outside, &place, false, &|_| {}).await;
        found.extend(differences(name, step, result, &outside.take_asked(), &place.files()));
    }
    found
}

#[tokio::test(start_paused = true)]
async fn every_file_is_the_one_javascript_wrote() {
    let runs = NODE["runs"].as_object().unwrap();
    assert_eq!(
        runs.values()
            .map(|steps| steps.as_array().unwrap().len())
            .sum::<usize>(),
        17
    );
    let mut found = Vec::new();
    for name in runs.keys() {
        found.extend(compare(name, &ANSWERS).await);
    }
    assert!(found.is_empty(), "{}", found.join("\n"));
}

/// The answers with one text changed in the first answer that fits.
fn changed(request: &str, from: &str, to: &str) -> Answers {
    let mut answers = ANSWERS.clone();
    let mut names: Vec<_> = answers.keys().filter(|k| k.contains(request)).cloned().collect();
    names.sort();
    for name in names {
        let answer = answers.get_mut(&name).unwrap().last_mut().unwrap();
        let Some(body) = answer["body"].as_str().filter(|b| b.contains(from)) else {
            continue;
        };
        answer["body"] = body.replacen(from, to, 1).into();
        return answers;
    }
    panic!("no answer to {request} contains {from}");
}

#[tokio::test(start_paused = true)]
async fn a_difference_is_noticed() {
    for (run, request, from, to, wanted) in [
        ("macro", "=DGS5", "\"value\":\"", "\"value\":\"1", "DGS5.json"),
        ("macro", "SPX_History", "70.71", "70.72", "spx.json"),
        ("macro", "VX_2013-01-16", "15.25", "15.26", "vix-futures.json"),
        ("stocks", "/calendar", "2024-11-29", "2024-11-28", "calendar.json"),
        (
            "stocks",
            "adjustment=all",
            "\"AAA\":[{\"c\":",
            "\"AAA\":[{\"c\":1",
            "daily/AAA.bin",
        ),
        (
            "stocks",
            "stocks/TLT/bars",
            "\"next_page_token\":\"p150\"",
            "\"next_page_token\":null",
            "other requests",
        ),
        ("stocks", "corporate-actions", "1.5", "2.5", "reverse-splits.json"),
        ("crypto", "symbol=1000PEPEUSDT", ",\"", ",\"1", "1000PEPEUSDT.bin"),
    ] {
        let found = compare(run, &changed(request, from, to)).await;
        assert!(found.iter().any(|f| f.contains(wanted)), "{request}: {found:?}");
    }
    let step = &NODE["runs"]["stocks"][0];
    let files: Files = serde_json::from_value(step["files"].clone()).unwrap();
    let asked = BTreeSet::from(["paper-api.alpaca.markets/v2/calendar?end=2027-12-31&start=2016-01-01".into()]);
    assert_eq!(differences("", step, Ok(()), &asked, &files), Vec::<String>::new());
    let more = files
        .clone()
        .into_iter()
        .chain([("more".into(), String::new())])
        .collect();
    assert_eq!(differences("", step, Ok(()), &asked, &more).len(), 1);
    assert_eq!(differences("", step, Ok(()), &asked, &Files::new()).len(), 1);
    assert_eq!(differences("", step, Ok(()), &BTreeSet::new(), &files).len(), 1);
    assert_eq!(differences("", step, Err("1 failed".into()), &asked, &files).len(), 1);
}

/// Stopped after any number of requests, a download leaves whole files only, and the next run makes the rest.
#[tokio::test(start_paused = true)]
async fn an_interrupted_download_goes_on() {
    let mut stops = 0;
    for (name, steps) in NODE["runs"].as_object().unwrap() {
        let done = Place::new();
        for step in steps.as_array().unwrap() {
            done.put_before(step);
            let before = done.files();
            let what = step["step"].as_str().unwrap();
            let requests = step["requests"].as_u64().unwrap() as usize;
            let wanted: Files = serde_json::from_value(step["files"].clone()).unwrap();
            // Every place in a short download, some places in a long one.
            for stop in (0..requests).step_by(1 + requests / 12) {
                let place = Place::new();
                for file in before.keys() {
                    place.put(file, &fs::read(done.0.join(file)).unwrap());
                }
                // What a power cut would leave: a file that was never moved to its place.
                place.put(".part/vision~1h~BTCUSDT.bin", b"half");
                let mut outside = Saved::new(&ANSWERS);
                outside.silent_after = stop;
                let ten_hours = Duration::from_hours(10);
                let stopped = tokio::time::timeout(ten_hours, run(what, &outside, &place, false, &|_| {})).await;
                assert!(stopped.is_err(), "{name}, {what} didn't stop after {stop} requests");
                for (file, content) in place.files() {
                    // What the ticker search has so far is there to be changed.
                    let whole = wanted.get(&file) == Some(&content) || before.get(&file) == Some(&content);
                    assert!(
                        whole || file == "equity/tickers.part.json",
                        "{name}, {what}, stopped after {stop}: {file}"
                    );
                }
                let _ = run(what, &Saved::new(&ANSWERS), &place, false, &|_| {}).await;
                assert_eq!(place.files(), wanted, "{name}, {what}, stopped after {stop}");
                stops += 1;
            }
            let _ = run(what, &Saved::new(&ANSWERS), &done, false, &|_| {}).await;
        }
    }
    assert!(stops > 100, "{stops}");
}

#[tokio::test(start_paused = true)]
async fn a_file_that_exists_stays_unless_told_otherwise() {
    let place = Place::new();
    place.put_before(&NODE["runs"]["crypto"][0]);
    let steps = [
        "klines", "calendar", "daily", "splits", "funds", "history", "macro", "cboe",
    ];
    for step in steps {
        let _ = run(step, &Saved::new(&ANSWERS), &place, false, &|_| {}).await;
    }
    // Two of the contracts have no file, because their archives are broken. Another file is ours.
    let mine = [0; 64];
    for name in [
        "vision/1h/BADUSDT.bin",
        "vision/1h/GONEUSDT.bin",
        "vision/1h/BTCUSDT.bin",
    ] {
        place.put(name, &mine);
    }
    place.put("macro/DGS10.json", b"mine");
    let before = place.files();
    for step in steps {
        let outside = Saved::new(&ANSWERS);
        assert_eq!(run(step, &outside, &place, false, &|_| {}).await, Ok(()), "{step}");
        let asked = outside.take_asked();
        assert!(
            asked.iter().all(|a| a.contains("&prefix=")),
            "{step} asked for {asked:?}"
        ); // the list of contracts
    }
    assert_eq!(place.files(), before);

    let _ = run("klines", &Saved::new(&ANSWERS), &place, true, &|_| {}).await;
    run("macro", &Saved::new(&ANSWERS), &place, true, &|_| {})
        .await
        .unwrap();
    let after = place.files();
    let node = &NODE["runs"];
    assert_eq!(
        after["vision/1h/BTCUSDT.bin"],
        node["crypto"][0]["files"]["vision/1h/BTCUSDT.bin"]
    );
    assert_eq!(after["macro/DGS10.json"], node["macro"][0]["files"]["macro/DGS10.json"]);
    assert_eq!(after["vision/1h/BADUSDT.bin"], before["vision/1h/BADUSDT.bin"]); // a broken answer replaces nothing

    let refuses = |result: Result<(), String>, words: &str| {
        let why = result.unwrap_err();
        assert!(why.contains(words), "{why}");
    };
    let folder = Folder::open(&place.0, false).unwrap();
    refuses(Folder::open(&place.0, false).map(|_| ()), "another download");
    let outside = Saved::new(&ANSWERS);
    let fetch = Fetch {
        outside: &outside,
        folder: &folder,
        say: &|_| {},
    };
    refuses(fetch.holes(&|_| true).await, "--refresh");
    refuses(fetch.calendar(Some(Day::of(2015, 1, 1)), None).await, "--refresh");
    for (year, words) in [(2016, "--refresh"), (2015, "calendar covers")] {
        let (from, to) = (Day::of(year, 1, 4), Day::of(2026, 12, 30));
        refuses(fetch.history(Some(&["NVDA".into()]), from, to).await, words);
    }
    refuses(
        fetch
            .history(Some(&["GE".into()]), Day::of(2016, 1, 4), Day::of(2026, 12, 30))
            .await,
        "GE",
    );
    for bad in ["../X", "", "a", ".A", "A/B"] {
        refuses(fetch.funds(&[bad.into()]).await, "not a ticker");
    }
    for bad in ["../X", "", "A/B", "A.B"] {
        refuses(
            fetch.archive(Kind::Klines, "1h", Some(&[bad.into()])).await,
            "not a contract",
        );
        refuses(fetch.archive(Kind::Klines, bad, None).await, "not an interval");
    }
    assert!(outside.take_asked().is_empty());
}

/// Requests to a server keep their distance, also when several run at once and some are tried again.
#[tokio::test(start_paused = true)]
async fn servers_are_asked_politely() {
    let mut last: HashMap<usize, Duration> = HashMap::new();
    let mut counts = [0; 5];
    let start = Instant::now();
    for (name, steps) in NODE["runs"].as_object().unwrap() {
        let place = Place::new();
        let mut outside = Saved::new(&ANSWERS);
        outside.clock_moves = true;
        outside.start = start;
        outside.answers_after = Duration::from_millis(700);
        for step in steps.as_array().unwrap() {
            place.put_before(step);
            let _ = run(step["step"].as_str().unwrap(), &outside, &place, false, &|_| {}).await;
        }
        assert!(outside.most_at_once.into_inner() <= 48, "{name}");
        for (request, at) in outside.asked.into_inner().unwrap() {
            let host = request.split('/').next().unwrap();
            let (server, gap) = match host {
                "data.alpaca.markets" | "paper-api.alpaca.markets" => (0, 320),
                "api.stlouisfed.org" => (1, 600),
                "fapi.binance.com" => (2, 150),
                "cdn-api.cboe.com" | "cdn.cboe.com" | "cdn.finra.org" | "mba.tuck.dartmouth.edu" => (3, 100),
                _ => (4, 0),
            };
            counts[server] += 1;
            if let Some(before) = last.insert(server, at) {
                assert!(
                    at - before >= Duration::from_millis(gap),
                    "{request}: {:?}",
                    at - before
                );
            }
        }
        last.clear();
    }
    assert!(counts.iter().all(|&n| n >= 10), "{counts:?}");
}

/// One answer to everything.
struct Always {
    answer: Result<Answer, Trouble>,
    asked: Mutex<Vec<(String, Duration)>>,
    turns: Mutex<Turns>,
    start: Instant,
}

impl Always {
    fn new(status: u16, body: &str, wait: Option<Duration>) -> Self {
        let body = body.into();
        Self::saying(Ok(Answer { status, body, wait }))
    }

    fn saying(answer: Result<Answer, Trouble>) -> Self {
        Self {
            answer,
            asked: Mutex::default(),
            turns: Mutex::default(),
            start: Instant::now(),
        }
    }
}

impl Outside for Always {
    async fn get(&self, _: Source<'_>, query: &[(&str, &str)]) -> Result<Answer, Trouble> {
        let symbols = query.iter().find(|q| q.0 == "symbols").map_or("", |q| q.1);
        self.asked.lock().unwrap().push((symbols.into(), self.start.elapsed()));
        self.answer.clone()
    }

    async fn rest(&self, time: Duration) {
        tokio::time::sleep(time).await;
    }

    fn now(&self) -> i64 {
        NODE["now"].as_i64().unwrap() + self.start.elapsed().as_millis() as i64
    }

    fn turns(&self) -> &Mutex<Turns> {
        &self.turns
    }
}

#[tokio::test(start_paused = true)]
async fn a_server_in_trouble_is_left_alone_after_a_while() {
    let place = Place::new();
    let seconds = |outside: Always| -> Vec<u64> {
        let asked = outside.asked.into_inner().unwrap();
        asked.iter().map(|(_, at)| at.as_secs()).collect()
    };
    let busy = Always::new(500, "", None);
    let why = run("calendar", &busy, &place, false, &|_| {}).await.unwrap_err();
    assert_eq!(why, "the calendar: HTTP 500, 6 times");
    assert_eq!(seconds(busy), [0, 1, 3, 7, 15, 31]);

    let waits = Always::new(429, "", Some(Duration::from_secs(40)));
    run("calendar", &waits, &place, false, &|_| {}).await.unwrap_err();
    assert_eq!(seconds(waits), [0, 40, 80, 120, 160, 200]);

    let banned = Always::new(418, "", Some(Duration::from_hours(3)));
    let why = run("calendar", &banned, &place, false, &|_| {}).await.unwrap_err();
    assert_eq!(why, "the calendar: HTTP 418, the server asks to wait 180 minutes");
    assert_eq!(seconds(banned), [0]);

    let refused = Always::new(401, "", None);
    run("calendar", &refused, &place, false, &|_| {}).await.unwrap_err();
    assert_eq!(seconds(refused), [0]);
    assert_eq!(place.files(), Files::new());
}

/// FRED's key is a part of its address, and a server may repeat an address in its answer.
#[tokio::test(start_paused = true)]
async fn no_message_contains_an_address() {
    let body = r#"see https://api.example.org/x?api_key=THEKEY for more"#;
    let good = |body: &str| Always::new(200, body, None);
    let said = Mutex::new(Vec::new());
    let say = |line: &str| said.lock().unwrap().push(line.to_owned());
    let mut errors = 0;
    for steps in NODE["runs"].as_object().unwrap().values() {
        for step in steps.as_array().unwrap() {
            let what = step["step"].as_str().unwrap();
            for outside in [
                Always::new(400, body, None),
                Always::new(403, body, None),
                Always::new(500, body, None),
                good(body),
                good("{}"),
                good(&format!("[{body:?}]")),
                good(&format!(
                    r#"{{"observations":[{{"value":{body:?}}}],"bars":{{{body:?}:[{{"t":{body:?}}}]}}}}"#
                )),
                Always::saying(Err(Trouble::NoConnection)),
                Always::saying(Err(Trouble::NoKey("FRED_KEY"))),
            ] {
                let place = Place::new();
                place.put_before(step);
                place.put("vision/1h/BTCUSDT.bin", &[0; 128]);
                if ["funds", "history"].contains(&what) {
                    run("calendar", &Saved::new(&ANSWERS), &place, false, &|_| {})
                        .await
                        .unwrap();
                }
                if let Err(why) = run(what, &outside, &place, false, &say).await {
                    errors += 1;
                    say(&why);
                }
            }
        }
    }
    assert!(errors > 90, "{errors}");
    for line in said.into_inner().unwrap() {
        let clean = [
            "://", "THEKEY", "api_key", ".org", ".com", ".markets", ".vision", ".edu", "?",
        ];
        assert!(clean.iter().all(|c| !line.contains(c)), "{line}");
    }
}

#[tokio::test(start_paused = true)]
async fn the_history_covers_the_research_list() {
    let place = Place::new();
    run("calendar", &Saved::new(&ANSWERS), &place, false, &|_| {})
        .await
        .unwrap();
    let folder = Folder::open(&place.0, false).unwrap();
    let outside = Always::new(200, r#"{"bars":{},"next_page_token":null}"#, None);
    let fetch = Fetch {
        outside: &outside,
        folder: &folder,
        say: &|_| {},
    };
    fetch
        .history(None, Day::of(2016, 1, 4), Day::of(2026, 12, 30))
        .await
        .unwrap();
    let asked = outside
        .asked
        .into_inner()
        .unwrap()
        .into_iter()
        .map(|(symbols, _)| symbols);
    let list = NODE["universe"]
        .as_array()
        .unwrap()
        .iter()
        .map(|t| t.as_str().unwrap().to_owned());
    let list: BTreeSet<String> = list.collect();
    assert_eq!(asked.collect::<BTreeSet<_>>(), list);
    assert_eq!(list.len(), 60);
}

type Query = Vec<(String, String)>;

/// Two pages for every ticker, the second with a bar after the closing bell.
struct Iex {
    asked: Mutex<Vec<(Query, Duration)>>,
    turns: Mutex<Turns>,
    start: Instant,
    /// The time of the last bar.
    last: &'static str,
}

impl Outside for Iex {
    async fn get(&self, source: Source<'_>, query: &[(&str, &str)]) -> Result<Answer, Trouble> {
        assert_eq!(source, Source::AlpacaBars);
        let query: Query = query.iter().map(|(a, b)| ((*a).into(), (*b).into())).collect();
        let (time, next) = match query.last().unwrap().0 == "page_token" {
            false => ("2024-07-01T13:30:00Z", r#""more""#),
            true => (self.last, "null"),
        };
        let bar = |t: &str| format!(r#"{{"t":"{t}","o":1,"h":2,"l":0.5,"c":1.5,"v":10}}"#);
        let bars = format!("{},{}", bar(time), bar(self.last));
        let body = format!(r#"{{"bars":{{"{}":[{bars}]}},"next_page_token":{next}}}"#, query[0].1);
        self.asked.lock().unwrap().push((query, self.start.elapsed()));
        Ok(Answer {
            status: 200,
            body: body.into(),
            wait: None,
        })
    }

    async fn rest(&self, time: Duration) {
        tokio::time::sleep(time).await;
    }

    fn now(&self) -> i64 {
        self.start.elapsed().as_millis() as i64
    }

    fn turns(&self) -> &Mutex<Turns> {
        &self.turns
    }
}

/// IEX bars end before the sealed date, come slowly because others share the keys, and are never fetched twice.
#[tokio::test(start_paused = true)]
async fn iex_bars_are_unsealed_slow_and_fetched_once() {
    let row = |date: &str| us_session::CalendarRow {
        date: date.into(),
        open: "09:30".into(),
        close: "16:00".into(),
        session_open: None,
        session_close: None,
    };
    let days = us_session::normalize_calendar(&[row("2024-07-01")]);
    let place = Place::new();
    let folder = Folder::open(&place.0, false).unwrap();
    let outside = |last| Iex {
        asked: Mutex::default(),
        turns: Mutex::default(),
        start: Instant::now(),
        last,
    };
    let ask = async |outside: &Iex| {
        let fetch = Fetch {
            outside,
            folder: &folder,
            say: &|_| {},
        };
        fetch.iex(&days).await
    };

    let sealed = outside("2025-01-02T14:30:00Z");
    assert!(ask(&sealed).await.unwrap_err().starts_with("60 tickers failed"));
    assert!(!folder.has("NVDA.bin") && !folder.has("NVDA.json"));

    let good = outside("2024-07-01T20:00:00Z");
    ask(&good).await.unwrap();
    let asked = good.asked.lock().unwrap().clone();
    assert_eq!(asked.len(), 120);
    for pair in asked.windows(2) {
        assert!(pair[1].1 - pair[0].1 >= Duration::from_millis(700));
    }
    for (query, _) in &asked {
        let value = |name: &str| &query.iter().find(|q| q.0 == name).unwrap().1[..];
        assert_eq!(
            (value("feed"), value("adjustment"), value("timeframe")),
            ("iex", "split", "5Min")
        );
        assert_eq!(value("end"), "2024-12-31T23:59:59.000Z");
    }
    // Only the bar inside the session is kept: six numbers of eight bytes.
    assert_eq!(fs::read(place.0.join("NVDA.bin")).unwrap().len(), 48);
    let again = outside("2024-07-01T20:00:00Z");
    ask(&again).await.unwrap();
    assert!(again.asked.lock().unwrap().is_empty());
}
