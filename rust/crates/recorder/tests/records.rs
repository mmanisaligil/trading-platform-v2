//! The whole recorder against a made-up server: cuts, silence, garbled messages, midnight, a kill and a new start.

mod made_up;

use std::{
    collections::BTreeSet,
    fs,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{
        Arc,
        atomic::{AtomicU32, Ordering},
    },
    time::Duration,
};

use made_up::{LIQUIDATION_EVERY, MOMENT, Mood, Server};
use net::Streams;
use recorder::{
    Setup, ask_to_stop,
    check::{Report, check},
    feed::{AskList, AskQuotes},
    format::{Feed, JOURNAL, Kind, Line, read},
    is_running,
    pace::Pace,
    run,
    status::status,
    time::{Clock, DAY, HOUR, day, day_start, parse_day},
};
use serde_json::{Value, json};
use tokio::{task::JoinHandle, time::sleep};

/// A folder of its own, gone at the end.
struct Folder(PathBuf);

impl Folder {
    fn new(name: &str) -> Folder {
        let folder = std::env::temp_dir().join(format!("recorder-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        Folder(folder)
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn pace() -> Pace {
    Pace {
        groups: 2,
        flush: 200,
        show: 100,
        clocks: 1000,
        hole: 1000,
        stalled: 5000,
        quiet: 1500,
        depth_every: 100,
        anew_at_most: 1000,
        dead: Duration::from_millis(1200),
        overlap: Duration::from_millis(300),
        first_pause: Duration::from_millis(50),
        longest_pause: Duration::from_millis(300),
        iex_every: Duration::from_millis(100),
        iex_pause: Duration::from_millis(600),
        list_again: Duration::from_millis(100),
        free_every: Duration::from_millis(300),
        ..Pace::default()
    }
}

fn market(names: &[&str]) -> (String, String) {
    let info = names
        .iter()
        .map(|name| {
            let (kind, under) = match name.starts_with("ST") {
                true => ("TRADIFI_PERPETUAL", "EQUITY"),
                false => ("PERPETUAL", "COIN"),
            };
            json!({"symbol": name, "contractType": kind, "underlyingType": under, "status": "TRADING",
                "quoteAsset": "USDT", "baseAsset": name.trim_end_matches("USDT")})
        })
        .collect::<Vec<_>>();
    let days = names
        .iter()
        .map(|name| json!({"symbol": name, "quoteVolume": "5"}))
        .collect::<Vec<_>>();
    (json!({"symbols": info}).to_string(), json!(days).to_string())
}

fn list(names: &'static [&'static str]) -> AskList {
    Box::new(move || Box::pin(async move { Ok(market(names)) }))
}

fn setup(folder: &Folder, server: &Server, pace: Pace, clock: Clock) -> Setup {
    Setup {
        into: folder.0.clone(),
        streams: Streams::on_this_pc(server.port),
        ask_list: list(&["AAAUSDT", "BBBUSDT"]),
        ask_quotes: None,
        free: |_| Some(1 << 40),
        pace,
        clock,
    }
}

fn start(setup: Setup) -> JoinHandle<Result<String, String>> {
    tokio::spawn(run(setup))
}

async fn stop(folder: &Folder, running: JoinHandle<Result<String, String>>) {
    ask_to_stop(&folder.0).unwrap();
    assert_eq!(running.await.unwrap().unwrap(), "it was asked to stop");
}

async fn pause(ms: u64) {
    sleep(Duration::from_millis(ms)).await;
}

/// Waits until the feeds are watched, however busy this PC is.
async fn until_watching(folder: &Folder, clock: Clock) {
    for _ in 0..200 {
        if status(&folder.0, clock.now()).1 {
            return;
        }
        pause(50).await;
    }
    panic!("not watching: {}", status(&folder.0, clock.now()).0);
}

/// What the files of a day hold: all rows, and the marks that speak for one contract.
struct Kept {
    rows: Vec<Vec<String>>,
    marks: Vec<(i64, i64)>,
}

fn kept(root: &Path, day: &str, kind: Kind, contract: &str) -> Kept {
    let mut kept = Kept {
        rows: Vec::new(),
        marks: Vec::new(),
    };
    for entry in fs::read_dir(root.join(day)).unwrap() {
        let path = entry.unwrap().path();
        if Feed::of_file(path.file_name().unwrap().to_str().unwrap()).is_some_and(|(_, k)| k == kind) {
            let mut speaks = false;
            read(&fs::read(path).unwrap(), &mut |line| match line {
                Line::Row(row) => kept.rows.push(row.split(',').map(str::to_owned).collect()),
                Line::Watched(from, to) if speaks => kept.marks.push((from, to)),
                Line::Watched(..) => {}
                Line::Head(head) => {
                    assert_eq!(head["kind"], kind.name());
                    let contracts = head["contracts"].as_array().unwrap();
                    speaks = contracts.is_empty() || contracts.iter().any(|c| c == contract);
                }
            });
        }
    }
    kept
}

/// Every moment that lies well inside of a mark is in the files, and nothing is there twice. The column `number` holds
/// the moment. Returns how many milliseconds were compared.
fn complete(kept: &Kept, number: usize, contract: &str, every: i64, skipped: &[i64]) -> i64 {
    let rows = kept.rows.iter().filter(|r| r[3] == contract);
    let moments: Vec<i64> = rows.map(|r| r[number].parse().unwrap()).collect();
    let once: BTreeSet<i64> = moments.iter().copied().collect();
    assert_eq!(once.len(), moments.len(), "something is there twice");
    let mut marks = kept.marks.clone();
    marks.sort_unstable();
    let mut joined: Vec<(i64, i64)> = Vec::new();
    for (from, to) in marks {
        match joined.last_mut() {
            Some(last) if from <= last.1 => last.1 = last.1.max(to),
            _ => joined.push((from, to)),
        }
    }
    let mut inside = 0;
    for (from, to) in joined {
        // A moment arrives a little after its time, so the edges are left out.
        for moment in from / MOMENT + 2..(to - 400) / MOMENT {
            if moment % every == 0 && !skipped.contains(&moment) {
                assert!(
                    once.contains(&moment),
                    "{moment} is missing from {contract}, watched {from} to {to}"
                );
                inside += every * MOMENT;
            }
        }
    }
    inside
}

fn journal(root: &Path, day: &str) -> Vec<Value> {
    let text = fs::read_to_string(root.join(day).join(JOURNAL)).unwrap();
    text.lines().map(|l| serde_json::from_str(l).unwrap()).collect()
}

fn today(clock: Clock) -> String {
    day(clock.now())
}

/// The gaps of a feed after the one before the first start.
fn later_gaps<'a>(report: &'a Report, feed: &str) -> Vec<&'a str> {
    let gaps = report.gaps.iter().filter(|(f, ..)| *f == feed);
    gaps.map(|(.., why)| why.as_str())
        .filter(|why| !why.starts_with("nothing was recorded"))
        .collect()
}

/// A clock on which it is noon, so that no test meets a real midnight or full hour.
fn noon() -> Clock {
    let now = Clock::default().now();
    Clock {
        ahead: day_start(now) + 12 * HOUR + 60_000 - now,
    }
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn cuts_silence_and_garbage_are_gaps_and_nothing_else_is_lost() {
    let (folder, clock) = (Folder::new("cuts"), noon());
    let server = Server::start(clock);
    let running = start(setup(&folder, &server, pace(), clock));
    until_watching(&folder, clock).await;
    pause(1500).await;

    server.cut();
    pause(300).await;
    until_watching(&folder, clock).await;
    pause(1000).await;

    server.mood(Mood::Silent);
    pause(2500).await;
    server.mood(Mood::Normal);
    pause(300).await;
    until_watching(&folder, clock).await;
    pause(1000).await;

    server.mood(Mood::Garbled);
    pause(3000).await;
    server.mood(Mood::Normal);
    pause(300).await;
    until_watching(&folder, clock).await;
    pause(1000).await;

    {
        server.world.lock().unwrap().closed = true;
        server.cut();
    }
    pause(1000).await;
    server.world.lock().unwrap().closed = false;
    until_watching(&folder, clock).await;
    pause(1000).await;
    stop(&folder, running).await;

    let day = today(clock);
    let report = check(&folder.0, &day, clock.now()).unwrap();
    assert_eq!(report.faults, 0, "{}", report.text);
    for feed in ["book1", "book2", "liquidations"] {
        let gaps = later_gaps(&report, feed);
        let gaps: Vec<&str> = gaps.into_iter().filter(|why| !why.contains("stopped")).collect();
        assert_eq!(gaps.len(), 4, "{}", report.text);
        let stopped = report.gaps.iter().find(|g| g.0 == feed && g.3.contains("stopped"));
        let (_, from, to, _) = stopped.unwrap();
        assert!(
            to - from < 5000,
            "a stop takes nothing away from what was watched before"
        );
        assert!(gaps[0].contains("broke off"), "{gaps:?}");
        assert!(
            gaps[1].contains("silent for") || gaps[1].contains("sent nothing"),
            "{gaps:?}"
        );
        assert!(gaps[2].contains("unreadable"), "{gaps:?}");
        assert!(gaps[3].contains("broke off"), "{gaps:?}");
    }
    for contract in ["AAAUSDT", "BBBUSDT"] {
        let best = kept(&folder.0, &day, Kind::Best, contract);
        assert!(complete(&best, 4, contract, 1, &[]) > 2500);
    }
    let depth = kept(&folder.0, &day, Kind::Depth, "AAAUSDT");
    assert!(complete(&depth, 4, "AAAUSDT", 100 / MOMENT, &[]) > 2500);
    let row = &depth.rows[0];
    assert_eq!((row[5].as_str(), row.len()), ("2", 6 + 2 * 3));
    let liquidations = kept(&folder.0, &day, Kind::Liquidations, "AAAUSDT");
    assert!(complete(&liquidations, 7, "币USDT", LIQUIDATION_EVERY, &[]) > 2500);
    let journal = journal(&folder.0, &day);
    assert!(
        journal
            .iter()
            .any(|l| l["what"] == "unreadable" && l["messages"].as_u64() > Some(20))
    );
    assert!(
        journal
            .iter()
            .any(|l| l["what"] == "gap" && l["failed_tries"].as_u64() > Some(1))
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_planned_new_connection_leaves_no_gap_and_nothing_twice() {
    let (folder, clock) = (Folder::new("renew"), noon());
    let server = Server::start(clock);
    let pace = Pace {
        renew: Duration::from_millis(900),
        ..pace()
    };
    let running = start(setup(&folder, &server, pace, clock));
    until_watching(&folder, clock).await;
    pause(5000).await;
    stop(&folder, running).await;
    let day = today(clock);
    let report = check(&folder.0, &day, clock.now()).unwrap();
    assert_eq!(report.faults, 0, "{}", report.text);
    assert!(
        later_gaps(&report, "book1").iter().all(|w| w.contains("stopped")),
        "{}",
        report.text
    );
    assert!(
        later_gaps(&report, "liquidations")
            .iter()
            .all(|w| w.contains("stopped")),
        "{}",
        report.text
    );
    let journal = journal(&folder.0, &day);
    assert!(journal.iter().filter(|l| l["planned"] == true).count() >= 6);
    assert!(!journal.iter().any(|l| l["what"] == "lost"), "an overlap isn't a loss");
    assert!(complete(&kept(&folder.0, &day, Kind::Best, "BBBUSDT"), 4, "BBBUSDT", 1, &[]) > 2500);
    let liquidations = kept(&folder.0, &day, Kind::Liquidations, "AAAUSDT");
    assert!(complete(&liquidations, 7, "币USDT", LIQUIDATION_EVERY, &[]) > 2500);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn midnight_begins_a_new_day_and_then_a_new_list_without_a_gap() {
    let folder = Folder::new("midnight");
    let now = Clock::default().now();
    let clock = Clock {
        ahead: day_start(now) + DAY - 3000 - now,
    };
    let (first, second) = (today(clock), day(clock.now() + DAY));
    let server = Server::start(clock);
    let asked = Arc::new(AtomicU32::new(0));
    let count = asked.clone();
    let mut setup = setup(
        &folder,
        &server,
        Pace {
            list_after: 1500,
            ..pace()
        },
        clock,
    );
    setup.ask_list = Box::new(move || {
        let names: &[&str] = match count.fetch_add(1, Ordering::Relaxed) {
            0 => &["AAAUSDT", "BBBUSDT"],
            _ => &["AAAUSDT", "CCCUSDT"],
        };
        Box::pin(async move { Ok(market(names)) })
    });
    let running = start(setup);
    until_watching(&folder, clock).await;
    while today(clock) == first {
        pause(100).await;
    }
    pause(4000).await;
    stop(&folder, running).await;
    assert_eq!(asked.load(Ordering::Relaxed), 2);

    for day in [&first, &second] {
        let report = check(&folder.0, day, clock.now()).unwrap();
        assert_eq!(report.faults, 0, "{}", report.text);
        assert!(
            later_gaps(&report, "book1").iter().all(|w| w.contains("stopped")),
            "{}",
            report.text
        );
        let edge = parse_day(day).unwrap();
        for kind in [Kind::Best, Kind::Depth, Kind::Liquidations] {
            let kept = kept(&folder.0, day, kind, "AAAUSDT");
            let ours = |row: &Vec<String>| row[0].parse::<i64>().unwrap();
            assert!(
                kept.rows.iter().all(|r| (edge..edge + DAY).contains(&ours(r))),
                "{day} {}",
                kind.name()
            );
            assert!(!kept.rows.is_empty());
        }
    }
    // The second day is watched from its first millisecond on, up to its last message.
    let marks = kept(&folder.0, &second, Kind::Best, "AAAUSDT").marks;
    assert_eq!(marks.iter().map(|m| m.0).min(), parse_day(&second));
    let mut best = kept(&folder.0, &first, Kind::Best, "AAAUSDT");
    let next = kept(&folder.0, &second, Kind::Best, "AAAUSDT");
    best.rows.extend(next.rows);
    best.marks.extend(next.marks);
    assert!(
        complete(&best, 4, "AAAUSDT", 1, &[]) > 2500,
        "whole across midnight and the new list"
    );
    let has = |contract: &str| best.rows.iter().any(|r| r[3] == contract);
    assert!(has("BBBUSDT") && has("CCCUSDT"));
}

/// The child of the next test. It records until it is killed.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
#[ignore = "only started by the test below"]
async fn records_until_killed() {
    let Some(folder) = std::env::var_os("RECORDER_TEST_FOLDER") else {
        return;
    };
    let port = std::env::var("RECORDER_TEST_PORT").unwrap().parse().unwrap();
    let ahead = std::env::var("RECORDER_TEST_AHEAD").unwrap().parse().unwrap();
    let setup = Setup {
        into: folder.into(),
        streams: Streams::on_this_pc(port),
        ask_list: list(&["AAAUSDT", "BBBUSDT"]),
        ask_quotes: None,
        free: |_| Some(1 << 40),
        pace: pace(),
        clock: Clock { ahead },
    };
    run(setup).await.unwrap();
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn after_a_kill_the_next_start_writes_the_gap() {
    let (folder, clock) = (Folder::new("kill"), noon());
    let server = Server::start(clock);
    let mut child = Command::new(std::env::current_exe().unwrap());
    child
        .args(["--exact", "records_until_killed", "--ignored"])
        .env("RECORDER_TEST_FOLDER", &folder.0)
        .env("RECORDER_TEST_PORT", server.port.to_string())
        .env("RECORDER_TEST_AHEAD", clock.ahead.to_string())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(&mut child, recorder::NO_WINDOW);
    let mut child = child.spawn().unwrap();
    until_watching(&folder, clock).await;
    pause(1500).await;
    assert!(is_running(&folder.0));
    child.kill().unwrap();
    child.wait().unwrap();
    assert!(!is_running(&folder.0));

    // Nobody wrote down that it ended, and `check` and `status` say so.
    let day = today(clock);
    pause(500).await;
    let report = check(&folder.0, &day, clock.now()).unwrap();
    assert!(report.faults > 0 && report.unexplained.len() == 3, "{}", report.text);
    assert!(status(&folder.0, clock.now()).0.contains("without a goodbye"));

    // The power went, too: the end of a file is missing, and the journal stops within a line.
    let mut file = None;
    for entry in fs::read_dir(folder.0.join(&day)).unwrap() {
        let path = entry.unwrap().path();
        if path.file_name().unwrap().to_str().unwrap().starts_with("depth") {
            let data = fs::read(&path).unwrap();
            fs::write(&path, &data[..data.len() - 40]).unwrap();
            file = Some((path, data.len() - 40));
        }
    }
    let path = folder.0.join(&day).join(JOURNAL);
    let mut text = fs::read(&path).unwrap();
    text.extend_from_slice(b"{\"at\":17");
    fs::write(&path, text).unwrap();

    let running = start(setup(&folder, &server, pace(), clock));
    until_watching(&folder, clock).await;
    pause(1000).await;
    let report = check(&folder.0, &day, clock.now()).unwrap();
    assert_eq!(report.faults, 0, "{}", report.text);
    let gaps = later_gaps(&report, "book1");
    assert!(
        gaps.len() == 1 && gaps[0].contains("without a goodbye"),
        "{}",
        report.text
    );
    assert!(report.text.contains("is cut off"), "{}", report.text);
    assert!(
        report.text.contains("1 lines of the journal can't be read"),
        "{}",
        report.text
    );
    let (cut, length) = file.unwrap();
    assert_eq!(
        fs::metadata(cut).unwrap().len(),
        length as u64,
        "an old file is never touched"
    );
    let best = kept(&folder.0, &day, Kind::Best, "AAAUSDT");
    assert!(complete(&best, 4, "AAAUSDT", 1, &[]) > 1000);
    stop(&folder, running).await;

    // After a clean stop the reason is known, and the list of the day is used again.
    let mut again = setup(&folder, &server, pace(), clock);
    again.ask_list = Box::new(|| panic!("the list of today is there"));
    let running = start(again);
    until_watching(&folder, clock).await;
    pause(500).await;
    stop(&folder, running).await;
    let report = check(&folder.0, &day, clock.now()).unwrap();
    assert_eq!(report.faults, 0, "{}", report.text);
    assert!(
        report.text.contains("wasn't running: it was asked to stop"),
        "{}",
        report.text
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn missing_snapshots_and_quiet_contracts_are_told_and_are_no_gaps() {
    let (folder, clock) = (Folder::new("lost"), noon());
    let server = Server::start(clock);
    // Both in one group: alone in its group, a silent contract would be a dead connection.
    let together = Pace { groups: 1, ..pace() };
    let running = start(setup(&folder, &server, together, clock));
    until_watching(&folder, clock).await;
    let skipped: Vec<i64> = (0..4).map(|n| server.moment() + 20 + n).collect();
    server.world.lock().unwrap().skipped = skipped.clone();
    pause(1500).await;
    server.world.lock().unwrap().without = Some("BBBUSDT".to_owned());
    pause(2500).await;
    server.world.lock().unwrap().without = None;
    pause(800).await;
    stop(&folder, running).await;
    let day = today(clock);
    let report = check(&folder.0, &day, clock.now()).unwrap();
    assert_eq!(report.faults, 0, "{}", report.text);
    assert!(
        later_gaps(&report, "book1").iter().all(|w| w.contains("stopped")),
        "{}",
        report.text
    );
    let journal = journal(&folder.0, &day);
    let lines = |what: &str| journal.iter().filter(|l| l["what"] == what).collect::<Vec<_>>();
    for contract in ["AAAUSDT", "BBBUSDT"] {
        assert!(
            lines("lost")
                .iter()
                .any(|l| l["contract"] == contract && l["times"] == 1),
            "{journal:?}"
        );
    }
    assert!(lines("quiet").iter().all(|l| l["contract"] == "BBBUSDT") && lines("quiet").len() == 1);
    assert_eq!(lines("quiet-over").len(), 1);
    assert!(complete(&kept(&folder.0, &day, Kind::Best, "AAAUSDT"), 4, "AAAUSDT", 1, &skipped) > 2500);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_full_line_makes_a_group_thrifty_and_what_was_on_its_way_is_a_gap() {
    full_line("late", 1000).await;
}

/// The same when what is missing is too short for a gap: then every contract says so.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_full_line_makes_a_group_thrifty_and_a_little_that_was_on_its_way_is_lost() {
    full_line("little", 4000).await;
}

async fn full_line(name: &str, hole: i64) {
    let (folder, clock) = (Folder::new(name), noon());
    let server = Server::start(clock);
    let pace = Pace {
        late: 1500,
        hole,
        thrifty: 1500,
        ..pace()
    };
    let running = start(setup(&folder, &server, pace, clock));
    until_watching(&folder, clock).await;
    pause(500).await;
    server.world.lock().unwrap().full_since = Some(server.moment());
    pause(4500).await;
    server.world.lock().unwrap().full_since = None;
    pause(3000).await;
    stop(&folder, running).await;

    let day = today(clock);
    let report = check(&folder.0, &day, clock.now()).unwrap();
    assert_eq!(report.faults, 0, "{}", report.text);
    let journal = journal(&folder.0, &day);
    let of = |what: &str| {
        let lines = journal.iter().filter(|l| l["what"] == what && l["feed"] == "book1");
        lines.collect::<Vec<_>>()
    };
    assert!(
        !of("thrifty").is_empty() && !of("thrifty-over").is_empty(),
        "{}",
        report.text
    );
    let lost = journal
        .iter()
        .filter(|l| l["what"] == "lost" && l["contract"] == "AAAUSDT");
    let lost: Vec<&Value> = lost.collect();
    let asked = server.world.lock().unwrap().asked.clone();
    let asked: Vec<&String> = asked.iter().filter(|a| a.contains("aaausdt")).collect();
    assert!(
        asked[1].contains("@500ms") && asked.last().unwrap().contains("@100ms"),
        "{asked:?}"
    );

    // Every half second of Binance's time is in the files or in the line of a gap or a loss.
    let gaps: Vec<(i64, i64)> = of("gap")
        .iter()
        .chain(&lost)
        .filter_map(|l| Some((l["event_from"].as_i64()?, l["event_to"].as_i64()?)))
        .collect();
    let rows = kept(&folder.0, &day, Kind::Best, "AAAUSDT").rows;
    let rows = rows.iter().filter(|r| r[3] == "AAAUSDT");
    let moments: Vec<i64> = rows.map(|r| r[4].parse().unwrap()).collect();
    let once: BTreeSet<i64> = moments.iter().copied().collect();
    assert_eq!(once.len(), moments.len());
    for moment in *once.first().unwrap()..*once.last().unwrap() {
        let event = moment * MOMENT;
        let told = gaps.iter().any(|(from, to)| (*from..*to).contains(&event));
        assert!(
            moment % 25 != 0 || once.contains(&moment) || told,
            "{moment} is missing, {gaps:?}"
        );
    }
    assert_eq!(lost.len(), usize::from(hole > 1500), "{}", report.text);
    assert!(gaps.iter().any(|(from, to)| to - from >= 1400), "{gaps:?}");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_market_without_any_liquidation_is_a_doubt() {
    let (folder, clock) = (Folder::new("doubt"), noon());
    let server = Server::start(clock);
    let pace = Pace { doubt: 1000, ..pace() };
    let running = start(setup(&folder, &server, pace, clock));
    until_watching(&folder, clock).await;
    server.mood(Mood::NoLiquidations);
    pause(1800).await;
    server.mood(Mood::Normal);
    pause(700).await;
    stop(&folder, running).await;
    let report = check(&folder.0, &today(clock), clock.now()).unwrap();
    assert_eq!(report.faults, 0, "{}", report.text);
    assert!(
        later_gaps(&report, "liquidations")
            .iter()
            .any(|w| w.starts_with("in doubt")),
        "{}",
        report.text
    );
    assert!(
        later_gaps(&report, "book1").iter().all(|w| w.contains("stopped")),
        "{}",
        report.text
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn one_at_a_time_and_never_onto_a_full_disk() {
    let (folder, clock) = (Folder::new("one"), noon());
    let server = Server::start(clock);
    let running = start(setup(&folder, &server, pace(), clock));
    until_watching(&folder, clock).await;
    let second = run(setup(&folder, &server, pace(), clock)).await;
    assert!(second.unwrap_err().contains("another recorder"));
    stop(&folder, running).await;

    let mut full = setup(&folder, &server, pace(), clock);
    full.free = |_| Some(49_000_000_000);
    let why = run(full).await.unwrap_err();
    assert_eq!(why, "only 49.0 GB are free on the disk, and 50 GB have to stay free");

    // It fills up while the recorder runs. That is a clean stop.
    static LEFT: AtomicU32 = AtomicU32::new(3);
    let mut filling = setup(&folder, &server, pace(), clock);
    filling.free = |_| {
        Some(if LEFT.fetch_sub(1, Ordering::Relaxed) > 1 {
            60_000_000_000
        } else {
            10
        })
    };
    assert!(run(filling).await.unwrap().starts_with("only 0.0 GB are free"));
    assert!(status(&folder.0, clock.now()).0.contains("NOT RUNNING"));
    let report = check(&folder.0, &today(clock), clock.now()).unwrap();
    assert_eq!(report.faults, 0, "{}", report.text);
    assert!(
        report.text.contains("the recorder stopped: only 0.0 GB"),
        "{}",
        report.text
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_large_day_is_thinned_out() {
    let (folder, clock) = (Folder::new("thin"), noon());
    let server = Server::start(clock);
    let pace = Pace {
        thin_after: 1,
        ..pace()
    };
    let running = start(setup(&folder, &server, pace, clock));
    until_watching(&folder, clock).await;
    pause(4500).await;
    stop(&folder, running).await;
    let day = today(clock);
    let journal = journal(&folder.0, &day);
    let thinner = journal.iter().filter(|l| l["what"] == "thinner").collect::<Vec<_>>();
    assert_eq!(thinner.len(), 1);
    let from = thinner[0]["at"].as_i64().unwrap() + 100;
    let after = |kind| {
        let rows = kept(&folder.0, &day, kind, "AAAUSDT").rows;
        let late = rows
            .iter()
            .filter(|r| r[3] == "AAAUSDT" && r[0].parse::<i64>().unwrap() > from);
        late.count()
    };
    assert!((3..=6).contains(&after(Kind::Best)), "{}", after(Kind::Best));
    assert!((1..=4).contains(&after(Kind::Depth)), "{}", after(Kind::Depth));
    assert_eq!(check(&folder.0, &day, clock.now()).unwrap().faults, 0);
}

fn quotes(answers: Vec<Result<&'static str, (&'static str, bool)>>, asked: Arc<AtomicU32>) -> AskQuotes {
    Box::new(move |tickers| {
        assert_eq!(tickers, "STOCK");
        let n = asked.fetch_add(1, Ordering::Relaxed) as usize;
        let answer = answers[n.min(answers.len() - 1)];
        Box::pin(async move {
            answer
                .map(str::to_owned)
                .map_err(|(why, leave)| (why.to_owned(), leave))
        })
    })
}

const FIRST: &str =
    r#"{"STOCK":{"latestQuote":{"t":"q1","bp":1.5,"bs":2,"ap":1.6,"as":3},"latestTrade":{"t":"t1","p":1.55,"s":9}}}"#;
const SECOND: &str =
    r#"{"STOCK":{"latestQuote":{"t":"q2","bp":1.5,"bs":2,"ap":1.6,"as":3},"latestTrade":{"t":"t1","p":1.55,"s":9}}}"#;

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn iex_is_asked_while_it_is_open_and_left_alone_when_it_refuses() {
    let (folder, asked) = (Folder::new("iex"), Arc::new(AtomicU32::new(0)));
    // A Wednesday, half past two in the afternoon in New York.
    let clock = Clock {
        ahead: parse_day("2027-01-06").unwrap() + 19 * HOUR + HOUR / 2 - Clock::default().now(),
    };
    let server = Server::start(clock);
    let mut first = setup(&folder, &server, pace(), clock);
    first.ask_list = list(&["AAAUSDT", "STOCKUSDT"]);
    let refusal = Err(("Alpaca asks for fewer requests (HTTP 429)", true));
    first.ask_quotes = Some(quotes(
        vec![Ok(FIRST), Ok(FIRST), Ok(SECOND), refusal, Ok(SECOND)],
        asked.clone(),
    ));
    let running = start(first);
    while asked.load(Ordering::Relaxed) < 4 {
        pause(20).await;
    }
    pause(400).await;
    assert_eq!(asked.load(Ordering::Relaxed), 4, "it was left alone");
    while asked.load(Ordering::Relaxed) < 8 {
        pause(20).await;
    }
    stop(&folder, running).await;
    let rows = kept(&folder.0, "2027-01-06", Kind::Iex, "AAAUSDT").rows;
    let shown: Vec<String> = rows.iter().map(|r| r[1..].join(",")).collect();
    assert_eq!(
        shown,
        [
            "q1,STOCKUSDT,STOCK,1.5,2,1.6,3,t1,1.55,9",
            "q2,STOCKUSDT,STOCK,1.5,2,1.6,3,t1,1.55,9"
        ]
    );
    let report = check(&folder.0, "2027-01-06", clock.now()).unwrap();
    assert_eq!(report.faults, 0, "{}", report.text);
    assert!(
        later_gaps(&report, "iex").iter().any(|w| w.contains("429")),
        "{}",
        report.text
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn an_iex_that_opens_and_refuses_is_a_gap() {
    let (folder, asked) = (Folder::new("opens"), Arc::new(AtomicU32::new(0)));
    let open = parse_day("2027-01-06").unwrap() + 13 * HOUR; // eight o'clock in New York
    let clock = Clock {
        ahead: open - 2000 - Clock::default().now(),
    };
    let server = Server::start(clock);
    let mut early = setup(&folder, &server, pace(), clock);
    early.ask_list = list(&["AAAUSDT", "STOCKUSDT"]);
    let refusal = Err(("Alpaca refused the keys or the request (HTTP 403)", true));
    early.ask_quotes = Some(quotes(vec![refusal, refusal, Ok(FIRST)], asked.clone()));
    let running = start(early);
    until_watching(&folder, clock).await;
    while asked.load(Ordering::Relaxed) < 1 {
        pause(20).await;
    }
    pause(300).await;
    let (text, good) = status(&folder.0, clock.now());
    assert!(!good && text.contains("HTTP 403"), "{text}");
    let report = check(&folder.0, "2027-01-06", clock.now()).unwrap();
    assert!(
        later_gaps(&report, "iex").iter().any(|w| w.contains("403")),
        "{}",
        report.text
    );
    while asked.load(Ordering::Relaxed) < 4 {
        pause(20).await;
    }
    stop(&folder, running).await;
    let report = check(&folder.0, "2027-01-06", clock.now()).unwrap();
    assert_eq!(report.faults, 0, "{}", report.text);
    let gap = report
        .gaps
        .iter()
        .find(|g| g.0 == "iex" && g.3.contains("403"))
        .unwrap();
    assert!((open..open + 300).contains(&gap.1) && gap.2 - gap.1 > 1000, "{gap:?}");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_closed_iex_is_no_gap() {
    let folder = Folder::new("closed");
    let clock = Clock {
        ahead: parse_day("2027-01-09").unwrap() + 19 * HOUR - Clock::default().now(),
    };
    let server = Server::start(clock);
    let mut weekend = setup(&folder, &server, pace(), clock);
    weekend.ask_quotes = Some(Box::new(|_| panic!("IEX is closed")));
    let running = start(weekend);
    until_watching(&folder, clock).await;
    pause(800).await;
    let report = check(&folder.0, "2027-01-09", clock.now()).unwrap();
    assert_eq!(report.faults, 0, "{}", report.text);
    assert!(report.text.contains("closed 2027-01-09"), "{}", report.text);
    stop(&folder, running).await;
}

/// The real Binance, for a minute, with a new connection every 15 seconds: do its numbers survive a change of connection?
/// `cargo test -p recorder --test records real_binance -- --ignored --nocapture`
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
#[ignore = "talks to Binance"]
async fn real_binance_through_changes_of_connection() {
    let (folder, clock) = (Folder::new("real"), Clock::default());
    let setup = Setup {
        into: folder.0.clone(),
        streams: Streams::default(),
        ask_list: recorder::feed::ask_binance(),
        ask_quotes: None,
        free: recorder::free,
        pace: Pace {
            renew: Duration::from_secs(15),
            overlap: Duration::from_secs(5),
            ..Pace::default()
        },
        clock,
    };
    let running = start(setup);
    pause(65_000).await;
    stop(&folder, running).await;
    let report = check(&folder.0, &today(clock), clock.now()).unwrap();
    println!("{}", report.text);
    assert_eq!(report.faults, 0);
    let journal = journal(&folder.0, &today(clock));
    assert!(journal.iter().filter(|l| l["planned"] == true).count() >= 4);
    assert!(!journal.iter().any(|l| l["what"] == "lost"), "{journal:?}");
    for feed in ["book1", "book4", "book7", "liquidations"] {
        assert!(
            later_gaps(&report, feed).iter().all(|w| w.contains("stopped")),
            "{}",
            report.text
        );
    }
}
