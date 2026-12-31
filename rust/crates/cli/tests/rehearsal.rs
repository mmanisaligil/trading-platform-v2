//! A made-up theory goes through the real program, from its lock to its last result, on a temporary copy of the test list. The real
//! list is never written.
#![cfg(windows)]

use std::{
    fs,
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::Command,
    sync::LazyLock,
};

use jsnum::Seeded;
use lab_core::{day::Day, list::line};
use lab_stocks::rehearsal::TICKER;
use serde_json::Value;

/// A program with a console of its own would flash a window.
const NO_WINDOW: u32 = 0x0800_0000;

static ROOT: LazyLock<PathBuf> = LazyLock::new(|| {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../..");
    assert!(root.join("lab/tests.jsonl").is_file());
    root
});

/// The copy holds the first lines of the real list, of which every test had its result. A real test between its lock and its result would
/// rightly hold up the rehearsal's second period.
const LINES: usize = 84;

fn real_list() -> String {
    fs::read_to_string(ROOT.join("lab/tests.jsonl")).unwrap()
}

struct Desk {
    dir: PathBuf,
    before: String,
    real: String,
}

impl Desk {
    /// A folder with a copy of the test list, and made-up prices up to the end of 2026.
    fn new(name: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("rehearsal {} {name}", std::process::id()));
        fs::create_dir_all(dir.join("data/equity/daily")).unwrap();
        fs::write(dir.join("data/equity/calendar.json"), r#"{"rows":[]}"#).unwrap();
        let real = real_list();
        let before: String = real.split_inclusive('\n').take(LINES).collect();
        fs::write(dir.join("copy.jsonl"), &before).unwrap();
        Self { dir, before, real }
    }

    /// `effect`: what the price gains two days after a fall. `sealed`: another course of prices from 2025 on.
    fn prices(&self, effect: f64, sealed: u32) {
        let mut rand = Seeded::new(1);
        let mut other = Seeded::new(sealed);
        let (mut price, mut moves, mut bytes) = (100.0, vec![0.0, 0.0], Vec::new());
        let mut day = Day::of(2016, 1, 4);
        while day < Day::of(2027, 1, 1) {
            let rand = if day < Day::of(2025, 1, 1) {
                &mut rand
            } else {
                &mut other
            };
            let fell = moves[moves.len() - 2] < 0.0;
            let change = (rand.draw() + rand.draw() - 1.0) * 0.01 + if fell { effect } else { 0.0 };
            moves.push(change);
            price *= 1.0 + change;
            for x in [(day.start() + 5 * 3_600_000) as f64, price, price, price, price, 1e6] {
                bytes.extend(x.to_le_bytes());
            }
            day = day.next_weekday();
        }
        fs::write(self.dir.join(format!("data/equity/daily/{TICKER}.bin")), bytes).unwrap();
    }

    /// The keys are empty, so no download that needs one can start here, even if a check in front of it is gone.
    fn lab_in(&self, folder: &Path, words: &[&str]) -> Result<String, String> {
        let done = Command::new(env!("CARGO_BIN_EXE_lab"))
            .args(words)
            .current_dir(folder)
            .env("VIVIENNE_DATA_DIR", self.dir.join("data"))
            .envs(["ALPACA_KEY_ID", "ALPACA_SECRET_KEY", "FRED_KEY"].map(|key| (key, "")))
            .creation_flags(NO_WINDOW)
            .output()
            .unwrap();
        let text = |bytes: Vec<u8>| String::from_utf8(bytes).unwrap();
        if done.status.success() {
            Ok(text(done.stdout))
        } else {
            Err(text(done.stderr))
        }
    }

    /// The program on the copy of the list.
    fn lab(&self, words: &str) -> Result<String, String> {
        let copy = self.dir.join("copy.jsonl");
        let list = ["--list", copy.to_str().unwrap()];
        self.lab_in(&ROOT, &list.into_iter().chain(words.split(' ')).collect::<Vec<_>>())
    }

    /// The lines that were added to the copy.
    fn added(&self) -> Vec<Value> {
        let now = fs::read_to_string(self.dir.join("copy.jsonl")).unwrap();
        let new = now
            .strip_prefix(&self.before)
            .expect("nothing that was there has changed");
        new.lines().map(|l| serde_json::from_str(l).unwrap()).collect()
    }
}

impl Drop for Desk {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.dir);
        if !std::thread::panicking() {
            assert_eq!(real_list(), self.real);
        }
    }
}

#[track_caller]
fn refused(result: Result<String, String>, words: &str) {
    match result {
        Err(why) => assert!(why.contains(words), "{why}"),
        Ok(done) => panic!("it should have been refused: {done}"),
    }
}

