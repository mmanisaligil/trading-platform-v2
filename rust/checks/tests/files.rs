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
];
const MAY_OPEN_FILES: &[&str] = &["lab-core/src/list.rs", "lab-core/src/rules.rs"];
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

/// The doors this source uses. Comments and texts don't count.
fn doors(source: &str) -> Vec<&'static str> {
    let code: String = source
        .lines()
        .map(|line| line.split("//").next().unwrap())
        .collect::<Vec<_>>()
        .join("\n");
    let word = |c: char| !(c.is_alphanumeric() || c == '_' || c == '!');
    let words: Vec<&str> = code.split(word).collect();
    DOORS.iter().copied().filter(|door| words.contains(door)).collect()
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
            } else {
                assert_eq!(found, Vec::<&str>::new(), "{name}");
            }
            checked += 1;
        }
    }
    assert!(checked > 25, "only {checked} files were checked");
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
