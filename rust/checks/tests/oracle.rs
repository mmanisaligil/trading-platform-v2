//! The saved Node answers belong to the JavaScript of today. When one of these files changes, its comparison has to be
//! made again: run the script in `rust/oracle/` that wrote it, then the Rust tests.

use std::{fs, path::Path};

use serde_json::Value;
use sha2::{Digest, Sha256};

const REFERENCE: &str = "v22.14.0";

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
            let saved: Value = serde_json::from_str(&fs::read_to_string(&file).unwrap()).unwrap();
            assert_eq!(saved["node"], REFERENCE, "{}", file.display());
            let sources = saved["sources"].as_object().unwrap();
            assert!(!sources.is_empty(), "{} doesn't name its JavaScript", file.display());
            for (source, then) in sources {
                if hash(&workspace().join("..").join(source)) != *then {
                    old.push(format!("{} (made from an older {source})", file.display()));
                }
            }
        }
    }
    assert_eq!(
        files, 11,
        "a comparison file was added or is gone: change this number on purpose"
    );
    assert_eq!(old, Vec::<String>::new());
}
