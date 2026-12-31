//! A made-up paper book goes through the real program, from its page to its last trade, in a temporary folder.
#![cfg(windows)]

use std::{
    fs,
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::Command,
};

use lab_core::{day::Day, rules};
use paper::{Page, Program};
use serde_json::{Value, json};

/// A program with a console of its own would flash a window.
const NO_WINDOW: u32 = 0x0800_0000;

const CLOSES: [f64; 8] = [100.0, 99.0, 101.0, 102.0, 104.0, 103.0, 110.0, 111.0];

fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../..")
}

struct Desk(PathBuf);

impl Desk {
    fn new(name: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("lab paper {} {name}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let desk = Self(dir);
        desk.page(json!({ "name": "rehearsal", "start": "2027-02-01", "end": "2027-02-08", "rules": "made-up", "settings": { "cost": 0.0005 } }));
        desk.prices(&CLOSES, 8);
        desk
    }

    fn opened(name: &str) -> Self {
        let desk = Self::new(name);
        desk.paper("open", "2027-01-30").unwrap();
        desk
    }

    fn page(&self, block: Value) {
        let page = format!("# A rehearsal\n\nIt buys after a fall.\n\n```json book\n{block:#}\n```\n");
        fs::write(self.0.join("PROTOCOL.md"), page).unwrap();
    }

    /// `rates`: for how many days the funding is known.
    fn prices(&self, closes: &[f64], rates: usize) {
        let prices = json!({ "from": "2027-01-31", "closes": closes, "rates": vec![0.0001; rates] });
        fs::write(self.0.join("prices.json"), prices.to_string()).unwrap();
    }

    /// What the program says, and its exit code.
    fn lab(&self, program: &Path, words: &[&str]) -> (String, i32) {
        let done = Command::new(program)
            .args(words)
            .current_dir(&self.0) // a book may be run from anywhere
            .creation_flags(NO_WINDOW)
            .output()
            .unwrap();
        let text = String::from_utf8([done.stdout, done.stderr].concat()).unwrap();
        (text, done.status.code().unwrap())
    }

    fn paper(&self, command: &str, now: &str) -> Result<String, String> {
        let folder = self.0.to_str().unwrap();
        match self.lab(
            Path::new(env!("CARGO_BIN_EXE_lab")),
            &["paper", command, folder, "--now", now],
        ) {
            (text, 0) => Ok(text),
            (text, code) => Err(format!("{code}: {text}")),
        }
    }

    fn ledger(&self) -> String {
        fs::read_to_string(self.0.join("ledger.jsonl")).unwrap_or_default()
    }

    /// Refused, and nothing is written.
    #[track_caller]
    fn refuses(&self, words: &str, result: impl FnOnce() -> Result<String, String>) {
        let before = self.ledger();
        let why = result().expect_err("it should have been refused");
        assert!(why.starts_with("1: ") && why.contains(words), "{why}");
        assert_eq!(self.ledger(), before);
    }
}

impl Drop for Desk {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn a_book_from_its_page_to_its_last_trade() {
    let desk = Desk::opened("whole");
    let first: Value = serde_json::from_str(&desk.ledger()).unwrap();
    let sources = rules::hash(&root(), &rules::everything(&root()).unwrap()).unwrap();
    assert_eq!(first["built"]["sources"], sources);
    assert!(first["built"]["rustc"].as_str().unwrap().starts_with("rustc "));

    // From now on the book runs from its own copy of the program.
    let kept = desk.0.join("program/lab.exe");
    assert!(fs::read(&kept).unwrap() == fs::read(env!("CARGO_BIN_EXE_lab")).unwrap());
    let run = |day: &str| {
        let before = desk.ledger();
        let done = desk.lab(&kept, &["paper", "run", desk.0.to_str().unwrap(), "--now", day]);
        assert!(desk.ledger().starts_with(&before));
        done
    };
    let trades = |days: &str| (paper::read(&desk.0).unwrap().trades, days.to_owned()).0;

