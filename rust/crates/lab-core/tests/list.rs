//! What the Rust test list does beyond the JavaScript one. `histories.rs` checks what both do.

use std::{fs, path::PathBuf};

use lab_core::{
    judge::Judge,
    list::{Rows, Stage, TestList, line},
    rules::{self, Built},
    run::Info,
    sealed::{self, Market},
};
use serde_json::{Value, json};

struct Folder(PathBuf);

impl Folder {
    fn new(name: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("test list {} {name}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("rules.txt"), "v1\n").unwrap();
        Self(dir)
    }

    fn list(&self, built: Option<Built>) -> TestList {
        TestList::new(&self.0.join("tests.jsonl"), &self.0, built)
    }

    fn text(&self) -> String {
        fs::read_to_string(self.0.join("tests.jsonl")).unwrap()
    }

    fn write(&self, text: &str) {
        fs::write(self.0.join("tests.jsonl"), text).unwrap();
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn info(id: &'static str) -> Info {
    let (market, periods) = (Market::Stocks, sealed::STOCKS);
    Info {
        id,
        round: 1,
        title: "x",
        market,
        periods,
        block: 1,
        two_sided: false,
        judge: Judge::Today,
    }
}

fn files() -> Vec<String> {
    vec!["rules.txt".into()]
}

/// JavaScript would write the new line behind the old one and spoil both.
#[test]
fn a_last_line_without_its_end_is_ended_first() {
    let folder = Folder::new("ending");
    folder.write(r#"{"event":"note","id":"A","text":"no end"}"#);
    folder.list(None).note("B", "next").unwrap();
    let rows = folder.list(None).read().unwrap();
    assert_eq!(
        rows.0.iter().map(|r| r["id"].as_str().unwrap()).collect::<Vec<_>>(),
        ["A", "B"]
    );
}

#[test]
fn a_test_locked_in_javascript_cannot_be_run() {
    let folder = Folder::new("language");
    let hash = rules::hash(&folder.0, &files()).unwrap();
    folder.write(&format!(
        "{}\n",
        json!({ "event": "lock", "id": "J", "files": files(), "hash": hash })
    ));
    assert!(
        folder
            .list(None)
            .check("J", Stage::Find)
            .unwrap_err()
            .contains("locked in JavaScript")
    );
    assert!(
        folder
            .list(None)
            .lock(&info("J"), &files())
            .unwrap_err()
            .contains("already locked")
    );
}

/// The first judge is more lenient near a mark, so it is only there for replays.
#[test]
fn a_new_test_cannot_choose_the_first_judge() {
    let folder = Folder::new("judge");
    let old = Info {
        judge: Judge::UntilT27,
        ..info("A")
    };
    assert!(folder.list(None).lock(&old, &files()).unwrap_err().contains("judge"));
    assert!(!folder.0.join("tests.jsonl").exists());
}

#[test]
fn a_program_built_from_other_rules_or_by_another_compiler_is_refused() {
    let folder = Folder::new("program");
    let hash: &'static str = rules::hash(&folder.0, &files()).unwrap().leak();
    let built = Built {
        hash,
        rustc: "1",
        target: "t",
    };
    let old = Built {
        hash: "0123456789abcdef",
        ..built
    };
    assert!(folder.list(Some(old)).lock(&info("A"), &files()).is_err());
    let row = folder.list(Some(built)).lock(&info("A"), &files()).unwrap();
    assert_eq!(
        (&row["hash"], &row["rustc"], &row["target"]),
        (&json!(hash), &json!("1"), &json!("t"))
    );
    folder.list(Some(built)).check("A", Stage::Find).unwrap();
    for other in [old, Built { rustc: "2", ..built }, Built { target: "u", ..built }] {
        assert!(folder.list(Some(other)).check("A", Stage::Find).is_err());
        let judge = |_: &Rows| -> Result<(bool, Value), String> { panic!("judged all the same") };
        assert!(folder.list(Some(other)).record("A", Stage::Find, judge).is_err());
    }
}

/// A program that doesn't say what it was built from can't run a test locked by one that does.
#[test]
fn a_program_without_its_origin_is_refused() {
    let folder = Folder::new("origin");
    let hash: &'static str = rules::hash(&folder.0, &files()).unwrap().leak();
    let built = Built {
        hash,
        rustc: "1",
        target: "t",
    };
    folder.list(Some(built)).lock(&info("A"), &files()).unwrap();
    assert!(folder.list(None).check("A", Stage::Find).is_err());
    folder.list(None).lock(&info("B"), &files()).unwrap();
    assert!(folder.list(Some(built)).check("B", Stage::Find).is_err());
}

/// Eight programs at once: no line is lost or torn, and only one of them can lock a name.
#[test]
fn adding_from_several_programs_at_once() {
    let folder = Folder::new("several");
    let locked: usize = std::thread::scope(|scope| {
        let programs: Vec<_> = (0..8)
            .map(|p| {
                let list = folder.list(None);
                scope.spawn(move || {
                    (0..25).for_each(|i| drop(list.note(&format!("{p}-{i}"), "note").unwrap()));
                    usize::from(list.lock(&info("A"), &files()).is_ok())
                })
            })
            .collect();
        programs.into_iter().map(|p| p.join().unwrap()).sum()
    });
    let rows = folder.list(None).read().unwrap();
    assert_eq!((locked, rows.tests(), rows.0.len()), (1, 1, 201));
}

/// The counts are taken while the list is held, so a test that is locked in the meantime isn't forgotten.
#[test]
fn the_counts_are_those_of_the_moment_of_judging() {
    let folder = Folder::new("counts");
    let list = folder.list(None);
    list.lock(&info("A"), &files()).unwrap();
    list.lock(&info("B"), &files()).unwrap();
    let judge = |rows: &Rows| Ok((true, json!({ "tests": rows.tests(), "confirms": rows.confirms() })));
    assert_eq!(
        list.record("A", Stage::Find, judge).unwrap()["result"],
        json!({ "tests": 2, "confirms": 0 })
    );
    assert_eq!(
        list.record("B", Stage::Find, judge).unwrap()["result"],
        json!({ "tests": 2, "confirms": 1 })
    );
    let rows = list.read().unwrap();
    assert_eq!(rows.before("B", Stage::Find).unwrap().confirms(), 1);
    assert_eq!(rows.before("A", Stage::Find).unwrap().confirms(), 0);
    assert!(rows.before("A", Stage::Confirm).is_none());
}

#[test]
fn a_judge_that_fails_records_nothing() {
    let folder = Folder::new("nothing");
    let list = folder.list(None);
    list.lock(&info("A"), &files()).unwrap();
    let before = folder.text();
    assert!(list.record("A", Stage::Find, |_| Err("no".into())).is_err());
    assert_eq!(folder.text(), before);
}

/// Every line of the real list, read and written again, is the same text.
#[test]
fn the_real_list_reads_and_writes_the_same() {
    let root = rules::repository(std::path::Path::new(env!("CARGO_MANIFEST_DIR"))).unwrap();
    let text = fs::read_to_string(root.join("lab/tests.jsonl")).unwrap();
    let rows = Rows::parse(&text).unwrap();
    assert_eq!(rows.0.len(), text.lines().count());
    for (row, text) in rows.0.into_iter().zip(text.lines()) {
        assert_eq!(line(&Value::Object(row)), text);
    }
}

/// The fingerprint covers every source of the engine and of everything it uses.
#[test]
fn the_rules_are_all_sources_of_an_engine() {
    let root = rules::repository(std::path::Path::new(env!("CARGO_MANIFEST_DIR"))).unwrap();
    let stocks = rules::files(&root, Market::Stocks).unwrap();
    let crypto = rules::files(&root, Market::Crypto).unwrap();
    let has = |files: &[String], name: &str| files.iter().any(|f| f == name);
    for file in [
        "rust/Cargo.lock",
        "rust/Cargo.toml",
        "rust/crates/lab-core/src/judge.rs",
        "rust/crates/store/src/stocks.rs",
    ] {
        assert!(has(&stocks, file) && has(&crypto, file), "{file}");
    }
    assert!(
        has(&stocks, "rust/crates/lab-stocks/src/weekly.rs") && !has(&stocks, "rust/crates/lab-crypto/src/rollout.rs")
    );
    assert!(
        has(&crypto, "rust/crates/lab-crypto/src/rollout.rs") && !has(&crypto, "rust/crates/lab-stocks/src/weekly.rs")
    );
    assert!(stocks.is_sorted());
}

/// A paper book is tied to the whole program: every file of every part except tests and examples, and
/// the library versions.
#[test]
fn everything_is_every_file_a_program_is_built_from() {
    fn walk(root: &std::path::Path, folder: &str, found: &mut Vec<String>) {
        for entry in fs::read_dir(root.join(folder)).unwrap().map(|e| e.unwrap()) {
            let path = format!("{folder}/{}", entry.file_name().to_str().unwrap());
            if !entry.file_type().unwrap().is_dir() {
                found.push(path);
            } else if entry.file_name() != "tests" && entry.file_name() != "examples" {
                walk(root, &path, found);
            }
        }
    }
    let root = rules::repository(std::path::Path::new(env!("CARGO_MANIFEST_DIR"))).unwrap();
    let mut expected = ["rust/.cargo/config.toml", "rust/Cargo.lock", "rust/Cargo.toml"]
        .map(str::to_owned)
        .to_vec();
    walk(&root, "rust/crates", &mut expected);
    expected.sort();
    assert!(expected.contains(&"rust/crates/cli/build.rs".to_owned()));
    assert_eq!(rules::everything(&root).unwrap(), expected);
}