#[test]
fn a_new_theory_goes_from_its_lock_to_its_last_result() {
    let desk = Desk::new("pass");
    desk.prices(0.004, 2);
    let earlier = desk.before.matches(r#""event":"lock""#).count();

    let count = desk.lab("count rehearsal").unwrap();
    assert!(count.contains("rehearsal: 0 leaks"), "{count}");
    assert!(!count.contains("PASS") && !count.contains("mean"), "{count}"); // sizes only
    refused(desk.lab("find rehearsal"), "never locked");
    refused(desk.lab("note rehearsal too early"), "no test rehearsal");
    assert!(desk.added().is_empty());

    let locked = desk.lab("lock rehearsal").unwrap();
    assert!(
        locked.ends_with(&format!("tests so far: {}\n", earlier + 1)),
        "{locked}"
    );
    refused(desk.lab("lock rehearsal"), "already locked");
    refused(desk.lab("confirm rehearsal"), "");
    assert_eq!(desk.added().len(), 1);

    let found = desk.lab("find rehearsal").unwrap();
    refused(desk.lab("find rehearsal"), "already has a find result");
    refused(desk.lab("void rehearsal it has a result"), "can't be withdrawn");
    let confirmed = desk.lab("confirm rehearsal").unwrap();
    refused(desk.lab("confirm rehearsal"), "already has a confirm result");
    desk.lab("note rehearsal a remark of several words").unwrap();

    let rows = desk.added();
    let events: Vec<&str> = rows.iter().map(|r| r["event"].as_str().unwrap()).collect();
    assert_eq!(events, ["lock", "find", "confirm", "note"]);
    assert_eq!((&rows[0]["lang"], &rows[0]["round"]), (&"rust".into(), &0.into()));
    let files = rows[0]["files"].as_array().unwrap();
    assert!(files.contains(&"rust/crates/lab-stocks/src/rehearsal.rs".into()));
    assert_eq!((&rows[1]["pass"], &rows[2]["pass"]), (&true.into(), &true.into()));
    assert_eq!(rows[2]["result"]["pooled"]["pass"], true); // both periods together
    assert_eq!(rows[3]["text"], "a remark of several words");
    assert_eq!((found, confirmed), (line(&rows[1]) + "\n", line(&rows[2]) + "\n"));

    // The sealed years take another course, and nothing here depends on them.
    desk.prices(0.004, 3);
    let again = desk.lab("replay rehearsal").unwrap();
    assert_eq!(again.matches("(as recorded)").count(), 2, "{again}");
    // Other prices before the sealed date do matter.
    desk.prices(0.005, 3);
    let other = desk.lab("replay rehearsal").unwrap();
    assert_eq!(other.matches("(NOT AS RECORDED)").count(), 2, "{other}");

    let list = desk.lab("list").unwrap();
    assert_eq!(list.lines().count(), desk.before.lines().count() + 4);
    assert!(list.contains("confirm  rehearsal PASS"), "{list}");
}

#[test]
fn a_theory_without_an_effect_never_sees_its_second_period() {
    let desk = Desk::new("fail");
    desk.prices(0.0, 2);
    desk.lab("lock rehearsal").unwrap();
    desk.lab("find rehearsal").unwrap();
    refused(desk.lab("confirm rehearsal"), "did not pass the first period");
    let rows = desk.added();
    assert_eq!((rows.len(), &rows[1]["pass"]), (2, &false.into()));

    let withdrawn = Desk::new("withdrawn");
    withdrawn.prices(0.004, 2);
    withdrawn.lab("lock rehearsal").unwrap();
    withdrawn.lab("void rehearsal a fault in the data").unwrap();
    assert_eq!(withdrawn.added()[1]["text"], "a fault in the data");
}

/// The list here stands where the real one stands, in a repository that is made up too.
#[test]
fn the_rehearsal_stays_off_a_real_list() {
    let desk = Desk::new("real list");
    desk.prices(0.004, 2);
    let repository = desk.dir.join("repository");
    fs::create_dir_all(repository.join("lab")).unwrap();
    let list = repository.join("lab/tests.jsonl");
    fs::write(&list, &desk.before).unwrap();
    for command in ["lock", "find", "confirm"] {
        refused(
            desk.lab_in(&repository, &[command, "rehearsal"]),
            "outside the repository",
        );
        let there = list.to_str().unwrap();
        refused(
            desk.lab_in(&ROOT, &["--list", there, command, "rehearsal"]),
            "outside the repository",
        );
    }
    refused(
        desk.lab_in(&ROOT, &["--list", "nowhere.jsonl", "lock", "rehearsal"]),
        "no test list",
    );
    refused(
        desk.lab_in(&repository, &["lock", "rehearsal", "--holdout"]),
        "no option",
    );
    assert_eq!(fs::read_to_string(&list).unwrap(), desk.before);
    assert!(!ROOT.join("nowhere.jsonl").exists());
}

/// Nothing is downloaded before the words make sense.
#[test]
fn a_download_needs_a_place_and_a_name() {
    let desk = Desk::new("downloads");
    let into = desk.dir.join("new");
    for (words, why) in [
        (&["fetch"][..], "lab fetch <what>"),
        (&["fetch", "macro"], "--into"),
        (&["fetch", "everything", "--into", "INTO"], "no download everything"),
        (&["fetch", "daily", "2026", "--into", "INTO"], "doesn't take 2026"),
        (
            &["fetch", "daily", "--to", "2026-01-01", "--into", "INTO"],
            "fixed dates",
        ),
        (
            &["fetch", "calendar", "--to", "tomorrow", "--into", "INTO"],
            "not a day",
        ),
        (&["fetch", "klines", "1h", "../X", "--into", "INTO"], "not a contract"),
        (&["fetch", "holes", "--into", "INTO"], "--refresh"),
        (&["fetch", "funds", "--into", "INTO"], "calendar first"),
        (&["fetch", "history", "GE", "--into", "INTO"], "calendar first"),
    ] {
        let words: Vec<&str> = words
            .iter()
            .map(|&w| if w == "INTO" { into.to_str().unwrap() } else { w })
            .collect();
        refused(desk.lab_in(&ROOT, &words), why);
    }
    assert!(desk.added().is_empty());
}