    desk.prices(&CLOSES, 4); // the funding of 5 February is late
    let expected = [
        ("2027-02-01", "0 new, 0 closed", 0),
        ("2027-02-02", "1 new, 0 closed", 0),
        ("2027-02-03", "0 new, 0 closed", 1),
        ("2027-02-05", "0 new, 0 closed", 3),
    ];
    for (day, words, fills) in expected {
        let (text, code) = run(day);
        assert!(text.starts_with(words) && code == 0, "{day}: {text}");
        let got = trades(day).values().map(|t| t.fills.len()).sum::<usize>();
        assert_eq!(got, fills, "{day}");
    }
    assert!(trades("").values().all(|t| t.close.is_none()));
    desk.prices(&CLOSES, 8);
    assert_eq!(run("2027-02-06"), ("1 new, 1 closed\n".into(), 0));
    let (text, code) = run("2027-02-08");
    assert!(
        text.contains("0 new, 1 closed") && text.contains("the book is over") && code == 0,
        "{text}"
    );

    // The first trade by hand: 0.1 of the account bought at 101, half sold at 102 and half at 104.
    let trades = trades("");
    assert_eq!(
        trades.keys().collect::<Vec<_>>(),
        ["MADE-UP 2027-02-02", "MADE-UP 2027-02-06"]
    );
    let earned = trades["MADE-UP 2027-02-02"].close.as_ref().unwrap().earned.unwrap();
    let near = |a: f64, b: f64| assert!((a - b).abs() < 1e-15, "{a} {b}");
    near(earned.gross, (0.05 + 0.15) / 101.0);
    near(earned.fees, 0.0005 * (0.1 + (5.1 + 5.2) / 101.0));
    near(earned.funding.unwrap(), 0.0001 * (0.1 * 102.0 + 0.05 * 104.0) / 101.0);
    let never = trades["MADE-UP 2027-02-06"].close.as_ref().unwrap();
    assert_eq!((never.why.as_str(), never.earned), ("ran away", None));

