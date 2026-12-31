//! A whole book with trades that are written here by hand, in a temporary folder.

use std::{
    fs,
    path::{Path, PathBuf},
    thread,
};

use paper::{Close, Fill, Page, Program, Ran, Rules, Seen, Trade, earned, end, open, read, run};
use serde_json::{Map, Value, json};

const DAY: i64 = 86_400_000;
/// 2027-02-01.
const START: i64 = 1_801_440_000_000;
const BEFORE: i64 = START - DAY;

fn day(n: i64) -> i64 {
    START + n * DAY
}

/// Rules that say what they are told to say.
#[derive(Clone)]
struct Told {
    through: i64,
    trades: Vec<Trade>,
}

impl Rules for Told {
    fn trades(&self, start: i64, _: i64) -> Result<Seen, String> {
        assert_eq!(start, START);
        Ok(Seen {
            through: self.through,
            trades: self.trades.clone(),
        })
    }
}

struct Broken;

impl Rules for Broken {
    fn trades(&self, _: i64, _: i64) -> Result<Seen, String> {
        Err("no prices today".into())
    }
}

struct Desk(PathBuf);

impl Desk {
    fn new(name: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("paper book {} {name}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let desk = Self(dir);
        desk.write("What we expect, and when we stop.", "2027-02-01", Some("2027-03-01"));
        desk
    }

    fn write(&self, words: &str, start: &str, end: Option<&str>) {
        let mut block = json!({ "name": "made up", "start": start, "rules": "told", "settings": { "cost": 0.0005 } });
        if let Some(end) = end {
            block["end"] = end.into();
        }
        let page = format!("# A made-up book\n\n{words}\n\n```json book\n{block:#}\n```\n");
        fs::write(self.0.join("PROTOCOL.md"), page).unwrap();
    }

    fn page(&self) -> Page {
        Page::read(&self.0).unwrap()
    }

    fn opened(name: &str) -> Self {
        let desk = Self::new(name);
        open(&desk.0, &desk.page(), &program(), BEFORE).unwrap();
        desk
    }

    fn run(&self, now: i64, trades: &[Trade]) -> Result<Ran, String> {
        let rules = Told {
            through: now,
            trades: trades.to_vec(),
        };
        run(&self.0, &self.page(), &program(), &rules, now)
    }

    fn ledger(&self) -> String {
        fs::read_to_string(self.0.join("ledger.jsonl")).unwrap()
    }

    /// This run is refused for this reason, and nothing is written.
    #[track_caller]
    fn refuses(&self, words: &str, result: impl FnOnce() -> Result<Ran, String>) {
        let before = self.ledger();
        let why = result().unwrap_err();
        assert!(why.contains(words), "{why}");
        assert_eq!(self.ledger(), before);
    }
}

impl Drop for Desk {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn program() -> Program {
    Program {
        sources: "a1".into(),
        rustc: "rustc 1".into(),
        target: "windows".into(),
    }
}

fn fill(at: i64, price: f64, qty: f64) -> Fill {
    Fill {
        at,
        price,
        qty,
        cost: 0.0005,
    }
}

/// Decided at the end of day n, bought a day later, sold after one more day. `days` is how much of that has happened.
fn trade(n: i64, days: usize) -> Trade {
    let all = [fill(day(n + 1), 100.0, 0.01), fill(day(n + 2), 103.0, -0.01)];
    let fills = all[..days].to_vec();
    let close = (days == 2).then(|| Close {
        at: day(n + 2),
        why: "time".into(),
        earned: earned(&fills, None).unwrap(),
    });
    Trade {
        key: format!("COIN {n}"),
        decided: day(n),
        plan: Map::from_iter([("side".into(), "long".into()), ("stop".into(), 95.5.into())]),
        fills,
        close,
    }
}

fn what(ran: &Ran) -> Vec<(&str, &str)> {
    ran.drift.iter().map(|d| (d.key.as_str(), d.what.as_str())).collect()
}

#[test]
fn a_trade_grows_run_by_run() {
    let desk = Desk::opened("grows");
    for (now, days, new, closed) in [(1, 0, 1, 0), (2, 1, 0, 0), (3, 2, 0, 1), (4, 2, 0, 0)] {
        let before = desk.ledger();
        let ran = desk.run(day(now), &[trade(1, days)]).unwrap();
        assert_eq!(
            (ran.new, ran.closed, ran.drift.len(), ran.over),
            (new, closed, 0, false)
        );
        assert!(desk.ledger().starts_with(&before));
        assert_eq!(desk.ledger().lines().count(), before.lines().count() + 1);
        assert_eq!(read(&desk.0).unwrap().trades["COIN 1"], trade(1, days));
    }
    // A day without news says so and repeats nothing.
    let last: Value = serde_json::from_str(desk.ledger().lines().last().unwrap()).unwrap();
    assert_eq!(
        (&last["trades"], &last["drift"], &last["through"]),
        (&json!([]), &json!([]), &json!(day(4)))
    );
    let book = read(&desk.0).unwrap();
    assert_eq!(
        (book.runs, book.last),
        (4, Some(("2027-02-05T00:00:00.000Z".into(), day(4))))
    );
    let net = trade(1, 2).close.unwrap().earned.unwrap().net();
    assert!((net - (0.03 - 0.0005 * 2.03)).abs() < 1e-12, "{net}");
}

/// Written as text and read back, a number is the same number. Otherwise an unchanged trade would count as drift.
#[test]
fn odd_numbers_are_no_drift() {
    let desk = Desk::opened("numbers");
    let mut odd = trade(1, 0);
    for (i, x) in [
        -0.0,
        1e21,
        5e-324,
        9_007_199_254_740_993.0,
        0.1 + 0.2,
        1e300 / 3.0,
        100.0,
    ]
    .into_iter()
    .enumerate()
    {
        odd.plan.insert(format!("x{i}"), x.into());
    }
    odd.plan.insert("long".into(), i64::MAX.into());
    odd.fills.push(fill(day(1), 1.0 / 3.0, 5e-324));
    for now in 1..4 {
        assert_eq!(desk.run(day(now), std::slice::from_ref(&odd)).unwrap().drift, []);
    }
    assert_eq!(read(&desk.0).unwrap().trades["COIN 1"], odd);
}

#[test]
fn a_difference_is_logged_and_never_applied() {
    let desk = Desk::opened("drift");
    let all = [trade(1, 2), trade(2, 1), trade(3, 0)];
    desk.run(day(3), &all).unwrap();
    let logged = read(&desk.0).unwrap().trades;
    type Change = fn(&mut Vec<Trade>);
    let cases: [(Change, &[(&str, &str)]); 9] = [
        (|t| t[2].decided -= 1, &[("COIN 3", "decided")]),
        (|t| t[2].plan["stop"] = 95.4.into(), &[("COIN 3", "plan")]),
        (|t| t[1].fills[0].price = 100.1, &[("COIN 2", "fill 1")]),
        (|t| t[1].fills.clear(), &[("COIN 2", "fill 1")]),
        (
            |t| t[0].close.as_mut().unwrap().why = "stop".into(),
            &[("COIN 1", "close")],
        ),
        (|t| t[0].close = None, &[("COIN 1", "close")]),
        (
            |t| {
                t[0].fills[1].price = 104.0;
                t[0].close.as_mut().unwrap().earned = earned(&t[0].fills, None).unwrap();
            },
            &[("COIN 1", "fill 2"), ("COIN 1", "close")],
        ),
        (|t| drop(t.remove(1)), &[("COIN 2", "gone")]),
        (
            |t| {
                t.push(trade(3, 0)); // at the very moment up to which the last run knew everything
                t[3].key = "OTHER 3".into();
            },
            &[("OTHER 3", "late")],
        ),
    ];
    for (i, (change, expected)) in cases.into_iter().enumerate() {
        let mut other = all.to_vec();
        change(&mut other);
        let ran = desk.run(day(3), &other).unwrap();
        assert_eq!(what(&ran), expected, "case {i}");
        let book = read(&desk.0).unwrap();
        assert_eq!(book.trades, logged, "case {i}");
        assert_eq!(book.drift, ran.drift, "case {i}");
        assert_eq!((ran.new, ran.closed), (0, 0), "case {i}");
    }
    let drift = |change: Change| {
        let mut other = all.to_vec();
        change(&mut other);
        desk.run(day(3), &other).unwrap().drift.remove(0)
    };
    let price = drift(|t| t[1].fills[0].price = 100.1);
    assert_eq!(
        (&price.logged["price"], &price.now["price"]),
        (&json!(100.0), &json!(100.1))
    );

    // It stays on record after the difference is gone.
    assert_eq!(desk.run(day(3), &all).unwrap().drift, []);
    let book = read(&desk.0).unwrap();
    assert!(book.drift.is_empty());
    assert_eq!(
        book.drifted.iter().collect::<Vec<_>>(),
        ["COIN 1", "COIN 2", "COIN 3", "OTHER 3"]
    );
}

/// An exit that belongs to another entry than the logged one would make a result that nobody traded.
#[test]
fn a_trade_that_differs_gets_nothing_new() {
    let desk = Desk::opened("frozen");
    desk.run(day(2), &[trade(1, 1)]).unwrap();
    let mut other = trade(1, 2);
    other.fills[0].price = 90.0;
    other.close.as_mut().unwrap().earned = earned(&other.fills, None).unwrap();
    let ran = desk.run(day(3), &[other]).unwrap();
    assert_eq!((what(&ran), ran.closed), (vec![("COIN 1", "fill 1")], 0));
    assert_eq!(read(&desk.0).unwrap().trades["COIN 1"], trade(1, 1));
    // Once the rules agree with the ledger again, it goes on.
    assert_eq!(desk.run(day(3), &[trade(1, 2)]).unwrap().closed, 1);
    assert_eq!(read(&desk.0).unwrap().trades["COIN 1"], trade(1, 2));
}

#[test]
fn what_cannot_be_true_writes_nothing() {
    let desk = Desk::opened("untrue");
    desk.run(day(3), &[trade(1, 2)]).unwrap();
    let told = |through: i64, now: i64, trades: Vec<Trade>| {
        run(&desk.0, &desk.page(), &program(), &Told { through, trades }, now)
    };
    desk.refuses("before the book started", || desk.run(day(4), &[trade(-1, 2)]));
    desk.refuses("more than there was to know", || desk.run(day(4), &[trade(3, 2)]));
    desk.refuses("more than there was to know", || told(day(5), day(4), vec![]));
    desk.refuses("only up to 2027-02-03", || told(day(2), day(4), vec![]));
    desk.refuses("two trades COIN 1", || desk.run(day(4), &[trade(1, 2), trade(1, 2)]));
    desk.refuses("no prices today", || {
        run(&desk.0, &desk.page(), &program(), &Broken, day(4))
    });
    desk.refuses("clock", || told(day(2), day(2), vec![]));
    desk.refuses("starts on 2027-02-01", || told(START - 1, START - 1, vec![]));
}

#[test]
fn a_book_opens_once_and_before_it_starts() {
    let desk = Desk::new("opens");
    let folder = &desk.0;
    let refused = |words: &str, now: i64| {
        let why = open(folder, &desk.page(), &program(), now).unwrap_err();
        assert!(why.contains(words), "{why}");
        assert!(read(folder).unwrap_err().contains("no book was opened"));
        assert!(
            run(folder, &desk.page(), &program(), &Broken, day(1))
                .unwrap_err()
                .contains("no book was opened")
        );
    };
    refused("opened before it starts", START);
    refused("opened before it starts", day(300));
    desk.write("As early as paper-v1.", "2026-09-04", None);
    refused("opened before it starts", BEFORE);
    desk.write("Words.", "2027-02-01", None);
    fs::write(folder.join("ledger.json"), "{}").unwrap();
    refused("paper-v1", BEFORE);
    fs::remove_file(folder.join("ledger.json")).unwrap();

    // The program is copied first and the ledger begins afterwards. If the power fails in between, open it again.
    fs::write(folder.join("ledger.jsonl"), r#"{"n":1,"at":"2027-01"#).unwrap();
    fs::create_dir_all(folder.join("program")).unwrap();
    fs::write(folder.join("program/part"), "half a program").unwrap();
    refused("opened before it starts", START);
    open(folder, &desk.page(), &program(), BEFORE).unwrap();
    let why = open(folder, &desk.page(), &program(), BEFORE).unwrap_err();
    assert!(why.contains("already has a book"), "{why}");

    let running = std::env::current_exe().unwrap();
    let kept = folder.join("program").join(running.file_name().unwrap());
    assert!(
        fs::read(kept).unwrap() == fs::read(running).unwrap(),
        "the copy is the program"
    );
    assert_eq!(fs::read_to_string(folder.join("program/.gitignore")).unwrap(), "*\n");
    assert!(!folder.join("program/part").exists());
    let first: Value = serde_json::from_str(desk.ledger().lines().last().unwrap()).unwrap();
    assert_eq!(
        (&first["event"], &first["book"]["start"]),
        (&json!("open"), &json!("2027-02-01"))
    );
    assert_eq!(
        first["built"],
        json!({ "sources": "a1", "rustc": "rustc 1", "target": "windows" })
    );
    assert_eq!(first["program"].as_str().unwrap().len(), 64);
}

#[test]
fn another_program_or_another_plan_is_refused() {
    let desk = Desk::opened("same");
    desk.run(day(1), &[]).unwrap();
    type Change = fn(&mut Program);
    let changes: [(Change, &str); 3] = [
        (|p| p.sources = "b2".into(), "The sources: b2, then a1"),
        (|p| p.rustc = "rustc 2".into(), "The compiler: rustc 2, then rustc 1"),
        (|p| p.target = "linux".into(), "The target: linux, then windows"),
    ];
    for (change, words) in changes {
        let mut other = program();
        change(&mut other);
        desk.refuses(words, || run(&desk.0, &desk.page(), &other, &Broken, day(2)));
    }
    for (start, end) in [
        ("2027-02-02", Some("2027-03-01")),
        ("2027-02-01", Some("2027-04-01")),
        ("2027-02-01", None),
    ] {
        desk.write("Another plan.", start, end);
        desk.refuses("that is a new book", || {
            run(&desk.0, &desk.page(), &program(), &Broken, day(2))
        });
    }
}

#[test]
fn an_amendment_is_noted_once() {
    let desk = Desk::opened("amended");
    let pages = |desk: &Desk| desk.ledger().matches("\"page\":").count();
    desk.run(day(1), &[]).unwrap();
    assert_eq!(pages(&desk), 1);
    desk.write(
        "What we expect. Amendment 1: a wrong word.",
        "2027-02-01",
        Some("2027-03-01"),
    );
    desk.run(day(2), &[]).unwrap();
    desk.run(day(3), &[]).unwrap();
    assert_eq!(pages(&desk), 2);
}

/// 2027-03-01 is day 28.
#[test]
fn after_its_last_day_a_book_finishes_what_is_open() {
    let desk = Desk::opened("end");
    let ran = desk.run(day(27), &[trade(27, 0)]).unwrap();
    assert!(!ran.over);
    let ran = desk.run(day(28), &[trade(27, 1), trade(28, 0)]).unwrap();
    assert_eq!((ran.new, ran.after_end, ran.over), (0, 1, false));
    let ran = desk.run(day(29), &[trade(27, 2), trade(28, 1)]).unwrap();
    assert_eq!((ran.closed, ran.after_end, ran.over), (1, 1, true));
    let book = read(&desk.0).unwrap();
    assert_eq!(book.trades.keys().collect::<Vec<_>>(), ["COIN 27"]);
    assert_eq!(book.ended.unwrap().1, "its last day has passed");
    desk.refuses("the book ended on 2027-03-02", || desk.run(day(30), &[trade(27, 2)]));
}

#[test]
fn a_book_ends_early_with_a_reason() {
    let desk = Desk::opened("early");
    desk.run(day(1), &[trade(1, 0)]).unwrap();
    assert!(end(&desk.0, " ", day(2)).unwrap_err().contains("say why"));
    end(&desk.0, "starting afresh", day(2)).unwrap();
    assert!(end(&desk.0, "again", day(2)).unwrap_err().contains("starting afresh"));
    desk.refuses("starting afresh", || desk.run(day(3), &[trade(1, 1)]));
    assert_eq!(read(&desk.0).unwrap().trades["COIN 1"], trade(1, 0));
}

/// Eight runs at the same moment: one after the other they add their line, and each trade is there once.
#[test]
fn runs_at_the_same_time_wait_for_each_other() {
    let desk = Desk::opened("together");
    let folder: &Path = &desk.0;
    thread::scope(|s| {
        for _ in 0..8 {
            s.spawn(|| {
                desk.run(day(3), &[trade(1, 2), trade(2, 1)]).unwrap();
                read(folder).unwrap();
            });
        }
    });
    let book = read(folder).unwrap();
    assert_eq!((book.runs, book.trades.len()), (8, 2));
    assert_eq!(desk.ledger().matches("\"decided\":").count(), 2);
    assert!(book.drifted.is_empty());
}
