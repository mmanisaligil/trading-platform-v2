//! The saved Node answers belong to the JavaScript of today. When one of these files changes, its comparison has to be
//! made again: run the script in `rust/oracle/` that wrote it, then the Rust tests.
//!
//! T1 to T27 were judged by an older core, which stays as it was.

use std::{fs, path::Path};

use serde_json::Value;
use sha2::{Digest, Sha256};

const REFERENCE: &str = "v22.14.0";

const FINISHED: &[&str] = &["T14.json", "T18b.json", "T19.json", "T27.json"];
/// What changed in `lab/core` after these tests, as it was in commit `0b1165a`.
const THEIR_CORE: &[(&str, &str)] = &[
    ("lab/core/clock.js", "99729fabf25e27e1"),
    ("lab/core/judge.js", "4754ec19ed2e02ed"),
    ("lab/core/run.js", "a50db97958c1a7c1"),
];

fn workspace() -> &'static Path {
    Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap()
}

/// As in `rust/oracle/compare.mjs`.
fn hash(file: &Path) -> String {
    let text = fs::read_to_string(file)
        .unwrap_or_else(|e| panic!("{}: {e}", file.display()))
        .replace("\r\n", "\n");
    Sha256::digest(text)
        .iter()
        .take(8)
        .map(|b| format!("{b:02x}"))
        .collect()
}

#[test]
fn every_comparison_file_matches_the_javascript_it_came_from() {
    let mut old = Vec::new();
    let mut files = 0;
    for part in fs::read_dir(workspace().join("crates")).unwrap() {
        let Ok(tests) = fs::read_dir(part.unwrap().path().join("tests")) else {
            continue;
        };
        for file in tests
            .map(|t| t.unwrap().path())
            .filter(|p| p.extension().is_some_and(|e| e == "json"))
        {
            files += 1;
            let finished = FINISHED.contains(&file.file_name().unwrap().to_str().unwrap());
            let then = |source: &str| {
                THEIR_CORE
                    .iter()
                    .find(|c| finished && c.0 == source)
                    .map(|c| c.1.to_owned())
            };
            let saved: Value = serde_json::from_str(&fs::read_to_string(&file).unwrap()).unwrap();
            assert_eq!(saved["node"], REFERENCE, "{}", file.display());
            let sources = saved["sources"].as_object().unwrap();
            assert!(!sources.is_empty(), "{} doesn't name its JavaScript", file.display());
            for (source, saved) in sources {
                let wanted = then(source).unwrap_or_else(|| hash(&workspace().join("..").join(source)));
                if wanted != *saved {
                    old.push(format!("{} (made from an older {source})", file.display()));
                }
            }
        }
    }
    assert_eq!(
        files, 16,
        "a comparison file was added or is gone: change this number on purpose"
    );
    assert_eq!(old, Vec::<String>::new());
}