    let (text, code) = desk.lab(&kept, &["paper", "show", desk.0.to_str().unwrap()]);
    let words = [
        "6 runs",
        "1 closed, 0 open, 1 never filled",
        "its last day has passed",
        "+0.00186 net",
        "0 of them on a market without funding",
    ];
    assert!(code == 0 && words.iter().all(|w| text.contains(w)), "{text}");
    desk.refuses("the book ended on 2027-02-08", || desk.paper("run", "2027-02-09"));
}

#[test]
fn a_changed_price_is_drift() {
    let desk = Desk::opened("drift");
    desk.paper("run", "2027-02-03").unwrap();
    let logged = paper::read(&desk.0).unwrap().trades;
    let mut closes = CLOSES;
    closes[2] = 101.5;
    desk.prices(&closes, 8);
    let why = desk.paper("run", "2027-02-05").unwrap_err();
    assert!(
        why.starts_with("3: ") && why.contains("DRIFT MADE-UP 2027-02-02, fill 1") && why.contains("101.5"),
        "{why}"
    );
    let book = paper::read(&desk.0).unwrap();
    assert_eq!((book.trades, book.runs), (logged, 2));
    assert_eq!(book.drifted.len(), 1);
}

#[test]
fn no_book_without_a_page_and_a_day_to_start() {
    let desk = Desk::new("refused");
    let real =
        json!({ "name": "rehearsal", "start": "2027-02-01", "rules": "made-up", "settings": { "cost": 0.0005 } });
    let with = |name: &str, value: Value| {
        let mut block = real.clone();
        block[name] = value;
        desk.page(block);
    };
    desk.refuses("no book was opened", || desk.paper("run", "2027-02-02"));
    desk.refuses("before it starts", || desk.paper("open", "2027-02-01"));
    with("start", Value::Null);
    desk.refuses("the ```json book block", || desk.paper("open", "2027-01-30"));
    with("start", "2026-09-04".into());
    desk.refuses("before it starts", || desk.paper("open", "2027-01-30"));
    with("settings", json!({}));
    desk.refuses("a cost above 0", || desk.paper("open", "2027-01-30"));
    fs::remove_file(desk.0.join("PROTOCOL.md")).unwrap();
    desk.refuses("no written protocol", || desk.paper("open", "2027-01-30"));
    desk.refuses("no written protocol", || desk.paper("run", "2027-02-02"));
    assert!(!desk.0.join("ledger.jsonl").exists() && !desk.0.join("program").exists());
}

/// No theory and no old scenario can be traded yet. What the rules are is the user's decision.
#[test]
fn there_are_no_real_rules() {
    let desk = Desk::new("real");
    let lab = Path::new(env!("CARGO_BIN_EXE_lab"));
    for rules in ["T27", "T29", "T32", "S1", "S2", "paper-v1"] {
        desk.page(json!({ "name": "a book", "start": "2099-01-01", "rules": rules }));
        let (text, code) = desk.lab(lab, &["paper", "open", desk.0.to_str().unwrap()]);
        assert!(
            text.contains(&format!("no rules called {rules}")) && code == 1,
            "{text}"
        );
        desk.refuses("--now is for made-up books", || desk.paper("open", "2027-01-30"));
    }
    let (text, code) = desk.lab(lab, &["list", "--now", "2027-01-30"]);
    assert!(text.contains("--now is for made-up") && code == 1, "{text}");
}

/// A folder of the repository, with the page from outside: the made-up book must not begin there.
#[test]
fn a_made_up_book_stays_out_of_the_repository() {
    let desk = Desk::new("inside");
    let inside = root()
        .join("rust/target")
        .join(format!("lab paper {}", std::process::id()));
    fs::create_dir_all(&inside).unwrap();
    for file in ["PROTOCOL.md", "prices.json"] {
        fs::copy(desk.0.join(file), inside.join(file)).unwrap();
    }
    let words = ["paper", "open", inside.to_str().unwrap(), "--now", "2027-01-30"];
    let (text, code) = desk.lab(Path::new(env!("CARGO_BIN_EXE_lab")), &words);
    let written = inside.join("ledger.jsonl").exists();
    fs::remove_dir_all(&inside).unwrap();
    assert!(
        text.contains("outside the repository") && code == 1 && !written,
        "{text}"
    );
}

#[test]
fn a_book_of_another_program_is_refused() {
    let desk = Desk::new("other");
    let other = Program {
        sources: "0123456789abcdef".into(),
        rustc: "rustc 1".into(),
        target: "elsewhere".into(),
    };
    let before = "2027-01-30".parse::<Day>().unwrap().start();
    paper::open(&desk.0, &Page::read(&desk.0).unwrap(), &other, before).unwrap();
    desk.refuses("another program opened this book", || desk.paper("run", "2027-02-02"));
}

#[test]
fn a_ledger_that_was_cut_off_goes_on_and_a_changed_one_does_not() {
    let desk = Desk::opened("damaged");
    desk.paper("run", "2027-02-02").unwrap();
    desk.paper("run", "2027-02-03").unwrap();
    let whole = desk.ledger();
    let file = desk.0.join("ledger.jsonl");
    fs::write(&file, &whole[..whole.len() - 100]).unwrap();
    let text = desk.paper("run", "2027-02-04").unwrap();
    assert!(text.starts_with("0 new"), "{text}");
    assert!(desk.ledger().starts_with(&whole[..whole.len() - 100]) && desk.ledger().contains("\"event\":\"cut\""));
    assert_eq!(
        paper::read(&desk.0).unwrap().trades["MADE-UP 2027-02-02"].fills.len(),
        2
    );

    fs::write(&file, whole.replace("\"price\":101.0", "\"price\":100.0")).unwrap();
    desk.refuses("line 3 was changed", || desk.paper("run", "2027-02-04"));
}

#[test]
fn a_book_ends_early() {
    let desk = Desk::opened("early");
    let folder = desk.0.to_str().unwrap();
    let lab = Path::new(env!("CARGO_BIN_EXE_lab"));
    desk.refuses("say why", || desk.paper("end", "2027-02-02"));
    let (text, code) = desk.lab(
        lab,
        &["paper", "end", folder, "a", "fresh", "start", "--now", "2027-02-02"],
    );
    assert!(text.contains("the book has ended") && code == 0, "{text}");
    desk.refuses("a fresh start", || desk.paper("run", "2027-02-03"));
}
