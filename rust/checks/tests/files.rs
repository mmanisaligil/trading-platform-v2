//! In the lab only `store` opens market data, because only `store` cuts sealed data off. The test list and the rule
//! fingerprint in `lab-core` open files too, but no market data. Everything else gets its numbers handed over.

use std::{
    fs,
    path::{Path, PathBuf},
};

const LAB: &[&str] = &[
    "jsnum",
    "us-session",
    "lab-core",
    "macro-data",
    "lab-stocks",
    "lab-crypto",
    "costs",
    "outcomes",
    "facts",
];
const MAY_OPEN_FILES: &[&str] = &["lab-core/src/list.rs", "lab-core/src/rules.rs"];
/// Reads the hourly files of the map's years by itself until its readers move to `store`. Then this line goes.
const NOT_YET_IN_STORE: &str = "facts/src/disk.rs";
/// The standard library's doors to files, programs, settings and the internet, and the ways to build a file in.
const DOORS: &[&str] = &[
    "fs",
    "File",
    "OpenOptions",
    "TcpStream",
    "TcpListener",
    "UdpSocket",
    "process",
    "env",
    "env!",
    "option_env!",
    "include!",
    "include_str!",
    "include_bytes!",
    "extern",
];

/// The source without its comments.
fn code(source: &str) -> String {
    let lines: Vec<&str> = source.lines().map(|line| line.split("//").next().unwrap()).collect();
    lines.join("\n")
}

fn words(code: &str) -> Vec<&str> {
    code.split(|c: char| !(c.is_alphanumeric() || c == '_' || c == '!'))
        .collect()
}

/// The doors this source uses. Comments don't count.
fn doors(source: &str) -> Vec<&'static str> {
    let code = code(source);
    let words = words(&code);
    DOORS.iter().copied().filter(|door| words.contains(door)).collect()
}

/// Does this source take the test list or the rule fingerprint from `lab-core`?
fn takes_the_list(source: &str) -> bool {
    let code = code(source);
    if words(&code).iter().any(|w| ["TestList", "Rows"].contains(w)) {
        return true;
    }
    let mut taken = code
        .split("lab_core")
        .skip(1)
        .map(|after| after.split(';').next().unwrap());
    taken.any(|part| {
        let joined = part.split_whitespace().collect::<String>();
        let everything = ["::*", "{*", ",*"].iter().any(|all| joined.contains(all));
        everything || words(part).iter().any(|w| ["list", "rules", "as"].contains(w))
    })
}

fn sources(folder: PathBuf, found: &mut Vec<PathBuf>) {
    for entry in fs::read_dir(folder).unwrap().map(|e| e.unwrap()) {
        if entry.file_type().unwrap().is_dir() {
            sources(entry.path(), found);
        } else {
            found.push(entry.path());
        }
    }
}

#[test]
fn only_store_opens_market_data() {
    let crates = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().join("crates");
    let mut checked = 0;
    for part in LAB {
        assert!(
            !crates.join(part).join("build.rs").exists(),
            "{part} must not run a program while it is built"
        );
        let mut files = Vec::new();
        sources(crates.join(part).join("src"), &mut files);
        for file in files {
            let name = file.strip_prefix(&crates).unwrap().to_str().unwrap().replace('\\', "/");
            let found = doors(&fs::read_to_string(&file).unwrap());
            if MAY_OPEN_FILES.contains(&&name[..]) {
                assert!(!found.is_empty(), "{name} no longer opens files: take it off the list");
                assert!(
                    found.iter().all(|door| ["fs", "File", "OpenOptions"].contains(door)),
                    "{name} uses {found:?}"
                );
            } else if name == NOT_YET_IN_STORE {
                assert_eq!(found, ["fs", "env"], "{name}");
            } else {
                assert_eq!(found, Vec::<&str>::new(), "{name}");
            }
            checked += 1;
        }
    }
    assert!(checked > 25, "only {checked} files were checked");
}

/// The test list reads any file it is given, so no engine or reader may use it.
#[test]
fn the_engines_leave_the_test_list_alone() {
    let crates = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().join("crates");
    for part in ["store", "macro-data", "lab-stocks", "lab-crypto"] {
        let mut files = Vec::new();
        sources(crates.join(part).join("src"), &mut files);
        for file in files {
            assert!(
                !takes_the_list(&fs::read_to_string(&file).unwrap()),
                "{}",
                file.display()
            );
        }
    }
}

/// The list and the fingerprint never name the market data.
#[test]
fn the_exceptions_open_no_market_data() {
    let crates = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().join("crates");
    for name in MAY_OPEN_FILES {
        let source = fs::read_to_string(crates.join(name)).unwrap();
        for folder in ["data/", "equity", "vision", "VIVIENNE_DATA_DIR", ".bin"] {
            assert!(!source.contains(folder), "{name} names {folder}");
        }
    }
}

#[test]
fn a_door_is_noticed() {
    for (source, door) in [
        ("use std::fs;", "fs"),
        ("let x = std::fs::read(path);", "fs"),
        ("use std::{collections::HashMap, fs, path::Path};", "fs"),
        ("let f = File::open(path)?;", "File"),
        ("let s = std::net::TcpStream::connect(a);", "TcpStream"),
        ("const DATA: &[u8] = include_bytes!(\"prices.bin\");", "include_bytes!"),
        ("std::process::Command::new(\"curl\")", "process"),
    ] {
        assert_eq!(doors(source), [door], "{source}");
    }
    assert!(doors("let offset = 3; // reads no fs file\nlet net = profile;").is_empty());
}

#[test]
fn taking_the_list_is_noticed() {
    for source in [
        "use lab_core::list::TestList;",
        "use lab_core::{\n    day::Day,\n    list::{Stage, TestList},\n};",
        "let list = lab_core::list::TestList::open(path);",
        "use lab_core::rules;",
        "use lab_core::*;",
        "use lab_core::{day::Day, *};",
        "use lab_core as core;",
        "fn read(from: &TestList) {}",
    ] {
        assert!(takes_the_list(source), "{source}");
    }
    assert!(!takes_the_list(
        "use lab_core::day::Day; // no list\nlet list = rules(day);"
    ));
}
